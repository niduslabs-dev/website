const demo = document.querySelector("#session");
const lines = demo.querySelectorAll(".line");
const action = demo.querySelector(".action");
const result = demo.querySelector(".result");
const copy = document.querySelector(".copy");
const command = copy.querySelector("code");
const feedback = copy.querySelector("span");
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
  result.textContent = `e25  ${on ? "off → on" : "on → off"}  ·  11 unchanged`;
});

let resetFeedback;
copy.disabled = false;
copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(command.textContent);
    feedback.textContent = "Copied";
  } catch {
    window.getSelection().selectAllChildren(command);
    feedback.textContent = "Selected";
  }
  clearTimeout(resetFeedback);
  resetFeedback = setTimeout(() => {
    feedback.textContent = "Copy";
  }, feedbackDuration);
});
