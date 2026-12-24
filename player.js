// Playing one puzzle: hints, own moves, "Show everything" and the finish.
// Both main tabs use it, each with its own board.
//
// phase "play"  solving, with hints
//       "demo"  "Show everything" is playing the whole solution
//       "won"   the red car is out

import { applyMove, isSolved, ESCAPING } from "./grid.js";
import { newGame, moreHelp, makeMove, undoMove, restart, directionOf } from "./game.js";
import { nameOf } from "./palette.js";
import { findSolution } from "./worker-client.js";
import { button, more, plural, capital } from "./sheet.js";

const DEMO_STEP = 1100; // milliseconds per move in "Show everything"

export function timeText(ms) {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return plural(seconds, "second");
  return plural(Math.round(seconds / 60), "minute");
}

/**
 * options: {
 *   board, sheet, settings
 *   leave: { do, label }   quiet button while playing
 *   next:  { do, label }   main button after winning
 *   changed(state)         called whenever something should be saved
 *   won(record)            called the first time a puzzle is finished
 * }
 * The returned `commands` belong in the tab's list of commands.
 */
export function createPlayer({ board, sheet, settings, leave, next, changed, won }) {
  let phase = "play";
  let game = null;
  let demo = null;
  let timer = 0;
  let busy = false;

  // Time spent on this puzzle, counted only while it is on the screen.
  let visible = false;
  let spent = 0;
  let since = null;
  let sawAll = false;
  let replay = false; // played before, so not worth recording again

  const running = () => visible && game && phase !== "won";
  const elapsed = () => spent + (since === null ? 0 : Date.now() - since);
  function clock() {
    if (running() && since === null) since = Date.now();
    if (!running() && since !== null) {
      spent += Date.now() - since;
      since = null;
    }
  }

  const state = () => game && {
    phase: phase === "demo" ? "play" : phase, game, spent: elapsed(), sawAll, replay,
  };

  function begin(newPhase, newState) {
    clearTimeout(timer);
    demo = null;
    since = null;
    phase = newPhase;
    game = newState.game;
    spent = newState.spent ?? 0;
    sawAll = newState.sawAll ?? false;
    replay = newState.replay ?? false;
  }

  // Continues with a new game state, asking the solver again if the child
  // made a move of their own.
  async function play(to) {
    game = to;
    if (phase !== "won" && isSolved(game.cars)) {
      phase = "won";
      clock();
      if (!replay) {
        won?.({
          moves: game.past.length, fewest: game.solution.length,
          hints: game.hintsUsed, sawAll, seconds: Math.round(spent / 1000),
        });
      }
    }
    render();
    if (game.plan !== null) return;

    const asked = game.cars;
    busy = true;
    render();
    let result = null;
    try {
      result = await findSolution(asked);
    } catch {
      // Shown below as "couldn't find a way out".
    }
    busy = false;
    if (game?.cars === asked && result?.status === "solved") {
      game = { ...game, plan: result.moves };
    }
    if (game) render();
  }

  const commands = {
    hint() {
      game = moreHelp(game);
      render();
    },
    showAgain() {
      board.setCars(game.cars, { animate: false });
      setTimeout(() => phase === "play" && game && render(), 250);
    },
    moved() {
      play(makeMove(game, game.plan[0]));
    },
    undoMove() {
      play(undoMove(game));
    },
    again() {
      begin("play", { game: restart(game), replay: true });
      clock();
      render();
    },
    showAll() {
      phase = "demo";
      sawAll = true;
      startDemo();
    },
    demoPause() {
      demo.playing = !demo.playing;
      if (demo.playing) timer = setTimeout(demoStep, 300);
      else clearTimeout(timer);
      render();
    },
    demoAgain: startDemo,
    myTurn() {
      clearTimeout(timer);
      demo = null;
      phase = "play";
      render({ animate: false });
    },
  };

  function startDemo() {
    clearTimeout(timer);
    demo = { cars: game.cars, step: 0, playing: true };
    render({ animate: false });
    timer = setTimeout(demoStep, 700);
  }

  function demoStep() {
    if (!demo?.playing || demo.step >= game.plan.length) return;
    demo.cars = applyMove(demo.cars, game.plan[demo.step]);
    demo.step++;
    if (demo.step === game.plan.length) demo.playing = false;
    else timer = setTimeout(demoStep, DEMO_STEP);
    render();
  }

  // ------------------------------------------------------------- the screen

  const howTo = (car, delta) =>
    `${plural(Math.abs(delta), "square")} ${directionOf(car, delta)}`;

  function render(options) {
    ({ play: renderPlay, demo: renderDemo, won: renderWon })[phase](options);
    changed(state());
  }

  function renderPlay({ animate = true } = {}) {
    const step = game.plan?.[0];
    const car = step && game.cars.find((c) => c.id === step.id);
    const shown = car && game.hint === 3;

    board.setMode(shown || busy ? "watch" : "play");
    board.setCars(shown ? applyMove(game.cars, step) : game.cars, { animate });
    board.setMarks({
      glow: car && game.hint >= 1 ? car.id : null,
      target: car && game.hint === 2 ? { car, delta: step.delta } : null,
    });

    if (!car) {
      sheet.show(busy ? "Thinking…" : "I couldn't find a way out from here. Try Undo.", "", [
        button("undoMove", "Undo", { off: busy || game.past.length === 0 }),
        button(leave.do, leave.label, { off: busy }),
      ]);
      return;
    }

    const texts = [
      `${plural(game.plan.length, "move")} to go. Can you find the next one?`,
      `Look at the ${nameOf(car)}.`,
      `Move the ${nameOf(car)} ${howTo(car, step.delta)}.`,
      `Like this: ${nameOf(car)}, ${howTo(car, step.delta)}.`,
    ];
    const notes = [
      "Found it yourself? Slide the car here too.",
      "Which way could it go?",
      "Move it on your real board.",
      "Move it on your real board.",
    ];
    const buttons = game.hint < 2
      ? [
          button("undoMove", "Undo", { off: game.past.length === 0 }),
          button("hint", game.hint === 0 ? "Hint" : "More help", { main: true }),
        ]
      : [
          game.hint === 2 ? button("hint", "Show me") : button("showAgain", "Show again"),
          button("moved", "I moved it", { main: true }),
        ];
    const quiet = [button(leave.do, leave.label)];
    if (settings.get().showEverything) quiet.push(button("showAll", "Show everything"));
    sheet.show(texts[game.hint], notes[game.hint], [...buttons, more(...quiet)]);
  }

  function renderDemo({ animate = true } = {}) {
    board.setMode("watch");
    board.setCars(demo.cars, { animate });
    const total = game.plan.length;
    const move = game.plan[demo.step - 1];
    const car = move && demo.cars.find((c) => c.id === move.id);
    board.setMarks({ glow: car?.id ?? null });
    const ended = demo.step === total;
    if (ended) board.driveOut(ESCAPING);
    sheet.show(
      ended ? "And the red car is out!"
        : car ? `${capital(nameOf(car))}, ${howTo(car, move.delta)}.`
          : "Watch the whole solution.",
      `Move ${demo.step} of ${total}`,
      [
        ended ? button("demoAgain", "Play again")
          : button("demoPause", demo.playing ? "Pause" : "Continue"),
        button("myTurn", "My turn", { main: true }),
      ]);
  }

  function renderWon() {
    board.setMode("watch");
    board.setCars(game.cars);
    board.setMarks();
    board.driveOut(ESCAPING);
    const made = game.past.length;
    const fewest = game.solution.length;
    sheet.show("The red car is out!",
      `${plural(made, "move")}, ${game.hintsUsed ? plural(game.hintsUsed, "hint") : "no hints"}, ` +
        `${timeText(spent)}.${made > fewest ? ` It can be done in ${fewest}.` : ""}`,
      [button("again", "Play again"), button(next.do, next.label, { main: true })]);
  }

  return {
    commands,
    onMove: (move) => play(makeMove(game, move)),
    start(cars, solution) {
      begin("play", { game: newGame(cars, solution) });
      clock();
      render();
    },
    resume(saved) {
      begin(saved.phase === "won" ? "won" : "play", saved);
      clock();
      if (game.plan === null) play(game);
      else render({ animate: false });
    },
    stop() {
      begin("play", { game: null });
    },
    cars: () => game.cars,
    refresh: () => render(),
    /** Tell the player whether it is on the screen. */
    setVisible(on) {
      visible = on;
      clock();
      if (!on && demo?.playing) commands.demoPause();
      else if (!on && game) changed(state());
    },
  };
}
