const demo = document.querySelector("#session");
const lines = demo.querySelectorAll(".line");
const action = demo.querySelector(".action");
const sent = demo.querySelector(".command");
const result = demo.querySelector(".result");
const copy = document.querySelector(".copy");
const command = copy.querySelector("code");
const announcement = document.querySelector(".announce");
const feedbackDuration = 2000;
/** The ref in the command line, which Run taps again. */
let target = "e25";

function highlight(ref) {
  demo.dataset.ref = ref;
  for (const line of lines) {
    if (line.dataset.ref === ref) line.setAttribute("aria-current", "true");
    else line.removeAttribute("aria-current");
  }
}

function print(text, value, rest) {
  const changed = document.createElement("span");
  changed.className = "value";
  changed.textContent = value;
  result.replaceChildren(text, changed, rest);
}

/** Replays `device tap` on a row. The output is what Device 0.6.0 prints on this screen, shortened. */
function tap(ref) {
  target = ref;
  highlight(ref);
  sent.textContent = `device mnj77bes tap ${ref}`;
  const state = demo.querySelector(`.line[data-ref="${ref}"] .state`);
  if (!state.dataset.choice) {
    const before = state.textContent;
    const after = before === "on" ? "off" : "on";
    state.textContent = after;
    demo.dataset[ref] = after;
    print(`${ref}  `, `${before} → ${after}`, "  ·  11 unchanged");
    return;
  }
  const last = demo.dataset.choice;
  if (last === ref) {
    print("", "no change", "");
    return;
  }
  demo.querySelector(`.line[data-ref="${last}"] .state`).textContent = "";
  state.textContent = "selected";
  demo.dataset.choice = ref;
  print(`${last}  not selected  ·  `, `${ref}  selected`, "  ·  10 unchanged");
}

for (const row of demo.querySelectorAll(".line, .row")) {
  const { ref } = row.dataset;
  row.addEventListener("mouseenter", () => highlight(ref));
  row.addEventListener("mouseleave", () => highlight(target));
  row.addEventListener("click", () => tap(ref));
}

// Only the list takes focus. A focus listener would make the phone's shapes focusable too.
for (const line of lines) {
  line.disabled = false;
  line.addEventListener("focus", () => highlight(line.dataset.ref));
  line.addEventListener("blur", () => highlight(target));
}

action.disabled = false;
action.addEventListener("click", () => tap(target));

let resetFeedback;
copy.disabled = false;
copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(command.textContent);
    copy.setAttribute("data-copied", "");
    announcement.textContent = "Command copied";
  } catch {
    copy.removeAttribute("data-copied");
    window.getSelection().selectAllChildren(command);
    announcement.textContent = "Copy is blocked. Command selected";
  }
  clearTimeout(resetFeedback);
  resetFeedback = setTimeout(() => {
    copy.removeAttribute("data-copied");
    announcement.textContent = "";
  }, feedbackDuration);
});
