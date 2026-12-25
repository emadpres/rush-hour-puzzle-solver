// What the cars say, and what each one sounds like. No browser features here.
//
// Every sentence has a key, so that people can record their own voice for it,
// in any language. See voices.js.

import { t } from "./i18n.js";

export const SENTENCES = {
  over1: t("Psst, over here!"),
  over2: t("It's my turn!"),
  over3: t("Me, me, me!"),
  left: t("Slide me left."),
  right: t("Slide me right."),
  up: t("Push me up."),
  down: t("Pull me down."),
  show: t("Like this. Wheee!"),
  better1: t("Ahh, much better."),
  better2: t("Thank you!"),
  other: t("Okay, new plan!"),
  wait: t("I'm still in the way…"),
  stuck: t("I'm stuck in here!"),
  free: t("Freedom! Bye bye!"),
};

/** When something is said, and the sentences that fit. */
const MOMENTS = {
  which: ["over1", "over2", "over3"], // first hint
  show: ["show"], // third hint
  better: ["better1", "better2"], // the right car was moved
  other: ["other"], // another car was moved
  wait: ["wait"], // nothing happens, and a hint is showing
  stuck: ["stuck"], // nothing happens, and no hint is showing: the red car
  free: ["free"], // the red car is out
};

// Nine squares minus a car of two: seven is as far as a car can go.
const SQUARES = [t("one square"), t("two squares"), t("three squares"), t("four squares"),
  t("five squares"), t("six squares"), t("seven squares")];

/** "Slide me two squares left." The second hint. */
function wayTo(direction, far) {
  const squares = SQUARES[far - 1];
  return {
    key: direction,
    text: {
      left: t("Slide me {squares} left.", { squares }), right: t("Slide me {squares} right.", { squares }),
      up: t("Push me {squares} up.", { squares }), down: t("Pull me {squares} down.", { squares }),
    }[direction],
  };
}

/**
 * Chooses sentences with some manners: never the same one twice in a row.
 * next(moment) gives { key, text }, or null when it is better to be quiet.
 * next("way", { direction, squares }) is the second hint, and may repeat.
 */
export function createTalker() {
  const turns = {};
  let last = null;
  return {
    next(moment, { direction, squares } = {}) {
      if (moment === "way") {
        last = direction;
        return wayTo(direction, squares);
      }
      const keys = MOMENTS[moment];
      turns[moment] = (turns[moment] ?? -1) + 1;
      const key = keys[turns[moment] % keys.length];
      if (key === last) return null;
      last = key;
      return { key, text: SENTENCES[key] };
    },
  };
}

/** For the magic window, where one car says both hints at once. */
export function bothHints(turn, direction, squares) {
  const key = MOMENTS.which[turn % 3];
  return [{ key, text: SENTENCES[key] }, wayTo(direction, squares)];
}
export const GOODBYE = [{ key: "free", text: SENTENCES.free }];
export const textOf = (parts) => parts.map((part) => part.text).join(" ");

/**
 * Small cars talk high and fast, trucks low and slow, and the red car is
 * always in a hurry. Every colour sounds a bit different.
 * `pitch` and `rate` suit speechSynthesis, `speed` a recording.
 */
export function characterOf({ id, len }) {
  if (id === "R") return { pitch: 1.6, rate: 1.25, speed: 1.3 };
  const own = ((id.charCodeAt(0) * 7) % 11) / 10; // 0 to 1
  return len === 3
    ? { pitch: 0.45 + 0.3 * own, rate: 0.82 + 0.08 * own, speed: 0.72 + 0.12 * own }
    : { pitch: 1.2 + 0.6 * own, rate: 1.02 + 0.13 * own, speed: 1.12 + 0.3 * own };
}
