// Talks to puzzle-worker.js. If workers are not available, the work is done on
// the page instead: slower to react, but it still works.

async function workHere({ type, ...task }) {
  if (type === "solve") return (await import("./solver.js")).solve(task.cars, task.shape);
  const { makePuzzles } = await import("./generator.js");
  // In small pieces, so the page can react in between.
  const end = performance.now() + task.ms;
  while (performance.now() < end) {
    const puzzles = makePuzzles(task.owned, task.level, { ms: 40, shape: task.shape });
    if (puzzles.some((puzzle) => puzzle.level === task.level)) return puzzles;
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  return [];
}

export function createWorker() {
  let worker = null; // false when workers don't work here
  let lastJob = 0;
  const waiting = new Map();

  function start() {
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
      for (const { task, resolve, reject } of waiting.values()) {
        workHere(task).then(resolve, reject);
      }
      waiting.clear();
    });
  }

  function run(task) {
    start();
    if (!worker) return workHere(task);
    return new Promise((resolve, reject) => {
      const job = ++lastJob;
      waiting.set(job, { task, resolve, reject });
      worker.postMessage({ job, ...task });
    });
  }
  /** Gives up everything that is still being worked on. */
  run.cancel = () => {
    if (!worker) return;
    worker.terminate();
    worker = null; // the next job starts a new one
    for (const { reject } of waiting.values()) reject(new Error("not needed any more"));
    waiting.clear();
  };
  return run;
}

const solverWorker = createWorker();
export const findSolution = (cars, shape) => solverWorker({ type: "solve", cars, shape });
