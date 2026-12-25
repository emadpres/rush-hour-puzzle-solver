// Asks vision-worker.js to look at pictures. OpenCV is large, so the worker
// starts only when the camera is used, and then stays.

let worker = null;
let lastJob = 0;
const waiting = new Map();

function run(message, transfer = []) {
  if (!worker) {
    worker = new Worker(new URL("./vision-worker.js", import.meta.url));
    worker.addEventListener("message", ({ data }) => {
      const job = waiting.get(data.job);
      waiting.delete(data.job);
      if (data.error) job?.reject(new Error(data.error));
      else job?.resolve(data.result);
    });
    worker.addEventListener("error", () => {
      for (const job of waiting.values()) job.reject(new Error("vision worker stopped"));
      waiting.clear();
      worker = null; // The next call starts a new one.
    });
  }
  return new Promise((resolve, reject) => {
    const job = ++lastJob;
    waiting.set(job, { resolve, reject });
    worker.postMessage({ job, ...message }, transfer);
  });
}

// The picture's memory is handed over, not copied, so `picture` is empty
// afterwards. Pass a copy to keep it.
export const startVision = () => run({ type: "start" });
export const look = (picture, markers, papers, shape, expect) =>
  run({ type: "look", picture, markers, papers, shape, expect }, [picture.data.buffer]);
export const flatten = (picture, markers, options) =>
  run({ type: "flatten", picture, markers, options }, [picture.data.buffer]);
export const follow = (picture, options) =>
  run({ type: "follow", picture, options }, [picture.data.buffer]);
export const forget = () => run({ type: "forget" });
export const report = () => run({ type: "report" });
