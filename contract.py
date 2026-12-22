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


def sunlight(document, day):
    h = document["header"]
    require(
        h["start"] == h["end"] == day and h["time_standard"] == "LST",
        "calendar mismatch",
    )
    require(document["geometry"]["coordinates"][:2] == [133.88, -23.7], "wrong station")
    require(document["parameters"][FIELD]["units"] == "Wh/m^2", "wrong units")
    values = document["properties"]["parameter"][FIELD]
    result = []
    for hour in range(7, 17):
        value = values[day + str(hour).zfill(2)]
        require(
            type(value) in (int, float) and 0 <= value <= 1500,
            "missing or invalid hour",
        )
        result.append(int(value))
    return result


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

    def __init__(self):
        self.days = TreeMap()
        self.plays = TreeMap()

    @gl.public.write
    def capture(self, day: str) -> str:
        require(
            len(day) == 8
            and day.isascii()
            and day.isdigit()
            and day[:4] == "2024"
            and 1 <= int(day[4:6]) <= 12
            and 1 <= int(day[6:]) <= 28,
            "choose day 01-28 of a 2024 month",
        )
        require(day not in self.days, "already captured")
        url = (
            "https://power.larc.nasa.gov/api/temporal/hourly/point?parameters=ALLSKY_SFC_SW_DWN&community=RE&longitude=133.88&latitude=-23.70&start="
            + day
            + "&end="
            + day
            + "&format=JSON&time-standard=LST"
        )

        def read():
            response = gl.nondet.web.get(url)
            require(
                response.status == 200 and response.body is not None, "NASA unavailable"
            )
            return pack(sunlight(json.loads(response.body.decode("utf-8")), day))

        def validate(result):
            if not isinstance(result, gl.vm.Return):
                return False
            try:
                return read() == result.calldata
            except Exception:
                return False

        light = json.loads(gl.vm.run_nondet_unsafe(read, validate))
        require(
            len(light) == 10 and all(type(n) is int and 0 <= n <= 1500 for n in light),
            "invalid sunlight",
        )
        self.days[day] = pack(
            {"day": day, "url": url, "light": light, "leaders": [], "runs": 0}
        )
        return self.days[day]

    @gl.public.write
    def play(self, day: str, plan: str, ticket: str) -> str:
        require(day in self.days, "capture first")
        require(
            1 <= len(ticket) <= 32 and ticket.isascii() and ticket.isalnum(),
            "bad ticket",
        )
        key = sender() + "/" + ticket
        require(key not in self.plays, "ticket spent")
        game = json.loads(self.days[day])
        run = dispatch(game["light"], plan)
        game["runs"] += 1
        run.update(
            {
                "player": sender(),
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
