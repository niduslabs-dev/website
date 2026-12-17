/**
 * The Drop page's two demos: the hero, where Install lets the app fall through the slot, and the two installs told
 * step by step. The page reads without this file. Every animation checks Reduce Motion when it's about to play.
 */
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Median of 5 runs, Apple M3 Pro, macOS 27.2.1, 2026-12-09 (larping/drop/benchmark.md). Only these totals are measured.
const FIREFOX = { usual: 11.39, drop: 1.41 };

/** How long one of your own steps takes in the playback. Not measured: the clock waits while it runs. */
const BEAT = 0.9;

/**
 * Each install's steps, in the order of its list on the page. `you` marks a step the person does. `work` is the share
 * of the measured time the Mac spends in a step, and the only thing the clock counts; the totals are measured, the
 * shares are not.
 */
const STORY = {
  // Download, open Finder, open the disk image, wait, drag, copy, eject, Trash.
  usual: [
    {},
    { you: true },
    { you: true },
    { work: 0.3 },
    { you: true },
    { work: 0.65 },
    { you: true, work: 0.05 },
    { you: true },
  ],
  // Download, Drop's panel (the app is made ready behind it), Install, done.
  drop: [{}, { work: 1 }, { you: true }, {}],
};

/** Where an install is after `seconds` of playback: its step, what the clock reads, and whether it has finished. */
function moment(side, seconds) {
  let left = seconds;
  let clock = 0;
  for (const [step, { you, work }] of STORY[side].entries()) {
    const busy = (work ?? 0) * FIREFOX[side];
    const pause = you || !work ? BEAT : 0;
    if (left < pause + busy)
      return {
        step,
        clock: clock + Math.max(0, left - pause),
        part: busy ? Math.max(0, left - pause) / busy : 0,
        done: false,
      };
    left -= pause + busy;
    clock += busy;
  }
  return { step: STORY[side].length - 1, clock: FIREFOX[side], part: 1, done: true };
}
/** How full a progress bar looks when its step is opened by hand. */
const RESTING_PART = 0.6;

/** The step each desktop shows before anyone plays it: the drag everyone knows, and Drop finished. */
const RESTING = { usual: 4, drop: 3 };

/** The steps where the pointer travels somewhere and presses. */
const CLICKS = { usual: [1, 2, 6], drop: [2] };

// Where the pointer and the download sit at each step, in the scene's own 640 x 400 units.
const POINTER = {
  usual: [
    [500, 250],
    [404, 362],
    [236, 124],
    [236, 124],
    [386, 188],
    [446, 178],
    [520, 138],
    [446, 310],
  ],
  drop: [
    [500, 280],
    [500, 280],
    [574, 232],
    [574, 232],
  ],
};
const DOWNLOAD = {
  usual: [
    [388, 336],
    [388, 336],
    [388, 336],
    [388, 336],
    [388, 336],
    [388, 336],
    [388, 336],
    [431, 304],
  ],
  drop: [
    [388, 336],
    [388, 336],
    [388, 336],
    [431, 304],
  ],
};

/** A soft landing: overshoots a touch, then settles. */
const SPRING = CSS.supports("transition-timing-function", "linear(0, 1)")
  ? "linear(0,.009,.035 2.1%,.141,.281 6.7%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1)"
  : "ease-out";
const EASE_OUT = "cubic-bezier(.2,.8,.2,1)";
const EASE_IN_OUT = "cubic-bezier(.45,0,.15,1)";
/** The pointer arrives, presses, and only then does anything happen. */
const TRAVEL_MS = 420;

const move = (x, y, scale = 1) => `translate(${x}px,${y}px) scale(${scale})`;

/**
 * The motion a step brings in, as pieces, keyframes and timing. Each says what caused it: a download falls into its
 * folder, the app travels with the pointer, a finished download drops into the Trash. `from` is where the pointer is
 * at that moment, so it always sets off from where it was last seen.
 */
const ENTRANCES = {
  usual: {
    0: (svg) => arrive(svg),
    4: (svg, from) => {
      // Over to the app first, then across with it.
      const total = 860;
      const reach = 0.3;
      svg
        .querySelector("[data-pointer]")
        .animate(
          [
            { transform: from, easing: EASE_IN_OUT },
            { transform: move(208, 174), offset: reach, easing: EASE_IN_OUT },
            { transform: move(386, 188) },
          ],
          { duration: total },
        );
      svg
        .querySelector("[data-ghost]")
        .animate([{ transform: move(168, 132) }, { transform: move(346, 146) }], {
          duration: total * (1 - reach),
          delay: total * reach,
          fill: "backwards",
          easing: EASE_IN_OUT,
        });
    },
    // A press on the disk opens its menu, then the pointer goes down to Eject.
    6: (svg, from) =>
      svg
        .querySelector("[data-pointer]")
        .animate(
          [
            { transform: from, easing: EASE_IN_OUT },
            { transform: move(572, 64), offset: 0.38 },
            { transform: move(572, 64), offset: 0.58, easing: EASE_IN_OUT },
            { transform: move(520, 138) },
          ],
          { duration: 1000 },
        ),
    7: (svg, from) => bin(svg, [166, 98], from),
  },
  drop: {
    0: (svg) => arrive(svg),
    1: (svg) =>
      svg.querySelector("[data-on='1 2']").animate(
        [
          { transform: "translateX(90px)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 460, easing: EASE_OUT },
      ),
    3: (svg) => bin(svg, [385, 332]),
  },
};

function arrive(svg) {
  svg
    .querySelector("[data-download]")
    .animate(
      [
        { transform: move(388, 70), opacity: 0 },
        { opacity: 1, offset: 0.2 },
        { transform: move(388, 336) },
      ],
      { duration: 480, easing: "cubic-bezier(.5,0,.9,.5)" },
    );
  svg
    .querySelector("[data-folder]")
    .animate(
      [
        { transform: "none" },
        { transform: "translateY(5px)", offset: 0.25 },
        { transform: "none" },
      ],
      { duration: 520, delay: 450, easing: SPRING },
    );
}

/**
 * The download lifts out of where it was, arcs over the Trash and drops in. With `pointer` (where the pointer is) it's
 * carried there by hand: the pointer goes to the file first, then takes it across.
 */
function bin(svg, from, pointer) {
  const carry = 720;
  const reach = pointer ? 440 : 0;
  // How far through the carry the download has appeared, and is over the Trash about to fall.
  const lifted = 0.08;
  const over = 0.68;
  svg.querySelector("[data-download]").animate(
    [
      { transform: move(...from), opacity: 0 },
      { transform: move(...from), opacity: 1, offset: lifted, easing: EASE_IN_OUT },
      { transform: move(431, 286), opacity: 1, offset: over, easing: "cubic-bezier(.5,0,.9,.5)" },
      { transform: move(439, 338, 0.5), opacity: 0 },
    ],
    { duration: carry, delay: reach },
  );
  if (pointer) {
    const total = reach + carry * over;
    svg.querySelector("[data-pointer]").animate(
      [
        { transform: pointer, easing: EASE_IN_OUT },
        { transform: move(178, 118), offset: reach / total },
        {
          transform: move(178, 118),
          offset: (reach + carry * lifted) / total,
          easing: EASE_IN_OUT,
        },
        { transform: move(446, 310) },
      ],
      { duration: total },
    );
  }
  svg
    .querySelector("[data-trash]")
    .animate(
      [
        { transform: "none" },
        { transform: "translateY(5px)", offset: 0.25 },
        { transform: "none" },
      ],
      { duration: 520, delay: reach + carry - 30, easing: SPRING },
    );
}

/** Shows one step of one install: its windows, the pointer, the download, and the line in its list. */
function showStep(root, side, step) {
  const svg = root.querySelector(`.scene[data-side=${side}]`);
  if (svg.dataset.step === String(step)) return;
  const from = getComputedStyle(svg.querySelector("[data-pointer]")).transform;
  svg.dataset.step = step;
  // A window the pointer opens waits for the press.
  svg.style.setProperty("--wait", CLICKS[side].includes(step) ? `${TRAVEL_MS}ms` : "0ms");
  for (const piece of svg.querySelectorAll("[data-on]"))
    piece.classList.toggle("show", piece.dataset.on.split(" ").includes(String(step)));
  // Only a bar that's opening starts over; one that's closing stays full while it fades.
  for (const piece of svg.querySelectorAll(".show [data-bar]"))
    piece.setAttribute("width", piece.dataset.full * RESTING_PART);
  svg.querySelector("[data-pointer]").style.transform = move(...POINTER[side][step]);
  // The download shows as it lands in the Dock. After that it's in its folder, then in the Trash.
  const loose = step === 0;
  const download = svg.querySelector("[data-download]");
  download.style.transform = move(...DOWNLOAD[side][step]);
  download.style.opacity = loose ? 1 : 0;
  if (!reducedMotion() && root.dataset.ready) {
    for (const animation of svg.getAnimations({ subtree: true }))
      if (!(animation instanceof CSSTransition)) animation.cancel();
    ENTRANCES[side][step]?.(svg, from);
    if (CLICKS[side].includes(step))
      svg
        .querySelector("[data-tip]")
        .animate(
          [
            { transform: "scale(1)" },
            { transform: "scale(.78)", offset: 0.4 },
            { transform: "scale(1)" },
          ],
          { duration: 220, delay: TRAVEL_MS - 60, easing: "ease-out" },
        );
  }
  root.querySelectorAll(`[data-tale=${side}] button`).forEach((button, i) => {
    if (i !== step) return button.removeAttribute("aria-current");
    button.setAttribute("aria-current", "step");
    root.querySelector(`[data-now=${side}]`).textContent =
      button.querySelector("[data-text]").textContent;
  });
}

/** Wires a `[data-race]` block: play both installs in real time, stop, or look at any step. It rests on the final times. */
function startRace(root) {
  const sides = Object.keys(FIREFOX);
  const run = root.querySelector("[data-run]");
  const status = root.querySelector("[data-race-status]");
  let frame = 0;

  for (const side of sides) {
    const list = root.querySelector(`[data-tale=${side}]`);
    list.querySelectorAll("button").forEach((button, step) => {
      button.disabled = false;
      button.onclick = () => {
        rest();
        showStep(root, side, step);
      };
    });
  }
  const setClock = (side, seconds) => {
    root.querySelector(`[data-clock=${side}]`).textContent = seconds.toFixed(1);
  };
  /** Shows both installs after `seconds` of playback. True once both have finished. */
  function show(seconds) {
    return sides
      .map((side) => {
        const { step, clock, part, done } = moment(side, seconds);
        setClock(side, clock);
        showStep(root, side, step);
        if (!done)
          for (const piece of root.querySelectorAll(`.scene[data-side=${side}] .show [data-bar]`))
            piece.setAttribute("width", Math.max(8, piece.dataset.full * part));
        return done;
      })
      .every(Boolean);
  }
  function rest() {
    cancelAnimationFrame(frame);
    frame = 0;
    run.textContent = run.dataset.run;
    for (const side of sides) setClock(side, FIREFOX[side]);
  }
  function showResting() {
    for (const side of sides) showStep(root, side, RESTING[side]);
  }
  function play() {
    const began = performance.now();
    run.textContent = "Stop";
    status.textContent = "";
    const tick = (now) => {
      if (!show(Math.max(0, now - began) / 1000)) {
        frame = requestAnimationFrame(tick);
        return;
      }
      rest();
      status.textContent = `Firefox: ${FIREFOX.drop.toFixed(1)} seconds of work for your Mac with Drop, ${FIREFOX.usual.toFixed(1)} the usual way.`;
    };
    frame = requestAnimationFrame(tick);
  }
  run.onclick = () => {
    if (!frame) return play();
    rest();
    showResting();
  };
  // With Reduce Motion every step can still be opened from the lists, so there is nothing to play.
  run.hidden = reducedMotion();
  rest();
  showResting();
  root.dataset.ready = "true";
}

// The page's one moment: Install lets the waiting tile through the slot, and it lands in its gap in Applications.
function startSlot(stage) {
  const tile = stage.querySelector(".tile");
  const spot = stage.querySelector(".spot");
  const hint = stage.querySelector(".hint");
  const install = stage.querySelector(".install");
  const undo = stage.querySelector(".undo");
  /** A transform for the tile: how far it moved, its tilt and its size. `flat` squashes it on landing. */
  const pose = (x, y, tilt, size = 1, flat = 1) =>
    `translate(${x}px,${y}px) rotate(${tilt}deg) scale(${size},${size * flat})`;
  const rest = pose(0, 0, -13);

  /** How far the tile travels to its gap in Applications, and its size there. */
  function landing() {
    const box = spot.getBoundingClientRect(),
      home = stage.getBoundingClientRect();
    return {
      x: box.left + box.width / 2 - home.left - (tile.offsetLeft + tile.offsetWidth / 2),
      y: box.top + box.height / 2 - home.top - (tile.offsetTop + tile.offsetHeight / 2),
      size: spot.offsetWidth / tile.offsetWidth,
    };
  }

  const FALL_MS = 920;
  const front = stage.querySelector(".front"),
    glow = stage.querySelector(".glow");
  /** The slot lights up as the tile goes in, and its lip gives a little. */
  function press() {
    glow.animate([{ opacity: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }], {
      duration: 900,
      easing: "ease-in-out",
    });
    front.animate(
      [{ transform: "none" }, { transform: "translateY(.3rem)" }, { transform: "none" }],
      { duration: 340, delay: FALL_MS * 0.4, easing: "ease-out" },
    );
  }
  /** The apps beside the gap make room for the landing, nearest first. */
  function land() {
    for (const [side, push] of [
      ["left", -1],
      ["right", 1],
    ])
      stage.querySelectorAll(`.near.${side} span`).forEach((app, i) =>
        app.animate(
          [
            { transform: "none" },
            {
              transform: `translate(${(push * 0.55) / (i + 1)}rem,.2rem)`,
              easing: "cubic-bezier(.3,0,.2,1)",
              offset: 0.3,
            },
            { transform: "none" },
          ],
          { duration: 460, delay: FALL_MS * 0.68 + i * 45, easing: "ease-out" },
        ),
      );
  }
  function settle() {
    const { x, y, size } = landing();
    tile.style.transform = pose(x, y, 0, size);
    stage.dataset.state = "done";
    hint.textContent = "That’s it. Undo to go again.";
  }
  /** On a short screen the gap can sit below the fold: bring it up first, so the landing is seen. */
  function reveal() {
    const below = spot.getBoundingClientRect().bottom + spot.offsetHeight / 2 - innerHeight;
    if (below > 0) scrollBy({ top: below, behavior: reducedMotion() ? "instant" : "smooth" });
  }
  async function drop() {
    reveal();
    const { x, y, size } = landing();
    stage.dataset.state = "falling";
    hint.textContent = "Installing Pane";
    if (!reducedMotion()) {
      const high = tile.offsetHeight;
      press();
      // Breathes in, falls under gravity through the slot, straightens as it goes, lands and settles.
      const fall = tile.animate(
        [
          { transform: rest, easing: "cubic-bezier(.3,0,.3,1)" },
          {
            transform: pose(0, high * -0.07, -16),
            offset: 0.24,
            easing: "cubic-bezier(.55,0,.95,.55)",
          },
          {
            transform: pose(x * 0.5, y * 0.55, -8, (1 + size) / 2, 1.05),
            offset: 0.52,
            easing: "cubic-bezier(.3,.35,.8,.9)",
          },
          {
            transform: pose(x, y + high * size * 0.04, 0, size, 0.88),
            offset: 0.7,
            easing: "cubic-bezier(.2,.7,.3,1)",
          },
          {
            transform: pose(x, y - high * size * 0.13, 1.5, size, 1.04),
            offset: 0.83,
            easing: "cubic-bezier(.6,0,.9,.6)",
          },
          { transform: pose(x, y, 0, size, 0.97), offset: 0.94, easing: "ease-out" },
          { transform: pose(x, y, 0, size) },
        ],
        { duration: FALL_MS },
      );
      land();
      await fall.finished;
    }
    settle();
  }
  async function back() {
    const from = tile.style.transform;
    stage.dataset.state = "falling";
    hint.textContent = "Putting it back";
    tile.style.transform = rest;
    if (!reducedMotion()) {
      glow.animate([{ opacity: 0 }, { opacity: 0.7, offset: 0.5 }, { opacity: 0 }], {
        duration: 620,
      });
      await tile.animate(
        [
          { transform: from, easing: "cubic-bezier(.5,0,.2,1)" },
          {
            transform: pose(0, tile.offsetHeight * -0.06, -17),
            offset: 0.68,
            easing: "cubic-bezier(.5,0,.7,1)",
          },
          { transform: rest },
        ],
        { duration: 620 },
      ).finished;
    }
    stage.dataset.state = "ready";
    hint.textContent = "Go on, press Install.";
  }
  // The pressed button hides itself, so focus moves to its opposite, unless the person has already moved on.
  const keepFocus = (button) => {
    if (document.activeElement === document.body) button.focus({ preventScroll: true });
  };
  install.onclick = async () => {
    await drop();
    keepFocus(undo);
  };
  undo.onclick = async () => {
    await back();
    keepFocus(install);
  };
  addEventListener("resize", () => {
    if (stage.dataset.state === "done") settle();
  });
}

for (const root of document.querySelectorAll("[data-race]")) startRace(root);
for (const stage of document.querySelectorAll(".stage")) startSlot(stage);
