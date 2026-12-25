// The magic window: the camera picture with 3D cars in it.
//
//   on a real board  hints for the game that is being played, see magic-board.js
//
// And two things to try without a board:
//
//   t("Speed check")  plays a short film instead of the camera, to measure how
//                  fast this phone follows a board
//   t("On my table")  puts a 3D puzzle on any table with something on it

import { openCamera, CameraProblem } from "./camera.js";
import { startVision, follow, forget, report } from "./vision-client.js";
import { createMagicBoard } from "./magic-board.js";
import { createScene, project, BOARD_HEIGHT } from "./scene3d.js";
import { createGravity } from "./gravity.js";
import { PRINTED_MARKERS, toPapers } from "./geometry.js";
import { parseGrid, applyMove, toShape, STANDARD } from "./grid.js";
import { solve } from "./solver.js";
import { directionOf } from "./game.js";
import { bothHints, GOODBYE, textOf, characterOf } from "./lines.js";
import { load, save } from "./store.js";
import { t } from "./i18n.js";

const TITLES = { film: t("Speed check"), table: t("On my table") };
const PUZZLE = parseGrid(["AA...B", "C..D.B", "CRRD.B", "C..D..", "E...FF", "E.GGG."]).cars;
const FILM_SHAPE = 1.25; // height divided by width
// The table fills the screen, whichever way it is held.
const tableShape = () => (window.innerWidth > window.innerHeight ? 0.75 : 1.55);
const WIDTHS = [432, 324]; // of the picture that is followed, in pixels
const GOOD = 20; // pictures a second
const TRUST = 3500; // milliseconds after which the motion sensor alone will do

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const middleOf = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

// ------------------------------------------------------------- what is shown

/** The film: the real cars move, ghosts show how. Times are in the film. */
function filmScene(time) {
  const ghosts = [
    { from: 0.5, to: 3.5, move: { id: "A", delta: 1 }, parts: bothHints(0, "right", 1) },
    { from: 4.3, to: 7.3, move: { id: "C", delta: -1 }, parts: bothHints(1, "up", 1) },
  ];
  const now = ghosts.find(({ from, to }) => time > from && time < to);
  if (!now) return { cars: [], line: null };
  const car = PUZZLE.find((c) => c.id === now.move.id);
  const shown = ease((time - now.from) / 0.35) * (1 - ease((time - now.to + 0.35) / 0.35));
  const loop = Math.max(0, time - now.from - 0.4) % 1.4 / 1.4;
  const way = ease(loop / 0.6) * now.move.delta;
  const ghost = {
    ...car, eyes: true, lift: 0.15 + 0.35 * shown + 0.04 * Math.sin(time * 6),
    alpha: 0.88 * shown * (1 - ease((loop - 0.85) / 0.15) * 0.8), glow: 0.4,
    ...(car.horizontal ? { col: car.col + way } : { row: car.row + way }),
  };
  return { cars: [ghost], line: { car: ghost, parts: now.parts, shown } };
}

/** A whole puzzle that pops up on the table and solves itself, over and over. */
function tableScene() {
  const moves = solve(PUZZLE).moves;
  const layouts = moves.reduce((list, move) => [...list, applyMove(list.at(-1), move)], [PUZZLE]);
  const [POP, DROP, TALK, SLIDE, REST] = [0.7, 1.4, 1.5, 0.7, 0.35];
  const TURN = TALK + SLIDE + REST;
  const start = POP + DROP + 0.4;
  const end = start + moves.length * TURN;
  const total = end + 3.4;

  return (seconds) => {
    const time = seconds % total;
    if (seconds < POP + DROP || time < start) {
      // The board only pops up the first time.
      const board = seconds < total ? ease(time / POP) : 1;
      const cars = time < POP ? [] : PUZZLE.map((car, i) => {
        const t = Math.min(1, Math.max(0, (time - POP - i * 0.1) / 0.5));
        const bounce = t < 1 ? (1 - t) * (1 - t) * 4 : 0;
        return { ...car, lift: bounce, alpha: Math.min(1, t * 3) };
      }).filter((car) => car.alpha > 0);
      return { board: board === 0 ? null : board, cars, line: null };
    }

    const turn = Math.min(moves.length - 1, Math.floor((time - start) / TURN));
    const move = moves[turn];
    const inTurn = time - start - turn * TURN;
    const last = turn === moves.length - 1;
    const way = ease((inTurn - TALK) / SLIDE) * move.delta;
    const gone = time > end - REST ? time - (end - REST) : 0;
    const out = last ? gone * gone * 1.6 + gone * 1.2 : 0;
    const talking = ease(inTurn / 0.25) * (1 - ease((inTurn - TALK) / 0.3));

    const cars = layouts[turn].flatMap((car) => {
      if (car.id !== move.id) return [car];
      const at = (car.horizontal ? car.col : car.row) + way + out;
      const hop = inTurn < TALK ? Math.abs(Math.sin(inTurn * 7)) * 0.12 * talking : 0;
      // Off the edge of the board, down onto the table.
      const drop = car.horizontal && at > 4.75
        ? BOARD_HEIGHT * (1 - ease((at - 4.75) / 0.85)) : undefined;
      const alpha = 1 - ease((gone - 2.2) / 0.8);
      return alpha <= 0 ? [] : [{
        ...car, eyes: true, lift: hop, glow: 0.35 * talking, alpha, drop,
        ...(car.horizontal ? { col: at } : { row: at }),
      }];
    });
    const talker = cars.find((car) => car.id === move.id);
    const bye = last && gone > 0;
    return {
      board: 1, cars,
      line: talker && (bye || talking > 0) ? {
        car: talker,
        parts: bye ? GOODBYE : bothHints(turn, directionOf(talker, move.delta), Math.abs(move.delta)),
        shown: bye ? ease(gone / 0.2) * (1 - ease((gone - 1.8) / 0.4)) : talking,
      } : null,
    };
  };
}

// ------------------------------------------------------------------ the view

export function createMagicView(voices, settings) {
  const dialog = document.createElement("dialog");
  dialog.className = "match magic";
  dialog.setAttribute("aria-label", t("Magic window"));
  dialog.innerHTML = `
    <div class="view">
      <div class="camera" style="--shape:${FILM_SHAPE}">
        <video playsinline muted></video>
        <canvas></canvas>
        <p class="bubble" hidden></p>
      </div>
    </div>
    <div class="sheet">
      <p class="say" role="status"></p>
      <p class="note"></p>
      <div class="actions"></div>
    </div>`;
  document.body.append(dialog);
  const video = dialog.querySelector("video");
  const canvas = dialog.querySelector("canvas");
  const bubble = dialog.querySelector(".bubble");
  const say = dialog.querySelector(".say");
  const note = dialog.querySelector(".note");
  const actions = dialog.querySelector(".actions");
  const gravity = createGravity();

  let scene = null;
  let session = 0; // changes on every start and stop
  let source = null; // { grab, close }
  let filmUrl = null;
  let results = load("magicResults", {});
  let speaking = null; // which car says what
  let place = null; // set by the tap that puts the puzzle on the table

  function show(text, small, buttons) {
    say.textContent = text;
    note.textContent = small;
    const html = buttons.map(([action, label, main]) =>
      `<button type="button" data-do="${action}" class="${main ? "main" : ""}">${label}</button>`).join("");
    if (actions.dataset.html !== html) {
      actions.innerHTML = html;
      actions.dataset.html = html;
    }
  }

  function menu() {
    const lines = Object.entries(results).map(([name, { perSecond }]) =>
      t("{title}: {n} pictures a second.", { title: TITLES[name], n: perSecond }));
    dialog.classList.remove("on");
    show(t("What would you like to try?"),
      lines.length ? lines.join(" ") : t("Both work without a real board."),
      [["film", t("Speed check")], ["table", t("On my table"), true],
        ...(lines.length ? [["copy", t("Copy results")]] : []), ["close", t("Close")]]);
  }

  // ------------------------------------------------- following and drawing

  /**
   * Runs until the session changes. Two pictures may be on their way at once:
   * one being followed in the worker, one being prepared here.
   *
   * how: { width, shape(), markers(), scene(), onPicture(answer, stats, placed), place() }
   * place() gives more options for tracker.js, see step() there.
   */
  function run(mine, how) {
    const box = dialog.querySelector(".camera");
    const stats = { times: [], pictures: 0, began: 0, lost: 0, grab: [], points: [], width: how.width };
    let onTheWay = 0;
    let latest = null;

    const next = () => {
      if (mine !== session) return;
      if (onTheWay < 2 && video.videoWidth) {
        const started = performance.now();
        const shape = how.shape();
        if (box.style.getPropertyValue("--shape") !== String(shape)) box.style.setProperty("--shape", shape);
        // As many pixels either way: `width` is that of an upright picture.
        const picture = source.grab(shape, Math.round(stats.width * (shape < 1 ? 1 / shape : 1)));
        if (picture) {
          const kept = scene.keep(video, shape);
          stats.grab.push(performance.now() - started);
          onTheWay++;
          const place = how.place?.() ?? {};
          follow(picture, { markers: how.markers(), ...place }).then((answer) => {
            onTheWay--;
            if (mine !== session) return;
            const now = performance.now();
            stats.began ||= now;
            stats.pictures++;
            stats.times.push(answer.ms);
            stats.points.push(answer.points);
            if (answer.view) stats.placing = false;
            if (latest?.view && !answer.view && !stats.placing) stats.lost++;
            latest = { ...answer, kept };
            how.onPicture(answer, stats, Boolean(place.up));
            stats.perSecond = stats.pictures > 1
              ? ((stats.pictures - 1) * 1000) / (now - stats.began) : 0;
          }, () => { onTheWay--; });
        }
      }
      wait();
    };
    // Only new camera pictures are worth looking at.
    const wait = () => (video.requestVideoFrameCallback
      ? video.requestVideoFrameCallback(next) : requestAnimationFrame(next));

    const paint = () => {
      if (mine !== session) return;
      if (latest) {
        const things = latest.view ? how.scene() : { cars: [], line: null };
        scene.draw(latest.kept, latest.view, things);
        talk(latest.view, things.line, things.board ? BOARD_HEIGHT : 0);
      }
      requestAnimationFrame(paint);
    };
    next();
    paint();
    return stats;
  }

  function talk(view, line, floor) {
    bubble.hidden = !line || line.shown <= 0.02;
    if (bubble.hidden) {
      speaking = null;
      return;
    }
    const { car } = line;
    const text = textOf(line.parts);
    if (bubble.textContent !== text) bubble.textContent = text;
    if (speaking !== `${car.id} ${text}`) {
      speaking = `${car.id} ${text}`;
      voices.say(line.parts, characterOf(car));
    }
    const x = car.col + (car.horizontal ? car.len - 0.5 : 0.5);
    const y = car.row + (car.horizontal ? 0.5 : 0.4);
    const [u, v] = project(view, [x, y, floor + (car.lift ?? 0) + 0.95]);
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const half = bubble.offsetWidth / 2;
    const left = Math.max(half + 8, Math.min(w - half - 8, u * w));
    const top = Math.max(bubble.offsetHeight + 16, Math.min(h - 8, v * h));
    bubble.style.transform = `translate(${left}px, ${top}px) translate(-50%, calc(-100% - 10px))`;
    bubble.style.setProperty("--tip", `${Math.max(-half + 18, Math.min(half - 18, u * w - left))}px`);
    bubble.style.opacity = line.shown;
  }

  function keepResult(name, stats, seconds, extra = "") {
    const perSecond = Math.round(stats.perSecond * 10) / 10;
    const title = name === "film" ? "Speed check" : "On my table"; // the long one is for the developer
    results = {
      ...results,
      [name]: {
        long: `${title}: ${perSecond} pictures/s, ${middleOf(stats.times).toFixed(0)} ms to follow, ` +
          `${middleOf(stats.grab).toFixed(0)} ms to grab, width ${stats.width}, ` +
          `${middleOf(stats.points)} points, lost ${stats.lost} times in ${Math.round(seconds)} s` +
          `${extra ? `, ${extra}` : ""}`,
        perSecond,
      },
    };
    save("magicResults", results);
    return perSecond;
  }

  async function prepare(mine, way = "back") {
    show(t("Getting ready…"), "", [[way, t("Back")]]);
    dialog.classList.add("on");
    try {
      scene ??= createScene(canvas);
    } catch {
      if (mine === session) fail(t("This phone can't draw in 3D here."), way);
      return false;
    }
    try {
      await startVision();
      await forget();
    } catch {
      if (mine === session) {
        fail(t("The camera part of the app isn't on this phone yet. Go online, then tap Reload everything in Settings."), way);
      }
      return false;
    }
    return mine === session;
  }

  function fail(text, way = "back") {
    stop();
    dialog.classList.remove("on");
    show(text, "", [[way, t("Back"), true]]);
  }

  function stop() {
    session++;
    source?.close();
    source = null;
    place = null;
    gravity.stop();
    video.pause();
    bubble.hidden = true;
    speaking = null;
    voices.stop();
    awake?.release().catch(() => {});
    awake = null;
  }

  // ------------------------------------------------------------ speed check

  async function film(width = WIDTHS[0]) {
    stop();
    const mine = ++session;
    if (!(await prepare(mine))) return;
    try {
      filmUrl ??= URL.createObjectURL(await (await fetch("film/board.mp4")).blob());
      video.srcObject = null;
      video.src = filmUrl;
      video.loop = false;
      await video.play();
    } catch {
      if (mine === session) fail(t("The film can't be played on this phone."));
      return;
    }
    if (mine !== session) return;

    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    source = {
      grab(shape, width) {
        context.canvas.width = width;
        context.canvas.height = Math.round(width * shape);
        context.drawImage(video, 0, 0, width, context.canvas.height);
        const { data } = context.getImageData(0, 0, width, context.canvas.height);
        return { data, width, height: context.canvas.height, longSide: (width * 16) / 9 };
      },
      close() {
        video.pause();
      },
    };

    const stats = run(mine, {
      shape: () => FILM_SHAPE,
      width,
      markers: () => PRINTED_MARKERS,
      scene: () => filmScene(video.currentTime),
      onPicture(answer, s) {
        show(t("Watch the orange car. Does it stay on the board?"),
          t("{n} pictures a second", { n: Math.round(s.perSecond ?? 0) }), [["back", t("Stop")]]);
      },
    });

    video.onended = () => {
      if (mine !== session) return;
      const perSecond = keepResult("film", stats, video.duration);
      save("magicWidth", width);
      const smaller = WIDTHS[WIDTHS.indexOf(width) + 1];
      if (perSecond < GOOD && smaller) return film(smaller); // once more, with less work
      stop();
      show(perSecond >= GOOD ? t("Your phone is fast enough!") : t("This phone is a bit slow for it."),
        t("{n} pictures a second. We need {good}, and the film has 30.", { n: perSecond, good: GOOD }),
        [["film", t("Again")], ["back", t("Done"), true]]);
    };
  }

  // --------------------------------------------------------------- my table

  async function table() {
    stop();
    const mine = ++session;
    // Must happen right in the tap, or iPhones refuse.
    const asked = gravity.start();
    if (!(await prepare(mine))) return;
    await asked;
    let camera;
    try {
      video.onended = null;
      video.removeAttribute("src");
      camera = await openCamera(video);
    } catch (error) {
      if (mine === session) fail(error instanceof CameraProblem ? error.message : t("The camera didn't start. Please try again."));
      return;
    }
    if (mine !== session) return camera.close();
    source = camera;

    let goneAt = null; // when the table went out of sight
    let refound = 0;
    let foundAt = null; // when it first held on to this table
    let act = null; // the puzzle, once the app knows how the table lies
    let actFrom = 0;
    let sensed = false; // whether the motion sensor gave the first idea
    let failed = false;
    let good = null; // measured from the moment it first holds on
    let about = ""; // for the test results
    const began = performance.now();

    const stats = run(mine, {
      shape: tableShape,
      width: load("magicWidth", WIDTHS[0]),
      markers: () => PRINTED_MARKERS,
      place() {
        if (!place) return {};
        place = null;
        goneAt = null;
        foundAt = null;
        act = null;
        const up = gravity.up(video.videoWidth > video.videoHeight);
        sensed = up !== null;
        return { up: up ?? [0, -0.5, -0.87], sensed };
      },
      scene() {
        const now = performance.now();
        if (act) return act((now - actFrom) / 1000);
        return { cars: [], line: null, lines: 0.65 + 0.3 * Math.sin(now / 180) };
      },
      onPicture(answer, s, tried) {
        const now = performance.now();
        if (tried) failed = !answer.view;
        if (answer.missing) {
          // The app looks for the table by itself. The puzzle waits.
          if (goneAt === null) goneAt = now;
        } else if (!answer.view) {
          foundAt = null;
          act = null;
        } else {
          if (goneAt !== null) {
            actFrom += now - goneAt;
            goneAt = null;
            refound++;
          }
          if (foundAt === null) {
            foundAt = now;
            if (!good) {
              good = { pictures: s.pictures, at: now };
              Object.assign(s, { lost: 0, times: [], points: [] });
            }
          }
          if (!act && (answer.settled || (sensed && now - foundAt > TRUST))) {
            act = tableScene();
            actFrom = now;
          }
          about = `found again ${refound} times, sure to ${answer.spread.toFixed(1)} degrees, pictures say ${answer.corrected.toFixed(0)} degrees off, used ${answer.used.toFixed(0)}, ` +
            `lens ${answer.lens.toFixed(2)}, camera ${video.videoWidth}x${video.videoHeight}, ${gravity.describe()}`;
        }

        const speed = good && now - good.at > 1500
          ? `${t("{n} pictures a second.", { n: Math.round(((s.pictures - good.pictures) * 1000) / (now - good.at)) })} ` : "";
        if (answer.missing) {
          show(t("Where is the table? Look at it again."),
            t("The puzzle comes back by itself."), [["finish", t("Finish")], ["place", t("Put it here"), true]]);
        } else if (act) {
          show(t("Walk around it, go closer, look from the side!"),
            `${speed}${answer.kind === "markers" ? t("Holding on to the board.")
              : t("Holding on to {n} points.", { n: answer.points })}`,
            [["finish", t("Finish")], ...(answer.kind === "table" ? [["again", t("Place again"), true]] : [])]);
        } else if (answer.view) {
          show(t("Now move slowly to one side, and back."),
            t("That shows the app how the table lies. The grid should lie flat on it."), [["finish", t("Finish")]]);
        } else if (failed) {
          show(t("I can't hold on to this table."),
            t("Put a magazine, a newspaper or a few small things there, look down at them, and tap again."),
            [["finish", t("Finish")], ["place", t("Put the puzzle here"), true]]);
        } else {
          show(good ? t("I lost the table. Look at it again, and tap.") : t("Lay a magazine or a few flat things on a table. Look down at them and tap."),
            t("The app holds on to their patterns."), [["finish", t("Finish")], ["place", t("Put the puzzle here"), true]]);
        }
      },
    });

    actionsLater.finish = async () => {
      const sides = await report().catch(() => null);
      if (mine !== session) return;
      if (sides) about += `, sides ${JSON.stringify(sides)}`;
      if (good && stats.pictures > good.pictures + 10) {
        stats.perSecond = ((stats.pictures - good.pictures) * 1000) / (performance.now() - good.at);
        keepResult("table", stats, (performance.now() - began) / 1000, about);
      }
      stop();
      menu();
    };
    actionsLater.again = async () => {
      stats.placing = true; // not lost, but put away
      await forget();
      goneAt = null;
      foundAt = null;
      act = null;
      place = true;
    };
  }
  const actionsLater = {};

  // ----------------------------------------------------------- a real board

  let awake = null;
  async function stayAwake() {
    try {
      awake = await navigator.wakeLock?.request("screen");
    } catch {
      // The screen may go dark, that's all.
    }
  }

  async function board(game) {
    stop();
    const mine = ++session;
    if (!(await prepare(mine, "close"))) return;
    let camera;
    try {
      video.onended = null;
      video.removeAttribute("src");
      camera = await openCamera(video);
    } catch (error) {
      if (mine === session) {
        fail(error instanceof CameraProblem ? error.message : t("The camera didn't start. Please try again."), "close");
      }
      return;
    }
    if (mine !== session) return camera.close();
    source = camera;
    stayAwake();

    const { markers, markerShape, papers } = settings.get().board;
    const shape = game.shape();
    // Printed markers only help on the board they belong to.
    const theirs = markers ? toShape(markerShape) : STANDARD;
    const known = theirs.rows === shape.rows && theirs.cols === shape.cols ? markers ?? PRINTED_MARKERS : {};
    const magic = createMagicBoard(game, { talk: settings.get().talk.on });
    run(mine, {
      shape: tableShape,
      width: load("magicWidth", WIDTHS[0]),
      markers: () => known,
      place: () => ({ board: true, papers: toPapers(papers), shape, read: magic.wantsCars(performance.now()) }),
      scene: () => magic.scene(performance.now()),
      onPicture(answer) {
        const now = performance.now();
        magic.see(answer, now);
        const { say: text, note: small, moved } = magic.texts(answer, now);
        show(text, small, [
          ["close", game.won() ? t("Finish") : t("Back"), game.won()],
          ...(moved ? [["moved", t("I moved it"), true]] : []),
        ]);
      },
    });
    actionsLater.moved = () => magic.moved(performance.now());
  }

  // ---------------------------------------------------------------- buttons

  async function copy() {
    const text = [
      ...Object.values(results).map((r) => r.long),
      `Screen ${screen.width}x${screen.height} @${window.devicePixelRatio}, ${navigator.hardwareConcurrency ?? "?"} cores`,
      navigator.userAgent,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      show(t("Copied. Paste it in the chat with Claude."), "", [["back", t("Back"), true]]);
    } catch {
      show(t("Take a screenshot of this:"), text, [["back", t("Back"), true]]);
    }
  }

  const commands = {
    film: () => film(), table, copy,
    place: () => { place = true; },
    again: () => actionsLater.again(),
    finish: () => actionsLater.finish(),
    moved: () => actionsLater.moved(),
    back() {
      stop();
      menu();
    },
    close() {
      stop();
      dialog.close();
    },
  };
  let playing = null; // the game on the real board
  dialog.addEventListener("close", () => {
    stop();
    const game = playing;
    playing = null;
    game?.leave();
  });
  actions.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button) commands[button.dataset.do]();
  });
  dialog.addEventListener("cancel", stop);
  document.addEventListener("visibilitychange", () => {
    if (!dialog.open) return;
    if (playing) {
      if (document.hidden) stop();
      else board(playing);
    } else if (document.hidden && source) {
      stop();
      menu();
    }
  });

  return {
    /** `game` is forMagic from player.js, or null for the things to try. */
    open(game = null) {
      dialog.showModal();
      playing = game;
      if (game) {
        game.enter();
        board(game);
      } else {
        menu();
      }
    },
  };
}
