// Asks the worker for a solution. If workers are not available, it solves on
// the page instead: slower to react, but it still works.

let worker = null;
let lastJob = 0;
const waiting = new Map();

function startWorker() {
  if (worker !== null) return;
  try {
    worker = new Worker(new URL("./puzzle-worker.js", import.meta.url), { type: "module" });
  } catch {
    worker = false;
    return;
  }
  worker.addEventListener("message", ({ data }) => {
    const job = waiting.get(data.job);
    waiting.delete(data.job);
    if (data.error) job?.reject(new Error(data.error));
    else job?.resolve(data.result);
  });
  worker.addEventListener("error", () => {
    worker = false;
    for (const job of waiting.values()) solveHere(job.cars).then(job.resolve, job.reject);
    waiting.clear();
  });
}

async function solveHere(cars) {
  const { solve } = await import("./solver.js");
  return solve(cars);
}

export function findSolution(cars) {
  startWorker();
  if (!worker) return solveHere(cars);
  return new Promise((resolve, reject) => {
    const job = ++lastJob;
    waiting.set(job, { cars, resolve, reject });
    worker.postMessage({ job, cars });
  });
}
