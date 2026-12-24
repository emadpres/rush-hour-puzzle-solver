// Runs the solver away from the screen's thread, so the app never freezes.

import { solve } from "./solver.js";

self.addEventListener("message", ({ data }) => {
  try {
    self.postMessage({ job: data.job, result: solve(data.cars) });
  } catch (error) {
    self.postMessage({ job: data.job, error: error.message });
  }
});
