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
  "version": "0.12.0",
  "build": "94270a2178dc",
  "files": {
    "app.js": {
      "sha256": "d6599b5647f2cbf4f7ec187d71ac6a950ab2484e949897546c07a6c545586b5d",
      "bytes": 5089
    },
    "board-view.js": {
      "sha256": "3dc914035aa7898e4a14766ee0332e229c326506098a974cc795f270c71ea392",
      "bytes": 16176
    },
    "camera.js": {
      "sha256": "54404d37be7f84045f7c26e4881356aeeef0aa5300ba8d0e662f756be7e14d68",
      "bytes": 2678
    },
    "car-art.js": {
      "sha256": "a03cf0a68b2676494aa663db1b3a01f65accddaa7988af2a1609f2f9864fbf08",
      "bytes": 3436
    },
    "car-reader.js": {
      "sha256": "717c4b1170e45e719f8cd12e6754a2a9bf4742413ec9104770fad81fde3dfe3f",
      "bytes": 10091
    },
    "corner-editor.js": {
      "sha256": "f6eca08cb5bf95d55d0577fed87f6f1571b08fd1645b4160cb9c290edc00fcff",
      "bytes": 6933
    },
    "drawing-guide.js": {
      "sha256": "d6f77e2f4bc98f7ba45b8b054b84e10bd138d7066d1039ff1b411850b24badb0",
      "bytes": 5151
    },
    "fa.js": {
      "sha256": "0adc95c4fee9b045017a8128d7714d75034377cd74e3a85bb1965daca4cc2632",
      "bytes": 36113
    },
    "film/board.mp4": {
      "sha256": "1e7e13d49b73b353a5265502c0c63d8de4e998430b6d2a1ef92750685ff24d9e",
      "bytes": 226910
    },
    "film/poster.jpg": {
      "sha256": "a0eba7fe584db8ea6e6d0b6d90a33e42bc70882075c538f72518d3faac7d3fb7",
      "bytes": 92597
    },
    "fonts/LICENSE-vazirmatn.txt": {
      "sha256": "17e355067c8284f47743a1ee3b1ef7ff684ff0601eda357f9353b10b3016ab31",
      "bytes": 4391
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
    "fonts/vazirmatn-arabic-600-normal.woff2": {
      "sha256": "611ae475b350e964fe76e37a272959cd6bd6b99bf1226a149355871b34fa18a0",
      "bytes": 19124
    },
    "fonts/vazirmatn-arabic-800-normal.woff2": {
      "sha256": "2f3bdba77ad38751f3a3405f0774bd9081b38288db85107164444238f4394ae4",
      "bytes": 19136
    },
    "game.js": {
      "sha256": "86efe560e977789e29632ee80c6c9ee57ba386b0b86c1c2896f2a203fe089b65",
      "bytes": 5735
    },
    "generator.js": {
      "sha256": "46bbdc5b35188ed1e968ca69b9c9f3efe1a802054e96febe78617edd15f87703",
      "bytes": 15241
    },
    "geometry.js": {
      "sha256": "a57e48015a2b6d289164795177e66a3b6f79f3e624d7a96ed70c99fab3f9c8fc",
      "bytes": 2962
    },
    "gravity.js": {
      "sha256": "23bfbd3415edb0921262dd06cf567467be657db0d5e1f5242590eef5c2a2c232",
      "bytes": 3448
    },
    "grid.js": {
      "sha256": "869021494687af738b4034c4c5a6175c09f42da587b47ffebd4892297064c79c",
      "bytes": 6803
    },
    "guide.js": {
      "sha256": "c3e70954c5a6e5ff18371fe6f1c71805e612d38e9d034dad1b5c89dd41ee4119",
      "bytes": 3274
    },
    "history.js": {
      "sha256": "2c78e044b7adc29b9273b318308407210f4370185fe6c1d31ecfe76cc6e5bde3",
      "bytes": 719
    },
    "i18n.js": {
      "sha256": "f220dc9a555b54bf870cd581997a9cb044f9a4a5a231c2ef6698dd5f12c9ebda",
      "bytes": 2284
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
      "sha256": "eee2f95db8da96e5aa1fa61bbf273820942b1ca92a1fa6e0829d8614df814c5d",
      "bytes": 3892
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
      "sha256": "571eda156ac683083ca5061a9301eaa8d4dc363ccbf68ff4d7d93104b00c562b",
      "bytes": 3416
    },
    "magic-board.js": {
      "sha256": "08f0b51f46b3977e3ef2842e0fb1cf93f1ac7f1ce09abc95f2c5a30878c5899b",
      "bytes": 7329
    },
    "magic-view.js": {
      "sha256": "26b478fbc00f17ebc0f05ce415eea8539845ef97fa76370ea61fb8114c0e5b60",
      "bytes": 24109
    },
    "manifest-fa.webmanifest": {
      "sha256": "d9da74de9416e873f0bfcd6ff07e1b1f9a02180a7cdd7f5d68bdf5c5327173ca",
      "bytes": 814
    },
    "manifest.webmanifest": {
      "sha256": "3e0c330d18bf227c93a55430db57550ce077d57c9d5865b0e424cde4a2847202",
      "bytes": 612
    },
    "matcher.js": {
      "sha256": "4cb1ae4f88e1938f882e4163448fb7399fd027ceca82701ac833fb9304359ec1",
      "bytes": 3755
    },
    "offline.js": {
      "sha256": "134923f4e676399151d33f5421c0c6cf6cb87112a5d06fea0c3722f564d78c12",
      "bytes": 7664
    },
    "palette.js": {
      "sha256": "02b1e660931ce0186960066cb207c757e50188466ec0ab28f6b3ce1f4b324d27",
      "bytes": 1488
    },
    "paper.js": {
      "sha256": "fd319c5f2f46fb77e3eb0c964f76ec9cea3d64fe4cb5efc00fbadfaf59ef992c",
      "bytes": 41808
    },
    "player.js": {
      "sha256": "26d832bcef817138eee3a26a130be21d679259666c528de9f3989172a313e322",
      "bytes": 13122
    },
    "puzzle-maker.js": {
      "sha256": "1a5bb782450c170f06a12e94afb0caa7a01ea1d265929fe35b16481bc9b45768",
      "bytes": 5592
    },
    "puzzle-tab.js": {
      "sha256": "55fdf8f62c2ba4724fb9a9aef1539133726bb17f4c7b3407ebbb81952d0b5007",
      "bytes": 6394
    },
    "puzzle-worker.js": {
      "sha256": "e44dfca80029b33ea601579163f54fee7a992934d26cb8f77e743d746ab5249c",
      "bytes": 601
    },
    "scanner.js": {
      "sha256": "e075a0f4f13c7e5e81333aee1f4d3b93a7faa1056abf5b99254cb7e7d82e2e0c",
      "bytes": 6958
    },
    "scene3d.js": {
      "sha256": "15b8a66791ba8abf02d1d06e0d47ec0fc93a3c83662172b8f9acc4162d451694",
      "bytes": 18674
    },
    "screen-board.html": {
      "sha256": "7d8692178f490f82465354b93a146e8795bbf317c1bbfce68902363e226fc88f",
      "bytes": 3721
    },
    "settings-tab.js": {
      "sha256": "4aeb3c1c94e55442be8b0e7a69673da7959b8372a716b7a72c0b64c5b3ee3edd",
      "bytes": 19825
    },
    "sheet.js": {
      "sha256": "95d8b3939d29a5b3fc6dca23449652dbb4b2351a99f5c716a473f206a0467946",
      "bytes": 1848
    },
    "solve-tab.js": {
      "sha256": "8672231a36db36b46f58b8dfdfe0e80986a353b06f6e1537c8871001684802a2",
      "bytes": 14253
    },
    "solver.js": {
      "sha256": "9b12e2859cd1338812f21924b417ab0867a4b934341f8b4650720a4ea6d2ec4c",
      "bytes": 8100
    },
    "starters.js": {
      "sha256": "08fbfc76215895d8f5e27b83ccb1d617a050f818893bf542e93f89616ea4873c",
      "bytes": 7984
    },
    "stepper.js": {
      "sha256": "7607118b21f90880a79fd25f698c00aeeedaeb7543a3a0b3e05135aec8c72044",
      "bytes": 2078
    },
    "store.js": {
      "sha256": "927d7d1ddcce99f55cbf9e0057ae89b183fd2b8f7346ca2df36abd64228ee5e9",
      "bytes": 490
    },
    "style.css": {
      "sha256": "b3298f7179b9da540c0136fe65d598e1c59f1fbccd30bc13265bdf0ced3d89c0",
      "bytes": 21007
    },
    "tracker.js": {
      "sha256": "f046e0ce10c3b805846c738007992b363f7a3e4ee072e36fd119861edff0eea6",
      "bytes": 32550
    },
    "vision-client.js": {
      "sha256": "79479f8e3b328103d361cc8243346f7e066e6cbcd874d8ce0af70df59d02a028",
      "bytes": 1637
    },
    "vision-worker.js": {
      "sha256": "89fca135bdf2d56fb43f816353f954696d0c350103d28e6eb7532ee1c908d213",
      "bytes": 2300
    },
    "vision.js": {
      "sha256": "93ce357b27167b215276667875a0065983f348a7038661951e35f4f29c70585f",
      "bytes": 14501
    },
    "voices.js": {
      "sha256": "67ce911d65c74f5e018d93ed261f64092d58cc9eb27c48f6e3e6f3c1ea983fb0",
      "bytes": 14438
    },
    "watcher.js": {
      "sha256": "ed25fe9f1168929dd603c2c743651449546132001c67fce8b158955ac887757f",
      "bytes": 4669
    },
    "worker-client.js": {
      "sha256": "d8bfd232e2b998e48857250e6fb4789ebd25ad33ecb0c1992e1f11241a7d9257",
      "bytes": 2229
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
