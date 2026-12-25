// The language of the app: English or Persian.
//
// The English sentences stay in the code, where they are used, and are the
// keys: t("Hold still."). fa.js has a Persian sentence for each of them, and
// tests/i18n.test.js makes sure that none is missing.
//
// Sentences are chosen once, when the app starts. Another language starts the
// app again, which carries on where it was.

import { FA } from "./fa.js";
import { load, save } from "./store.js";

export const LANGUAGES = [{ id: "en", name: "English" }, { id: "fa", name: "فارسی" }];

const chosen = load("language", null);
export const language = LANGUAGES.some(({ id }) => id === chosen) ? chosen
  : /^fa\b/i.test(globalThis.navigator?.language ?? "") ? "fa" : "en";

export function chooseLanguage(id) {
  if (id === language) return;
  save("language", id);
  save("comeBackTo", "settings"); // see app.js
  location.reload();
}

/** 12.5 is ۱۲٫۵ in Persian. */
export const digits = (value) => (language !== "fa" ? String(value)
  : String(value).replace(/(\d)\.(?=\d)/g, "$1٫").replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]));

/**
 * A sentence in the chosen language. {name} is replaced by values.name, which
 * is a number, or text that is in the right language already.
 */
export function t(sentence, values = {}) {
  const own = language === "fa" ? digits(FA[sentence] ?? sentence) : sentence;
  return own.replace(/\{(\w+)\}/g, (_, name) =>
    (typeof values[name] === "number" ? digits(values[name]) : values[name] ?? ""));
}

/** count(3, "move") is "3 moves". Persian has no plural after a number. */
export const count = (n, word) =>
  (language === "fa" ? `${digits(n)} ${FA[word] ?? word}` : `${n} ${word}${n === 1 ? "" : "s"}`);

/** Fills the parts of a page that are written in HTML. */
export function translatePage() {
  document.documentElement.lang = language;
  document.documentElement.dir = language === "fa" ? "rtl" : "ltr";
  for (const element of document.querySelectorAll("[data-t]")) {
    element.textContent = t(element.dataset.t);
  }
  for (const element of document.querySelectorAll("[data-t-label]")) {
    element.setAttribute("aria-label", t(element.dataset.tLabel));
  }
  document.title = t(document.title);
  document.documentElement.classList.remove("wait");
}
