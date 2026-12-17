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

/**
 * The replay plays itself once, the first time its command is in view (on a phone that is below the first screen): two taps, then the visitor's turn. Pointing at it,
 * focusing it or pressing anything in it stops it for good. Reduced motion doesn't play it.
 */
const SHOWN_TAPS = ["e25", "e23"];
const SETTLE_MS = 700; // before the first tap, once the page has arrived
const KEY_MS = 24; // between typed characters
const PRESS_MS = 160; // Run stays down
const READ_MS = 1300; // to read a tap's result
const invitation = result.textContent;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let playing = false;

function stop() {
  if (!playing) return;
  playing = false;
  action.removeAttribute("data-pressed");
  result.removeAttribute("aria-live");
  sent.textContent = `device mnj77bes tap ${target}`;
}

/** Waits, then says whether the replay is still playing. */
async function still(ms) {
  await wait(ms);
  return playing;
}

async function play() {
  playing = true;
  result.setAttribute("aria-live", "off"); // nobody asked for these results, so they aren't read out
  while (document.documentElement.dataset.moving !== undefined) await wait(PRESS_MS); // move.js
  if (!(await still(SETTLE_MS))) return;
  for (const ref of SHOWN_TAPS) {
    target = ref;
    highlight(ref);
    const text = `device mnj77bes tap ${ref}`;
    for (let end = 1; end <= text.length; end++) {
      sent.textContent = text.slice(0, end);
      if (!(await still(KEY_MS))) return;
    }
    action.setAttribute("data-pressed", "");
    if (!(await still(PRESS_MS))) return;
    action.removeAttribute("data-pressed");
    tap(ref);
    if (!(await still(READ_MS))) return;
  }
  result.textContent = `Your turn. ${invitation}`;
  stop();
}

demo.addEventListener("pointerover", (event) => event.pointerType === "mouse" && stop());
demo.addEventListener("focusin", stop);
demo.addEventListener("click", stop, true);

if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const seen = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      if (!demo.matches(":hover, :focus-within")) play();
    },
    { threshold: 1 },
  );
  seen.observe(action);
}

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
