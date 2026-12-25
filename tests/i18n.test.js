// The app in Persian. fa.js is only as good as its list is complete, so this
// reads every sentence out of the code and looks for its translation.

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { FA } from "../fa.js";
import { LEVELS } from "../generator.js";
import { PALETTE } from "../palette.js";

const ROOT = new URL("../", import.meta.url);
const read = (name) => readFileSync(new URL(name, ROOT), "utf8");
const NOT_SENTENCES = new Set(["fa.js", "i18n.js", "sw.js"]);

function sentences() {
  const found = new Set([...PALETTE, ...LEVELS].map(({ name }) => name));
  for (const file of readdirSync(ROOT)) {
    if (!/\.(js|html)$/.test(file) || NOT_SENTENCES.has(file)) continue;
    const code = read(file);
    for (const [, words] of code.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) found.add(JSON.parse(`"${words}"`));
    for (const [, word] of code.matchAll(/\bcount\([^;]*?,\s*"([a-z ]+)"\)/g)) found.add(word);
    for (const [, words] of code.matchAll(/data-t(?:-label)?="([^"$]*)"/g)) found.add(words);
    for (const [, title] of code.matchAll(/<title>(.*?)<\/title>/g)) found.add(title);
  }
  return [...found];
}
const gaps = (sentence) => (sentence.match(/\{\w+\}/g) ?? []).sort().join(" ");

test("every sentence of the app has a Persian one, and none is left over", () => {
  const all = sentences();
  assert.ok(all.length > 300, `only ${all.length} sentences found`);
  assert.deepEqual(all.filter((sentence) => !FA[sentence]), []);
  assert.deepEqual(Object.keys(FA).filter((sentence) => !all.includes(sentence)), []);
});

test("the Persian sentences fill in the same words and numbers", () => {
  for (const [sentence, own] of Object.entries(FA)) assert.equal(gaps(own), gaps(sentence), sentence);
});

test("no Arabic letters or western digits slipped into the Persian", () => {
  // ي and ك look right on a computer but are other letters than ی and ک.
  for (const [sentence, own] of Object.entries(FA)) {
    assert.ok(!/[يكة٠-٩]/.test(own), sentence);
    assert.ok(!/\d/.test(own), `western digit: ${sentence}`);
  }
});

test("every sentence in the code goes through t()", () => {
  // Words between tags that are written straight into a template.
  for (const file of readdirSync(ROOT)) {
    if (!/\.js$/.test(file) || NOT_SENTENCES.has(file)) continue;
    const bare = [...read(file).matchAll(/<(?:p|h2|h3|button|span|li|th|td)\b[^>`$]*>([A-Z][a-z]+[^<$`]*)</g)].map((m) => m[1]);
    assert.deepEqual(bare, [], file);
  }
});

test("choosing Persian changes words, digits and plurals", async () => {
  const saved = new Map([["car-puzzle:language", '"fa"']]);
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value),
  } });
  const { t, count, digits, language } = await import("../i18n.js?persian");
  assert.equal(language, "fa");
  assert.equal(digits(12.5), "۱۲٫۵");
  assert.equal(count(3, "move"), "۳ حرکت");
  assert.equal(t("Move {n} of {total}", { n: 3, total: 12 }), "حرکت ۳ از ۱۲");
  assert.equal(t("Version {version}", { version: "0.12.0" }), "نسخه‌ی 0.12.0", "versions stay as they are");
});

test("there is a paper to print in every language", () => {
  for (const name of ["test-board", "corner-markers"]) {
    for (const ending of ["", "-fa"]) assert.ok(existsSync(new URL(`print/${name}${ending}.pdf`, ROOT)), name + ending);
  }
});
