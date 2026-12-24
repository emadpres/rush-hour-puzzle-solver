// Runs OpenCV away from the screen's thread. A classic worker: see vision.js.
//
// in:  { job, type: "start" }
//      { job, type: "look", picture, markers, papers }
//      { job, type: "flatten", picture, markers, options }
//      { job, type: "follow", picture, options }   see tracker.js
//      { job, type: "forget" }
// out: { job, result } or { job, error }

/* global importScripts, createVision, createTracker */
let vision = null;
let tracker = null;

async function start() {
  if (vision) return true;
  importScripts("lib/opencv.js", "paper.js", "vision.js", "tracker.js");
  let cv = self.cv;
  if (cv instanceof Promise) cv = await cv;
  else if (!cv.Mat) await new Promise((resolve) => { cv.onRuntimeInitialized = resolve; });
  vision = createVision(cv);
  tracker = createTracker(cv, vision.findMarkers);
  return true;
}

const JOBS = {
  start,
  look: ({ picture, markers, papers }) => vision.look(picture, markers, papers),
  flatten: ({ picture, markers, options }) => vision.flatten(picture, markers, options),
  follow({ picture, options }) {
    const started = performance.now();
    return { ...tracker.step(picture, options), ms: performance.now() - started };
  },
  forget: () => tracker.forget(),
};

self.addEventListener("message", async ({ data }) => {
  try {
    const result = await JOBS[data.type](data);
    self.postMessage({ job: data.job, result }, result?.data ? [result.data.buffer] : []);
  } catch (error) {
    // OpenCV sometimes throws plain numbers.
    self.postMessage({ job: data.job, error: String(error?.message ?? error) });
  }
});
