// The Settings tab: offline status and "Reload everything", and how to play.

const TITLES = {
  checking: "Checking the saved files",
  downloading: "Saving the app on this phone",
  ready: "Ready offline",
  update: "Ready offline, and a new version is out",
  incomplete: "Not ready offline yet",
  unavailable: "Online only",
};
const EXPLAIN = {
  checking: "",
  downloading: "Stay online until this is finished.",
  ready: "Every file is saved and checked. You can switch off the internet.",
  update: "This version keeps working. Tap Reload everything to get the new one.",
  incomplete: "Some files are missing. Connect to the internet and tap Reload everything.",
};

export function createSettingsTab(root, settings, offline) {
  root.classList.add("settings");
  root.innerHTML = `
    <div class="sheet">
      <div class="group">
        <div class="status" data-state="checking"><i></i><span></span></div>
        <p class="quiet" data-part="explain"></p>
        <progress max="1" value="0" hidden></progress>
        <button type="button" class="wide main" data-part="reload">Reload everything</button>
        <p class="message" role="status" data-part="message" hidden></p>
        <p class="quiet" data-part="version"></p>
        <p class="quiet" data-part="iphone" hidden>On iPhone: tap Share, then Add to Home Screen. Open the app once from its new icon while you are online, because the icon keeps its own copy of the files.</p>
      </div>
      <div class="group">
        <h2>Playing</h2>
        <label class="switch">Allow Show everything
          <input type="checkbox" id="show-everything">
        </label>
        <p class="quiet">Turn this off if the whole solution is too tempting. Hints still work.</p>
      </div>
    </div>`;
  const part = (name) => root.querySelector(`[data-part="${name}"]`);
  const status = root.querySelector(".status");
  const progress = root.querySelector("progress");

  const box = root.querySelector("#show-everything");
  box.checked = settings.get().showEverything;
  box.addEventListener("change", () => settings.set({ showEverything: box.checked }));

  part("reload").addEventListener("click", () => offline.reload());

  const standalone = navigator.standalone === true ||
    matchMedia("(display-mode: standalone)").matches;
  const iphone = "standalone" in navigator;

  offline.subscribe((state) => {
    status.dataset.state = state.status;
    status.lastElementChild.textContent = TITLES[state.status];
    part("explain").textContent = state.status === "unavailable"
      ? state.reason : EXPLAIN[state.status];
    part("explain").hidden = !part("explain").textContent;

    progress.hidden = !(state.busy || state.status === "downloading") || !state.total;
    progress.max = state.total || 1;
    progress.value = state.done;

    part("reload").disabled = state.busy || state.status === "unavailable";
    part("reload").textContent = state.busy ? "Reloading…" : "Reload everything";
    part("message").textContent = state.message;
    part("message").hidden = !state.message;

    const checked = state.checkedAt
      ? `, checked ${new Date(state.checkedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}`
      : "";
    part("version").textContent = state.version ? `Version ${state.version}${checked}` : "";
    part("iphone").hidden = !iphone || standalone || state.status === "unavailable";
  });
}
