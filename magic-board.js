// The magic window on a real board: shows the next move on the real cars, sees
// when it was made, and lets the red car drive off at the end.
//
// This decides what to show and say. magic-view.js has the camera and draws.

import { ESCAPING } from "./grid.js";
import { directionOf } from "./game.js";
import { readCars } from "./car-reader.js";
import { createWatcher } from "./watcher.js";
import { bothHints, createTalker, GOODBYE, characterOf } from "./lines.js";
import { t } from "./i18n.js";

const READ_EVERY = 330; // milliseconds between two looks at the cars
const LOOP = 2400; // of the ghost that shows the move
const PRAISE = 1500; // before the next car lights up
const PATIENCE = 20000; // then the car speaks up again
const PUZZLED = 7000; // then the app says that it can't see all the cars
const BYE = 5200;

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/**
 * `game` is forMagic from player.js. The result:
 *   wantsCars(now)       whether this picture should also be read
 *   see(answer, now)     what the vision worker said about a picture
 *   scene(now)           what to draw, see scene3d.js, and `line` to say
 *   texts(answer, now)   { say, note, moved } for under the picture
 */
export function createMagicBoard(game, { talk = true } = {}) {
  const { rows, cols, exit } = game.shape();
  const watcher = createWatcher(game.cars(), game.shape());
  const talker = createTalker();
  let readAt = -Infinity;
  let turn = 0; // counts the hints, for different sentences
  let shown = null; // { step, car, since } the move that is being shown
  let line = null; // { id, parts, from, to }
  let wonAt = null;
  let red = null; // where the red car was when it was over
  let nudged = 0;

  function speak(id, parts, now, seconds) {
    if (talk) line = { id, parts, from: now, to: now + seconds * 1000 };
  }

  function after(id, moment, now) {
    const said = talker.next(moment);
    if (said) speak(id, [said], now, 1.9);
    nudged = 0;
    shown = null;
    watcher.know(game.cars());
    if (game.won()) {
      wonAt = now;
      red = game.cars().find((car) => car.id === ESCAPING);
      speak(ESCAPING, GOODBYE, now, 2.6);
    }
  }

  /** Starts to show the next move as soon as there is one. */
  function next(now) {
    const step = game.step();
    if (wonAt !== null || game.won()) return;
    if (!step) {
      shown = null;
    } else if (shown?.step !== step) {
      const car = game.cars().find((c) => c.id === step.id);
      const since = line && line.to > now ? Math.min(line.to, now + PRAISE) : now;
      shown = { step, car, since, said: false };
    }
  }

  return {
    wantsCars(now) {
      if (now - readAt < READ_EVERY) return false;
      readAt = now;
      return true;
    },

    see(answer, now) {
      if (answer.cars && wonAt === null) {
        const change = watcher.see(readCars(answer.cars, { exit }), now);
        if (change?.type === "move") {
          const planned = game.step();
          const right = planned?.id === change.move.id && planned.delta === change.move.delta;
          game.move(change.move);
          after(change.move.id, right ? "better" : "other", now);
        } else if (change?.type === "other") {
          game.replace(change.cars);
          after(ESCAPING, "other", now);
        } else if (change?.type === "out") {
          const car = game.cars().find((c) => c.id === ESCAPING);
          game.move({ id: ESCAPING, delta: cols - car.len - car.col });
          after(ESCAPING, "free", now);
        }
      }
      next(now);
    },

    /** Somebody tapped "I moved it". */
    moved(now) {
      const step = game.step();
      if (!step || wonAt !== null) return;
      game.move(step);
      after(step.id, "better", now);
    },

    scene(now) {
      const cars = [];
      const frames = [];
      let lines = 0;
      if (wonAt !== null) {
        const t = (now - wonAt) / 1000;
        const way = t * t * 0.9 + t * 0.5;
        const alpha = 1 - ease((now - wonAt - BYE + 1400) / 1400);
        if (alpha > 0) cars.push({ ...red, eyes: true, col: cols - red.len + way, lift: 0.02, alpha });
      } else if (!watcher.agrees()) {
        lines = 0.3 + 0.2 * Math.sin(now / 200); // still looking at the cars
      } else if (shown && now >= shown.since) {
        const { step, car, since } = shown;
        if (!shown.said) {
          shown.said = true;
          turn++;
          speak(car.id, bothHints(turn - 1, directionOf(car, step.delta), Math.abs(step.delta)), now, 5);
        } else if (now - since > PATIENCE * (nudged + 1) && nudged < 2) {
          nudged++;
          const said = talker.next("wait");
          if (said) speak(car.id, [said], now, 2.5);
        }
        const t = ((now - since) % LOOP) / LOOP;
        const up = ease(t / 0.18);
        const way = ease((t - 0.2) / 0.4) * step.delta;
        const gone = ease((t - 0.82) / 0.18);
        frames.push({ car, alpha: (0.65 + 0.35 * Math.sin(now / 170)) * ease((now - since) / 300) });
        cars.push({
          ...car, eyes: true, glow: 0.35, alpha: 0.9 * up * (1 - gone),
          lift: 0.12 + 0.3 * up - 0.22 * ease((t - 0.6) / 0.15),
          ...(car.horizontal ? { col: car.col + way } : { row: car.row + way }),
        });
      }
      let bubble = null;
      if (line && now < line.to) {
        const who = cars.find((car) => car.id === line.id) ??
          game.cars().find((car) => car.id === line.id);
        // It stays with the real car, so that it can be read.
        const home = wonAt !== null ? who : { ...who, ...game.cars().find((car) => car.id === line.id), lift: 0.4 };
        bubble = {
          car: home, parts: line.parts,
          shown: ease((now - line.from) / 200) * (1 - ease((now - line.to + 250) / 250)),
        };
      }
      return { cars, frames, lines, rows, cols, line: bubble };
    },

    texts(answer, now) {
      if (wonAt !== null) return { say: t("The red car is out!"), note: t("Well done!"), moved: false };
      if (answer.missing) return { say: t("Where is the board? Look at it again."), note: "", moved: false };
      if (!answer.view) {
        return {
          say: t("Point the phone at your board."),
          note: t("All {n} squares should be in the picture.", { n: rows * cols }), moved: false,
        };
      }
      if (watcher.puzzled(now) > PUZZLED) {
        return {
          say: t("I can't see all the cars."),
          note: t("Does every car lie in its squares, as on the screen before? Hands away for a moment."), moved: true,
        };
      }
      if (!watcher.agrees()) return { say: t("Looking at the cars…"), note: t("Hold the phone above the board."), moved: false };
      const step = game.step();
      if (!step) {
        return game.thinking() ? { say: t("Thinking…"), note: "", moved: false }
          : { say: t("I can't find a way out from here."), note: t("Move a car back, and I'll look again."), moved: false };
      }
      const car = game.cars().find((c) => c.id === step.id);
      return {
        say: t("Move the {car} {way}.", { car: game.call(car), way: game.howTo(car, step.delta) }),
        note: t("I'll see it when you have moved it."), moved: true,
      };
    },

    characterOf: (id) => characterOf(game.cars().find((car) => car.id === id)),
  };
}
