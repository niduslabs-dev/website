/**
 * The live release-notes pages: /drop/releases, /pane/releases and /splito/releases.
 *
 * Each request finds the app's latest release tag, fetches RELEASE_NOTES.md at
 * that tag, and renders every `## X.Y.Z` section newest first. Where both come
 * from depends on the app's `source`:
 *
 * - `github` (Drop, Pane: public repos): the tag from GitHub's
 *   `releases/latest` redirect (a plain web request, not the API, so no token
 *   and no rate limit), the file from raw.githubusercontent.com.
 * - `updates` (Splito: a private repo): the update server's
 *   `/<app>/releases/latest` and `/<app>/releases/<tag>/RELEASE_NOTES.md`,
 *   which serve the copy each production ship writes.
 *
 * A file at a tag never changes, so the page rendered for a tag is cached with
 * no expiry; only the tag lookup is repeated, at most once a minute per
 * Cloudflare location. That lookup never holds up a visitor once a page exists:
 * the page for the last known tag is answered at once and the lookup runs after
 * the response (stale-while-revalidate), so a new release shows on the request
 * after the one that finds it. The notes are untrusted input: every piece of
 * text is escaped.
 *
 * When the source can't be reached, the last page rendered is served, and
 * failing that a short fallback page. Never an error. An `updates` app with no
 * production release yet (the update server answers 404) gets a quiet empty
 * page instead, which is true for weeks before launch, unlike an outage.
 */

const ORIGIN = "https://niduslabs.dev";
const GITHUB = "https://github.com/niduslabs-dev";
const RAW = "https://raw.githubusercontent.com/niduslabs-dev";
/** The update server in production; `pnpm dev` points elsewhere with `UPDATES_ORIGIN` in `.dev.vars`. */
export const UPDATES_ORIGIN = "https://updates.niduslabs.dev";

/** Splito's store listings, the same app id and package the stores know it by. */
const SPLITO_STORES = [
  { name: "App Store", href: "https://apps.apple.com/app/id6820949431" },
  {
    name: "Google Play",
    href: "https://play.google.com/store/apps/details?id=dev.niduslabs.splito",
  },
];

/**
 * The apps with a releases page, by URL slug.
 *
 * - `name`, `icon`, `iconClass`: what the app bar shows, as on the app's own page
 *   (`mac-icon` for a Mac icon's transparent margin, `phone-icon` for a full-bleed one).
 * - `source`: where the tag and notes come from (`github` or `updates`, above).
 * - `stores`: a phone app's store links, which replace the Mac apps' Download.
 * - `noindex`: kept out of search engines (Splito's page, until launch).
 */
export const APPS = {
  drop: { name: "Drop", icon: "/drop/icon.png", iconClass: "mac-icon", source: "github" },
  pane: { name: "Pane", icon: "/pane/icon.png", iconClass: "mac-icon", source: "github" },
  splito: {
    name: "Splito",
    icon: "/splito/icon.png",
    iconClass: "phone-icon",
    source: "updates",
    stores: SPLITO_STORES,
    noindex: true,
  },
};

/** How long one tag lookup stands, so a new release shows within about a minute. */
export const TAG_TTL_SECONDS = 60;
/** What browsers and shared caches may keep a page for. Short, for the same reason. */
export const BROWSER_MAX_AGE_SECONDS = 60;
/** A rendered page at a tag never changes; the Cache API needs some lifetime, so a year. */
const FOREVER_SECONDS = 365 * 24 * 60 * 60;
/** Each request to a source gives up after this long, so an outage still answers quickly. */
export const SOURCE_TIMEOUT_MS = 5000;
/** Keeps a page out of search engines, as a header and as a meta tag. */
const NOINDEX = "noindex";
/** What `latestTag` answers, and caches, when the update server says there's no production release yet. */
const NO_RELEASE = "none";

/**
 * Prerenders a same-origin page when a visitor hovers or presses a link to it (Chromium only; Safari and
 * Firefox ignore it). Leaves out the Markdown the Splito app reads, `download` links, and every other origin
 * and scheme (store links, DMGs, mailto), which `/*` never matches. Every page carries this exact block: the
 * Content-Security-Policy allows it by its hash, and a test checks each page and the policies against it.
 */
export const SPECULATION_RULES = `<script type="speculationrules">{"prerender":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/*.md"}},{"not":{"selector_matches":"[download]"}}]},"eagerness":"moderate"}]}</script>`;

/** The body font, preloaded so text paints in it straight away. Its `@font-face` is in public/styles.css. */
const FONT_PRELOAD = `<link rel="preload" href="/fonts/manrope-v23-latin.woff2" as="font" type="font/woff2" crossorigin>`;

/**
 * Must match the default `/*` policy in public/_headers (a test checks):
 * `_headers` applies only to static assets, never to the Worker's own responses.
 */
export const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'sha256-847EZdFsX2cco7+bqj5pOFUdrNS1p98vdmlYxGOZNig='; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

const TAG_PATTERN = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const VERSION_HEADING = /^## +(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?) *$/;

/** Escapes text for HTML element content and quoted attribute values. */
export function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Reads the `## X.Y.Z` sections of a RELEASE_NOTES.md and their `- ` lines,
 * newest version first. Everything else (the intro, other headings, prose) is
 * ignored. A line loses one trailing full stop, the site's rule for release
 * notes; an ellipsis stays.
 *
 * @param {string} markdown
 * @returns {{ version: string, lines: string[] }[]}
 */
export function parseReleaseNotes(markdown) {
  const releases = [];
  let current = null;
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const heading = VERSION_HEADING.exec(line);
    if (heading) {
      current = { version: heading[1], lines: [] };
      releases.push(current);
    } else if (/^#{1,2} /.test(line)) {
      current = null;
    } else if (current && line.startsWith("- ")) {
      const text = line
        .slice(2)
        .trim()
        .replace(/(?<!\.)\.$/, "");
      if (text) current.lines.push(text);
    }
  }
  return releases.sort((a, b) => compareVersions(b.version, a.version));
}

/** Orders `X.Y.Z` versions numerically; a pre-release sorts before its release. */
export function compareVersions(a, b) {
  const [coreA, preA] = a.split("-", 2);
  const [coreB, preB] = b.split("-", 2);
  const partsA = coreA.split(".").map(Number);
  const partsB = coreB.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (partsA[i] !== partsB[i]) return partsA[i] - partsB[i];
  }
  if (preA === preB) return 0;
  if (preA === undefined) return 1;
  if (preB === undefined) return -1;
  return preA < preB ? -1 : 1;
}

function head(slug, { title, description, canonical }) {
  const robots = APPS[slug].noindex ? `\n<meta name="robots" content="${NOINDEX}">` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} · Nidus Labs</title>
<meta name="description" content="${escapeHtml(description)}">${robots}
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:image" content="${ORIGIN}/og-image.png">
<meta property="og:url" content="${canonical}">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${canonical}">
<link rel="icon" href="/${slug}/favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="/${slug}/apple-touch-icon.png">
${FONT_PRELOAD}
<link rel="stylesheet" href="/styles.css">
<link rel="stylesheet" href="/product.css">
<link rel="stylesheet" href="/releases.css">
${SPECULATION_RULES}
</head>
<body>
`;
}

const MENU_CHEVRON = `<svg class="menu-chevron" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** A Mac app's download, the DMG of its latest GitHub release. */
function dmgUrl(slug) {
  return `${GITHUB}/${slug}/releases/latest/download/${APPS[slug].name}.dmg`;
}

/** The app bar's action: a Mac app's Download, or a phone app's Get the app, which opens its page's store links. */
function barAction(slug) {
  return APPS[slug].stores
    ? { href: `/${slug}#get`, label: "Get the app", menuLabel: "Get the app" }
    : { href: dmgUrl(slug), label: "Download", menuLabel: "Download for Mac" };
}

/** The hero's buttons: the store links for a phone app, else the latest version's download. */
function heroActions(slug, latest) {
  const { stores } = APPS[slug];
  const buttons = stores
    ? stores.map(({ name, href }) => `<a class="button" href="${href}">${name}</a>`).join("")
    : `<a class="button" href="${dmgUrl(slug)}">Download ${escapeHtml(latest)}</a>`;
  return `<div class="actions">${buttons}</div>`;
}

/**
 * The top of a releases page: the skip link, the global header, then the app's sticky bar with Release notes
 * marked current (its Overview is the way back), as public/drop/index.html has it. On phones the bar's links and
 * its action fold into a popover menu; no script.
 */
function heroStart(slug) {
  const { name, icon, iconClass } = APPS[slug];
  const action = barAction(slug);
  const links = `<a href="/${slug}">Overview</a><a href="/${slug}/releases" aria-current="page">Release notes</a>`;
  return `<a class="skip" href="#content">Skip to content</a>
<div class="page">
<header class="site">
<a class="brand" href="/"><img class="mark-light" src="/mark.svg" alt=""><img class="mark-dark" src="/mark-on-dark.svg" alt="">Nidus <span>Labs</span></a>
<nav class="site" aria-label="Main"><a href="/#apps">Apps</a><a href="mailto:hello@niduslabs.dev">Contact</a></nav>
</header>
</div>
<nav class="appbar" aria-label="${name}"><div class="appbar-inner">
<span class="app-title"><img class="app-icon ${iconClass}" src="${icon}" width="28" height="28" alt="">${name}</span>
<span class="app-links">${links}</span>
<div class="app-menu"><button type="button" class="app-menu-btn" popovertarget="app-pages"><span class="vh">${name} pages, </span>Release notes${MENU_CHEVRON}</button><div class="app-menu-panel" id="app-pages" popover>${links}<hr><a class="menu-download" href="${action.href}">${action.menuLabel}</a></div></div>
<a class="button button-small" href="${action.href}">${action.label}</a>
</div></nav>
<div class="page">
<main id="content">
<section class="releases-hero">
<h1>Release notes</h1>
`;
}

/** The end of a releases page: the app's support address in the footer, as on the app's own page. */
const FOOT = `</main>

<footer class="site">
<span>© 2026 Nidus Labs</span>
<a href="mailto:support@niduslabs.dev">support@niduslabs.dev</a>
</footer>
</div>
</body>
</html>
`;

/**
 * The full releases page for one app.
 *
 * @param {keyof APPS} slug
 * @param {string} tag the latest release tag, `vX.Y.Z`; its version gets the Latest pill (and a Mac app's download button)
 * @param {{ version: string, lines: string[] }[]} releases newest first, from parseReleaseNotes
 */
export function renderReleasesPage(slug, tag, releases) {
  const { name } = APPS[slug];
  const latest = tag.replace(/^v/, "");
  const description = `Every version of ${name}, newest first, with what changed in each.`;
  const sections = releases
    .map(({ version, lines }) => {
      const id = `v${version.replaceAll(".", "-")}`;
      const pill = version === latest ? ' <span class="pill">Latest</span>' : "";
      const items = lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("");
      return `<section class="release" aria-labelledby="${escapeHtml(id)}"><h2 id="${escapeHtml(id)}">${escapeHtml(version)}${pill}</h2><ul>${items}</ul></section>\n`;
    })
    .join("");
  return (
    head(slug, {
      title: `${name} release notes`,
      description,
      canonical: `${ORIGIN}/${slug}/releases`,
    }) +
    heroStart(slug) +
    `<p class="sub">Every version of ${name}, newest first.</p>
${heroActions(slug, latest)}
</section>
<div class="releases">
${sections}</div>
` +
    FOOT
  );
}

/** A releases page with no list: the app bar and hero, then `body` (a line and its buttons). */
function heroOnlyPage(slug, body) {
  const { name } = APPS[slug];
  return (
    head(slug, {
      title: `${name} release notes`,
      description: `Every version of ${name}, newest first, with what changed in each.`,
      canonical: `${ORIGIN}/${slug}/releases`,
    }) +
    heroStart(slug) +
    `${body}
</section>
` +
    FOOT
  );
}

/**
 * The page served when the source can't be reached and nothing is cached. A Mac app's links to its GitHub
 * releases; Splito's repo is private, so its page says only that and keeps the store links.
 */
export function renderFallbackPage(slug) {
  const body =
    APPS[slug].source === "github"
      ? `<p class="sub">The release notes can't be loaded right now. They're also on GitHub.</p>
<div class="actions"><a class="button" href="${GITHUB}/${slug}/releases">Release notes on GitHub</a></div>`
      : `<p class="sub">The release notes can't be loaded right now. Try again in a minute.</p>
${heroActions(slug)}`;
  return heroOnlyPage(slug, body);
}

/** The page an `updates` app serves before its first production release: one quiet line and the store links. */
export function renderEmptyPage(slug) {
  const { name } = APPS[slug];
  return heroOnlyPage(
    slug,
    `<p class="sub">Release notes appear here once ${name} is out.</p>
${heroActions(slug)}`,
  );
}

/** Cache API keys. They live on the site's own origin but are never served directly. */
function cacheKey(slug, ...parts) {
  return new Request(
    `${ORIGIN}/__releases-cache/${slug}/${parts.map(encodeURIComponent).join("/")}`,
  );
}

/** The tag in the 302 that github.com/…/releases/latest answers, or null. */
async function githubLatestTag(slug, { fetch }) {
  const response = await fetch(`${GITHUB}/${slug}/releases/latest`, {
    method: "HEAD",
    redirect: "manual",
    headers: { "User-Agent": "niduslabs.dev" },
    signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
  });
  const location = response.headers.get("location") ?? "";
  const tag = /\/releases\/tag\/([^/?#]+)$/.exec(location)?.[1];
  return response.status === 302 && tag ? tag : null;
}

/**
 * The production version the update server answers as `vX.Y.Z` text, NO_RELEASE when it answers 404 (before
 * the first production ship), or null for any other answer.
 */
async function updatesLatestTag(slug, { fetch, updatesOrigin }) {
  const response = await fetch(`${updatesOrigin}/${slug}/releases/latest`, {
    headers: { "User-Agent": "niduslabs.dev" },
    signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
  });
  if (response.status === 404) return NO_RELEASE;
  return response.ok ? (await response.text()).trim() : null;
}

/**
 * The app's latest release tag, from its source, or NO_RELEASE when an `updates` app has none yet. Either is
 * remembered for TAG_TTL_SECONDS. Returns null when the source can't be reached or answers oddly.
 */
async function latestTag(slug, deps) {
  const { cache, waitUntil } = deps;
  const key = cacheKey(slug, "latest-tag");
  const hit = await cache.match(key);
  if (hit) return hit.text();
  let tag;
  try {
    tag =
      APPS[slug].source === "updates"
        ? await updatesLatestTag(slug, deps)
        : await githubLatestTag(slug, deps);
  } catch {
    return null;
  }
  const noRelease = tag === NO_RELEASE && APPS[slug].source === "updates";
  if (!tag || !(noRelease || TAG_PATTERN.test(tag))) return null;
  waitUntil(
    cache.put(
      key,
      new Response(tag, { headers: { "Cache-Control": `max-age=${TAG_TTL_SECONDS}` } }),
    ),
  );
  return tag;
}

/** RELEASE_NOTES.md at a tag, from the app's source, or null when it can't be fetched. */
async function releaseNotesAt(slug, tag, { fetch, updatesOrigin }) {
  const url =
    APPS[slug].source === "updates"
      ? `${updatesOrigin}/${slug}/releases/${tag}/RELEASE_NOTES.md`
      : `${RAW}/${slug}/${tag}/RELEASE_NOTES.md`;
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "niduslabs.dev" },
      signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
    });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
}

function forever(html) {
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": `max-age=${FOREVER_SECONDS}`,
    },
  });
}

function page(slug, body, status, cacheControl, method) {
  return new Response(method === "HEAD" ? null : body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": cacheControl,
      ...SECURITY_HEADERS,
      ...(APPS[slug].noindex ? { "X-Robots-Tag": NOINDEX } : {}),
    },
  });
}

/**
 * The page for one tag, or for NO_RELEASE, as long as it's already rendered for this build; else null.
 * Never fetches.
 */
async function renderedPage(slug, build, tag, { cache }) {
  if (tag === NO_RELEASE) return renderEmptyPage(slug);
  const hit = await cache.match(cacheKey(slug, "page", build, tag));
  return hit ? hit.text() : null;
}

/**
 * Renders the HTML for an app's releases page from its source: the tag (cached for a minute), then the
 * per-tag page or the notes at that tag, else the last page rendered. The empty page when the source has no
 * release yet; null when it can't be reached and nothing is cached. Whatever it renders becomes the
 * "known" tag, which `releasesHtml` answers from without waiting on the source.
 *
 * @param {string} build identifies the deployed Worker version, so a deploy that changes the markup renders afresh
 */
async function freshHtml(slug, build, deps) {
  const tag = await latestTag(slug, deps);
  const known = cacheKey(slug, "known-tag");
  if (tag === NO_RELEASE) {
    deps.waitUntil(deps.cache.put(known, forever(NO_RELEASE)));
    return renderEmptyPage(slug);
  }
  if (tag) {
    const cached = await renderedPage(slug, build, tag, deps);
    if (cached !== null) {
      deps.waitUntil(deps.cache.put(known, forever(tag)));
      return cached;
    }
    const markdown = await releaseNotesAt(slug, tag, deps);
    if (markdown !== null) {
      const html = renderReleasesPage(slug, tag, parseReleaseNotes(markdown));
      deps.waitUntil(
        Promise.all([
          deps.cache.put(cacheKey(slug, "page", build, tag), forever(html)),
          deps.cache.put(cacheKey(slug, "last"), forever(html)),
        ]).then(() => deps.cache.put(known, forever(tag))),
      );
      return html;
    }
  }
  const last = await deps.cache.match(cacheKey(slug, "last"));
  return last ? last.text() : null;
}

/**
 * The HTML for an app's releases page, stale-while-revalidate: when the page for the last known tag is
 * rendered for this build, it's answered at once and `freshHtml` runs after the response, so the visitor
 * never waits on the source; a new release then shows from the next request. With no such page (a first
 * visit, or a new deploy), it waits for `freshHtml` as before.
 */
async function releasesHtml(slug, build, deps) {
  const known = await deps.cache.match(cacheKey(slug, "known-tag"));
  const stale = known ? await renderedPage(slug, build, await known.text(), deps) : null;
  if (stale === null) return freshHtml(slug, build, deps);
  deps.waitUntil(freshHtml(slug, build, deps).catch(() => null));
  return stale;
}

/**
 * Answers GET or HEAD for /<slug>/releases.
 *
 * @param {keyof APPS} slug
 * @param {{ method: string, build: string, fetch: typeof fetch, cache: Cache, waitUntil: (p: Promise<unknown>) => void, updatesOrigin?: string }} deps
 *   `updatesOrigin` is the update server an `updates` app reads, UPDATES_ORIGIN unless given
 */
export async function serveReleases(
  slug,
  { method, build, updatesOrigin = UPDATES_ORIGIN, ...deps },
) {
  let html = null;
  try {
    html = await releasesHtml(slug, build, { ...deps, updatesOrigin });
  } catch {
    html = null;
  }
  if (html !== null) {
    return page(slug, html, 200, `public, max-age=${BROWSER_MAX_AGE_SECONDS}`, method);
  }
  // A 503 tells crawlers and caches this is temporary; the page itself is a normal, working page.
  const fallback = page(slug, renderFallbackPage(slug), 503, "no-store", method);
  fallback.headers.set("Retry-After", String(TAG_TTL_SECONDS));
  return fallback;
}
