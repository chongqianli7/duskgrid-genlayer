import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/space-grotesk/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./style.css";
import { read, write, setup, short, fail } from "./chain.js";
import { reads } from "./evidence.json";
import { simulate, services } from "./engine.mjs";
import { skyline } from "./city.js";
const $ = (id) => document.getElementById(id);
let game = {
    ...reads[0].expected,
    runs: 2,
    leaders: [reads[2].expected, reads[1].expected],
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
  $("submit").disabled = state.bad >= 0 || selected() !== game.day;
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
function show(data, live) {
  if (data.day !== game.day) {
    plan = "0000000000";
    cursor = 0;
    undo = [];
  }
  game = data;
  $("capture").hidden = true;
  $("sync").textContent = (live ? "FINALIZED" : "SNAPSHOT") + " · " + game.day;
  $("source").href = game.url;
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
  if (!game.runs) $("board").textContent = "Be the first to post a score.";
  draw();
}
async function load() {
  const day = selected(),
    token = ++seq;
  if (!/^2024(0[1-9]|1[0-2])(0[1-9]|1[0-9]|2[0-8])$/.test(day))
    throw Error("Choose day 1–28 in 2024.");
  $("sync").textContent = "READING " + day;
  const data = await read("board", day);
  if (token !== seq) return;
  if (!data) {
    $("capture").hidden = false;
    $("sync").textContent = "NOT CAPTURED · SHOWING " + game.day;
    draw();
    return;
  }
  show(data, true);
}
$("day").onchange = () => {
  seq++;
  $("capture").hidden = true;
  $("sync").textContent = "SHOWING " + game.day + " · LOAD TO SWITCH";
  draw();
};
$("load").onclick = () => load().catch(fail);
$("capture").onclick = () => write("capture", [selected()]);
$("submit").onclick = () =>
  write("play", [game.day, plan, crypto.randomUUID().replaceAll("-", "")]);
setup(async ({ method, args, signer }) => {
  const [day, p, ticket] = args;
  if (method === "play") {
    const run = await read("run", signer, ticket);
    if (run?.plan !== p || run.day !== day || run.player !== signer)
      throw Error("Run unavailable. Resume to recheck.");
  }
  const data = await read("board", day);
  if (data?.day !== day || data.light.length !== 10)
    throw Error("Day unavailable. Resume to recheck.");
  seq++;
  $("day").value = day.slice(0, 4) + "-" + day.slice(4, 6) + "-" + day.slice(6);
  show(data, true);
});
show(game, false);
load().catch(() => {
  $("sync").textContent = "OFFLINE SNAPSHOT · " + game.day;
});
