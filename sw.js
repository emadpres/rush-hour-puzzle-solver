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
  "version": "0.11.0",
  "build": "fb3a7d72e134",
  "files": {
    "app.js": {
      "sha256": "22373390b325a74e7eb162a499cf4024a0d8e808aa3eaebbc4dab70734c53cab",
      "bytes": 4881
    },
    "board-view.js": {
      "sha256": "bc18204ecb311fc485baa0661e6d48f39e0ce387bf4fa86c6ffb651ca38885c4",
      "bytes": 15973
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
      "sha256": "717c4b1170e45e719f8cd12e6754a2a9bf4742413ec9104770fad81fde3dfe3f",
      "bytes": 10091
    },
    "corner-editor.js": {
      "sha256": "bf223e851eece3507036033efbd8e28b04f6de37894e370c0fc4d9bca3c86ab4",
      "bytes": 6796
    },
    "drawing-guide.js": {
      "sha256": "153733732aac761b04076619752770cacde7185dd5b55ccfe5df7bc1b327dd47",
      "bytes": 5014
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
      "sha256": "3c7587aad115e11d77c0b438ec82577434f4f81ffcf128f8255bc1f4fdeece51",
      "bytes": 4956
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
      "sha256": "d7bd3c0f834ed4889322fb1c509da3e1ed04a695d7437f6b3c7cd774e4f8dcb9",
      "bytes": 7225
    },
    "magic-view.js": {
      "sha256": "c737389978827e473d6442c2b2f4e4bdf76a742f1fd89cfe5139bbeca078f449",
      "bytes": 23710
    },
    "manifest.webmanifest": {
      "sha256": "3e0c330d18bf227c93a55430db57550ce077d57c9d5865b0e424cde4a2847202",
      "bytes": 612
    },
    "matcher.js": {
      "sha256": "3a33644960e77c6d433af92e1257d361f52cd9446413a2bef0a6c8bf7a3b4ac0",
      "bytes": 3692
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
      "sha256": "fd319c5f2f46fb77e3eb0c964f76ec9cea3d64fe4cb5efc00fbadfaf59ef992c",
      "bytes": 41808
    },
    "player.js": {
      "sha256": "e547cf722b0e8a93461d9762830f0658ab1718b810f1fd52ca5d473df802af2a",
      "bytes": 12857
    },
    "puzzle-maker.js": {
      "sha256": "1a5bb782450c170f06a12e94afb0caa7a01ea1d265929fe35b16481bc9b45768",
      "bytes": 5592
    },
    "puzzle-tab.js": {
      "sha256": "339a2080fa68fecd8e9b26e34efefd4d60f91115d7c588821d71c2bf9807ee1b",
      "bytes": 6137
    },
    "puzzle-worker.js": {
      "sha256": "e44dfca80029b33ea601579163f54fee7a992934d26cb8f77e743d746ab5249c",
      "bytes": 601
    },
    "scanner.js": {
      "sha256": "c31be908c7b5ae3b91b96beee38eec22264c3018b968299b57e25b9a048021b8",
      "bytes": 6918
    },
    "scene3d.js": {
      "sha256": "15b8a66791ba8abf02d1d06e0d47ec0fc93a3c83662172b8f9acc4162d451694",
      "bytes": 18674
    },
    "screen-board.html": {
      "sha256": "10951ed62e26ddfcf0ab705a16b14ad6652868cd4de511cda37272b486a231a8",
      "bytes": 3099
    },
    "settings-tab.js": {
      "sha256": "6f3373cc43aa57c17576b16ef0bf1385a9aa51350206517cd9b935484f1bb404",
      "bytes": 17973
    },
    "sheet.js": {
      "sha256": "c1e514ec599802e5be585761861676dc0453e351237ad30883f162d1c76f1c9e",
      "bytes": 1920
    },
    "solve-tab.js": {
      "sha256": "0b5d784e094d394a766f343f4e4139a36207e9e3dd00818910b82616dfad4c3b",
      "bytes": 14056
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
      "sha256": "c2f844d095e72bc167c2de99dc6b45ed1dabd874c54b8ad7897df8cb7c5be911",
      "bytes": 1981
    },
    "store.js": {
      "sha256": "927d7d1ddcce99f55cbf9e0057ae89b183fd2b8f7346ca2df36abd64228ee5e9",
      "bytes": 490
    },
    "style.css": {
      "sha256": "a2c9d7feb772d9b747e8910572160351ce641b91fced806aa8c4d7f9e0375b41",
      "bytes": 19785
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
      "sha256": "db01e7d8aec5fd4e8f9eb6f42b49502b0ff92b79d7c46693a76a996b21e2488b",
      "bytes": 13807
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
