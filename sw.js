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
  "version": "0.6.0",
  "build": "2d85fb7d5b76",
  "files": {
    "app.js": {
      "sha256": "299929feecdd7f6bcb13e83836a91a084111e7c1209c430c5acce2d0ba0a1758",
      "bytes": 3406
    },
    "board-view.js": {
      "sha256": "95570673d68b8b924d9755be5c0031418e68913716cab5d117a676df0d774f60",
      "bytes": 13247
    },
    "camera.js": {
      "sha256": "c495f4dcfa57b1b1f53839176545ff8c31be87f2e07b5609f4a73416254ef538",
      "bytes": 2626
    },
    "car-art.js": {
      "sha256": "a3517fe6394b9c0ad9cfbb13fd2d70f7bbbf8e6153a949f450c5a0e1e0cbf419",
      "bytes": 3078
    },
    "film/board.mp4": {
      "sha256": "1e7e13d49b73b353a5265502c0c63d8de4e998430b6d2a1ef92750685ff24d9e",
      "bytes": 226910
    },
    "film/poster.jpg": {
      "sha256": "f64b9693f3beff7baea300a9c7c8ce718d1fd7253105c33bfce49ee01084ba17",
      "bytes": 95314
    },
    "fonts/LICENSE.txt": {
      "sha256": "948fc2278ccbc7e24c598095e3723d97b53666c02446b683e9cc6745e3760f6a",
      "bytes": 4507
    },
    "fonts/overpass-latin-600-normal.woff2": {
      "sha256": "34c3c4df94ee02c25b14576a5f782e556209c899ce42642de23c73b8a89e4312",
      "bytes": 17536
    },
    "fonts/overpass-latin-800-normal.woff2": {
      "sha256": "8f91d294b389289424767b271974353e18070eeabfa1a0d314d46db3aa4e9ee5",
      "bytes": 17572
    },
    "game.js": {
      "sha256": "5b34b1560596237373e78c0164b61f9b6afcd6a965c6906c92aa7f83ebeb4ae3",
      "bytes": 3541
    },
    "generator.js": {
      "sha256": "4b22c8290d184655dfff81c34217dd483b1fc9ace7266b3bee2f4431bdfae585",
      "bytes": 11666
    },
    "geometry.js": {
      "sha256": "e8e0687204da36aa4772a38d3f5acf8b2ed5dffd8e737a81931eeb35f427900f",
      "bytes": 2700
    },
    "gravity.js": {
      "sha256": "402e72ef3e299aabe226fbd97cc4987be6662bdb486b33ef7ceb7bad089ceb53",
      "bytes": 1446
    },
    "grid.js": {
      "sha256": "b14992a402735eade8048d107c1e9215109025ac6bb49a3b4653e304d6d3e4d4",
      "bytes": 5060
    },
    "guide.js": {
      "sha256": "9f886d8a365e3aeb487c7d98f172295e7f3b8fefda92f30ecea37bf766fad2de",
      "bytes": 3187
    },
    "history.js": {
      "sha256": "2c78e044b7adc29b9273b318308407210f4370185fe6c1d31ecfe76cc6e5bde3",
      "bytes": 719
    },
    "icons/apple-touch-icon.png": {
      "sha256": "248a3dc79c798e6c77bcf348a4405b34fffb15c03fc1d77f652973f208505cde",
      "bytes": 4610
    },
    "icons/icon-192.png": {
      "sha256": "32012e2ae5821577a28962ef294fe983892643e972da18f3650fccb82a158ed6",
      "bytes": 6488
    },
    "icons/icon-512.png": {
      "sha256": "07963990eafd6df39fe307bbc8dc1501a8f34b2887f1eb85c88a520d04537ae3",
      "bytes": 18188
    },
    "icons/icon-maskable-512.png": {
      "sha256": "1ea95ee9a1db48544300a0b6a7f9b6e14d3c375123f37e7501690c0fd5cfe5b3",
      "bytes": 11480
    },
    "./": {
      "sha256": "ba639098755f5b327c9df442e5f74c5f5d94322b8298e4c471ff6b693cd0aa76",
      "bytes": 2473
    },
    "lib/LICENSE.txt": {
      "sha256": "c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4",
      "bytes": 11357
    },
    "lib/opencv.js": {
      "sha256": "b873c8211421da7b9bf41ae157a923f05a46a0b8d3e5904c44c6f3ad6d39a1bd",
      "bytes": 13298869
    },
    "lines.js": {
      "sha256": "6ecf407ab1e75ad441d4b31cedcbf34dd1dceae5113b88bf3d1745f061af5d7c",
      "bytes": 428
    },
    "magic-view.js": {
      "sha256": "106c23cf6af45f82bb385a84944a689de62f6a8b39a0f7d3333581bf4dd9c2a2",
      "bytes": 18159
    },
    "manifest.webmanifest": {
      "sha256": "3e0c330d18bf227c93a55430db57550ce077d57c9d5865b0e424cde4a2847202",
      "bytes": 612
    },
    "matcher.js": {
      "sha256": "28e919cc63ae305433a4f40210ac50cdda8d6d2337009c4621d2b72f3d13b188",
      "bytes": 6884
    },
    "offline.js": {
      "sha256": "7c9678b4e8ca10894b621c9a4ce422bde619ccb0590a8891621e06f336cbcfd8",
      "bytes": 7525
    },
    "palette.js": {
      "sha256": "b3275eaa914af87649b26a59d7267bb56d90ed23b7c1b711767ef0270476fa81",
      "bytes": 1395
    },
    "player.js": {
      "sha256": "e4461f1b22b672c75e91a6c4d65d90ff0986ebf4789d8a2b0e6eff7a18239ea6",
      "bytes": 8668
    },
    "puzzle-maker.js": {
      "sha256": "d85746eb3c347020fe0fb33d94bd4d55e5dda6fa9eea7b43e5041884957d9425",
      "bytes": 2910
    },
    "puzzle-tab.js": {
      "sha256": "fdb25796e150377c4480b9d7baaf69bb6f87cc76988ad094c8d8209e766a8827",
      "bytes": 4345
    },
    "puzzle-worker.js": {
      "sha256": "4f90f72d0a4588a8c5021d00ac2e250d981bed6f446f341c19bf37ea51915651",
      "bytes": 573
    },
    "scanner.js": {
      "sha256": "d8c26b37615be9828448ac9e03719c30086184d2c70e41c287c00a244adc303c",
      "bytes": 5838
    },
    "scene3d.js": {
      "sha256": "f18d89d39bbf2ff948e688691f4c5365b2693dfd5a6296f49c9c9635a82f1797",
      "bytes": 16901
    },
    "screen-board.html": {
      "sha256": "10951ed62e26ddfcf0ab705a16b14ad6652868cd4de511cda37272b486a231a8",
      "bytes": 3099
    },
    "settings-tab.js": {
      "sha256": "a25370fce38fdc98a9478a4f0780dc55994ed53950e96575e26ccd5dd78102cb",
      "bytes": 11550
    },
    "sheet.js": {
      "sha256": "c1e514ec599802e5be585761861676dc0453e351237ad30883f162d1c76f1c9e",
      "bytes": 1920
    },
    "solve-tab.js": {
      "sha256": "998bb38a42748001e5e10d65392340220190caad9485064be21c0c087afc6ebb",
      "bytes": 8690
    },
    "solver.js": {
      "sha256": "d3d806616a7a74b01dcc0369feec573f53735197e00e19d221384e7ccde454fc",
      "bytes": 3062
    },
    "starters.js": {
      "sha256": "08fbfc76215895d8f5e27b83ccb1d617a050f818893bf542e93f89616ea4873c",
      "bytes": 7984
    },
    "store.js": {
      "sha256": "927d7d1ddcce99f55cbf9e0057ae89b183fd2b8f7346ca2df36abd64228ee5e9",
      "bytes": 490
    },
    "style.css": {
      "sha256": "29a2774134394ed6d0152e1b5f995f31d62ecd9337040ebea21ed6dfcd61cfc1",
      "bytes": 15705
    },
    "tracker.js": {
      "sha256": "7ebf17bc50749500c056cc20a4760e6dc6ae4ed002e95c11d4c94de5a2dc0c06",
      "bytes": 10780
    },
    "vision-client.js": {
      "sha256": "a1fe04d14be62b9bb8be7f2b8185a8097d0de533e2e43edd39c3bcceb2b147f5",
      "bytes": 1538
    },
    "vision-worker.js": {
      "sha256": "13fc85b75c8021dabbdb45f1a85085907ca20e36ab05950cee828d203d51d97e",
      "bytes": 1559
    },
    "vision.js": {
      "sha256": "21da35e90c53e03835c3711795f8681c33e765914eded8158afa41048fdf0e50",
      "bytes": 9463
    },
    "worker-client.js": {
      "sha256": "a3a23371268f304eb04c2b39336dbe2d072a4aa2b1f11febc4e02ed295683005",
      "bytes": 1879
    }
  }
};
/* release:end */

const PREFIX = "car-puzzle-";
const CACHE = PREFIX + RELEASE.build;
const PATHS = Object.keys(RELEASE.files);
const TOTAL = PATHS.reduce((sum, path) => sum + RELEASE.files[path].bytes, 0);
const urlOf = (path) => new URL(path, self.registration.scope).href;

// ------------------------------------------------------------- downloading

async function checksum(data) {
  const digest = await crypto.subtle.digest("SHA-256", data);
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
    if (saved && (await checksum(await saved.clone().arrayBuffer())) === RELEASE.files[path].sha256) {
      return saved;
    }
  }
  return null;
}

/** Downloads one file, calling `arrived` with the bytes of every piece. */
async function fromInternet(path, arrived) {
  const response = await fetch(urlOf(path), { cache: "reload" });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  const pieces = [];
  if (response.body) {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      pieces.push(value);
      arrived(value.length);
    }
  } else {
    pieces.push(await response.arrayBuffer());
  }
  const file = new Blob(pieces, { type: response.headers.get("Content-Type") ?? "" });
  if ((await checksum(await file.arrayBuffer())) !== RELEASE.files[path].sha256) {
    throw new Error(`${path} is not the file of version ${RELEASE.version}`);
  }
  return new Response(file, { headers: { "Content-Type": file.type } });
}

/** Fills a cache with every file, or throws. */
async function fill(name, { everythingNew }) {
  const cache = await caches.open(name);
  // The largest file first, so the others can download beside it.
  const waiting = [...PATHS].sort((a, b) => RELEASE.files[b].bytes - RELEASE.files[a].bytes);
  let done = 0;
  let told = 0;
  const arrived = (bytes) => {
    done += bytes;
    if (done - told < TOTAL / 100 && done < TOTAL) return;
    told = done;
    tell({ type: "progress", done, total: TOTAL });
  };
  await tell({ type: "progress", done, total: TOTAL });

  async function next() {
    while (waiting.length > 0) {
      const path = waiting.shift();
      const saved = everythingNew ? null : await fromOtherCaches(path);
      if (saved) arrived(RELEASE.files[path].bytes);
      await cache.put(urlOf(path), saved ?? (await fromInternet(path, arrived)));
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
