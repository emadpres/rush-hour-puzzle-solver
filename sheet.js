// The white area under the board: one sentence, a small note and buttons.

export const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** HTML for a button that runs commands[action]. */
export const button = (action, label, { main = false, off = false } = {}) =>
  `<button type="button" data-do="${action}" class="${main ? "main" : ""}" ${off ? "disabled" : ""}>${label}</button>`;

/** A second, quieter row of buttons. */
export const more = (...buttons) => `<div class="more">${buttons.join("")}</div>`;

/**
 * Fills `root` with the board and the sheet. `extra` is HTML between the text
 * and the buttons. `commands` may still grow after this call.
 */
export function createSheet(root, commands, extra = "") {
  root.innerHTML = `
    <div class="stage"><div class="board"></div></div>
    <div class="sheet">
      <p class="say" role="status" aria-live="polite"></p>
      <p class="note"></p>
      ${extra}
      <div class="actions"></div>
    </div>`;
  const say = root.querySelector(".say");
  const note = root.querySelector(".note");
  const actions = root.querySelector(".actions");
  let shown = "";

  actions.addEventListener("click", (event) => {
    const pressed = event.target.closest("button");
    if (pressed && !pressed.disabled) commands[pressed.dataset.do]();
  });

  return {
    board: root.querySelector(".board"),
    show(text, small, buttons) {
      if (say.textContent !== text) say.textContent = text;
      note.textContent = small;
      note.hidden = !small;
      const html = buttons.join("");
      if (html === shown) return;
      const focused = actions.contains(document.activeElement)
        ? document.activeElement.dataset.do : null;
      actions.innerHTML = html;
      shown = html;
      if (focused) actions.querySelector(`[data-do="${focused}"]`)?.focus();
    },
  };
}
