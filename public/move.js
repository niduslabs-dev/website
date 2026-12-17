/**
 * Moving between the home page and an app's page (move.css holds the motion). Names the app's room, its icon and the
 * home page's dot on the page being left and the page arriving. Only what is in view is named, so nothing flies in from
 * off screen. Loaded in the head without defer: the browser asks before the page first shows.
 */
(() => {
  const APPS = ["splito", "drop", "pane", "device"];
  const ROOM_IN_VIEW = 0.25; // how much of a room must show for it to grow or be returned to
  const root = document.documentElement;
  let named = [];

  /** The app a page is about, "home", or undefined for any other page. */
  const pageOf = (url) => {
    if (!url) return undefined;
    const path = new URL(url, location.href).pathname.replace(/\/(index\.html)?$/, "");
    return path === "" ? "home" : APPS.find((app) => path === `/${app}`);
  };
  const here = pageOf(location.href);

  /** How much of an element is on screen, from 0 to 1. */
  const shown = (element) => {
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height) return 0;
    const width = Math.min(box.right, innerWidth) - Math.max(box.left, 0);
    const height = Math.min(box.bottom, innerHeight) - Math.max(box.top, 0);
    return (Math.max(width, 0) * Math.max(height, 0)) / (box.width * Math.min(box.height, innerHeight));
  };

  function name(element, as, least = 1) {
    if (!element || shown(element) < least) return false;
    element.style.viewTransitionName = as;
    named.push(element);
    return true;
  }

  function clear() {
    for (const element of named) element.style.viewTransitionName = "";
    named = [];
    for (const key of ["moving", "room", "app"]) delete root.dataset[key];
  }

  /** Names what travels on this page, for the app at the other end or this page's own. */
  function mark(app) {
    if (here !== "home") return name(document.querySelector(".brand img"), "icon");
    const room = document.querySelector(`.room.${app}`);
    if (!name(room, "room", ROOM_IN_VIEW)) return;
    name(room.querySelector(".icon"), "icon");
    name(document.querySelector(".dot"), "dot");
  }

  /** The app a move is about, when it is between the home page and that app's page. */
  function appOf(other) {
    if (here === "home") return other === "home" ? undefined : other;
    return other === "home" ? here : undefined;
  }

  addEventListener("pageswap", (event) => {
    clear();
    if (!event.viewTransition) return;
    const app = appOf(pageOf(event.activation?.entry?.url));
    if (!app) return event.viewTransition.skipTransition();
    mark(app);
    event.viewTransition.finished.catch(() => {}).then(clear);
  });

  addEventListener("pagereveal", async (event) => {
    clear();
    const move = event.viewTransition;
    if (!move) return;
    // Safari before 26.2 doesn't say where a visit came from. The home page has already opened the right room.
    const open = APPS.find((app) => document.querySelector(`.room.open.${app}`));
    const from = globalThis.navigation?.activation?.from?.url;
    const app = appOf(from ? pageOf(from) : here === "home" ? open : "home");
    if (!app) return move.skipTransition();
    root.dataset.moving = "";
    root.dataset.app = app;
    mark(app);
    move.finished.catch(() => {}).then(clear);
    try {
      await move.ready;
    } catch {
      return;
    }
    // The browser's own box for the room, in the transition's coordinates, whichever page it is on.
    const box = getComputedStyle(root, "::view-transition-group(room)");
    if (!Number.parseFloat(box.width)) return;
    const { e: x, f: y } = new DOMMatrix(box.transform);
    const sizes = { x: `${x}px`, y: `${y}px`, w: box.width, h: box.height };
    for (const [side, size] of Object.entries(sizes)) root.style.setProperty(`--room-${side}`, size);
    root.dataset.room = here === "home" ? "out" : "in";
  });
})();
