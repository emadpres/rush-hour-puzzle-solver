// Which way is up, from the motion sensor. That is the app's first idea of how
// a table lies. tracker.js improves it while the camera moves.

/** How far the browser says the screen is turned: 0 to 270. */
function screenTurn() {
  const angle = screen.orientation?.angle ?? window.orientation ?? 0;
  return ((angle % 360) + 360) % 360;
}

/**
 * How far the screen is really turned from the way the sensor counts. Browsers
 * can't be trusted with this: Safari on an iPad says 0 when it is held
 * sideways. But people look at a table from their own side, so the edge of the
 * screen that is highest is its top.
 */
function realTurn(a, b, said, wide) {
  const tops = { 0: b, 90: a, 180: -b, 270: -a };
  if (wide !== null) {
    // Two of the four are left.
    if (wide) return tops[90] >= tops[270] ? 90 : 270;
    return tops[0] >= tops[180] ? 0 : 180;
  }
  const highest = Number(Object.keys(tops).reduce((x, y) => (tops[y] > tops[x] ? y : x)));
  const other = highest % 180 === 0 ? a : b;
  // Looking almost straight down, no edge is clearly the highest.
  if (tops[highest] > 0.17 && tops[highest] > 1.4 * Math.abs(other)) return highest;
  return tops[said] < -0.1 ? (said + 180) % 360 : said;
}

/**
 * The way up as the camera sees it (x right, y down, z away from the camera),
 * from what the sensor says along the device's own axes. `wide` is whether the
 * camera picture is wider than tall.
 */
export function upFromSensor([x, y, z], said, wide = null) {
  const size = Math.hypot(x, y, z);
  // iPhones and iPads count the other way round. The screen faces up when the
  // camera looks at a table, so that settles the sign.
  const sign = z < 0 ? -1 : 1;
  const [a, b, c] = [x, y, z].map((v) => (v * sign) / size);
  // On Apple's devices the sensor always counts from the upright position, so
  // there the shape of the picture tells whether the device is held sideways.
  const t = (realTurn(a, b, said, sign < 0 ? wide : null) * Math.PI) / 180;
  const right = a * Math.cos(t) - b * Math.sin(t);
  const top = a * Math.sin(t) + b * Math.cos(t);
  return [right, -top, -c];
}

/** start() must be called from a tap: iPhones and iPads ask for permission. */
export function createGravity() {
  let recent = [];
  let state = "not asked";

  function hear({ accelerationIncludingGravity: a }) {
    if (a?.x === null || a?.x === undefined) return;
    recent = [...recent.slice(-7), [a.x, a.y, a.z]];
  }
  const average = () => [0, 1, 2].map((i) => recent.reduce((sum, r) => sum + r[i], 0) / recent.length);

  return {
    async start() {
      try {
        if (typeof DeviceMotionEvent.requestPermission === "function") {
          state = await DeviceMotionEvent.requestPermission();
          if (state !== "granted") return;
        }
        state = "on";
        window.addEventListener("devicemotion", hear);
      } catch (error) {
        state = `failed (${error?.name ?? "?"})`;
      }
    },
    stop() {
      window.removeEventListener("devicemotion", hear);
      recent = [];
    },
    /** null when the device doesn't say. */
    up(wide) {
      if (recent.length === 0) return null;
      const v = average();
      return Math.hypot(...v) < 5 ? null : upFromSensor(v, screenTurn(), wide);
    },
    /** For the test results. */
    describe: () => `sensor ${state}${recent.length ? ` [${average().map((v) => v.toFixed(1)).join(" ")}]` : ""}, ` +
      `screen turned ${screenTurn()}`,
  };
}
