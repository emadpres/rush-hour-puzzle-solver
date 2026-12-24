// Which way is up, from the motion sensor. That is the app's first idea of how
// a table lies. tracker.js improves it while the camera moves.

/** How far the screen is turned from the way the device is built: 0 to 270. */
function screenTurn() {
  const angle = screen.orientation?.angle ?? window.orientation ?? 0;
  return ((angle % 360) + 360) % 360;
}

/**
 * The way up as the camera sees it (x right, y down, z away from the camera),
 * from what the sensor says along the device's own axes.
 */
export function upFromSensor([x, y, z], turn) {
  const size = Math.hypot(x, y, z);
  // iPhones and iPads count the other way round. The screen faces up when the
  // camera looks at a table, so that settles the sign.
  const sign = z < 0 ? -1 : 1;
  const [a, b, c] = [x, y, z].map((v) => (v * sign) / size);
  // From the device's axes to the screen's.
  const t = (turn * Math.PI) / 180;
  let right = a * Math.cos(t) - b * Math.sin(t);
  let top = a * Math.sin(t) + b * Math.cos(t);
  // Browsers don't agree on which sideways is 90 and which is 270. People look
  // at a table from their own side, so the far edge of the screen is the higher
  // one.
  if (top < -0.1) [right, top] = [-right, -top];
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
    up() {
      if (recent.length === 0) return null;
      const v = average();
      return Math.hypot(...v) < 5 ? null : upFromSensor(v, screenTurn());
    },
    /** For the test results. */
    describe: () => `sensor ${state}${recent.length ? ` [${average().map((v) => v.toFixed(1)).join(" ")}]` : ""}, ` +
      `screen turned ${screenTurn()}`,
  };
}
