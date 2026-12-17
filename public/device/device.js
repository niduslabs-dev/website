const demo = document.querySelector("#session");
const lines = demo.querySelectorAll(".line");
const action = demo.querySelector(".action");
const result = demo.querySelector(".result");
const copy = document.querySelector(".copy");
const command = copy.querySelector("code");
const feedback = copy.querySelector(".message");
const announcement = document.querySelector(".announce");
const feedbackDuration = 2000;

function highlight(ref) {
  demo.dataset.ref = ref;
  for (const line of lines) {
    line.setAttribute("aria-pressed", String(line.dataset.ref === ref));
  }
}

for (const line of lines) {
  line.disabled = false;
  for (const event of ["focus", "mouseenter", "click"]) {
    line.addEventListener(event, () => highlight(line.dataset.ref));
  }
}

action.disabled = false;
action.addEventListener("click", () => {
  const on = demo.dataset.on !== "true";
  demo.dataset.on = String(on);
  highlight("e25");
  const value = document.createElement("span");
  value.className = "value";
  value.textContent = on ? "off → on" : "on → off";
  result.replaceChildren("e25  ", value, "  ·  11 unchanged");
});

let resetFeedback;
copy.disabled = false;
copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(command.textContent);
    copy.setAttribute("data-copied", "");
    feedback.textContent = "Copied";
    announcement.textContent = "Command copied";
  } catch {
    copy.removeAttribute("data-copied");
    window.getSelection().selectAllChildren(command);
    feedback.textContent = "Selected";
    announcement.textContent = "Copy is blocked. Command selected";
  }
  clearTimeout(resetFeedback);
  resetFeedback = setTimeout(() => {
    copy.removeAttribute("data-copied");
    feedback.textContent = "Copy";
    announcement.textContent = "";
  }, feedbackDuration);
});
