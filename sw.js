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
  "version": "0.8.0",
  "build": "28db5dceae61",
  "files": {
    "app.js": {
      "sha256": "ceb8d57514dd8dfb2d4b4bbde3d68bc51ed4eb5d752c1ddf706d22bdd7719f36",
      "bytes": 4234
    },
    "board-view.js": {
      "sha256": "733821f5c2b563f72ff318864993c3594afb846ff5294973470946f30486aa5c",
      "bytes": 14925
    },
    "camera.js": {
      "sha256": "c495f4dcfa57b1b1f53839176545ff8c31be87f2e07b5609f4a73416254ef538",
      "bytes": 2626
    },
    "car-art.js": {
      "sha256": "a03cf0a68b2676494aa663db1b3a01f65accddaa7988af2a1609f2f9864fbf08",
      "bytes": 3436
    },
    "car-reader.js": {
      "sha256": "03da281b5da4bdc37cf5bc816d7ff7c19a2cf3e8d39718bb3647cd3e81e62f24",
      "bytes": 8632
    },
    "corner-editor.js": {
      "sha256": "34fc4eb85e093dbd7a267018677a0e31afbb48f02fd8f17dc43cd71d0e8e8bee",
      "bytes": 6143
    },
    "drawing-guide.js": {
      "sha256": "67bdfb4db3cc869231a263f73de9c47cb063f4611874acbe30300badd243bda1",
      "bytes": 4855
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
      "sha256": "7db8457d8c61ae0c073d50455cf093bdcfc16a9c6b0d69615d6f629fdbf90dad",
      "bytes": 4669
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
      "sha256": "23bfbd3415edb0921262dd06cf567467be657db0d5e1f5242590eef5c2a2c232",
      "bytes": 3448
    },
    "grid.js": {
      "sha256": "b14992a402735eade8048d107c1e9215109025ac6bb49a3b4653e304d6d3e4d4",
      "bytes": 5060
    },
    "guide.js": {
      "sha256": "25e5d09dd8118c9727accd612eae593d7c97eba6a3c06fdf749272f3da8f7ee1",
      "bytes": 3224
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
      "sha256": "815f5985f9c55bdb21d6527fb2aefaf0e326a2c0b863a9737597fa97a6ee6192",
      "bytes": 2819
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
      "sha256": "d92509b46c85321fd8314db9422fc78101113e18d65442f2a464e66e379fdfa9",
      "bytes": 3053
    },
    "magic-view.js": {
      "sha256": "90155976af43eb59518e03ffef4c9baf1c5eda82db48f258724cc9ecbf7601fb",
      "bytes": 20644
    },
    "manifest.webmanifest": {
      "sha256": "3e0c330d18bf227c93a55430db57550ce077d57c9d5865b0e424cde4a2847202",
      "bytes": 612
    },
    "matcher.js": {
      "sha256": "43d4c8b6f2b5812fc83967404ffe2d1e2a7352e6dd4421eb9d448dbfbf72f2ca",
      "bytes": 3345
    },
    "offline.js": {
      "sha256": "7c9678b4e8ca10894b621c9a4ce422bde619ccb0590a8891621e06f336cbcfd8",
      "bytes": 7525
    },
    "palette.js": {
      "sha256": "b3275eaa914af87649b26a59d7267bb56d90ed23b7c1b711767ef0270476fa81",
      "bytes": 1395
    },
    "paper.js": {
      "sha256": "37430564db1b3d8acd53382c7bae6b383360eb60f5be2e5660aa37bbe6e1bc0b",
      "bytes": 22044
    },
    "player.js": {
      "sha256": "d4cc5c9977ba82ebaa3a510d0b0309e201499a994ad339995a42269d2d6da203",
      "bytes": 11296
    },
    "puzzle-maker.js": {
      "sha256": "d85746eb3c347020fe0fb33d94bd4d55e5dda6fa9eea7b43e5041884957d9425",
      "bytes": 2910
    },
    "puzzle-tab.js": {
      "sha256": "557090b0bb98d0f83c8ba8f0d4e258133b1f31428597db70bb831398661719ad",
      "bytes": 4361
    },
    "puzzle-worker.js": {
      "sha256": "4f90f72d0a4588a8c5021d00ac2e250d981bed6f446f341c19bf37ea51915651",
      "bytes": 573
    },
    "scanner.js": {
      "sha256": "0d18fff0785eb7a302ed66b661d227f9d37809fc959e5ffc3d67b118c9661b1e",
      "bytes": 6632
    },
    "scene3d.js": {
      "sha256": "7578e2cd6542d8e972b5ff57ae4c6cf97ff51e9c2b9917bf83acea6ec115211b",
      "bytes": 17628
    },
    "screen-board.html": {
      "sha256": "10951ed62e26ddfcf0ab705a16b14ad6652868cd4de511cda37272b486a231a8",
      "bytes": 3099
    },
    "settings-tab.js": {
      "sha256": "a167184898aec772cbc0c48bf62d00ca8e16fd7c547033831399fa98d1138be9",
      "bytes": 17087
    },
    "sheet.js": {
      "sha256": "c1e514ec599802e5be585761861676dc0453e351237ad30883f162d1c76f1c9e",
      "bytes": 1920
    },
    "solve-tab.js": {
      "sha256": "656e538f88630f39ff98e8b29f0e646b25e78ca1fd315c9e25f796f6a9b7e44a",
      "bytes": 11594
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
      "sha256": "d5e725bd154cab3523cc5b72eb21fcd790a52776b01338e85bb4242698f4932a",
      "bytes": 19103
    },
    "tracker.js": {
      "sha256": "81385edfbd541c763eb064918a82f669018a8b451f05e85d6d0d5f9fae275c6e",
      "bytes": 29073
    },
    "vision-client.js": {
      "sha256": "2bd0b14cde94c0daded425e751c741abccdbc5a8a609d175758c0065096d49f9",
      "bytes": 1554
    },
    "vision-worker.js": {
      "sha256": "78b56bb7a78784423a4863e8e43f9af5a0a23aaf8b97b2662792b77929c74fa2",
      "bytes": 1595
    },
    "vision.js": {
      "sha256": "c2ac55f88e115d9784ede075bcc22e591270444333d59d90c966a710a2579acd",
      "bytes": 12902
    },
    "voices.js": {
      "sha256": "06583fb63748414b9ad40337b410d51e0b15358c3e24eadf6b10a3ce0c504b72",
      "bytes": 8478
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
