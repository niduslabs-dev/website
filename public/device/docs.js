const feedbackDuration = 2000;
const contents = document.querySelector(".contents");
const announcement = document.createElement("span");
announcement.className = "announce";
announcement.setAttribute("role", "status");
document.body.append(announcement);

// On a narrow screen the contents start closed. Without this script they stay open.
const wide = matchMedia("(min-width: 60.01rem)");
const fold = () => {
  contents.open = wide.matches;
};
fold();
wide.addEventListener("change", fold);
contents.addEventListener("click", (event) => {
  if (!wide.matches && event.target.closest("a")) contents.open = false;
});

/** Marks the section being read in the contents. */
const links = new Map(
  [...contents.querySelectorAll("a")].map((link) => [link.hash.slice(1), link]),
);
const headings = [...document.querySelectorAll("main :is(h2, h3)[id]")];
const readingLine = 120;
let current;
function mark() {
  const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
  const heading = atEnd
    ? headings.at(-1)
    : headings.findLast((item) => item.getBoundingClientRect().top < readingLine);
  const link = heading && links.get(heading.id);
  if (link === current) return;
  current?.removeAttribute("aria-current");
  link?.setAttribute("aria-current", "true");
  // Moves the list itself, never the page.
  if (wide.matches && link) contents.scrollTop = link.offsetTop - contents.clientHeight / 2;
  current = link;
}
mark();
addEventListener("scroll", mark, { passive: true });

for (const code of document.querySelectorAll("pre > code.language-sh")) {
  const block = document.createElement("div");
  block.className = "code";
  code.parentElement.replaceWith(block);
  const pre = document.createElement("pre");
  pre.append(code);
  const button = document.createElement("button");
  button.setAttribute("aria-label", "Copy code");
  button.innerHTML = `<svg aria-hidden="true" viewBox="2.1 2.1 19.8 19.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path class="sheet" d="M6 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v1"/><rect class="sheet" x="8" y="8" width="13" height="13" rx="2"/><path class="check" pathLength="1" d="m4 12 5 5L20 6"/></svg>`;
  block.append(pre, button);
  let reset;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code.textContent.trim());
      button.setAttribute("data-copied", "");
      announcement.textContent = "Copied";
    } catch {
      getSelection().selectAllChildren(code);
      announcement.textContent = "Copy is blocked. Code selected";
    }
    clearTimeout(reset);
    reset = setTimeout(() => {
      button.removeAttribute("data-copied");
      announcement.textContent = "";
    }, feedbackDuration);
  });
}
