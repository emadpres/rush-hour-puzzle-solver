// The page's side of working offline: what is saved, is there a newer version,
// and "Reload everything".
//
// status: "checking"     not known yet
//         "downloading"  first download, not safe to go offline
//         "ready"        every file is saved
//         "update"       every file is saved, and a newer version exists
//         "incomplete"   files are missing
//         "unavailable"  this browser or address can't save the app

import { load, save } from "./store.js";
import { t } from "./i18n.js";

const TIMEOUT = 10000;

export function startOffline() {
  let state = {
    status: "checking", busy: false, done: 0, total: 0,
    version: "", build: "", message: "", reason: "",
    checkedAt: load("checkedAt", null),
  };
  const listeners = new Set();
  let registration = null;

  function set(changes) {
    state = { ...state, ...changes };
    for (const listener of listeners) listener(state);
  }

  // A message left behind by the reload that just happened.
  const reloaded = load("reloaded", null);
  save("reloaded", null);

  // --------------------------------------------------------------- helpers

  function ask(worker, type, wait = TIMEOUT) {
    return new Promise((resolve, reject) => {
      const { port1, port2 } = new MessageChannel();
      const timer = wait && setTimeout(() => reject(new Error("no answer")), wait);
      port1.onmessage = ({ data }) => {
        clearTimeout(timer);
        port1.close();
        if (data.ok) resolve(data);
        else reject(new Error(data.error));
      };
      worker.postMessage({ type }, [port2]);
    });
  }

  async function latestVersion() {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIMEOUT);
    try {
      const response = await fetch("version.json", { cache: "no-store", signal: stop.signal });
      if (!response.ok) throw new Error(String(response.status));
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  // Resolves when a worker reaches "installed" or "activated", rejects when
  // the browser gives up on it because a file was missing or wrong.
  function settled(worker, wanted) {
    return new Promise((resolve, reject) => {
      const check = () => {
        if (wanted.includes(worker.state)) resolve();
        else if (worker.state === "redundant") reject(new Error("download stopped"));
        else return;
        worker.removeEventListener("statechange", check);
      };
      worker.addEventListener("statechange", check);
      check();
    });
  }

  // -------------------------------------------------------------- checking

  async function check() {
    const worker = registration.active;
    const { version, build, missing } = await ask(worker, "status");
    set({ version, build, status: missing.length ? "incomplete" : "ready" });
    if (missing.length === 0) navigator.storage?.persist?.().catch(() => {});

    let latest;
    try {
      latest = await latestVersion();
    } catch {
      return; // Offline. The saved copy is all that matters now.
    }
    if (missing.length > 0 && latest.build === build) {
      await ask(worker, "refresh", 0);
      set({ status: "ready" });
    }
    checkedNow();
    if (latest.build !== build && state.status === "ready") {
      set({ status: "update" });
      registration.update().catch(() => {}); // fetch it now, so switching is quick
    }
  }

  function checkedNow() {
    const checkedAt = Date.now();
    save("checkedAt", checkedAt);
    set({ checkedAt });
  }

  async function firstDownload() {
    set({ status: "downloading" });
    const worker = registration.installing ?? registration.waiting ?? registration.active;
    await settled(worker, ["activated"]);
    await check();
  }

  async function register() {
    registration = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
  }

  async function begin() {
    const local = ["localhost", "127.0.0.1"].includes(location.hostname);
    if (local && !new URLSearchParams(location.search).has("offline")) {
      set({
        status: "unavailable",
        reason: t("Offline saving is off while developing. Add ?offline to the address to test it."),
      });
      return;
    }
    const cannot = t("This preview can't save the app on the phone. The version on your own web address will.");
    try {
      const framed = window.self !== window.top; // shown inside another page
      if (framed || !("serviceWorker" in navigator) || !window.isSecureContext) throw new Error();
      navigator.serviceWorker.addEventListener("message", ({ data }) => {
        if (data?.type === "progress") set({ done: data.done, total: data.total });
      });
      navigator.serviceWorker.startMessages?.();
    } catch {
      set({ status: "unavailable", reason: cannot });
      return;
    }
    try {
      await register();
    } catch (error) {
      // Offline with a saved copy still counts, so look for one first.
      registration = await navigator.serviceWorker.getRegistration().catch(() => null);
      if (!registration?.active) {
        const refused = error?.name === "SecurityError" || error?.name === "NotSupportedError";
        set(refused ? { status: "unavailable", reason: cannot } : { status: "incomplete" });
        return;
      }
    }
    try {
      if (registration.active) await check();
      else await firstDownload();
    } catch {
      set({ status: "incomplete" });
    }
  }

  // ----------------------------------------------------- Reload everything

  async function reload() {
    if (state.busy || state.status === "unavailable") return;
    set({ busy: true, message: "", done: 0, total: 0 });
    const stop = (message) => set({ busy: false, message });

    let latest;
    try {
      latest = await latestVersion();
    } catch {
      return stop(t("No internet connection. Nothing was changed."));
    }
    checkedNow();

    try {
      if (!registration?.active) {
        await register();
        await firstDownload();
      } else if (latest.build === state.build) {
        await ask(registration.active, "refresh", 0);
      } else {
        await registration.update();
        const worker = registration.installing ?? registration.waiting;
        if (!worker) {
          return stop(t("Version {version} is still being published. Try again in a few minutes.", { version: latest.version }));
        }
        await settled(worker, ["installed", "activating", "activated"]);
        const switched = new Promise((resolve) =>
          navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
        ask(worker, "activate").catch(() => {});
        await Promise.race([switched, new Promise((r) => setTimeout(r, TIMEOUT))]);
      }
    } catch {
      return stop(state.version
        ? t("The download stopped. Version {version} still works. Try again when the connection is better.", { version: state.version })
        : t("The download stopped. Try again when the connection is better."));
    }
    save("reloaded", { version: latest.version });
    location.reload();
  }

  begin().then(() => {
    if (!reloaded) return;
    const current = state.version === reloaded.version;
    set({
      message: current
        ? t("You have the latest version, {version}.", { version: state.version })
        : t("Version {version} is ready. Close the app and open it again to use it.", { version: reloaded.version }),
    });
  });

  return {
    reload,
    justReloaded: reloaded !== null,
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
    },
  };
}
