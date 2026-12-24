// Prepares a release: writes the version, the file list and the checksums into
// version.json and sw.js, so they can never disagree.
//
//   npm run release            next small version, 0.3.0 -> 0.3.1
//   npm run release 0.4.0      a version you choose
//   npm run release -- --check only checks that nothing changed since the last one

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

// Not part of the app on the phone.
const LEAVE_OUT = new Set([
  "sw.js", "version.json", "package.json", "package-lock.json", "README.md",
  "tests", "tools", "print", "node_modules",
]);

function appFiles(folder = ROOT) {
  return readdirSync(folder).sort().flatMap((name) => {
    const path = join(folder, name);
    const short = relative(ROOT, path).split(sep).join("/");
    if (name.startsWith(".") || LEAVE_OUT.has(short)) return [];
    return statSync(path).isDirectory() ? appFiles(path) : [short];
  });
}

const sha256 = (data) => createHash("sha256").update(data).digest("hex");

export function currentFiles() {
  // The page itself is saved under "./", the address the Home Screen opens.
  return Object.fromEntries(appFiles().map((path) => {
    const data = readFileSync(join(ROOT, path));
    return [path === "index.html" ? "./" : path, { sha256: sha256(data), bytes: data.length }];
  }));
}

const MARKS = /\/\* release:start \*\/[\s\S]*?\/\* release:end \*\//;

export function publishedRelease() {
  const block = readFileSync(join(ROOT, "sw.js"), "utf8").match(MARKS)[0];
  return JSON.parse(block.slice(block.indexOf("{"), block.lastIndexOf("}") + 1));
}

function release(wanted) {
  const old = JSON.parse(readFileSync(join(ROOT, "version.json"), "utf8"));
  const [major, minor, small] = old.version.split(".").map(Number);
  const version = wanted ?? `${major}.${minor}.${small + 1}`;
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`"${version}" is not like 0.4.0`);

  const files = currentFiles();
  // The service worker's own code counts too, but not its release block.
  const worker = readFileSync(join(ROOT, "sw.js"), "utf8");
  const build = sha256(version + JSON.stringify(files) + worker.replace(MARKS, "")).slice(0, 12);

  const block = JSON.stringify({ version, build, files }, null, 2);
  writeFileSync(join(ROOT, "sw.js"), worker.replace(MARKS,
    () => `/* release:start */\nconst RELEASE = ${block};\n/* release:end */`));
  writeFileSync(join(ROOT, "version.json"), JSON.stringify({ version, build }, null, 2) + "\n");
  console.log(`Version ${version} is ready: ${Object.keys(files).length} files, build ${build}`);
}

export function changedSinceRelease() {
  const before = publishedRelease().files;
  const now = currentFiles();
  return [...new Set([...Object.keys(before), ...Object.keys(now)])]
    .filter((path) => before[path]?.sha256 !== now[path]?.sha256);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argument = process.argv[2];
  if (argument === "--check") {
    const changed = changedSinceRelease();
    if (changed.length > 0) {
      console.error(`Changed since the last release: ${changed.join(", ")}\nRun: npm run release`);
      process.exit(1);
    }
    console.log("Everything matches the last release.");
  } else {
    release(argument);
  }
}
