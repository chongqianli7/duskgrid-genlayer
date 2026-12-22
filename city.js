// The lighted windows reflect the current dispatch score. All geometry is local.
export function skyline() {
  let seed = 183;
  const random = (n) => {
    seed = (seed * 16807) % 2147483647;
    return Math.floor((seed / 2147483647) * n);
  };
  const tiles = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
  const rect = (x, y, w, h, fill) =>
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" fill="' +
    fill +
    '"/>';
  function block(x, base, width, height, color) {
    let top = base - height;
    return (
      rect(x, top, width, height, color) +
      rect(x, top, 2, height, "#a75876") +
      rect(x + 6, top - 7, width / 2, 8, color) +
      rect(x + 9, top - 19, 1, 17, color) +
      rect(x + 8, top - 20, 3, 3, "#ff8460") +
      tiles(Math.floor(height / 9), (j) =>
        tiles(Math.floor((width - 6) / 7), (i) =>
          random(3)
            ? rect(
                x + 5 + 7 * i,
                top + 6 + 9 * j,
                4,
                2,
                random(3) ? "#ffc268" : "#8ce4ff",
              )
            : "",
        ),
      )
    );
  }
  return `<defs>
 <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#201944"/><stop offset=".35" stop-color="#805092"/><stop offset=".62" stop-color="#ff7650"/><stop offset=".88" stop-color="#ffce73"/></linearGradient>
 <linearGradient id="shade"><stop stop-color="#0b0c20" stop-opacity=".95"/><stop offset=".43" stop-color="#111424" stop-opacity="0"/><stop offset=".72" stop-color="#111424" stop-opacity="0"/><stop offset="1" stop-color="#0d1021" stop-opacity=".86"/></linearGradient>
 <radialGradient id="halo"><stop stop-color="#ffb24f"/><stop offset="1" stop-color="#ff7356" stop-opacity="0"/></radialGradient>
 <clipPath id="sun"><circle cx="680" cy="157" r="102"/></clipPath>
 </defs>
 <path fill="url(#sky)" d="M0 0H1200V330H0Z"/>
 ${tiles(115, () => rect(random(1200), random(130), 1 + random(2), 1, "#ffe7c4"))}
 <circle cx="680" cy="157" r="230" fill="url(#halo)"/>
 <g clip-path="url(#sun)">${rect(570, 50, 220, 95, "#ffe58a")}${tiles(11, (i) => rect(570, 146 + i * 11, 220, 10 - i * 0.8, "#ffdb76"))}</g>
 ${tiles(23, () => rect(285 + random(600), 110 + random(100), 22 + random(120), 1 + random(3), "#ffb57980"))}
 <path fill="#954964" d="M0 190L151 137L289 210L391 132L435 138L454 177L510 190L529 170L610 220L786 168L848 102H900L920 151L991 191L1102 155L1200 203V330H0Z"/>
 <path fill="#593462" d="M0 215L278 165L454 216L488 201L550 213L655 243L731 214L831 187L940 147L1054 214L1200 168V330H0Z"/>
 <g class="windows">${tiles(47, (i) => block(i * 26, 291, 25, 22 + random(59), "#382751"))}
 ${tiles(26, (i) => block(i * 47, 334, 47, 29 + random(84) + (i === 10 || i === 16 ? 78 : 0), "#191a38"))}</g>
 <path d="M0 288L300 268L635 320L853 294L1200 263V330H0Z" fill="#111327"/>
 <g stroke="#12152c" fill="none"><path stroke-width="4" d="M363 302L389 128L415 305M367 157H412M355 180H424M379 211L400 180L374 246L406 211L372 180M889 300L909 116L939 298M880 148H938M872 171H946M892 230L920 171L888 260L925 216L900 171"/>
 <path d="M0 158Q210 244 367 157Q610 284 880 148Q1015 215 1200 126M0 175Q220 265 355 180Q600 302 872 171Q1015 240 1200 152"/></g>
 <path fill="url(#shade)" d="M0 0H1200V330H0Z"/>`;
}
