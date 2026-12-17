/**
 * The home page's rooms. Without this script Splito's room is open, every scene rests on its result, and each closed
 * room is a link to its app's page. With it, a closed room opens in place and its scene plays once.
 */
const TRAVEL_MS = 480; // the dot's way to the open room
const SETTLE_MS = 300; // from the button opening to its scene
const INTRO_MS = 1780; // the opening, in home.css
const STIR_MS = 900; // how long each sign acts once after the opening
const STIR_GAP_MS = 160;
const IN_VIEW = 0.3; // low enough for a phone held sideways, where a room is taller than the screen

const root = document.documentElement;
root.classList.add("js");
// A reload keeps the referrer, so it is checked apart: reloading always plays the opening.
const reloaded = performance.getEntriesByType("navigation")[0]?.type === "reload";
const fromHere = document.referrer.startsWith(`${location.origin}/`);
if (fromHere && !reloaded) root.classList.add("seen");

const sideBySide = matchMedia("(width >= 64rem)");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const rooms = [...document.querySelectorAll(".room")];
const doors = rooms.map((room) => room.querySelector(".door"));
const insides = rooms.map((room) => room.querySelector(".inside"));
const dot = document.querySelector(".dot");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, calm.matches ? 0 : ms));
let turn = 0;

/** Opens one room: the dot leaves, the rooms trade width, the dot becomes the new button, the scene plays. */
async function open(index) {
  if (rooms[index].classList.contains("open")) return;
  const mine = ++turn;
  root.classList.add("seen"); // a pick during the opening ends it
  dot.classList.add("travel");
  dot.style.setProperty("--at", index);
  rooms.forEach((room, at) => {
    room.classList.toggle("open", at === index);
    room.classList.remove("stir");
    insides[at].classList.remove("play");
    doors[at].setAttribute("aria-expanded", String(at === index));
  });
  // The button already goes to the new room's page, even while it travels.
  const button = insides[index].querySelector(".go");
  dot.href = button.href;
  dot.setAttribute("aria-label", button.textContent);
  await wait(TRAVEL_MS);
  if (mine !== turn) return;
  dot.firstElementChild.textContent = button.textContent;
  dot.classList.toggle("on-light", rooms[index].classList.contains("pane"));
  dot.classList.remove("travel");
  await wait(SETTLE_MS);
  if (mine === turn) insides[index].classList.add("play");
}

doors.forEach((door, index) => {
  door.setAttribute("role", "button");
  door.setAttribute("aria-expanded", String(index === 0));
  door.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return; // a new tab, as for any link
    event.preventDefault();
    open(index);
  });
  door.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (step) {
      const next = (index + step + rooms.length) % rooms.length;
      doors[next].focus();
      open(next);
    } else if (event.key === " ") open(index);
    else return;
    event.preventDefault();
  });
});

/** Stacked rooms are all open: each scene plays the first time it is in view. */
const seen = new IntersectionObserver(
  (entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting || sideBySide.matches) continue;
      target.querySelector(".inside").classList.add("play");
      seen.unobserve(target);
    }
  },
  { threshold: IN_VIEW },
);

/** Side by side, the open room's scene plays after the opening, then each closed room's sign acts once. */
async function begin() {
  if (!sideBySide.matches) {
    root.classList.add("seen");
    for (const [at, room] of rooms.entries()) {
      if (calm.matches) insides[at].classList.add("play");
      else seen.observe(room);
    }
    return;
  }
  const mine = turn;
  await wait(root.classList.contains("seen") ? 0 : INTRO_MS);
  root.classList.add("seen"); // so widening the window later doesn't replay it
  if (mine !== turn) return;
  insides[rooms.findIndex((room) => room.classList.contains("open"))].classList.add("play");
  if (calm.matches) return;
  rooms.forEach(async (room, at) => {
    await wait(STIR_MS + at * STIR_GAP_MS);
    if (mine !== turn || room.classList.contains("open")) return;
    room.classList.add("stir");
    await wait(STIR_MS);
    room.classList.remove("stir");
  });
}

sideBySide.addEventListener("change", begin);
begin();
