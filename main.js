import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/space-grotesk/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import { read, write, setup, short, fail } from "./chain.js";
import { reads } from "./evidence.json";
import { simulate, services } from "./engine.mjs";
import { skyline } from "./city.js";
const $ = (id) => document.getElementById(id);
let archived = false;
let game = {
    ...reads[0].expected,
    runs: reads.filter((r) => r.method === "run").length,
    leaders: reads
      .filter((r) => r.method === "run")
      .map((r) => r.expected)
      .sort((a, b) => b.score - a.score),
  },
  plan = "0000000000",
  cursor = 0,
  undo = [],
  seq = 0;
$("city").innerHTML = skyline();
function draw() {
  const state = simulate(game.light, plan);
  $("score").textContent = state.score ?? "—";
  $("sets").textContent = state.sets + " FULL SETS";
  $("city").style.setProperty(
    "--glow",
    Math.min(1, 0.48 + (state.score || 0) / 180),
  );
  $("hours").replaceChildren(
    ...game.light.map((v, i) => {
      const el = document.createElement("button"),
        k = +plan[i];
      el.className =
        "hour c" +
        k +
        (i === cursor ? " active" : "") +
        (state.bad === i ? " bad" : "");
      el.setAttribute(
        "aria-label",
        i + 7 + "h, " + services[k][0] + ", charge " + state.battery[i],
      );
      el.innerHTML =
        "<small>" +
        String(7 + i).padStart(2, "0") +
        'h</small><div class="bar"><i style="height:' +
        Math.min(100, v / 10) +
        '%"></i></div><b>+' +
        Math.floor(v / 100) +
        "</b><strong>" +
        services[k][3] +
        "</strong><small>" +
        state.battery[i] +
        " ⚡</small>";
      el.onclick = () => {
        cursor = i;
        draw();
        $("hours").children[i].focus({ preventScroll: true });
      };
      return el;
    }),
  );
  $("detail").textContent =
    state.bad < 0
      ? cursor +
        7 +
        ":00  /  " +
        game.light[cursor] +
        " Wh/m²  ·  " +
        services[+plan[cursor]][0] +
        "  ·  " +
        state.battery[cursor] +
        " charge left"
      : "Overdraw at " +
        (state.bad + 7) +
        ":00. Store energy or pick a lighter service.";
  $("undo").disabled = !undo.length;
  const blocked = game.status !== "OPEN";
  $("submit").textContent = archived
    ? "Archived"
    : blocked
      ? "Ranking on hold"
      : "Post score ↗";
  $("submit").disabled =
    archived || blocked || state.bad >= 0 || selected() !== game.day;
  $("recheck").disabled = archived || selected() !== game.day;
  $("past").hidden = game.epoch <= 1;
  if (blocked)
    $("detail").textContent =
      "Practice only · Sources exceed the ranked limits.";
  if (archived)
    $("detail").textContent =
      "Archived scores · Load the day for the current edition.";
}
function edit(next, i) {
  undo.push([plan, cursor]);
  plan = next;
  cursor = i;
  draw();
}
services.forEach(([name, cost, pts, icon], i) => {
  const b = document.createElement("button");
  b.className = "c" + i;
  b.innerHTML =
    "<strong>" +
    icon +
    "</strong> " +
    name +
    "<small>" +
    cost +
    " ⚡ / +" +
    pts +
    " pts</small>";
  b.onclick = () =>
    edit(plan.slice(0, cursor) + i + plan.slice(cursor + 1), (cursor + 1) % 10);
  $("controls").append(b);
});
$("undo").onclick = () => {
  [plan, cursor] = undo.pop();
  draw();
};
$("reset").onclick = () => edit("0000000000", 0);
$("how").onclick = () => $("rules").showModal();
const selected = () => $("day").value.replaceAll("-", "");
function show(data, live, historic = false) {
  archived = historic;
  if (data.day !== game.day || data.epoch !== game.epoch) {
    plan = "0000000000";
    cursor = 0;
    undo = [];
  }
  game = data;
  $("capture").hidden = true;
  $("sync").textContent = (live ? "FINALIZED" : "SNAPSHOT") + " · " + game.day;
  $("source").href = game.url;
  $("era").href = game.archive;
  $("gate").textContent =
    (archived ? "ARCHIVED · " : "") +
    game.status +
    "  /  Edition " +
    game.epoch +
    "  ·  Solar sources";
  $("stats").textContent =
    "Peak gap " + game.peak + "  ·  Total " + game.spread + " Wh/m²";
  $("feeds").classList.toggle("held", game.status === "HELD");
  $("feeds").open = game.status === "HELD";
  $("readings").replaceChildren(
    ...game.power.map((value, i) => {
      const row = document.createElement("div");
      const other = game.era[i],
        diff = Math.abs(value - other);
      const label = document.createElement("span");
      label.textContent = (7 + i).toString().padStart(2, "0") + ":00";
      const bars = document.createElement("div");
      for (const [n, title] of [
        [value, "POWER"],
        [other, "ERA5"],
      ]) {
        const bar = document.createElement("i");
        bar.style.width = n / 15 + "%";
        bar.title = title + " " + n;
        bars.append(bar);
      }
      const reading = document.createElement("span");
      reading.textContent = value + " / " + other;
      const delta = document.createElement("b");
      delta.textContent = "Δ " + diff;
      if (diff > 250) delta.className = "excess";
      row.append(label, bars, reading, delta);
      return row;
    }),
  );
  const path = new URL(location.href);
  path.searchParams.set("day", game.day);
  if (archived) path.searchParams.set("epoch", String(game.epoch));
  else path.searchParams.delete("epoch");
  if (live) history.replaceState(null, "", path);

  $("count").textContent = game.runs + " RUN" + (game.runs === 1 ? "" : "S");
  $("board").replaceChildren(
    ...game.leaders.map((r, i) => {
      const b = document.createElement("button");
      b.textContent =
        "#" +
        (i + 1) +
        "    " +
        short(r.player) +
        "    ·    " +
        r.score +
        " pts    ↺ Replay";
      b.onclick = () => edit(r.plan, 0);
      return b;
    }),
  );
  if (!game.runs)
    $("board").textContent =
      game.status === "HELD"
        ? "Rankings paused until the solar sources agree within limits."
        : archived
          ? "No scores in this edition."
          : "Be the first to post a score.";
  draw();
}
async function load(epoch = 0) {
  const day = selected(),
    token = ++seq;
  if (!/^2024(0[1-9]|1[0-2])(0[1-9]|1[0-9]|2[0-8])$/.test(day))
    throw Error("Choose day 1–28 in 2024.");
  $("sync").textContent = "READING " + day;
  const data = epoch
    ? await read("edition", day, epoch)
    : await read("board", day);
  if (token !== seq) return;
  if (!data) {
    if (epoch) {
      $("sync").textContent = "EDITION NOT FOUND · SHOWING " + game.day;
      return;
    }
    $("capture").hidden = false;
    $("sync").textContent = "NOT CAPTURED · SHOWING " + game.day;
    draw();
    return;
  }
  show(data, true, !!epoch);
}
$("day").onchange = () => {
  seq++;
  $("capture").hidden = true;
  $("sync").textContent = "SHOWING " + game.day + " · LOAD TO SWITCH";
  draw();
};
function onError(e) {
  $("sync").textContent = "LAST VIEW · " + game.day;
  fail(e);
}
function selectDay(day, epoch = 0) {
  $("day").value = day.slice(0, 4) + "-" + day.slice(4, 6) + "-" + day.slice(6);
  $("day").onchange();
  load(epoch).catch(onError);
}
$("example").onclick = () => selectDay("20240218");
$("home").onclick = () => selectDay("20240106");
$("recheck").onclick = () => write("refresh", [game.day, game.epoch]);
$("past").onclick = () => selectDay(game.day, game.epoch - 1);
$("load").onclick = () => load().catch(onError);
$("capture").onclick = () => write("capture", [selected()]);
$("submit").onclick = () =>
  write("play", [
    game.day,
    game.epoch,
    plan,
    crypto.randomUUID().replaceAll("-", ""),
  ]);
setup(async ({ method, args, signer }) => {
  const [day, epoch, p, ticket] = args;
  let run;
  if (method === "play") {
    run = await read("run", signer, ticket);
    if (
      run?.plan !== p ||
      run.day !== day ||
      run.epoch !== epoch ||
      run.player !== signer ||
      run.ticket !== ticket
    )
      throw Error("Run unavailable. Resume to recheck.");
  }
  const data = await read("board", day);
  if (data?.day !== day || data.light.length !== 10)
    throw Error("Day unavailable. Resume to recheck.");
  if (method === "play") {
    const frozen = await read("edition", day, epoch);
    if (!frozen || simulate(frozen.light, p).score !== run.score)
      throw Error("Score mismatch. Resume to recheck.");
  }
  seq++;
  $("day").value = day.slice(0, 4) + "-" + day.slice(4, 6) + "-" + day.slice(6);
  show(data, true);
});
show(game, false);
const query = new URL(location.href).searchParams;
const initial = query.get("day") || game.day;
const edition = Number(query.get("epoch"));
selectDay(
  /^2024[0-9]{4}$/.test(initial) ? initial : game.day,
  Number.isSafeInteger(edition) && edition > 0 ? edition : 0,
);
