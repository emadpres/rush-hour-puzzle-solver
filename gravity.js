// Which way is up, from the phone's motion sensor. That is how the app knows
// how a table lies without seeing a board on it.

/**
 * start() must be called from a tap: iPhones ask for permission there.
 * up() gives the way up as the camera sees it (x right, y down, z away from
 * the camera), or null when the phone doesn't say.
 */
export function createGravity() {
  let recent = [];

  function hear({ accelerationIncludingGravity: a }) {
    if (a?.x === null || a?.x === undefined) return;
    recent = [...recent.slice(-7), [a.x, a.y, a.z]];
  }

  return {
    async start() {
      try {
        if (typeof DeviceMotionEvent.requestPermission === "function") {
          if ((await DeviceMotionEvent.requestPermission()) !== "granted") return;
        }
        window.addEventListener("devicemotion", hear);
      } catch {
        // No sensor. up() stays null.
      }
    },
    stop() {
      window.removeEventListener("devicemotion", hear);
      recent = [];
    },
    up() {
      if (recent.length === 0) return null;
      let v = [0, 1, 2].map((i) => recent.reduce((sum, r) => sum + r[i], 0) / recent.length);
      const size = Math.hypot(...v);
      if (size < 5) return null;
      // iPhones count the other way round. The screen faces up when the camera
      // looks at a table, so that settles the sign.
      v = v.map((n) => (n / size) * (v[2] < 0 ? -1 : 1));
      return [v[0], -v[1], -v[2]];
    },
  };
}
