// Runs OpenCV away from the screen's thread. A classic worker: see vision.js.
//
// in:  { job, type: "start" }
//      { job, type: "look", picture, markers }
//      { job, type: "flatten", picture, markers, options }
// out: { job, result } or { job, error }

/* global importScripts, createVision */
let vision = null;

async function start() {
  if (vision) return true;
  importScripts("lib/opencv.js", "vision.js");
  let cv = self.cv;
  if (cv instanceof Promise) cv = await cv;
  else if (!cv.Mat) await new Promise((resolve) => { cv.onRuntimeInitialized = resolve; });
  vision = createVision(cv);
  return true;
}

const JOBS = {
  start,
  look: ({ picture, markers }) => vision.look(picture, markers),
  flatten: ({ picture, markers, options }) => vision.flatten(picture, markers, options),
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
