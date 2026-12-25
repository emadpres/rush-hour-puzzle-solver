// Playing one puzzle: hints, own moves, t("Show everything") and the finish.
// Both main tabs use it, each with its own board.
//
// phase "play"  solving, with hints
//       "demo"  t("Show everything") is playing the whole solution
//       "won"   the red car is out

import { applyMove, isSolved, toShape, ESCAPING } from "./grid.js";
import { newGame, moreHelp, makeMove, undoMove, restart, directionOf, callCar, howFar } from "./game.js";
import { createTalker, characterOf } from "./lines.js";
import { findSolution } from "./worker-client.js";
import { button, more, capital } from "./sheet.js";
import { t, count } from "./i18n.js";

const DEMO_STEP = 1100; // milliseconds per move in t("Show everything")
const PATIENCE = 20000; // milliseconds until a car says something by itself

export function timeText(ms) {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return count(seconds, "second");
  return count(Math.round(seconds / 60), "minute");
}

/**
 * options: {
 *   board, sheet, settings, voices
 *   magic(game)            opens the magic window for the real board
 *   leave: { do, label }   quiet button while playing
 *   next:  { do, label }   main button after winning
 *   changed(state)         called whenever something should be saved
 *   won(record)            called the first time a puzzle is finished
 * }
 * The returned `commands` belong in the tab's list of commands.
 */
export function createPlayer({ board, sheet, settings, voices, magic, leave, next, changed, won }) {
  let phase = "play";
  let game = null;
  let demo = null;
  let timer = 0;
  let busy = false;
  let plain = false; // the real cars have no colours, see callCar()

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
    phase: phase === "demo" ? "play" : phase, game, spent: elapsed(), sawAll, replay, plain,
  };

  function begin(newPhase, newState) {
    clearTimeout(timer);
    hush();
    demo = null;
    since = null;
    phase = newPhase;
    game = newState.game;
    // A game that was saved by an older version has no shape.
    if (game) {
      game = { ...game, shape: toShape(game.shape) };
      board.setShape(game.shape);
    }
    spent = newState.spent ?? 0;
    sawAll = newState.sawAll ?? false;
    replay = newState.replay ?? false;
    plain = newState.plain ?? false;
  }

  // ------------------------------------------------------------ talking cars

  const talker = createTalker();
  let waiting = 0;
  let nudges = 0; // how often a car spoke by itself since the last move

  let elsewhere = false; // the magic window talks instead

  function say(moment, id, more) {
    if (elsewhere) return;
    const car = settings.get().talk.on && game?.cars.find((c) => c.id === id);
    const line = car && talker.next(moment, more);
    if (!line) return;
    board.say(id, line.text);
    voices.say([line], characterOf(car));
  }

  function hush() {
    clearTimeout(waiting);
    board.hush();
    voices.stop();
  }

  // After a while without a move a car speaks up, twice at most. Without a hint
  // it is the red one, because another would give the answer away.
  function waitForChild(fresh = false) {
    if (fresh) nudges = 0;
    clearTimeout(waiting);
    if (!visible || elsewhere || phase !== "play" || nudges >= 2) return;
    waiting = setTimeout(() => {
      if (busy || !game?.plan?.length) return;
      nudges++;
      if (game.hint > 0) say("wait", game.plan[0].id);
      else say("stuck", ESCAPING);
      waitForChild();
    }, PATIENCE);
  }

  /** What the cars say about the hint that is showing now. */
  function sayHint() {
    const step = game.plan?.[0];
    if (!step || game.hint === 0) return;
    const car = game.cars.find((c) => c.id === step.id);
    if (game.hint === 1) say("which", car.id);
    else if (game.hint === 2) {
      say("way", car.id, { direction: directionOf(car, step.delta), squares: Math.abs(step.delta) });
    } else say("show", car.id);
  }

  /** Makes a move, and lets the car that moved say something. */
  function move(step) {
    const next = game.plan?.[0];
    const right = next && next.id === step.id && next.delta === step.delta;
    play(makeMove(game, step));
    hush();
    if (phase === "won") say("free", ESCAPING);
    else say(right ? "better" : "other", step.id);
    waitForChild(true);
  }

  // Continues with a new game state, asking the solver again if the child
  // made a move of their own.
  async function play(to) {
    game = to;
    if (phase !== "won" && isSolved(game.cars, game.shape)) {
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
      result = await findSolution(asked, game.shape);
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
      sayHint();
      waitForChild();
    },
    showAgain() {
      board.setCars(game.cars, { animate: false });
      setTimeout(() => phase === "play" && game && render(), 250);
    },
    moved() {
      move(game.plan[0]);
    },
    undoMove() {
      hush();
      play(undoMove(game));
      waitForChild(true);
    },
    again() {
      begin("play", { game: restart(game), replay: true, plain });
      clock();
      render();
      waitForChild(true);
    },
    showAll() {
      hush();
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
    magic: () => magic(forMagic),
    myTurn() {
      clearTimeout(timer);
      demo = null;
      phase = "play";
      hush();
      render({ animate: false });
      waitForChild(true);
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
    demo.cars = applyMove(demo.cars, game.plan[demo.step], game.shape);
    demo.step++;
    if (demo.step === game.plan.length) demo.playing = false;
    else timer = setTimeout(demoStep, DEMO_STEP);
    render();
    if (demo.step === game.plan.length) say("free", ESCAPING);
  }

  // ------------------------------------------------------------- the screen

  const nameOf = (car) => callCar(car, game.cars, plain && phase !== "demo", game.shape);

  function render(options) {
    ({ play: renderPlay, demo: renderDemo, won: renderWon })[phase](options);
    changed(state());
  }

  function renderPlay({ animate = true } = {}) {
    const step = game.plan?.[0];
    const car = step && game.cars.find((c) => c.id === step.id);
    const shown = car && game.hint === 3;

    board.setMode(shown || busy ? "watch" : "play");
    board.setCars(shown ? applyMove(game.cars, step, game.shape) : game.cars, { animate });
    board.setMarks({
      glow: car && game.hint >= 1 ? car.id : null,
      target: car && game.hint === 2 ? { car, delta: step.delta } : null,
    });

    if (!car) {
      sheet.show(busy ? t("Thinking…") : t("I couldn't find a way out from here. Try Undo."), "", [
        button("undoMove", t("Undo"), { off: busy || game.past.length === 0 }),
        button(leave.do, leave.label, { off: busy }),
      ]);
      return;
    }

    const texts = [
      t("{moves} to go. Can you find the next one?", { moves: count(game.plan.length, "move") }),
      t("Look at the {car}.", { car: nameOf(car) }),
      t("Move the {car} {way}.", { car: nameOf(car), way: howFar(car, step.delta) }),
      t("Like this: {car}, {way}.", { car: nameOf(car), way: howFar(car, step.delta) }),
    ];
    const notes = [
      t("Found it yourself? Slide the car here too."),
      t("Which way could it go?"),
      t("Move it on your real board."),
      t("Move it on your real board."),
    ];
    const buttons = game.hint < 2
      ? [
          button("undoMove", t("Undo"), { off: game.past.length === 0 }),
          button("hint", game.hint === 0 ? t("Hint") : t("More help"), { main: true }),
        ]
      : [
          game.hint === 2 ? button("hint", t("Show me")) : button("showAgain", t("Show again")),
          button("moved", t("I moved it"), { main: true }),
        ];
    const quiet = [button(leave.do, leave.label), button("magic", t("Magic window"))];
    if (settings.get().showEverything) quiet.push(button("showAll", t("Show everything")));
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
      ended ? t("And the red car is out!")
        : car ? capital(t("{car}, {way}.", { car: nameOf(car), way: howFar(car, move.delta) }))
          : t("Watch the whole solution."),
      t("Move {n} of {total}", { n: demo.step, total }),
      [
        ended ? button("demoAgain", t("Play again"))
          : button("demoPause", demo.playing ? t("Pause") : t("Continue")),
        button("myTurn", t("My turn"), { main: true }),
      ]);
  }

  function renderWon() {
    board.setMode("watch");
    board.setCars(game.cars);
    board.setMarks();
    board.driveOut(ESCAPING);
    const made = game.past.length;
    const fewest = game.solution.length;
    sheet.show(t("The red car is out!"),
      [
        t("{moves}, {hints}, {time}.", {
          moves: count(made, "move"), time: timeText(spent),
          hints: game.hintsUsed ? count(game.hintsUsed, "hint") : t("no hints"),
        }),
        ...(made > fewest ? [t("It can be done in {n}.", { n: fewest })] : []),
      ].join(" "),
      [button("again", t("Play again")), button(next.do, next.label, { main: true })]);
  }

  /** What the magic window needs to know and do, see magic-board.js. */
  const forMagic = {
    cars: () => game.cars,
    shape: () => game.shape,
    /** The next move, or null while thinking or when there is no way out. */
    step: () => game.plan?.[0] ?? null,
    thinking: () => busy,
    won: () => phase === "won",
    call: (car) => nameOf(car),
    howTo: howFar,
    move(step) {
      // It showed the move, so that was a hint.
      const next = game.plan?.[0];
      const shown = next?.id === step.id && game.hint === 0;
      play(makeMove(shown ? { ...game, hintsUsed: game.hintsUsed + 1 } : game, step));
    },
    /** The real board looks different from what we thought. */
    replace(cars) {
      play({
        ...game, cars, plan: null, hint: 0,
        past: [...game.past, { cars: game.cars, plan: game.plan }],
      });
    },
    enter() {
      hush();
      elsewhere = true;
    },
    leave() {
      elsewhere = false;
      if (!game) return;
      render({ animate: false });
      waitForChild(true);
    },
  };

  return {
    commands,
    forMagic,
    onMove: move,
    /** `plain` is for real cars without colours, see callCar(). */
    start(cars, solution, { plain: without = false, shape } = {}) {
      begin("play", { game: newGame(cars, solution, shape), plain: without });
      clock();
      render();
      waitForChild(true);
    },
    resume(saved) {
      begin(saved.phase === "won" ? "won" : "play", saved);
      clock();
      waitForChild(true);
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
      if (on) waitForChild(true);
      else hush();
      if (!on && demo?.playing) commands.demoPause();
      else if (!on && game) changed(state());
    },
  };
}
