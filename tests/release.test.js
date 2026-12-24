import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { changedSinceRelease, publishedRelease } from "../tools/release.mjs";

// A phone refuses files whose checksum is wrong, so publishing without a
// release would leave it on the old version.
test("the release matches the files (if not: npm run release)", () => {
  assert.deepEqual(changedSinceRelease(), []);
});

test("version.json and sw.js name the same release", () => {
  const { version, build } = publishedRelease();
  const latest = JSON.parse(readFileSync(new URL("../version.json", import.meta.url), "utf8"));
  assert.deepEqual(latest, { version, build });
});
