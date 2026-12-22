"""Exercise the actual contract with a small deterministic host double."""

import json
from types import SimpleNamespace as NS
import sys
import unittest


class Return:
    def __init__(self, data):
        self.calldata = data


def vote(propose, validate):
    answer = propose()
    if not validate(Return(answer)):
        raise ValueError("disagreement")
    return answer


A, B, C, D = ["0x" + s * 40 for s in "abcd"]
gl = NS(
    Contract=object,
    message=NS(sender_address=A),
    public=NS(view=lambda f: f, write=lambda f: f),
    vm=NS(UserError=ValueError, Return=Return, run_nondet_unsafe=vote),
    nondet=NS(web=NS()),
)
sys.modules["genlayer"] = NS(gl=gl, TreeMap=dict)
import contract as c


def answers(a, b=None):
    it = iter([a, a if b is None else b])
    gl.nondet.exec_prompt = lambda *args, **kwargs: next(it)


class ContractTests(unittest.TestCase):
    def setUp(self):
        self.app = c.Duskgrid()
        self.day = "20240106"
        self.doc = {
            "header": {"start": "20240105", "end": self.day, "time_standard": "UTC"},
            "geometry": {"coordinates": [133.88, -23.7]},
            "parameters": {c.FIELD: {"units": "Wh/m^2"}},
            "properties": {
                "parameter": {
                    c.FIELD: {
                        day + str(i).zfill(2): 601.4
                        for day in ("20240105", self.day)
                        for i in range(24)
                    }
                }
            },
        }
        self.era = {
            "latitude": -23.75,
            "longitude": 134.0,
            "timezone": "GMT",
            "utc_offset_seconds": 0,
            "hourly_units": {"shortwave_radiation": "W/m²"},
            "hourly": {
                "time": [
                    day + "T" + str(i).zfill(2) + ":00"
                    for day in ["2024-01-05", "2024-01-06"]
                    for i in range(24)
                ],
                "shortwave_radiation": [620] * 48,
            },
        }
        gl.nondet.web.get = self.fetch

    def fetch(self, url):
        return NS(
            status=200,
            body=json.dumps(self.doc if "nasa.gov" in url else self.era).encode(),
        )

    def test_calendar_and_alignment(self):
        self.assertEqual(c.window("20240101"), "20231231")
        self.assertEqual(c.window("20240301"), "20240229")
        self.era["hourly"]["shortwave_radiation"][22:25] = [0, 541, 583]
        r = json.loads(self.app.capture(self.day))
        self.assertEqual(r["light"][:2], [541, 583])

    def test_peak_and_total_boundaries(self):
        for gaps, expected in [
            ([250] + [0] * 9, "OPEN"),
            ([251] + [0] * 9, "HELD"),
            ([110] * 10, "OPEN"),
            ([111] * 10, "HELD"),
        ]:
            self.assertEqual(c.reconcile([[0] * 10, gaps])["status"], expected)

    def test_revisions_are_isolated(self):
        self.app.capture(self.day)
        self.app.play(self.day, 1, "2" * 10, "r1")
        self.era["hourly"]["shortwave_radiation"][23] = 621
        self.assertEqual(json.loads(self.app.refresh(self.day, 1))["runs"], 1)
        self.era["hourly"]["shortwave_radiation"][23] = 250
        held = json.loads(self.app.refresh(self.day, 1))
        self.assertEqual((held["status"], held["runs"], held["epoch"]), ("HELD", 0, 2))
        self.assertEqual(
            json.loads(self.app.edition(self.day, 1))["leaders"][0]["ticket"], "r1"
        )
        with self.assertRaises(ValueError):
            self.app.play(self.day, 2, "0" * 10, "r2")
        with self.assertRaises(ValueError):
            self.app.refresh(self.day, 1)
        self.era["hourly"]["shortwave_radiation"][23] = 520
        self.assertEqual(json.loads(self.app.refresh(self.day, 2))["epoch"], 3)
        with self.assertRaises(ValueError):
            self.app.play(self.day, 1, "0" * 10, "r2")
        self.app.play(self.day, 3, "0" * 10, "r2")

    def test_boundary_corruption(self):
        self.era["hourly"]["time"][24] = self.era["hourly"]["time"][25]
        with self.assertRaises(ValueError):
            self.app.capture(self.day)
        self.assertFalse(self.app.board(self.day))

    def test_source_outage(self):
        gl.nondet.web.get = lambda url: NS(status=503, body=None)
        with self.assertRaises(ValueError):
            self.app.capture(self.day)
        self.assertFalse(self.app.board(self.day))

    def test_snapshot_is_immutable(self):
        self.app.capture(self.day)
        self.assertEqual(json.loads(self.app.board(self.day))["light"], [601] * 10)
        with self.assertRaises(ValueError):
            self.app.capture(self.day)

    def test_bad_source(self):
        self.doc["header"]["time_standard"] = "LST"
        with self.assertRaises(ValueError):
            self.app.capture(self.day)
        self.assertEqual(self.app.board(self.day), "")

    def test_divergence(self):
        def api(url):
            body = self.fetch(url).body
            self.doc["properties"]["parameter"][c.FIELD][self.day + "07"] = 999
            return NS(status=200, body=body)

        gl.nondet.web.get = api
        with self.assertRaises(ValueError):
            self.app.capture(self.day)
        self.assertFalse(self.app.board(self.day))

    def test_ranking(self):
        self.app.capture(self.day)
        for i in range(12):
            gl.message.sender_address = "0x" + format(i, "040x")
            self.app.play(self.day, 1, "2" * 10, "a")
            self.app.play(self.day, 1, "0" * 10, "b")
        top = json.loads(self.app.board(self.day))["leaders"]
        self.assertEqual([r["number"] for r in top], list(range(1, 20, 2)))
        with self.assertRaises(ValueError):
            self.app.play(self.day, 1, "2" * 10, "a")

    def test_overdraft_and_syntax(self):
        for p in ["", "0" * 11, "3" * 10, "x" * 10]:
            with self.assertRaises(ValueError):
                c.dispatch([0] * 10, p)

    def test_sets(self):
        run = c.dispatch([900] * 10, "1231231230")
        self.assertEqual(run["score"], 3 * (4 + 9 + 15 + 12) + 12)
