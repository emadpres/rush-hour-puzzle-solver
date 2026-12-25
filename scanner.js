// The live camera view: looks at the board several times a second, says how to
// hold the phone, and takes the photo by itself when the view is good.

import { openCamera, CameraProblem } from "./camera.js";
import { startVision, look, flatten } from "./vision-client.js";
import { createGuide, ADVICE } from "./guide.js";
import { save } from "./store.js";
import { t } from "./i18n.js";

export const SHAPE = 1.25; // height of the camera view divided by its width
const PHOTO = 1080; // width of the final photo, in pixels
const STUCK = 5000; // milliseconds without seeing any board
const PAUSE = 90; // milliseconds between two looks, so the phone stays cool

/**
 * options: {
 *   markers()          where the markers are, see geometry.js
 *   papers()           what is known about hand-made corners, or null; leave
 *                      it out to accept printed markers only
 *   shape()            { rows, cols, exit } of the board with those markers
 *   expect()           the same for the drawn board that is most likely
 *   guide()            { limit, strict } for createGuide
 *   height()           height of the car roofs, in squares
 *   onAdvice({ text, canTake, working, stuck })
 *   onPhoto(result)    { picture, flat }: the photo, and the board seen from
 *                      above. `flat` is null when the photo was taken by hand
 *                      and the board wasn't found. With `strict`,
 *                      { picture, view }
 *   onProblem(text)    the camera can't be used
 * }
 */
export function createScanner(root, options) {
  root.innerHTML = `
    <div class="camera" style="--shape:${SHAPE}">
      <video playsinline muted autoplay></video>
      <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><path></path></svg>
      <div class="good"><i></i></div>
    </div>`;
  const video = root.querySelector("video");
  const outline = root.querySelector("path");
  const box = root.querySelector(".camera");
  const bar = root.querySelector(".good i");

  let camera = null;
  let session = 0; // changes on every start and stop, so late answers are ignored
  let takeNow = false;

  async function start() {
    stop();
    const mine = ++session;
    options.onAdvice({ text: t("Getting the camera ready…"), canTake: false, working: true });
    let opened;
    try {
      opened = await openCamera(video);
    } catch (error) {
      if (mine === session) {
        options.onProblem(error instanceof CameraProblem ? error.message
          : t("The camera didn't start. Please try again."));
      }
      return;
    }
    if (mine !== session) return opened.close();
    camera = opened;
    try {
      await startVision();
    } catch {
      if (mine === session) {
        stop();
        options.onProblem(t("The camera part of the app isn't on this phone yet. Go online, then tap Reload everything in Settings."));
      }
      return;
    }
    if (mine === session) watch(mine);
  }

  function stop() {
    session++;
    camera?.close();
    camera = null;
    takeNow = false;
    outline.removeAttribute("d");
    box.classList.remove("fine", "flash");
    bar.style.transform = "scaleX(0)";
  }

  async function watch(mine) {
    const { strict, limit } = options.guide();
    const guide = createGuide({ strict, limit });
    let width = 540;
    let average = null;
    let looks = 0;
    const began = performance.now();
    let lastSeen = began;

    while (mine === session) {
      const started = performance.now();
      const picture = camera.grab(SHAPE, width);
      if (picture) {
        let view;
        try {
          view = await look(picture, options.markers(), options.papers?.(), options.shape(), options.expect?.());
        } catch {
          view = { found: {}, grid: null, angle: null, crisp: 0 };
        }
        if (mine !== session) return;
        const now = performance.now();
        looks++;
        average = average === null ? now - started : average * 0.8 + (now - started) * 0.2;
        // A slower phone gets smaller pictures rather than fewer looks.
        if (looks > 5 && average > 140 && width > 400) width = 400;

        const { code, good, capture } = guide.update({ ...view, shape: SHAPE }, now);
        // Without markers, the corners can still be shown by hand.
        const enough = options.papers ? looks > 1 : Object.keys(view.found).length >= (strict ? 4 : 3);
        draw(view, code === "ready", good);
        if (code !== "search") lastSeen = now;
        options.onAdvice({
          text: ADVICE[code], canTake: enough, working: false, stuck: now - lastSeen > STUCK,
        });

        if (capture || (takeNow && enough)) {
          const byHand = takeNow;
          takeNow = false;
          if (await take(mine, strict, byHand)) {
            save("scanSpeed", {
              perSecond: Math.round((looks / (now - began)) * 10000) / 10,
              ms: Math.round(average),
            });
            return;
          }
        }
      }
      await new Promise((resolve) => setTimeout(resolve, PAUSE));
    }
  }

  // The outline of the grid, and a bar that fills while the view stays good.
  function draw(view, fine, good) {
    if (view.grid) outline.setAttribute("d", `M${view.grid.map((p) => p.join(" ")).join("L")}Z`);
    else outline.removeAttribute("d");
    box.classList.toggle("fine", fine);
    bar.style.transform = `scaleX(${good})`;
  }

  // Returns false when the photo turned out worse than the live picture.
  async function take(mine, strict, byHand) {
    const picture = camera.grab(SHAPE, PHOTO);
    if (!picture) return false;
    box.classList.add("flash");
    try {
      let result;
      if (strict) {
        const copy = { ...picture, data: picture.data.slice() };
        const view = await look(copy, options.markers(), undefined, options.shape());
        if (Object.keys(view.found).length === 4) result = { picture, view };
      } else {
        const copy = { ...picture, data: picture.data.slice() };
        const flat = await flatten(copy, options.markers(), {
          height: options.height(), papers: options.papers?.(), shape: options.shape(), expect: options.expect?.(),
        });
        if (flat || (byHand && options.papers)) result = { picture, flat };
      }
      if (mine !== session) return true;
      if (result) {
        stop();
        options.onPhoto(result);
        return true;
      }
    } catch {
      // Try again with the next good view.
    }
    box.classList.remove("flash");
    return false;
  }

  return {
    start, stop,
    take: () => { takeNow = true; },
    isOn: () => camera !== null,
  };
}

/** Puts { data, width, height } on a canvas. */
export function toCanvas({ data, width, height }) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").putImageData(new ImageData(data, width, height), 0, 0);
  return canvas;
}
