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
            "header": {"start": self.day, "end": self.day, "time_standard": "LST"},
            "geometry": {"coordinates": [133.88, -23.7]},
            "parameters": {c.FIELD: {"units": "Wh/m^2"}},
            "properties": {
                "parameter": {
                    c.FIELD: {self.day + str(i).zfill(2): 601.4 for i in range(7, 17)}
                }
            },
        }
        gl.nondet.web.get = lambda url: NS(
            status=200, body=json.dumps(self.doc).encode()
        )

    def test_snapshot_is_immutable(self):
        self.app.capture(self.day)
        self.assertEqual(json.loads(self.app.board(self.day))["light"], [601] * 10)
        with self.assertRaises(ValueError):
            self.app.capture(self.day)

    def test_bad_source(self):
        self.doc["header"]["time_standard"] = "UTC"
        with self.assertRaises(ValueError):
            self.app.capture(self.day)
        self.assertEqual(self.app.board(self.day), "")

    def test_divergence(self):
        def api(url):
            body = json.dumps(self.doc).encode()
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
            self.app.play(self.day, "2" * 10, "a")
            self.app.play(self.day, "0" * 10, "b")
        top = json.loads(self.app.board(self.day))["leaders"]
        self.assertEqual([r["number"] for r in top], list(range(1, 20, 2)))
        with self.assertRaises(ValueError):
            self.app.play(self.day, "2" * 10, "a")

    def test_overdraft_and_syntax(self):
        for p in ["", "0" * 11, "3" * 10, "x" * 10]:
            with self.assertRaises(ValueError):
                c.dispatch([0] * 10, p)

    def test_sets(self):
        run = c.dispatch([900] * 10, "1231231230")
        self.assertEqual(run["score"], 3 * (4 + 9 + 15 + 12) + 12)
