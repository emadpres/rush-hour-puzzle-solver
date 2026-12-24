// Draws a car or truck seen from above, facing right, as an SVG string.

function mix(hex, other, amount) {
  const parts = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [a, b] = [parts(hex), parts(other)];
  return "#" + a.map((v, i) =>
    Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, "0")).join("");
}

export function carArt(colour, len, horizontal) {
  const w = len * 100;
  const dark = mix(colour, "#000000", 0.28);
  const deep = mix(colour, "#000000", 0.5);
  const light = mix(colour, "#ffffff", 0.35);
  const glass = "#1c2b36";
  const shine = "#7fa3b5";

  const wheels = [w * 0.2, w * 0.74]
    .map((x) => `<rect x="${x - 13}" y="9" width="30" height="82" rx="7" fill="#101214"/>`)
    .join("");
  const lights =
    `<rect x="${w - 15}" y="22" width="7" height="15" rx="3.5" fill="#fff3b8"/>` +
    `<rect x="${w - 15}" y="63" width="7" height="15" rx="3.5" fill="#fff3b8"/>` +
    `<rect x="8" y="22" width="5" height="13" rx="2.5" fill="#a80f12"/>` +
    `<rect x="8" y="65" width="5" height="13" rx="2.5" fill="#a80f12"/>`;

  const car =
    `<rect x="7" y="14" width="${w - 14}" height="72" rx="21" fill="${dark}"/>` +
    `<rect x="7" y="14" width="${w - 14}" height="66" rx="20" fill="${colour}"/>` +
    `<path d="M${w - 52} 24 q30 4 34 14 v24 q-4 10 -34 14z" fill="${light}" opacity=".45"/>` +
    `<path d="M${w - 82} 22 q22 -2 26 4 q10 24 0 48 q-4 6 -26 4 q7 -28 0 -56z" fill="${glass}"/>` +
    `<path d="M${w - 74} 26 q12 -1 15 3 q4 8 5 14 l-15 -2z" fill="${shine}" opacity=".7"/>` +
    `<path d="M48 23 q-14 -1 -17 4 q-7 23 0 46 q3 5 17 4 q-6 -27 0 -54z" fill="${glass}"/>` +
    `<rect x="54" y="22" width="${w - 136}" height="54" rx="9" fill="${light}" opacity=".35"/>`;

  const truck =
    `<rect x="${w - 92}" y="16" width="84" height="70" rx="17" fill="${dark}"/>` +
    `<rect x="${w - 92}" y="16" width="84" height="64" rx="16" fill="${colour}"/>` +
    `<path d="M${w - 52} 22 q18 0 21 6 q8 21 0 43 q-3 6 -21 6 q6 -27 0 -55z" fill="${glass}"/>` +
    `<path d="M${w - 45} 27 q9 0 11 4 q3 6 4 12 l-12 -1z" fill="${shine}" opacity=".7"/>` +
    `<rect x="7" y="11" width="${w - 94}" height="78" rx="8" fill="${deep}"/>` +
    `<rect x="7" y="11" width="${w - 94}" height="72" rx="8" fill="${colour}"/>` +
    [0.25, 0.5, 0.75].map((t) =>
      `<rect x="${7 + (w - 94) * t - 2}" y="17" width="4" height="60" rx="2" fill="${dark}" opacity=".55"/>`).join("") +
    `<rect x="13" y="16" width="${w - 106}" height="7" rx="3.5" fill="${light}" opacity=".6"/>`;

  // Very dark cars get a light edge, or they would vanish on the asphalt.
  const brightness = parseInt(colour.slice(3, 5), 16);
  const paint = brightness < 60 && colour[1] < "4"
    ? `<g stroke="#a9b2bd" stroke-width="3.5">${len === 3 ? truck : car}</g>`
    : len === 3 ? truck : car;
  // Only shown while the car talks. They look the way the car drives.
  const x = len === 3 ? w - 38 : w - 60;
  const eyes = `<g class="eyes">${[33, 67].map((y) =>
    `<circle cx="${x}" cy="${y}" r="16" fill="#fff" stroke="#14181f" stroke-width="3"/>` +
    `<circle class="pupil" cx="${x + 5}" cy="${y}" r="7.5" fill="#14181f"/>`).join("")}</g>`;
  const body = wheels + paint + lights + eyes;
  return horizontal
    ? `<svg viewBox="0 0 ${w} 100" aria-hidden="true">${body}</svg>`
    : `<svg viewBox="0 0 100 ${w}" aria-hidden="true"><g transform="translate(0 ${w}) rotate(-90)">${body}</g></svg>`;
}
