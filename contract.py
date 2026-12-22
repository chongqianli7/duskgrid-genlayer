# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
from genlayer import *
import json


def require(ok, message):
    if not ok:
        raise gl.vm.UserError(message)


def pack(value):
    return json.dumps(value, separators=(",", ":"), sort_keys=True)


def sender():
    return str(gl.message.sender_address).lower()


FIELD = "ALLSKY_SFC_SW_DWN"


def iso(day):
    return day[:4] + "-" + day[4:6] + "-" + day[6:]


def window(day):
    require(
        len(day) == 8
        and day.isascii()
        and day.isdigit()
        and day[:4] == "2024"
        and 1 <= int(day[4:6]) <= 12
        and 1 <= int(day[6:]) <= 28,
        "choose day 01-28 of a 2024 month",
    )
    month, number = int(day[4:6]), int(day[6:])
    if number > 1:
        return day[:6] + str(number - 1).zfill(2)
    if month == 1:
        return "20231231"
    return (
        "2024"
        + str(month - 1).zfill(2)
        + str([31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30][month - 2])
    )


def endpoints(first, day):
    return [
        "https://power.larc.nasa.gov/api/temporal/hourly/point?parameters=ALLSKY_SFC_SW_DWN&community=RE&longitude=133.88&latitude=-23.70&start="
        + first
        + "&end="
        + day
        + "&format=JSON&time-standard=UTC",
        "https://archive-api.open-meteo.com/v1/archive?latitude=-23.7&longitude=133.88&start_date="
        + iso(first)
        + "&end_date="
        + iso(day)
        + "&hourly=shortwave_radiation&models=era5&timezone=GMT",
    ]


def sample(value):
    require(type(value) in (int, float) and 0 <= value <= 1500, "invalid solar sample")
    return int(value)


def align(nasa, era, first, day):
    header = nasa["header"]
    require(
        header["start"] == first
        and header["end"] == day
        and header["time_standard"] == "UTC",
        "POWER time range",
    )
    require(
        nasa["geometry"]["coordinates"][:2] == [133.88, -23.7]
        and nasa["parameters"][FIELD]["units"] == "Wh/m^2",
        "POWER point or unit",
    )
    require(
        era["utc_offset_seconds"] == 0
        and era["timezone"] == "GMT"
        and era["hourly_units"]["shortwave_radiation"] == "W/m²",
        "ERA5 time or unit",
    )
    require(era["latitude"] == -23.75 and era["longitude"] == 134, "ERA5 grid point")
    times = era["hourly"]["time"]
    values = era["hourly"]["shortwave_radiation"]
    require(len(times) == len(values) == 48, "ERA5 coverage")
    power = nasa["properties"]["parameter"][FIELD]
    a, b = [], []
    # POWER labels the interval start. The ERA5 endpoint labels the preceding hour.
    for i in range(22, 32):
        start = (first if i < 24 else day) + str(i % 24).zfill(2)
        end = (
            iso(first if i + 1 < 24 else day) + "T" + str((i + 1) % 24).zfill(2) + ":00"
        )
        require(times[i + 1] == end and times.count(end) == 1, "unaligned ERA5 hour")
        a.append(sample(power[start]))
        b.append(sample(values[i + 1]))
    return [a, b]


def reconcile(data):
    require(type(data) is list and len(data) == 2, "two sources required")
    for row in data:
        require(
            type(row) is list
            and len(row) == 10
            and all(type(x) is int and 0 <= x <= 1500 for x in row),
            "bad vector",
        )
    gaps = [abs(x - y) for x, y in zip(*data)]
    light = [min(x, y) for x, y in zip(*data)]
    status = "HELD" if max(gaps) > 250 or sum(gaps) > 1100 else "OPEN"
    return {
        "power": data[0],
        "era": data[1],
        "light": light,
        "peak": max(gaps),
        "spread": sum(gaps),
        "status": status,
    }


def observation(day):
    first = window(day)
    urls = endpoints(first, day)

    def read():
        docs = []
        for url in urls:
            response = gl.nondet.web.get(url)
            require(
                response.status == 200 and response.body is not None,
                "source unavailable",
            )
            docs.append(json.loads(response.body.decode("utf-8")))
        return pack(align(docs[0], docs[1], first, day))

    def validate(result):
        if not isinstance(result, gl.vm.Return):
            return False
        try:
            return read() == result.calldata
        except Exception:
            return False

    record = reconcile(json.loads(gl.vm.run_nondet_unsafe(read, validate)))
    record.update({"day": day, "url": urls[0], "archive": urls[1]})
    return record


def dispatch(light, plan):
    require(len(plan) == 10 and all(c in "0123" for c in plan), "ten actions required")
    battery, points, done, trace = 4, 0, [0, 0, 0, 0], []
    for value, action in zip(light, plan):
        level = int(action)
        energy = min(12, battery + value // 100)
        cost = [0, 3, 6, 9][level]
        require(energy >= cost, "insufficient charge")
        battery = energy - cost
        done[level] += 1
        points += [0, 4, 9, 15][level]
        trace.append(battery)
    return {
        "battery": trace,
        "sets": min(done[1:]),
        "score": points + 12 * min(done[1:]) + battery,
    }


class Duskgrid(gl.Contract):
    days: TreeMap[str, str]
    plays: TreeMap[str, str]
    history: TreeMap[str, str]

    def __init__(self):
        self.days = TreeMap()
        self.plays = TreeMap()
        self.history = TreeMap()

    @gl.public.write
    def capture(self, day: str) -> str:
        require(day not in self.days, "already captured")
        return self._store(observation(day), 1)

    def _store(self, game, epoch):
        day = game["day"]
        game.update({"epoch": epoch, "leaders": [], "runs": 0})
        self.days[day] = pack(game)
        return self.days[day]

    @gl.public.write
    def refresh(self, day: str, epoch: int) -> str:
        require(day in self.days, "capture first")
        old = json.loads(self.days[day])
        require(epoch == old["epoch"], "stale epoch")
        fresh = observation(day)
        # Changes that cannot affect play must not reset a leaderboard.
        if old["status"] == fresh["status"] and [x // 100 for x in old["light"]] == [
            x // 100 for x in fresh["light"]
        ]:
            return self.days[day]
        self.history[day + "/" + str(epoch)] = self.days[day]
        return self._store(fresh, epoch + 1)

    @gl.public.write
    def play(self, day: str, epoch: int, plan: str, ticket: str) -> str:
        require(day in self.days, "capture first")
        require(
            1 <= len(ticket) <= 32 and ticket.isascii() and ticket.isalnum(),
            "bad ticket",
        )
        key = sender() + "/" + ticket
        require(key not in self.plays, "ticket spent")
        game = json.loads(self.days[day])
        require(
            game["status"] == "OPEN" and game["epoch"] == epoch, "held or stale board"
        )
        run = dispatch(game["light"], plan)
        game["runs"] += 1
        run.update(
            {
                "player": sender(),
                "epoch": epoch,
                "day": day,
                "ticket": ticket,
                "plan": plan,
                "number": game["runs"],
            }
        )
        # Preserve the first run at a tied score, including a player's own tie.
        seen = []
        board = []
        for r in sorted(
            game["leaders"] + [run], key=lambda r: (-r["score"], r["number"])
        ):
            if r["player"] not in seen:
                board.append(r)
                seen.append(r["player"])
        game["leaders"] = board[:10]
        self.days[day] = pack(game)
        self.plays[key] = pack(run)
        return self.plays[key]

    @gl.public.view
    def board(self, day: str) -> str:
        return self.days.get(day, "")

    @gl.public.view
    def run(self, player: str, ticket: str) -> str:
        return self.plays.get(player.lower() + "/" + ticket, "")

    @gl.public.view
    def edition(self, day: str, epoch: int) -> str:
        if day in self.days and json.loads(self.days[day])["epoch"] == epoch:
            return self.days[day]
        return self.history.get(day + "/" + str(epoch), "")
