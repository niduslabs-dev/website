/**
 * /splito's demos: the bill, where tapping a face changes everyone's share, the scanner, the invite and the knot of debts. The page reads
 * without this file. Money is whole paise. The split follows the app's rules: an item goes to whoever had it, an item
 * nobody claimed is shared by everyone, and every split adds up exactly.
 */
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2 });
const show = (paise) => money.format(paise / 100);

// The order spare paise are handed out in. It makes the opening split match the app's own screen further down.
const PEOPLE = ["you", "krrish", "rudy", "ananya", "sohail"];

const table = document.querySelector(".table");
const items = [...table.querySelectorAll(".item")];
const slots = [...table.querySelectorAll(".slot")];
const opening = items.map((item) => [...item.querySelectorAll('[aria-pressed="true"]')]);

const isPressed = (button) => button.getAttribute("aria-pressed") === "true";
const press = (button, on) => button.setAttribute("aria-pressed", String(on));
const status = table.querySelector('[role="status"]');

/** Whole rupees for narrow strips: rounded so they still add up to the whole total. */
function wholeRupees(shares, total) {
  const whole = Object.fromEntries(PEOPLE.map((person) => [person, Math.floor(shares[person] / 100)]));
  let left = total / 100 - PEOPLE.reduce((sum, person) => sum + whole[person], 0);
  for (const person of [...PEOPLE].sort((a, b) => (shares[b] % 100) - (shares[a] % 100))) {
    if (left-- > 0) whole[person] += 1;
  }
  return whole;
}

/** Says who a strip belongs to and what pressing it does, whether it's hanging or torn off. */
function nameStrip(strip) {
  const name = strip.querySelector(".name").textContent;
  const amount = `₹${strip.querySelector(".exact").textContent}`;
  const label = strip.disabled
    ? `${name} owes nothing`
    : isPressed(strip)
      ? `${name} paid ${amount}. Undo`
      : `${name} owes you ${amount}. Mark as paid`;
  strip.setAttribute("aria-label", label);
}

/** Splits `paise` equally, handing the spare ones out in {@link PEOPLE} order. */
function equally(paise, people) {
  const each = Math.floor(paise / people.length);
  const spare = paise - each * people.length;
  return people.map((_, place) => each + (place < spare ? 1 : 0));
}

/** A strip's length for a share: longer for more, levelling off so it always fits the room kept for it. */
const stripLength = (part, room) => Math.round(room * (0.6 + 0.4 * (1 - Math.exp(-2.6 * part))));

function drawBill() {
  const shares = Object.fromEntries(PEOPLE.map((person) => [person, 0]));
  let total = 0;
  for (const item of items) {
    const price = Number(item.dataset.price) * 100;
    const had = PEOPLE.filter((person) => isPressed(item.querySelector(`[data-person="${person}"]`)));
    const people = had.length ? had : PEOPLE;
    const parts = equally(price, people);
    people.forEach((person, place) => (shares[person] += parts[place]));
    total += price;
    item.classList.toggle("is-shared", !had.length);
    const name = item.querySelector(`[data-person="${had[0]}"]`)?.getAttribute("aria-label").split(" had ")[0];
    const each = show(parts.at(-1));
    item.querySelector(".cut").textContent = !had.length
      ? `All five: ${each}`
      : had.length === 1
        ? `All ${name === "You" ? "yours" : `${name}’s`}`
        : `${each} each`;
  }
  const whole = wholeRupees(shares, total);
  const room = table.querySelector(".strips").clientHeight;
  for (const slot of slots) {
    const strip = slot.querySelector(".strip");
    const share = shares[slot.dataset.person];
    const length = `${stripLength(share / total, room)}px`;
    if (strip.style.getPropertyValue("--long") && strip.style.getPropertyValue("--long") !== length) sway(strip);
    strip.style.setProperty("--long", length);
    strip.querySelector(".exact").textContent = show(share);
    strip.querySelector(".whole").textContent = whole[slot.dataset.person].toLocaleString("en-IN");
    if (strip.matches(".is-yours")) continue;
    strip.classList.toggle("is-nil", share === 0);
    strip.disabled = share === 0;
    strip.querySelector(".word").textContent = share ? "owes you" : "no share";
    nameStrip(strip);
  }
  drawSettled();
}

function sway(strip) {
  strip.classList.remove("sway");
  void strip.offsetWidth;
  strip.classList.add("sway");
}

function drawSettled() {
  const owing = slots.filter((slot) => slot.querySelector('button.strip[aria-pressed="false"]:not(:disabled)'));
  table.classList.toggle("is-square", owing.length === 0);
  return owing.length === 0;
}

table.addEventListener("click", (event) => {
  const face = event.target.closest(".had");
  if (face) {
    press(face, !isPressed(face));
    // A new split starts with nobody paid.
    for (const strip of table.querySelectorAll("button.strip")) press(strip, false);
    drawBill();
    const { person } = face.dataset;
    const amount = table.querySelector(`.slot[data-person="${person}"] .exact`).textContent;
    const name = table.querySelector(`.slot[data-person="${person}"] .name`).textContent;
    status.textContent = name === "You" ? `Your share is ₹${amount}` : `${name}’s share is ₹${amount}`;
    return;
  }
  if (event.target.closest(".again")) {
    items.forEach((item, place) => {
      for (const button of item.querySelectorAll(".had")) press(button, opening[place].includes(button));
    });
    for (const strip of table.querySelectorAll("button.strip")) press(strip, false);
    drawBill();
    table.querySelector("button.strip").focus({ preventScroll: true });
    status.textContent = "The bill is back as it was.";
    return;
  }
  const strip = event.target.closest(".slot")?.querySelector("button.strip:not(:disabled)");
  if (!strip) return;
  press(strip, !isPressed(strip));
  nameStrip(strip);
  if (drawSettled()) status.textContent = "All square.";
});
drawBill();

// The scanner: the slider's place is how much of the bill has been read.
const stage = document.querySelector(".stage");
const scan = stage.querySelector("input");
const SCAN_MS = 1500;
const SCAN_REST = 56;
let sweep = 0;

function drawScan() {
  stage.style.setProperty("--at", `${scan.valueAsNumber}%`);
  scan.setAttribute("aria-valuetext", `${scan.valueAsNumber}% read`);
}

/** Reads across the bill once, then rests part way so both sides show. Touching the scanner stops it. */
function sweepOnce() {
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / SCAN_MS);
    stage.style.setProperty("--at", `${SCAN_REST * (1 - (1 - t) ** 3)}%`);
    if (t < 1) sweep = requestAnimationFrame(step);
    else {
      scan.value = SCAN_REST;
      drawScan();
    }
  };
  sweep = requestAnimationFrame(step);
}
scan.addEventListener("input", () => {
  cancelAnimationFrame(sweep);
  drawScan();
});

// Dragging is done by hand, not by the slider: a finger has to move sideways first, so scrolling past never moves it.
const DRAG_SLOP = 6;
let held = null;

function dragTo(x) {
  cancelAnimationFrame(sweep);
  const { left, width } = stage.getBoundingClientRect();
  scan.value = Math.min(100, Math.max(0, ((x - left) / width) * 100));
  drawScan();
}
function letGo() {
  held = null;
  stage.classList.remove("is-held");
}
function hold() {
  held.moving = true;
  stage.setPointerCapture(held.id);
  stage.classList.add("is-held");
}
stage.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || !event.isPrimary) return;
  held = { id: event.pointerId, x: event.clientX, moving: false };
  if (event.pointerType !== "mouse") return;
  event.preventDefault();
  hold();
  dragTo(event.clientX);
});
stage.addEventListener("pointermove", (event) => {
  if (held?.id !== event.pointerId) return;
  if (!held.moving && Math.abs(event.clientX - held.x) > DRAG_SLOP) hold();
  if (held.moving) dragTo(event.clientX);
});
stage.addEventListener("pointerup", (event) => {
  if (held?.id === event.pointerId && !held.moving) dragTo(event.clientX);
  letGo();
});
stage.addEventListener("pointercancel", letGo);
drawScan();

// The knot: every line is a curve whose bend shrinks to nothing as it's untangled.
const knot = document.querySelector(".knot");
const debts = [...knot.querySelectorAll(".debt")].map((path) => ({
  path,
  ends: path.dataset.ends.split(" ").map(Number),
  bend: path.dataset.bend.split(" ").map(Number),
}));
const UNTANGLE_MS = 900;
let slack = 1;
let frame = 0;

function drawKnot() {
  for (const { path, ends: [x1, y1, x2, y2], bend: [bx, by] } of debts) {
    const at = (part, side) =>
      `${x1 + (x2 - x1) * part + bx * side * slack} ${y1 + (y2 - y1) * part + by * side * slack}`;
    path.setAttribute("d", `M${x1} ${y1} C${at(1 / 3, 1)} ${at(2 / 3, -1)} ${x2} ${y2}`);
  }
}

const web = knot.querySelector(".web");
const tangled = web.getAttribute("aria-label");
knot.querySelector(".untangle").addEventListener("click", () => {
  const target = knot.classList.toggle("is-solved") ? 0 : 1;
  web.setAttribute("aria-label", target ? tangled : web.dataset.solved);
  cancelAnimationFrame(frame);
  if (still()) {
    slack = target;
    drawKnot();
    return;
  }
  const from = slack;
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / UNTANGLE_MS);
    // Pulled tight, with a small twang at the end.
    slack = target + (from - target) * Math.exp(-6 * t) * Math.cos(9 * t) * (1 - t);
    drawKnot();
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
});

// The invite opens the app's own join screen: pick yourself, then "That's me" answers in the chat.
const invite = document.querySelector(".invite");
const join = document.querySelector(".join");
const reply = document.querySelector(".reply");
const person = join.querySelector(".person");
const thatsMe = join.querySelector(".thats-me");

function pick(on) {
  press(person, on);
  join.classList.toggle("is-picked", on);
  thatsMe.disabled = !on;
}
invite.addEventListener("click", () => {
  pick(false);
  reply.hidden = true;
  join.showModal();
  person.focus({ focusVisible: false });
});
person.addEventListener("click", () => pick(!isPressed(person)));
join.querySelector(".shut").addEventListener("click", () => join.close());
join.addEventListener("click", (event) => {
  if (event.target === join) join.close();
});
thatsMe.addEventListener("click", () => {
  join.close();
  reply.hidden = false;
});

// The scanner reads, the chat arrives and the zero closes the first time each is seen.
if (!still()) {
  const seen = new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        target.classList.add("is-seen");
        if (target === stage) sweepOnce();
        seen.unobserve(target);
      }
    },
    { threshold: 0.4 },
  );
  for (const [selector, name] of [[".chat", "will-show"], [".nil", "will-meet"]]) {
    const target = document.querySelector(selector);
    target.classList.add(name);
    seen.observe(target);
  }
  stage.style.setProperty("--at", "0%");
  seen.observe(stage);
}
