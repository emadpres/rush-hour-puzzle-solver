// Runs the solver and the generator away from the screen's thread, so the app
// never freezes. The app starts two of these, one for each job.

import { solve } from "./solver.js";
import { makePuzzles } from "./generator.js";

const JOBS = {
  solve: ({ cars }) => solve(cars),
  make: ({ owned, level, ms }) => makePuzzles(owned, level, { ms }),
};

self.addEventListener("message", ({ data }) => {
  try {
    self.postMessage({ job: data.job, result: JOBS[data.type](data) });
  } catch (error) {
    self.postMessage({ job: data.job, error: error.message });
  }
});
