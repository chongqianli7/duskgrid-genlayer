export const services = [
  ["Store", 0, 0, "◉"],
  ["Garden", 3, 4, "✿"],
  ["Tram", 6, 9, "⇄"],
  ["Forge", 9, 15, "◆"],
];
export function simulate(light, plan) {
  if (!/^[0-3]{10}$/.test(plan) || light.length !== 10)
    throw Error("Invalid shift");
  let energy = 4,
    points = 0,
    done = [0, 0, 0, 0],
    bad = -1;
  const battery = light.map((value, i) => {
    const k = Number(plan[i]);
    energy = Math.min(12, energy + Math.floor(value / 100)) - services[k][1];
    if (energy < 0 && bad < 0) bad = i;
    done[k]++;
    points += services[k][2];
    return energy;
  });
  const sets = Math.min(...done.slice(1));
  return {
    battery,
    bad,
    sets,
    score: bad < 0 ? points + 12 * sets + energy : null,
  };
}
