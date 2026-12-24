// Service worker: keeps a complete copy of the app on the phone.
//
// Rules it follows:
// - One cache holds one complete version. Files of two versions never mix.
// - A new version is used only after every file has arrived and its SHA-256
//   checksum matches. Until then the old version keeps working.
// - Files that did not change are copied from the old cache, so a normal
//   update is small.
//
// The block below is written by tools/release.mjs. Don't edit it by hand.
/* release:start */
const RELEASE = {
  "version": "0.3.0",
  "build": "e43f76de5b2c",
  "files": {
    "app.js": "23af90fe65b47db9e10f6bbd2bc13157d16f7cb8706f6ab33c27b46e730344d9",
    "board-view.js": "4c02ffe583decd4b7b2c606f015b58b6ba09a4a10a64aff051fdc6bbc1d57320",
    "car-art.js": "50dfaff9fb3594e021ebac22fe10f4fd3a27503e292bf651e82e0770543fa1ba",
    "fonts/LICENSE.txt": "948fc2278ccbc7e24c598095e3723d97b53666c02446b683e9cc6745e3760f6a",
    "fonts/overpass-latin-600-normal.woff2": "34c3c4df94ee02c25b14576a5f782e556209c899ce42642de23c73b8a89e4312",
    "fonts/overpass-latin-800-normal.woff2": "8f91d294b389289424767b271974353e18070eeabfa1a0d314d46db3aa4e9ee5",
    "game.js": "5b34b1560596237373e78c0164b61f9b6afcd6a965c6906c92aa7f83ebeb4ae3",
    "grid.js": "b14992a402735eade8048d107c1e9215109025ac6bb49a3b4653e304d6d3e4d4",
    "icons/apple-touch-icon.png": "248a3dc79c798e6c77bcf348a4405b34fffb15c03fc1d77f652973f208505cde",
    "icons/icon-192.png": "32012e2ae5821577a28962ef294fe983892643e972da18f3650fccb82a158ed6",
    "icons/icon-512.png": "07963990eafd6df39fe307bbc8dc1501a8f34b2887f1eb85c88a520d04537ae3",
    "icons/icon-maskable-512.png": "1ea95ee9a1db48544300a0b6a7f9b6e14d3c375123f37e7501690c0fd5cfe5b3",
    "./": "ba639098755f5b327c9df442e5f74c5f5d94322b8298e4c471ff6b693cd0aa76",
    "manifest.webmanifest": "3e0c330d18bf227c93a55430db57550ce077d57c9d5865b0e424cde4a2847202",
    "offline.js": "7c9678b4e8ca10894b621c9a4ce422bde619ccb0590a8891621e06f336cbcfd8",
    "palette.js": "2cdc8fddb84248470f570c38713858716b697ef3f7540d02331dfc1c3099a739",
    "puzzle-tab.js": "131351783ab850a68053775e8a75d7a5b920a7eb4e041bcd07158121d47ed955",
    "puzzle-worker.js": "4b2f681860d8bb2315d77809324acd7356f899f72a07bee861b839e134f2cc06",
    "settings-tab.js": "c44eff958441836a8a23751058fab2f97fcaab44e455da7dabbcc3a28da8ed66",
    "solve-tab.js": "4db7834a7ba558eb97910ce9330e68077993dacde406f0253c04c0529ed3a926",
    "solver-client.js": "8a0174fc8acbc3ef42653b949c0b2bf610441e84ba56d63b49b3fad87a02c681",
    "solver.js": "d3d806616a7a74b01dcc0369feec573f53735197e00e19d221384e7ccde454fc",
    "store.js": "927d7d1ddcce99f55cbf9e0057ae89b183fd2b8f7346ca2df36abd64228ee5e9",
    "style.css": "8b596c74198fe3fc32247207525889fd2ab71a7e127ce5e270e3a0860664f9fe"
  }
};
/* release:end */

const PREFIX = "car-puzzle-";
const CACHE = PREFIX + RELEASE.build;
const PATHS = Object.keys(RELEASE.files);
const urlOf = (path) => new URL(path, self.registration.scope).href;

// ------------------------------------------------------------- downloading

async function checksum(response) {
  const digest = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function tell(message) {
  const pages = await self.clients.matchAll({ includeUncontrolled: true, type: "window" });
  for (const page of pages) page.postMessage(message);
}

async function fromOtherCaches(path) {
  for (const name of await caches.keys()) {
    if (!name.startsWith(PREFIX) || name === CACHE) continue;
    const saved = await (await caches.open(name)).match(urlOf(path));
    if (saved && (await checksum(saved.clone())) === RELEASE.files[path]) return saved;
  }
  return null;
}

async function fromInternet(path) {
  const response = await fetch(urlOf(path), { cache: "reload" });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  if ((await checksum(response.clone())) !== RELEASE.files[path]) {
    throw new Error(`${path} is not the file of version ${RELEASE.version}`);
  }
  return response;
}

/** Fills a cache with every file, or throws. */
async function fill(name, { everythingNew }) {
  const cache = await caches.open(name);
  const waiting = [...PATHS];
  let done = 0;
  await tell({ type: "progress", build: RELEASE.build, done, total: PATHS.length });

  async function next() {
    while (waiting.length > 0) {
      const path = waiting.shift();
      const saved = everythingNew ? null : await fromOtherCaches(path);
      await cache.put(urlOf(path), saved ?? (await fromInternet(path)));
      done++;
      await tell({ type: "progress", build: RELEASE.build, done, total: PATHS.length });
    }
  }
  await Promise.all([next(), next(), next(), next()]);
}

/** Downloads this version again without touching the working copy until done. */
async function refresh() {
  const fresh = `${CACHE}-fresh`;
  await caches.delete(fresh);
  try {
    await fill(fresh, { everythingNew: true });
    const from = await caches.open(fresh);
    const to = await caches.open(CACHE);
    for (const path of PATHS) await to.put(urlOf(path), await from.match(urlOf(path)));
  } finally {
    await caches.delete(fresh);
  }
}

async function missingFiles() {
  const cache = await caches.open(CACHE);
  const found = await Promise.all(PATHS.map((path) => cache.match(urlOf(path))));
  return PATHS.filter((_, i) => !found[i]);
}

// ------------------------------------------------------------------ events

// If fill() throws, the browser throws this version away and keeps the old one.
self.addEventListener("install", (event) => {
  event.waitUntil(
    fill(CACHE, { everythingNew: false }).catch(async (error) => {
      await caches.delete(CACHE);
      throw error;
    })
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  const reply = (answer) => event.ports[0]?.postMessage(answer);
  const jobs = {
    status: async () => ({
      version: RELEASE.version,
      build: RELEASE.build,
      total: PATHS.length,
      missing: await missingFiles(),
    }),
    refresh: async () => {
      await refresh();
      return {};
    },
    activate: async () => {
      await self.skipWaiting();
      return {};
    },
  };
  const job = jobs[event.data?.type];
  if (!job) return;
  event.waitUntil(
    job().then(
      (answer) => reply({ ok: true, ...answer }),
      (error) => reply({ ok: false, error: error.message })
    )
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const scope = self.registration.scope;
  if (request.method !== "GET" || !url.href.startsWith(scope)) return;

  const path = url.pathname.slice(new URL(scope).pathname.length);
  if (path === "version.json") return; // always asked from the internet
  const key = path === "" || path === "index.html" ? "./" : path;
  if (!(key in RELEASE.files)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(urlOf(key))) ?? fetch(request);
  })());
});
