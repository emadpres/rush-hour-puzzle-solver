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
  "version": "0.9.0",
  "build": "5182b6493028",
  "files": {
    "app.js": {
      "sha256": "9d6847a89b2615f303fd021dfc24cb311a2aabb98085c44c01ff110b7019203c",
      "bytes": 4510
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
      "sha256": "2761deb5bdecbd884ad885628c89946a349e88bb6daf798a2abef051f48bd815",
      "bytes": 8721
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
    "magic-board.js": {
      "sha256": "8c6209ad4238e79d9d0f5874a77194934d8c9aba2d5a3f1d4ab9424a32805239",
      "bytes": 7109
    },
    "magic-view.js": {
      "sha256": "6d1184fea77087e73652e45d2c725c798d5a9e2048721a4f7a1c37624b702c25",
      "bytes": 23414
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
      "sha256": "4157343f9185e58fbfdbf3d57909710ad5c10d55b48972db10839a8d4c1c66a9",
      "bytes": 22656
    },
    "player.js": {
      "sha256": "7f7b57988e94144fb45b3eb43d6a2391606d791c4e14d999f035a5a1933514ab",
      "bytes": 12572
    },
    "puzzle-maker.js": {
      "sha256": "d85746eb3c347020fe0fb33d94bd4d55e5dda6fa9eea7b43e5041884957d9425",
      "bytes": 2910
    },
    "puzzle-tab.js": {
      "sha256": "bbd0077bd9f10cfbb0f1e4e424c442feca29f501a04e903d86b6ba888d935343",
      "bytes": 4375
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
      "sha256": "978b626760a5ccbbc7af97844790d4f578f8b266ed5a2d9a75ec44d50e7f22b5",
      "bytes": 18595
    },
    "screen-board.html": {
      "sha256": "10951ed62e26ddfcf0ab705a16b14ad6652868cd4de511cda37272b486a231a8",
      "bytes": 3099
    },
    "settings-tab.js": {
      "sha256": "2e1c32b5e46d94a46f7ecada2bdeb2f507fdcaf827ee7c82c3d6dc97c08e51f4",
      "bytes": 17027
    },
    "sheet.js": {
      "sha256": "c1e514ec599802e5be585761861676dc0453e351237ad30883f162d1c76f1c9e",
      "bytes": 1920
    },
    "solve-tab.js": {
      "sha256": "d57c6bdf45fdc47b722343b95b11048fc85721795f66dfcf8da8601f55126278",
      "bytes": 11608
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
      "sha256": "dab1cac83b1d10d5e515b6e7a5739292eb36990fa034ac7f7ca95d2955c50883",
      "bytes": 19192
    },
    "tracker.js": {
      "sha256": "d08000c94aa58af7473d76b59819fe5d3b31f66d2af2cf18836bb3d3965125f4",
      "bytes": 32156
    },
    "vision-client.js": {
      "sha256": "881ccdbe5df7c3e40bb0cb1c751824cd2085d278cb8e2bc031dbf14681d634dc",
      "bytes": 1607
    },
    "vision-worker.js": {
      "sha256": "07b8c444462be1cf2055cd9c509d234c0a7bc79b879c66604defe4c1a3b0526c",
      "bytes": 2189
    },
    "vision.js": {
      "sha256": "48024ed031e4cbe617f07a27bc31e88914633532c54d1963e4760d8a957f5307",
      "bytes": 13519
    },
    "voices.js": {
      "sha256": "06583fb63748414b9ad40337b410d51e0b15358c3e24eadf6b10a3ce0c504b72",
      "bytes": 8478
    },
    "watcher.js": {
      "sha256": "89b30a4ebef668121a53691bb0af95c801be7b95a2c653550ae0f74550c5313a",
      "bytes": 4575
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
