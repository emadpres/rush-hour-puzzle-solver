// Runs OpenCV away from the screen's thread. A classic worker: see vision.js.
//
// in:  { job, type: "start" }
//      { job, type: "look", picture, markers, papers, shape, expect }
//      { job, type: "flatten", picture, markers, options }
//      { job, type: "follow", picture, options }   see tracker.js; with
//        options.read the answer has `cars`, for car-reader.js
//      { job, type: "forget" }
//      { job, type: "report" }
// out: { job, result } or { job, error }

/* global importScripts, createVision, createTracker */
let vision = null;
let tracker = null;
let sign = 0; // whether the board has dark lines or light ones

async function start() {
  if (vision) return true;
  importScripts("lib/opencv.js", "paper.js", "vision.js", "tracker.js");
  let cv = self.cv;
  if (cv instanceof Promise) cv = await cv;
  else if (!cv.Mat) await new Promise((resolve) => { cv.onRuntimeInitialized = resolve; });
  vision = createVision(cv);
  tracker = createTracker(cv, vision.findMarkers, vision.paper);
  return true;
}

const JOBS = {
  start,
  look: ({ picture, markers, papers, shape, expect }) => vision.look(picture, markers, papers, shape, expect),
  flatten: ({ picture, markers, options }) => vision.flatten(picture, markers, options),
  follow({ picture, options }) {
    const started = performance.now();
    const answer = tracker.step(picture, options);
    // Now and then also look which cars stand where, in the same picture.
    const v = answer.view;
    const cars = options.read && v && (answer.kind === "board" || answer.kind === "markers")
      ? vision.read(picture, {
        surface: [v[0], v[1], v[3], v[4], v[5], v[7], v[8], v[9], v[11]], rows: answer.rows, cols: answer.cols,
      }, sign) : null;
    if (cars) sign = cars.sign;
    return { ...answer, cars, ms: performance.now() - started };
  },
  forget() {
    sign = 0;
    tracker.forget();
  },
  report: () => tracker.report(),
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
