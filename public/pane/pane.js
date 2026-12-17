// Pane's Inspect layout and Measure, working on the page itself and on the emulator screen pictured in it.
(() => {
  // The device's screen inside the window capture, in percent, and the views on it in dp (from uiautomator dump).
  const SCREEN = {
    left: 8.725, top: 6.744, width: 82.438, height: 86.301, dp: 411.43, dpTall: 914.29, density: 2.625,
    views: [
      { type: "ViewGroup", x: 0.0, y: 0.0, w: 411.43, h: 282.29 },
      { type: "Button", x: 16.0, y: 56.0, w: 44.19, h: 44.19, label: "Back" },
      { type: "Button", x: 273.14, y: 56.0, w: 70.1, h: 44.19, label: "Invite" },
      { type: "Button", x: 351.24, y: 56.0, w: 44.19, h: 44.19, label: "Group settings" },
      { type: "View", x: 16.0, y: 118.1, w: 285.71, h: 38.1, label: "Ananya’s wedding" },
      { type: "ViewGroup", x: 317.33, y: 118.48, w: 78.1, h: 77.71 },
      { type: "Button", x: 16.0, y: 170.29, w: 379.43, h: 28.19, label: "5 people. Opens members." },
      { type: "Button", x: 16.0, y: 208.38, w: 133.71, h: 40.0, label: "₹1.99 L spent. Shows spending by week." },
      { type: "ViewGroup", x: 16.0, y: 264.38, w: 379.43, h: 133.71 },
      { type: "TextView", x: 32.38, y: 280.76, w: 227.81, h: 19.43, label: "You owe" },
      { type: "TextView", x: 32.38, y: 302.1, w: 227.81, h: 35.43, label: "₹24,509.00" },
      { type: "Button", x: 272.0, y: 287.24, w: 107.05, h: 43.81, label: "Settle up" },
      { type: "Button", x: 32.38, y: 349.71, w: 346.67, h: 43.81, label: "4 payments settle the group. Opens group balances." },
      { type: "TextView", x: 16.0, y: 425.9, w: 78.86, h: 16.76, label: "WED DEC 2" },
      { type: "TextView", x: 16.0, y: 516.57, w: 93.71, h: 16.76, label: "MON NOV 30" },
      { type: "TextView", x: 16.0, y: 665.14, w: 83.81, h: 16.76, label: "SAT NOV 28" },
      { type: "Button", x: 0.0, y: 446.86, w: 411.43, h: 57.9, label: "Open Cab back from the station" },
      { type: "ViewGroup", x: 16.0, y: 456.0, w: 40.0, h: 40.0 },
      { type: "TextView", x: 68.19, y: 456.38, w: 195.43, h: 20.19, label: "Cab back from the station" },
      { type: "TextView", x: 68.19, y: 478.48, w: 32.38, h: 17.14, label: "Krrish" },
      { type: "TextView", x: 103.24, y: 478.48, w: 82.29, h: 17.14, label: "paid ₹840.00" },
      { type: "TextView", x: 340.19, y: 458.67, w: 55.24, h: 13.71, label: "your share" },
      { type: "TextView", x: 334.1, y: 473.14, w: 61.71, h: 19.43, label: "₹210.00" },
      { type: "Button", x: 0.0, y: 537.52, w: 411.43, h: 57.9, label: "Open Mehendi decor contribution" },
      { type: "ViewGroup", x: 16.0, y: 546.67, w: 40.0, h: 40.0 },
      { type: "TextView", x: 68.19, y: 547.05, w: 211.43, h: 20.19, label: "Mehendi decor contribution" },
      { type: "TextView", x: 68.19, y: 569.14, w: 29.71, h: 17.14, label: "Rudy" },
      { type: "TextView", x: 100.57, y: 569.14, w: 98.29, h: 17.14, label: "paid ₹10,630.00" },
      { type: "TextView", x: 340.19, y: 549.33, w: 55.24, h: 13.71, label: "your share" },
      { type: "TextView", x: 320.0, y: 563.81, w: 75.81, h: 19.43, label: "₹2,126.00" },
      { type: "Button", x: 0.0, y: 595.43, w: 411.43, h: 57.9, label: "Open Haldi breakfast" },
      { type: "ViewGroup", x: 16.0, y: 604.57, w: 40.0, h: 40.0 },
      { type: "TextView", x: 68.19, y: 604.95, w: 115.05, h: 20.19, label: "Haldi breakfast" },
      { type: "TextView", x: 68.19, y: 627.05, w: 32.38, h: 17.14, label: "Krrish" },
      { type: "TextView", x: 103.24, y: 627.05, w: 91.43, h: 17.14, label: "paid ₹3,720.00" },
      { type: "TextView", x: 340.19, y: 607.24, w: 55.24, h: 13.71, label: "your share" },
      { type: "TextView", x: 334.1, y: 621.71, w: 61.71, h: 19.43, label: "₹744.00" },
      { type: "Button", x: 0.0, y: 686.1, w: 411.43, h: 57.9, label: "Open Wedding gift — dinner set" },
      { type: "ViewGroup", x: 16.0, y: 695.24, w: 40.0, h: 40.0 },
      { type: "TextView", x: 68.19, y: 695.62, w: 194.67, h: 20.19, label: "Wedding gift — dinner set" },
      { type: "TextView", x: 68.19, y: 717.71, w: 32.38, h: 17.14, label: "Krrish" },
      { type: "TextView", x: 103.24, y: 717.71, w: 102.86, h: 17.14, label: "paid ₹25,000.00" },
      { type: "TextView", x: 340.19, y: 697.9, w: 55.24, h: 13.71, label: "your share" },
      { type: "TextView", x: 320.0, y: 712.38, w: 75.81, h: 19.43, label: "₹6,250.00" },
      { type: "Button", x: 0.0, y: 744.0, w: 411.43, h: 57.9, label: "Open Safas & accessories" },
      { type: "ViewGroup", x: 16.0, y: 753.14, w: 40.0, h: 40.0 },
      { type: "TextView", x: 68.19, y: 753.52, w: 151.62, h: 20.19, label: "Safas & accessories" },
      { type: "TextView", x: 68.19, y: 775.62, w: 35.43, h: 17.14, label: "Sohail" },
      { type: "TextView", x: 106.29, y: 775.62, w: 92.57, h: 17.14, label: "paid ₹4,940.00" },
      { type: "TextView", x: 340.19, y: 755.81, w: 55.24, h: 13.71, label: "your share" },
      { type: "TextView", x: 334.1, y: 770.29, w: 61.71, h: 19.43, label: "₹741.00" },
      { type: "Button", x: 16.0, y: 826.29, w: 379.43, h: 56.0, label: "Add an expense to Ananya’s wedding" },
    ],
  };
  const TARGETS = "h1,h2,h3,p,a,button,kbd,dt,dd,img,svg,.crop,.window";
  const SNAP = 7; // how near an edge must be to pull the line
  const AXIS = 4; // degrees within which a line turns level or upright
  const MOVED = 4; // a shorter drag is a click
  const root = document.documentElement;
  const marks = document.querySelector(".marks");
  const word = document.querySelector("#word");
  const win = document.querySelector("#window");
  const touch = matchMedia("(hover: none)");
  const stacked = matchMedia("(max-width: 60rem)"); // the window sits under the words
  let tool = "inspect";
  let pinned = null;
  let line = null;

  const add = (kind, x, y, w, h, text) => {
    const el = document.createElement("div");
    el.className = kind;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    if (w != null) el.style.width = `${w}px`;
    if (h != null) el.style.height = `${h}px`;
    if (text != null) el.textContent = text;
    marks.append(el);
    return el;
  };
  const doc = (r) => ({ x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height });
  const onDark = (el) => (el?.closest?.(".drop") ? " on-dark-ground" : "");
  const clampX = (x, w) => Math.max(6, Math.min(x, root.clientWidth - w - 6));
  const round = Math.round;

  // Where the pictured device screen is on the page, and how many px one dp is there.
  function screen() {
    const r = doc(win.getBoundingClientRect());
    const w = (r.w * SCREEN.width) / 100;
    return { x: r.x + (r.w * SCREEN.left) / 100, y: r.y + (r.h * SCREEN.top) / 100, w, h: (r.h * SCREEN.height) / 100, scale: w / SCREEN.dp };
  }
  const viewRect = (v, s = screen()) => ({ x: s.x + v.x * s.scale, y: s.y + v.y * s.scale, w: v.w * s.scale, h: v.h * s.scale });
  const inside = (r, x, y) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

  // The smallest device view under the pointer, or the page element there.
  function find(x, y) {
    const el = document.elementFromPoint(x - scrollX, y - scrollY);
    if (!el || el.closest(".pill,.marks")) return null;
    if (win.contains(el)) {
      const s = screen();
      const hits = SCREEN.views.filter((v) => inside(viewRect(v, s), x, y));
      hits.sort((a, b) => a.w * a.h - b.w * b.h);
      if (hits[0]) return { view: hits[0] };
      return inside(s, x, y) ? null : { el: win }; // a gap between views is no view
    }
    const hit = el.closest(TARGETS);
    return hit ? { el: hit.closest(".crop") ?? hit.closest("svg")?.parentElement ?? hit } : null;
  }

  function describe(target) {
    if (target.view) {
      const v = target.view;
      const s = screen();
      return { r: viewRect(v, s), box: s, size: `${round(v.w)} × ${round(v.h)} dp`, left: round(v.x), right: round(SCREEN.dp - v.x - v.w), above: round(v.y), below: round(SCREEN.dpTall - v.y - v.h), dark: "",
        rows: [...(v.label ? [["Label", v.label.length > 26 ? `${v.label.slice(0, 25)}…` : v.label]] : []), ["Type", v.type], ["Frame", `x ${round(v.x)}, y ${round(v.y)}, ${round(v.w)} × ${round(v.h)} dp`], ["Pixels", `${round(v.w * SCREEN.density)} × ${round(v.h * SCREEN.density)} px`]] };
    }
    const r = doc(target.el.getBoundingClientRect());
    const tag = target.el.tagName.toLowerCase();
    const type = getComputedStyle(target.el);
    const text = !["img", "figure", "div"].includes(tag);
    return { r, box: { x: 0, y: 0, w: root.clientWidth, h: root.scrollHeight }, size: `${round(r.w)} × ${round(r.h)} px`, left: round(r.x), right: round(root.clientWidth - r.x - r.w), dark: onDark(target.el),
      rows: [["Type", tag], ["Frame", `x ${round(r.x)}, y ${round(r.y)}, ${round(r.w)} × ${round(r.h)} px`], ...(text ? [["Text", `${type.fontFamily.split(",")[0].replaceAll('"', "")} ${type.fontWeight}, ${round(parseFloat(type.fontSize))} px`]] : [])] };
  }

  function guide(x1, x2, y, label, dark, from = 0) {
    if (x2 - x1 < 2) return;
    add(`guide${dark}`, x1, y - 1, x2 - x1);
    const chip = add("chip", 0, y, null, null, label);
    const w = chip.offsetWidth;
    chip.style.left = `${Math.max(clampX((x1 + x2 - w) / 2, w), from)}px`;
    chip.style.top = `${y + 7}px`;
  }

  function guideUp(x, y1, y2, label) {
    if (y2 - y1 < 2) return;
    add("guide up", x - 1, y1, null, y2 - y1);
    add("chip along", x + 8, (y1 + y2) / 2, null, null, label);
  }

  function drawInspect(target, full) {
    const d = describe(target);
    const { r } = d;
    add(`outline${target.view ? "" : " on-page"}${d.dark}`, r.x, r.y, r.w, r.h);
    const mid = r.y + r.h / 2;
    if (full || target.view) {
      guide(d.box.x, r.x, mid, d.left, d.dark, d.box.x + 4);
      guide(r.x + r.w, d.box.x + d.box.w, mid, d.right, d.dark);
    }
    if (full && target.view && !d.left && !d.right) {
      guideUp(r.x + r.w / 2, d.box.y, r.y, d.above);
      guideUp(r.x + r.w / 2, r.y + r.h, d.box.y + d.box.h, d.below);
    }
    const chip = add("chip", r.x, 0, null, null, d.size);
    const above = r.y - chip.offsetHeight - 5;
    const under = r.h < innerHeight / 4 ? r.y + r.h + 5 : r.y + 5;
    chip.style.left = `${clampX(r.x, chip.offsetWidth)}px`;
    chip.style.top = `${above > scrollY + 4 ? above : under}px`;
    if (!full) return;
    const card = add("card", 0, 0);
    for (const [key, value] of d.rows) {
      const b = document.createElement("b");
      b.textContent = key;
      const span = document.createElement("span");
      span.textContent = value;
      card.append(b, span);
    }
    const below = Math.max(r.y + r.h + 12, mid + 36); // clear of the outline and of the distances under the guide
    const bottom = scrollY + innerHeight - 84; // the toolbar's top
    const over = r.y - card.offsetHeight - 34;
    card.style.left = `${clampX(r.x + Math.min(24, r.w / 4), card.offsetWidth)}px`;
    card.style.top = `${below + card.offsetHeight < bottom ? below : over > scrollY ? over : below}px`;
    // A distance on an upright guide slides along it, out from under the card.
    const box = card.getBoundingClientRect();
    marks.querySelectorAll(".along").forEach((label) => {
      const l = label.getBoundingClientRect();
      if (l.right < box.left || l.left > box.right || l.bottom < box.top || l.top > box.bottom) return;
      const up = l.top - (l.bottom - box.top) - 5;
      const down = l.top + (box.bottom - l.top) + 5;
      label.style.top = `${scrollY + (box.top + scrollY > r.y ? down : up)}px`;
    });
  }

  // The picture the page opens with: the word's size, and the distance from it to the window.
  function drawOpening() {
    const w = doc(word.getBoundingClientRect());
    const p = doc(win.getBoundingClientRect());
    add("outline on-page", w.x, w.y, w.w, w.h);
    const chip = add("chip", w.x, w.y, null, null, `${round(w.w)} × ${round(w.h)} px`);
    chip.style.top = `${w.y - chip.offsetHeight - 5}px`;
    if (p.x > w.x + w.w) {
      const y = w.y + w.h * 0.62;
      guide(w.x + w.w, p.x, y, round(p.x - w.x - w.w), "");
    }
  }

  function edges() {
    const xs = [];
    const ys = [];
    const push = (r) => { xs.push(r.x, r.x + r.w); ys.push(r.y, r.y + r.h); };
    document.querySelectorAll(TARGETS).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width && r.bottom > 0 && r.top < innerHeight && !el.closest(".pill")) push(doc(r));
    });
    const s = screen();
    SCREEN.views.forEach((v) => push(viewRect(v, s)));
    return { xs, ys };
  }
  const near = (value, list) => list.reduce((best, n) => (Math.abs(n - value) < Math.abs(best - value) ? n : best), Infinity);
  const snap = (p, e) => {
    const x = near(p.x, e.xs);
    const y = near(p.y, e.ys);
    return { x: Math.abs(x - p.x) <= SNAP ? x : p.x, y: Math.abs(y - p.y) <= SNAP ? y : p.y };
  };
  function snapEnd(a, p, e, lock) {
    const b = snap(p, e);
    const angle = (Math.atan2(Math.abs(b.y - a.y), Math.abs(b.x - a.x)) * 180) / Math.PI;
    if (angle <= AXIS || (lock && angle <= 45)) b.y = a.y;
    else if (angle >= 90 - AXIS || lock) b.x = a.x;
    return b;
  }

  function drawLine() {
    const { a, b } = line;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const s = screen();
    const el = add("ruled", a.x, a.y - 1, length);
    el.style.transform = `rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad)`;
    const onDevice = inside(s, a.x, a.y) && inside(s, b.x, b.y);
    const dp = length / s.scale;
    const upright = Math.abs(b.y - a.y) > Math.abs(b.x - a.x);
    const chip = add("chip", 0, 0, null, null, onDevice ? `${round(dp)} dp · ${round(dp * SCREEN.density)} px` : `${round(length)} px`);
    chip.style.left = `${clampX((a.x + b.x) / 2 + (upright ? 10 : -chip.offsetWidth / 2), chip.offsetWidth)}px`;
    chip.style.top = `${(a.y + b.y) / 2 + (upright ? -chip.offsetHeight / 2 : 11)}px`;
  }

  let hovered = null;
  let grab = null; // where a drag of the file began
  let swallow = false; // the next click ends a drag, so it isn't a click
  let opening = true;
  function draw() {
    marks.replaceChildren();
    if (tool === "off") return;
    if (line) return line.live && line.travel <= MOVED ? undefined : drawLine();
    if (tool === "measure") return;
    if (pinned) drawInspect(pinned, true);
    else if (opening && !hovered) drawOpening();
    if (hovered && !(pinned && hovered.el === pinned.el && hovered.view === pinned.view)) drawInspect(hovered, false);
  }

  function pick(next) {
    tool = next;
    root.dataset.toolOn = tool;
    pinned = hovered = line = null;
    opening = tool === "inspect" && scrollY < innerHeight / 2;
    document.querySelectorAll("[data-tool]").forEach((b) => b.dataset.tool !== "off" && b.setAttribute("aria-pressed", b.dataset.tool === tool));
    document.querySelector(".done").disabled = tool === "off";
    draw();
  }
  document.querySelectorAll("[data-tool]").forEach((b) => b.addEventListener("click", () => {
    pick(b.dataset.tool === tool ? "off" : b.dataset.tool);
    if (b.matches(".done")) document.querySelector('[data-tool="inspect"]').focus({ preventScroll: true });
  }));
  // Esc undoes one thing: the file being held, else the line or pin, else the tool.
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (grab || target.classList.contains("is-held")) {
      release();
      return hold(false);
    }
    if (tool === "off") return;
    swallow = !!line?.live; // the button is still down: its click belongs to the drag just cancelled
    pick(pinned || line ? tool : "off");
  });

  // Inspect: hovering outlines, a click on anything that isn't a link or button pins it.
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    if (line?.live) { line.travel = Math.max(line.travel, Math.hypot(e.pageX - line.from.x, e.pageY - line.from.y)); line.b = snapEnd(line.a, { x: e.pageX, y: e.pageY }, line.edges, e.shiftKey); return draw(); }
    if (tool !== "inspect") return;
    const next = grab ? null : find(e.pageX, e.pageY);
    if (next?.el === hovered?.el && next?.view === hovered?.view) return;
    hovered = next;
    if (next) opening = false;
    draw();
  });
  document.addEventListener("pointerleave", () => { hovered = null; draw(); });
  document.addEventListener("click", (e) => {
    if (swallow) { e.preventDefault(); e.stopPropagation(); swallow = false; return; }
    if (tool !== "inspect" || e.target.closest("a,button") || !getSelection().isCollapsed) return;
    const next = find(e.pageX, e.pageY);
    opening = false;
    pinned = next && !(pinned && pinned.el === next.el && pinned.view === next.view) ? next : null;
    hovered = null;
    draw();
  }, true);
  document.addEventListener("focusin", (e) => {
    if (tool !== "inspect" || !e.target.matches(":focus-visible") || e.target.closest(".pill,.skip")) return;
    hovered = { el: e.target };
    opening = false;
    draw();
  });

  // Measure: a drag draws the line. A click that doesn't move is still a click, so links work.
  addEventListener("pointerdown", (e) => {
    if (tool !== "measure" || e.button !== 0 || e.pointerType === "touch" || e.target.closest(".pill,.apk")) return;
    const list = edges();
    const a = snap({ x: e.pageX, y: e.pageY }, list);
    line = { a, b: a, edges: list, live: true, from: { x: e.pageX, y: e.pageY }, travel: 0 };
  });
  addEventListener("pointerup", () => {
    setTimeout(() => { swallow = false; }); // only the click this drag makes is swallowed
    if (!line?.live) return;
    line.live = false;
    // The pointer's own travel decides, not the line's: snapping can move an end further than the hand did.
    if (line.travel > MOVED) swallow = true;
    else line = null;
    draw();
  });
  addEventListener("pointercancel", () => { line = null; draw(); });
  document.addEventListener("dragstart", (e) => { if (tool === "measure" || e.target.closest(".apk")) e.preventDefault(); });

  // Drop: hold the app over the window to see what Pane says. Pressing it does the same without a drag.
  const apk = document.querySelector(".apk");
  const target = document.querySelector(".target");
  const status = document.querySelector(".try [role=status]");
  const idle = status.innerHTML;
  const [before, held] = target.querySelectorAll("img");
  // What Pane said stays written after the file is let go (`said`), though its card is gone.
  const hold = (on, said = false) => {
    target.classList.toggle("is-held", on);
    apk.setAttribute("aria-pressed", on);
    before.setAttribute("aria-hidden", on);
    held.setAttribute("aria-hidden", !on);
    if (on) status.textContent = "Pane Test 1.5.0 is an update from 1.2.0.";
    else if (!said) status.innerHTML = idle;
  };
  let dragged = false;
  apk.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return;
    grab = { x: e.pageX, y: e.pageY };
    dragged = false;
    apk.setPointerCapture(e.pointerId);
  });
  apk.addEventListener("pointermove", (e) => {
    if (!grab) return;
    if (Math.hypot(e.pageX - grab.x, e.pageY - grab.y) > MOVED) dragged = true;
    if (!dragged) return;
    apk.classList.add("dragging");
    apk.style.translate = `${e.pageX - grab.x}px ${e.pageY - grab.y}px`;
    const r = target.getBoundingClientRect();
    const over = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
    if (over !== target.classList.contains("is-held")) hold(over);
  });
  const release = () => {
    if (grab && dragged) hold(false, target.classList.contains("is-held"));
    grab = null;
    apk.classList.remove("dragging");
    apk.style.translate = "";
  };
  apk.addEventListener("pointerup", release);
  apk.addEventListener("pointercancel", release);
  held.setAttribute("aria-hidden", true);
  apk.addEventListener("click", () => { 
    if (!dragged) {
      hold(!target.classList.contains("is-held"));
      // On a phone the window is under the file: bring both into view, so a second tap puts it back.
      if (stacked.matches && target.classList.contains("is-held")) apk.scrollIntoView({ block: "start" });
    }
    dragged = false;
  });

  root.dataset.toolOn = tool;
  addEventListener("resize", () => {
    line = null; // its ends belonged to the old layout
    draw();
  });
  touch.addEventListener("change", () => { if (touch.matches && tool === "measure") pick("inspect"); });
  const start = () => {
    document.fonts.ready.then(draw);
  };
  if (document.readyState === "complete") start();
  else addEventListener("load", start);
})();
