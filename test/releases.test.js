import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";

import {
  APPS,
  SECURITY_HEADERS,
  SPECULATION_RULES,
  SPLITO_MARK_GEOMETRY,
  assetPath,
  escapeHtml,
  formatDay,
  parseReleaseNotes,
  renderEmptyPage,
  renderFallbackPage,
  renderReleasesPage,
  serveReleases,
} from "../src/releases.js";
import { unhashedReferences } from "../scripts/fingerprint.mjs";
import { ANALYTICS, ANALYTICS_BEACON_ORIGIN, ANALYTICS_SCRIPT_ORIGIN, withAnalytics } from "../src/analytics.js";
import ASSET_MANIFEST from "../dist/asset-manifest.json" with { type: "json" };

const NOTES = `# Release notes

The release workflow takes the section for the version it builds.
- Not a release line: this is the intro.

## 1.0.1

- Screenshots follow macOS's Save to setting.
- Device › Switch Emulator… (⌘E) opens the switcher
- Ends with an ellipsis...

## 1.0.2

- Newest <script>alert("x")</script> & co

## Not a version

- Ignored
`;

describe("parseReleaseNotes", () => {
  it("reads each version's lines, newest first, without the intro", () => {
    assert.deepEqual(parseReleaseNotes(NOTES), [
      { version: "1.0.2", lines: ['Newest <script>alert("x")</script> & co'] },
      {
        version: "1.0.1",
        lines: [
          "Screenshots follow macOS's Save to setting",
          "Device › Switch Emulator… (⌘E) opens the switcher",
          "Ends with an ellipsis...",
        ],
      },
    ]);
  });

  it("orders versions numerically", () => {
    const md = "## 1.0.9\n- a\n## 1.0.10\n- b\n## 1.0.10-beta.1\n- c\n";
    assert.deepEqual(
      parseReleaseNotes(md).map((r) => r.version),
      ["1.0.10", "1.0.10-beta.1", "1.0.9"],
    );
  });

  it("handles CRLF and an empty file", () => {
    assert.deepEqual(parseReleaseNotes("## 2.0.0\r\n- One.\r\n"), [
      { version: "2.0.0", lines: ["One"] },
    ]);
    assert.deepEqual(parseReleaseNotes(""), []);
  });
});

describe("renderReleasesPage", () => {
  const html = renderReleasesPage("pane", "v1.0.2", parseReleaseNotes(NOTES));

  it("escapes the notes", () => {
    assert.equal(
      escapeHtml(`<a href="x">'&'</a>`),
      "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
    );
    assert.ok(!html.includes("<script>"));
    assert.ok(html.includes("Newest &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; co"));
  });

  it("has its own title, description and canonical URL", () => {
    assert.ok(html.includes("<title>Pane release notes · Nidus Labs</title>"));
    assert.ok(
      html.includes(
        '<meta name="description" content="Every version of Pane, newest first, with what changed in each.">',
      ),
    );
    assert.ok(html.includes('<link rel="canonical" href="https://niduslabs.dev/pane/releases">'));
    for (const path of ["/styles.css", "/product.css", "/releases.css"]) {
      assert.ok(html.includes(`<link rel="stylesheet" href="${ASSET_MANIFEST[path]}">`), path);
    }
  });

  it("marks the tag's version Latest and offers its download", () => {
    assert.ok(html.includes('<h2 id="v1-0-2">1.0.2 <span class="pill">Latest</span></h2>'));
    assert.ok(html.includes('<h2 id="v1-0-1">1.0.1</h2>'));
    assert.ok(
      html.includes(
        'href="https://github.com/niduslabs-dev/pane/releases/latest/download/Pane.dmg">Download 1.0.2</a>',
      ),
    );
    assert.ok(html.indexOf("v1-0-2") < html.indexOf("v1-0-1"));
  });

  it("has the app bar with Release notes current, the skip link and its target", () => {
    for (const page of [html, renderFallbackPage("pane")]) {
      assert.ok(page.includes('<a class="skip" href="#content">Skip to content</a>'));
      assert.ok(page.includes('<main id="content">'));
      assert.ok(page.includes('<nav class="appbar" aria-label="Pane">'));
      assert.ok(
        page.includes(
          '<a href="/pane">Overview</a><a href="/pane/releases" aria-current="page">Release notes</a>',
        ),
      );
      assert.ok(
        page.includes(
          'popovertarget="app-pages"><span class="vh">Pane pages, </span>Release notes',
        ),
      );
      assert.ok(page.includes('id="app-pages" popover>'));
      assert.ok(!page.includes('class="crumb"'));
      assert.equal((page.match(/<nav /g) ?? []).length, 2);
    }
  });

  it("ends with the app's support address", () => {
    assert.ok(
      html.includes('<a href="mailto:support@niduslabs.dev">support@niduslabs.dev</a>\n</footer>'),
    );
  });

  it("has no inline styles, and no scripts but the speculation rules and Web Analytics", () => {
    for (const page of [html, renderFallbackPage("drop")]) {
      assert.equal(page.split(SPECULATION_RULES).length, 2);
      assert.ok(!/<script|<style|\sstyle=/i.test(withoutRules(page)));
    }
  });

  it("uses the self-hosted fonts, preloading the body font", () => {
    assert.ok(
      html.includes(
        '<link rel="preload" href="/fonts/manrope-v23-latin.woff2" as="font" type="font/woff2" crossorigin>',
      ),
    );
    assert.ok(!/fonts\.googleapis|fonts\.gstatic/.test(html));
  });
});

describe("Drop's releases page", () => {
  const html = renderReleasesPage("drop", "v1.0.2", parseReleaseNotes(NOTES));
  const index = readFileSync(new URL("../public/drop/index.html", import.meta.url), "utf8");

  it("uses /drop's own design, not the studio's", () => {
    for (const page of [html, renderFallbackPage("drop")]) {
      assert.deepEqual(
        [...page.matchAll(/rel="stylesheet" href="([^"]+)"/g)].map((match) => match[1]),
        [ASSET_MANIFEST["/drop/drop.css"]],
      );
      assert.ok(!page.includes('class="appbar"'));
      assert.ok(page.includes('<a class="skip" href="#content">Skip to content</a>'));
      assert.ok(page.includes('<main id="content">'));
      assert.ok(page.includes('<a href="/drop/releases" aria-current="page">Release notes</a>'));
      assert.ok(page.includes("mailto:support@niduslabs.dev"));
    }
  });

  it("preloads the same font file as /drop, which is the one its stylesheet names", () => {
    const font = /rel="preload" href="([^"]+)"/.exec(index)[1];
    assert.equal(/rel="preload" href="([^"]+)"/.exec(html)[1], font);
    const css = readFileSync(new URL("../public/drop/drop.css", import.meta.url), "utf8");
    assert.ok(css.includes(`url("${font}")`));
    assert.ok(existsSync(new URL(`../public${font}`, import.meta.url)));
  });

  it("marks the tag's version Latest, offers its download and lists each change", () => {
    assert.ok(html.includes('<h2 id="v1-0-2">1.0.2 <small>Latest</small></h2>'));
    assert.ok(html.includes('<h2 id="v1-0-1">1.0.1</h2>'));
    assert.ok(html.includes('/drop/releases/latest/download/Drop.dmg">Download 1.0.2</a>'));
  });
});

describe("SECURITY_HEADERS", () => {
  const headers = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");

  it("matches the default policy in public/_headers", () => {
    const defaults = headers.split(/\n\S/)[0];
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      assert.ok(defaults.includes(`  ${name}: ${value}\n`), `${name} differs from public/_headers`);
    }
  });

  it("allows the speculation rules by their hash, Web Analytics, fonts and styles only from the site", () => {
    const json = SPECULATION_RULES.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
    const hash = `'sha256-${createHash("sha256").update(json).digest("base64")}'`;
    const policies = [...headers.matchAll(/Content-Security-Policy: (.+)/g)].map((m) => m[1]);
    assert.equal(policies.length, 1, "one policy for every page, /splito included");
    for (const policy of [SECURITY_HEADERS["Content-Security-Policy"], ...policies]) {
      const directive = (name) => policy.split("; ").find((part) => part.startsWith(`${name} `));
      assert.equal(directive("script-src"), `script-src 'self' ${hash} ${ANALYTICS_SCRIPT_ORIGIN}`, policy);
      assert.equal(directive("connect-src"), `connect-src 'self' ${ANALYTICS_BEACON_ORIGIN}`, policy);
      assert.ok(ANALYTICS.includes(`src="${ANALYTICS_SCRIPT_ORIGIN}/`), ANALYTICS);
      assert.ok(policy.includes("font-src 'self';"), policy);
      assert.ok(policy.includes("style-src 'self';"), policy);
      assert.ok(!policy.includes("unsafe-inline"), policy);
      assert.ok(!policy.includes("google"), policy);
    }
  });
});

describe("static pages", () => {
  const pages = [
    "index.html",
    "404.html",
    "device/index.html",
    "drop/index.html",
    "pane/index.html",
    "splito/index.html",
  ].map((path) => [path, readFileSync(new URL(`../public/${path}`, import.meta.url), "utf8")]);

  it("carry the speculation rules exactly, so the policy's hash matches", () => {
    for (const [path, html] of pages) {
      assert.equal(html.split(SPECULATION_RULES).length, 2, path);
    }
    const legal = readFileSync(new URL("../scripts/build-legal.mjs", import.meta.url), "utf8");
    assert.ok(legal.includes("${SPECULATION_RULES}\n</head>"));
  });

  it("name the site for search engines on the home page only", () => {
    for (const [path, html] of pages) {
      assert.equal(html.includes(SITE_NAME_JSON_LD), path === "index.html", path);
    }
    assert.ok(pages.find(([path]) => path === "index.html")[1].includes('<meta property="og:site_name" content="Nidus Labs">'));
  });

  it("have no inline styles, and only approved scripts", () => {
    for (const [path, html] of pages) {
      const script = `<script defer src="${PAGE_SCRIPTS[path]}"></script>`;
      assert.equal(html.includes(script), path in PAGE_SCRIPTS, path);
      assert.ok(!/<script|<style|\sstyle=/i.test(withoutRules(html).replace(script, "")), path);
    }
  });

  it("load fonts from /fonts/ only, preloading one", () => {
    for (const [path, html] of pages) {
      assert.ok(!/fonts\.googleapis|fonts\.gstatic/.test(html), path);
      assert.equal((html.match(/rel="preload" href="\/fonts\//g) ?? []).length, 1, path);
    }
  });
});

/** The pages that run a script of their own, from a file. */
const PAGE_SCRIPTS = { "index.html": "/home.js", "device/index.html": "/device/device.js", "drop/index.html": "/drop/drop.js" };

/** A page without its speculation rules, for checks that it has no other script. */
/** The home page's site name for search engines: a data block, never run, so the policy doesn't apply to it. */
const SITE_NAME_JSON_LD =
  '<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"Nidus Labs","url":"https://niduslabs.dev/"}</script>';

function withoutRules(page) {
  return page.replace(SPECULATION_RULES, "").replace(SITE_NAME_JSON_LD, "").replace(ANALYTICS, "");
}

/** Hands `waitUntil` work to a test, which drains it, including work queued by work already running. */
async function drain(pending) {
  while (pending.length) await pending.shift();
}

/** A Cache API stand-in that honours max-age against a fake clock. */
function fakeCache(clock) {
  const entries = new Map();
  return {
    entries,
    async match(request) {
      const entry = entries.get(request.url);
      if (!entry || entry.expires <= clock.now) return undefined;
      return new Response(entry.body, { headers: entry.headers });
    },
    async put(request, response) {
      const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get("Cache-Control"))[1]);
      entries.set(request.url, {
        body: await response.text(),
        headers: response.headers,
        expires: clock.now + maxAge * 1000,
      });
    },
  };
}

/** GitHub as seen by the Worker: the releases/latest redirect and raw files by tag. */
function fakeGitHub({ tag, files = {}, down = false }) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push(`${init.method ?? "GET"} ${url}`);
    if (down) throw new TypeError("fetch failed");
    if (url === "https://github.com/niduslabs-dev/drop/releases/latest") {
      assert.equal(init.redirect, "manual");
      return new Response(null, {
        status: 302,
        headers: { location: `https://github.com/niduslabs-dev/drop/releases/tag/${tag}` },
      });
    }
    const raw =
      /^https:\/\/raw\.githubusercontent\.com\/niduslabs-dev\/drop\/([^/]+)\/RELEASE_NOTES\.md$/.exec(
        url,
      );
    if (raw && files[raw[1]]) return new Response(files[raw[1]]);
    return new Response("Not found", { status: 404 });
  };
  return { fetch, calls };
}

describe("serveReleases", () => {
  /** One Worker location: a cache and a clock that persist across requests, and a GitHub that can change. */
  function location(github) {
    const clock = { now: 0 };
    const cache = fakeCache(clock);
    const state = { github, cache };
    const serve = async (method = "GET") => {
      const pending = [];
      const response = await serveReleases("drop", {
        method,
        build: "b1",
        fetch: (url, init) => state.github.fetch(url, init),
        cache,
        waitUntil: (p) => pending.push(p),
      });
      await drain(pending);
      return response;
    };
    return { clock, state, serve };
  }

  const v105 = "## 1.0.5\n- Rolls.\n## 1.0.4\n- Less memory\n";
  const v106 = "## 1.0.6\n- New\n" + v105;

  it("renders the latest tag's notes, checking the tag at most once a minute", async () => {
    const github = fakeGitHub({ tag: "v1.0.5", files: { "v1.0.5": v105 } });
    const { clock, serve } = location(github);

    const first = await serve();
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("Cache-Control"), "public, max-age=60");
    assert.equal(first.headers.get("Content-Type"), "text/html; charset=utf-8");
    assert.equal(
      first.headers.get("Content-Security-Policy"),
      SECURITY_HEADERS["Content-Security-Policy"],
    );
    const html = await first.text();
    assert.ok(html.includes("1.0.5 <small>Latest</small>"));
    assert.ok(html.includes("<li>Rolls</li>"));
    assert.deepEqual(github.calls, [
      "HEAD https://github.com/niduslabs-dev/drop/releases/latest",
      "GET https://raw.githubusercontent.com/niduslabs-dev/drop/v1.0.5/RELEASE_NOTES.md",
    ]);

    clock.now += 30_000;
    assert.equal(await (await serve()).text(), html);
    assert.equal(github.calls.length, 2, "no GitHub request within the minute");

    clock.now += 31_000;
    assert.equal(await (await serve()).text(), html);
    assert.deepEqual(github.calls.slice(2), [
      "HEAD https://github.com/niduslabs-dev/drop/releases/latest",
    ]);
  });

  it("shows a new release once the tag check expires", async () => {
    const files = { "v1.0.5": v105, "v1.0.6": v106 };
    const { clock, state, serve } = location(fakeGitHub({ tag: "v1.0.5", files }));
    await serve();
    state.github = fakeGitHub({ tag: "v1.0.6", files });

    clock.now += 30_000;
    assert.ok(!(await (await serve()).text()).includes("1.0.6"));

    clock.now += 31_000;
    assert.ok(
      !(await (await serve()).text()).includes("1.0.6"),
      "the request that finds the new tag still gets the page it already had",
    );
    const html = await (await serve()).text();
    assert.ok(html.includes("1.0.6 <small>Latest</small>"));
    assert.ok(html.includes("Download 1.0.6"));
  });

  it("answers from the known tag's page without waiting for GitHub", async () => {
    const files = { "v1.0.5": v105 };
    const { clock, state, serve } = location(fakeGitHub({ tag: "v1.0.5", files }));
    const html = await (await serve()).text();
    let release;
    const slow = fakeGitHub({ tag: "v1.0.5", files });
    state.github = {
      fetch: async (url, init) => {
        await new Promise((resolve) => (release = resolve));
        return slow.fetch(url, init);
      },
    };
    clock.now += 61_000;
    const pending = [];
    const response = await serveReleases("drop", {
      method: "GET",
      build: "b1",
      fetch: (url, init) => state.github.fetch(url, init),
      cache: state.cache,
      waitUntil: (p) => pending.push(p),
    });
    assert.equal(await response.text(), html, "answered while GitHub hasn't replied");
    assert.equal(typeof release, "function", "the tag lookup started after the response");
    release();
    await drain(pending);
    assert.deepEqual(slow.calls, ["HEAD https://github.com/niduslabs-dev/drop/releases/latest"]);
  });

  it("waits for the source after a deploy, which renders the page afresh", async () => {
    const github = fakeGitHub({ tag: "v1.0.5", files: { "v1.0.5": v105 } });
    const { state } = location(github);
    const serveBuild = async (build) => {
      const pending = [];
      const response = await serveReleases("drop", {
        method: "GET",
        build,
        fetch: (url, init) => state.github.fetch(url, init),
        cache: state.cache,
        waitUntil: (p) => pending.push(p),
      });
      await drain(pending);
      return response;
    };
    await serveBuild("b1");
    await serveBuild("b2");
    assert.equal(
      github.calls.filter((call) => call.includes("RELEASE_NOTES.md")).length,
      2,
      "the new build fetches the notes again",
    );
  });

  it("serves the last page rendered when GitHub is unreachable", async () => {
    const { clock, state, serve } = location(
      fakeGitHub({ tag: "v1.0.5", files: { "v1.0.5": v105 } }),
    );
    const html = await (await serve()).text();
    state.github = fakeGitHub({ down: true });
    clock.now += 61_000;
    const response = await serve();
    assert.equal(response.status, 200);
    assert.equal(await response.text(), html);
  });

  it("serves the last page when the notes at a new tag can't be fetched", async () => {
    const { clock, state, serve } = location(
      fakeGitHub({ tag: "v1.0.5", files: { "v1.0.5": v105 } }),
    );
    const html = await (await serve()).text();
    state.github = fakeGitHub({ tag: "v1.0.6", files: {} });
    clock.now += 61_000;
    assert.equal(await (await serve()).text(), html);
  });

  it("ignores a redirect to something that isn't a release tag", async () => {
    const { serve } = location(fakeGitHub({ tag: "../../evil", files: {} }));
    assert.equal((await serve()).status, 503);
  });

  it("serves a page linking to GitHub when unreachable and nothing is cached", async () => {
    const { serve } = location(fakeGitHub({ down: true }));
    const response = await serve();
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    assert.equal(
      response.headers.get("Content-Security-Policy"),
      SECURITY_HEADERS["Content-Security-Policy"],
    );
    assert.ok(
      (await response.text()).includes('href="https://github.com/niduslabs-dev/drop/releases"'),
    );
  });

  it("never serves the empty page, even when GitHub answers 404", async () => {
    const notFound = { fetch: async () => new Response("Not found", { status: 404 }), calls: [] };
    const { serve } = location(notFound);
    const response = await serve();
    assert.equal(response.status, 503);
    const text = await response.text();
    assert.ok(text.includes("They’re also on GitHub."));
    assert.ok(!text.includes("appear here once"));
  });

  it("answers HEAD without a body", async () => {
    const { serve } = location(fakeGitHub({ tag: "v1.0.5", files: { "v1.0.5": v105 } }));
    const response = await serve("HEAD");
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "");
  });
});

/** The update server as seen by the Worker: Splito's production tag and its notes by tag. */
function fakeUpdates({
  tag,
  files = {},
  down = false,
  status,
  index,
  origin = "https://updates.niduslabs.dev",
}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push(`${init.method ?? "GET"} ${url}`);
    if (down) throw new TypeError("fetch failed");
    if (status) return new Response("Server error", { status });
    if (url === `${origin}/splito/releases/latest`) {
      return tag ? new Response(tag) : new Response("No production release yet", { status: 404 });
    }
    if (url === `${origin}/splito/releases/index.json`) {
      if (index === undefined) return new Response("No release index yet", { status: 404 });
      if (typeof index === "number") return new Response("Server error", { status: index });
      return new Response(typeof index === "string" ? index : JSON.stringify(index));
    }
    const notes = new RegExp(`^${origin}/splito/releases/([^/]+)/RELEASE_NOTES\\.md$`).exec(url);
    if (notes && files[notes[1]]) return new Response(files[notes[1]]);
    return new Response("Not found", { status: 404 });
  };
  return { fetch, calls };
}

describe("Splito's releases page", () => {
  const notes =
    "# Release notes\n\n## 0.13.4\n\n- Pages no longer jump as they open\n\n## 0.13.2\n\n- Avatar faces show properly (Android)\n";

  const days = { "0.13.4": "2026-11-28", "0.13.2": "2026-11-20" };
  const html = renderReleasesPage("splito", "v0.13.4", parseReleaseNotes(notes), days);
  const LATEST =
    '<h2 id="v0-13-4">0.13.4</h2><time class="date" datetime="2026-11-28">28 Nov 2026</time><span class="chip latest">Latest</span>';

  it("is in Splito's own design: its header, back link, serif title, band and footer", () => {
    assert.ok(html.includes("<title>Splito release notes</title>"));
    assert.ok(html.includes(`<link rel="stylesheet" href="${ASSET_MANIFEST["/splito/splito.css"]}">`));
    assert.ok(!html.includes(ASSET_MANIFEST["/styles.css"]) && !html.includes(ASSET_MANIFEST["/product.css"]));
    assert.ok(!html.includes('class="appbar"') && !html.includes('class="site"'));
    assert.ok(html.includes('<a class="brand" href="/splito" aria-label="Splito home">'));
    assert.ok(html.includes('<a href="/splito#how">How it works</a>'));
    assert.ok(html.includes('<a class="btn btn-primary" href="#get">Get the app</a>'));
    assert.ok(html.includes('<a class="back" href="/splito" aria-label="Back to Splito">'));
    assert.ok(html.includes('<h1 id="title">Release <em>notes.</em></h1>'));
    assert.ok(html.includes('<p class="lede">Every version of Splito, newest first.</p>'));
    assert.ok(html.includes('<h2 id="get-title">Start the <em>tab.</em></h2>'));
    assert.ok(
      html.includes('A <a href="/">Nidus Labs</a> app · <a href="/splito/privacy">Privacy</a>'),
    );
    assert.ok(!html.includes("support@"));
    assert.ok(!html.includes(".dmg"));
    assert.ok(!html.includes("github.com"));
  });

  it("starts with Skip to content and preloads Splito's body font", () => {
    assert.ok(html.includes('<a class="skip" href="#content">Skip to content</a>'));
    assert.ok(html.includes('<main id="content">'));
    assert.ok(
      html.includes(
        '<link rel="preload" href="/fonts/plus-jakarta-sans-v12-latin.woff2" as="font" type="font/woff2" crossorigin>',
      ),
    );
  });

  it("puts the versions on a timeline, the production version filled and marked Latest, with dates", () => {
    assert.ok(html.includes('<section class="timeline" aria-label="Versions">'));
    assert.ok(
      html.includes(
        `<article class="rel is-latest" aria-labelledby="v0-13-4">\n<div class="head">${LATEST}</div>`,
      ),
    );
    assert.ok(
      html.includes(
        '<h2 id="v0-13-2">0.13.2</h2><time class="date" datetime="2026-11-20">20 Nov 2026</time></div>',
      ),
    );
    assert.equal(html.split("is-latest").length, 2);
    assert.ok(html.indexOf("0.13.4") < html.indexOf("0.13.2"));
  });

  it("leaves out a date it doesn't know, or that isn't a day", () => {
    const page = renderReleasesPage("splito", "v0.13.4", parseReleaseNotes(notes), {
      "0.13.4": "28 Nov",
    });
    assert.ok(
      page.includes(
        '<div class="head"><h2 id="v0-13-4">0.13.4</h2><span class="chip latest">Latest</span></div>',
      ),
    );
    assert.ok(page.includes('<div class="head"><h2 id="v0-13-2">0.13.2</h2></div>'));
    assert.ok(!page.includes("<time"));
  });

  it("formats days", () => {
    assert.equal(formatDay("2026-11-05"), "5 Nov 2026");
    assert.equal(formatDay("2027-01-31"), "31 Jan 2027");
    for (const bad of ["2026-13-01", "2026-00-01", "26-11-05", "", undefined, "2026-11-05x"]) {
      assert.equal(formatDay(bad), null, String(bad));
    }
  });

  it("turns a line's platform marker into a grey chip", () => {
    assert.ok(
      html.includes('<li>Avatar faces show properly<span class="chip">Android only</span></li>'),
    );
    const ios = renderReleasesPage(
      "splito",
      "v1.0.0",
      parseReleaseNotes("## 1.0.0\n- Keys (iOS).\n- Plain (iOS) in the middle\n"),
    );
    assert.ok(ios.includes('<li>Keys<span class="chip">iOS only</span></li>'));
    assert.ok(ios.includes("<li>Plain (iOS) in the middle</li>"));
  });

  it("escapes the notes", () => {
    const page = renderReleasesPage(
      "splito",
      "v1.0.0",
      parseReleaseNotes('## 1.0.0\n- <script>alert("x")</script> (iOS)\n'),
    );
    assert.ok(!page.includes("<script>alert"));
    assert.ok(
      page.includes(
        '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;<span class="chip">iOS only</span>',
      ),
    );
  });

  it("puts Release notes in the header, marked as the current page", () => {
    for (const page of [html, renderEmptyPage("splito"), renderFallbackPage("splito")]) {
      assert.ok(page.includes('<a href="/splito/releases" aria-current="page">Release notes</a>'));
    }
  });

  it("shows the App Store badge as a link and the Google Play badge dimmed, as Coming soon", () => {
    for (const page of [html, renderEmptyPage("splito"), renderFallbackPage("splito")]) {
      assert.ok(
        page.includes(
          '<a class="store-badge" href="https://apps.apple.com/app/id6820949431"><img src="/splito/store/app-store-white.svg" width="144" height="48" alt="Download on the App Store"></a>',
        ),
      );
      assert.ok(
        page.includes(
          '<span class="store-soon" aria-disabled="true"><img class="play" src="/splito/store/google-play.png" width="184" height="71" alt="Google Play, coming soon"><span class="soon">Coming soon</span></span>',
        ),
      );
      assert.ok(!page.includes("play.google.com"));
      assert.equal(page.split('class="store-badge"').length, 2);
    }
  });

  it("shows the official Google Play badge too once it's live", () => {
    const play = APPS.splito.stores[1];
    play.live = true;
    try {
      const page = renderFallbackPage("splito");
      assert.ok(
        page.includes(
          '<a class="store-badge" href="https://play.google.com/store/apps/details?id=dev.niduslabs.splito"><img class="play" src="/splito/store/google-play.png" width="184" height="71" alt="Get it on Google Play"></a>',
        ),
      );
      assert.ok(!page.includes("Coming soon"));
    } finally {
      play.live = false;
    }
  });

  it("is indexable now that Splito is live; the noindex switch still works", () => {
    for (const page of [html, renderFallbackPage("splito"), renderEmptyPage("splito")]) {
      assert.ok(!page.includes('name="robots"'));
    }
    APPS.splito.noindex = true;
    try {
      for (const page of [renderFallbackPage("splito"), renderEmptyPage("splito")]) {
        assert.ok(page.includes('<meta name="robots" content="noindex">'));
      }
    } finally {
      APPS.splito.noindex = false;
    }
    assert.ok(!renderReleasesPage("drop", "v1.0.0", []).includes('name="robots"'));
  });

  it("falls back without linking to the private repo", () => {
    const page = renderFallbackPage("splito");
    assert.ok(
      page.includes(
        '<p class="lede">The release notes can’t be loaded right now. Try again in a minute.</p>',
      ),
    );
    assert.ok(!page.includes('class="timeline"'));
    assert.ok(!page.includes("github.com"));
    assert.ok(!/<script|<style|\sstyle=/i.test(withoutRules(page) + withoutRules(html)));
    assert.equal(page.split(SPECULATION_RULES).length, 2);
  });

  /** One Worker location for Splito, as for Drop above. */
  function splitoLocation(updates, updatesOrigin) {
    const clock = { now: 0 };
    const cache = fakeCache(clock);
    const state = { updates };
    const serve = async (method = "GET") => {
      const pending = [];
      const response = await serveReleases("splito", {
        method,
        build: "b1",
        ...(updatesOrigin ? { updatesOrigin } : {}),
        fetch: (url, init) => state.updates.fetch(url, init),
        cache,
        waitUntil: (p) => pending.push(p),
      });
      await drain(pending);
      return response;
    };
    return { clock, state, serve };
  }

  it("reads the update server's production tag and notes, the tag at most once a minute", async () => {
    const updates = fakeUpdates({ tag: "v0.13.4\n", files: { "v0.13.4": notes } });
    const { clock, serve } = splitoLocation(updates);

    const first = await serve();
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("X-Robots-Tag"), null);
    assert.equal(first.headers.get("Cache-Control"), "public, max-age=60");
    assert.ok(
      (await first.text()).includes('<h2 id="v0-13-4">0.13.4</h2><span class="chip latest">'),
    );
    assert.deepEqual(updates.calls, [
      "GET https://updates.niduslabs.dev/splito/releases/latest",
      "GET https://updates.niduslabs.dev/splito/releases/v0.13.4/RELEASE_NOTES.md",
      "GET https://updates.niduslabs.dev/splito/releases/index.json",
    ]);

    clock.now += 30_000;
    await serve();
    assert.equal(updates.calls.length, 3);
    clock.now += 31_000;
    await serve();
    assert.deepEqual(updates.calls.slice(3), [
      "GET https://updates.niduslabs.dev/splito/releases/latest",
    ]);
  });

  it("reads another update server when given one", async () => {
    const origin = "http://127.0.0.1:8795";
    const updates = fakeUpdates({ tag: "v0.13.4", files: { "v0.13.4": notes }, origin });
    const { serve } = splitoLocation(updates, origin);
    assert.equal((await serve()).status, 200);
    assert.ok(updates.calls.every((call) => call.startsWith(`GET ${origin}/`)));
  });

  it("has a quiet empty page: the timeline's first dot, dashed, beside one line", () => {
    const page = renderEmptyPage("splito");
    assert.ok(page.includes('<p class="lede">Every version of Splito, newest first.</p>'));
    assert.ok(
      page.includes(
        '<article class="rel is-soon"><p class="state-line">Release notes appear here once Splito is out.</p></article>',
      ),
    );
    assert.ok(!page.includes("can’t be loaded"));
    assert.ok(!page.includes("github.com"));
    assert.ok(!/<script|<style|\sstyle=/i.test(withoutRules(page)));
  });

  it("serves the empty page before the first production release, checked once a minute", async () => {
    const updates = fakeUpdates({});
    const { clock, serve } = splitoLocation(updates);
    const response = await serve();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "public, max-age=60");
    assert.equal(response.headers.get("X-Robots-Tag"), null);
    assert.equal(response.headers.get("Retry-After"), null);
    assert.equal(await response.text(), renderEmptyPage("splito"));

    clock.now += 30_000;
    assert.equal((await serve()).status, 200);
    assert.equal(updates.calls.length, 1, "no update server request within the minute");
    clock.now += 31_000;
    await serve();
    assert.equal(updates.calls.length, 2);
  });

  it("shows the first release once the no-release answer expires", async () => {
    const { clock, state, serve } = splitoLocation(fakeUpdates({}));
    await serve();
    state.updates = fakeUpdates({ tag: "v0.13.4", files: { "v0.13.4": notes } });
    clock.now += 61_000;
    assert.equal(await (await serve()).text(), renderEmptyPage("splito"));
    assert.ok((await (await serve()).text()).includes('<h2 id="v0-13-4">0.13.4</h2>'));
  });

  for (const [what, updates] of [
    ["unreachable", fakeUpdates({ down: true })],
    ["answering 503", fakeUpdates({ status: 503 })],
    ["answering 500", fakeUpdates({ status: 500 })],
  ]) {
    it(`serves the outage fallback when the update server is ${what} and nothing is cached`, async () => {
      const { serve } = splitoLocation(updates);
      const response = await serve();
      assert.equal(response.status, 503);
      assert.equal(response.headers.get("Cache-Control"), "no-store");
      assert.equal(response.headers.get("X-Robots-Tag"), null);
      const text = await response.text();
      assert.ok(
        text.includes("The release notes can’t be loaded right now. Try again in a minute."),
      );
      assert.ok(!text.includes("once Splito is out"));
    });
  }

  it("serves the last page rendered when the update server answers 5xx", async () => {
    const { clock, state, serve } = splitoLocation(
      fakeUpdates({ tag: "v0.13.4", files: { "v0.13.4": notes } }),
    );
    const html = await (await serve()).text();
    state.updates = fakeUpdates({ status: 502 });
    clock.now += 61_000;
    const response = await serve();
    assert.equal(response.status, 200);
    assert.equal(await response.text(), html);
  });

  it("serves the last page rendered when the update server is down", async () => {
    const { clock, state, serve } = splitoLocation(
      fakeUpdates({ tag: "v0.13.4", files: { "v0.13.4": notes } }),
    );
    const html = await (await serve()).text();
    state.updates = fakeUpdates({ down: true });
    clock.now += 61_000;
    const response = await serve();
    assert.equal(response.status, 200);
    assert.equal(await response.text(), html);
  });

  it("shows each version's day from the update server's index", async () => {
    const updates = fakeUpdates({
      tag: "v0.13.4",
      files: { "v0.13.4": notes },
      index: { "0.13.4": "2026-11-28", "0.13.2": "not a day" },
    });
    const { serve } = splitoLocation(updates);
    const text = await (await serve()).text();
    assert.ok(text.includes(LATEST));
    assert.ok(text.includes('<div class="head"><h2 id="v0-13-2">0.13.2</h2></div>'));
  });

  it("renders without dates before there's an index, and keeps that page", async () => {
    const updates = fakeUpdates({ tag: "v0.13.4", files: { "v0.13.4": notes } });
    const { clock, serve } = splitoLocation(updates);
    assert.ok(!(await (await serve()).text()).includes("<time"));
    clock.now += 61_000;
    await serve();
    assert.ok(!updates.calls.slice(3).some((call) => call.includes("RELEASE_NOTES.md")));
  });

  for (const [what, index] of [
    ["answers 500", 500],
    ["answers something that isn't an object", "[1]"],
    ["answers something that isn't JSON", "{"],
  ]) {
    it(`renders without dates when the index ${what}, and tries again after a minute`, async () => {
      const { clock, state, serve } = splitoLocation(
        fakeUpdates({ tag: "v0.13.4", files: { "v0.13.4": notes }, index }),
      );
      const response = await serve();
      assert.equal(response.status, 200);
      const text = await response.text();
      assert.ok(text.includes('<h2 id="v0-13-4">0.13.4</h2><span class="chip latest">'));
      assert.ok(!text.includes("<time"));

      state.updates = fakeUpdates({
        tag: "v0.13.4",
        files: { "v0.13.4": notes },
        index: { "0.13.4": "2026-11-28" },
      });
      clock.now += 61_000;
      await serve();
      assert.ok((await (await serve()).text()).includes(LATEST));
    });
  }

  it("ignores an answer that isn't a release tag", async () => {
    const { serve } = splitoLocation(fakeUpdates({ tag: "../../evil", files: {} }));
    assert.equal((await serve()).status, 503);
  });
});

describe("Splito mark", () => {
  it("draws the band's mark from the generated geometry, and the header and footer use the app icon", () => {
    const page = readFileSync(new URL("../public/splito/index.html", import.meta.url), "utf8");
    const marks = [...page.matchAll(/<svg[^>]*>\s*<path class="lead"[^>]*>\s*<path class="trail"[^>]*>\s*<\/svg>/g)].map((m) => m[0]);
    assert.equal(marks.length, 1);
    assert.equal(page.split('class="brand-icon"').length, 3);
    const { viewBox, lead, trail } = SPLITO_MARK_GEOMETRY;
    for (const mark of marks) {
      assert.ok(mark.includes(`viewBox="${viewBox}"`), mark);
      assert.ok(mark.includes(`class="lead" d="${lead}"`), mark);
      assert.ok(mark.includes(`class="trail" d="${trail}"`), mark);
    }
  });
});

describe("the built site", () => {
  const site = new URL("../dist/public/", import.meta.url);
  const builtPages = readdirSync(site, { recursive: true })
    .filter((path) => path.endsWith(".html"))
    .map((path) => [path, readFileSync(new URL(path, site), "utf8")]);
  const notes = parseReleaseNotes(NOTES);
  const workerPages = [
    ...["drop", "pane", "splito"].flatMap((slug) => [
      [`${slug} releases`, renderReleasesPage(slug, "v1.0.2", notes)],
      [`${slug} fallback`, renderFallbackPage(slug)],
    ]),
    ["splito empty", renderEmptyPage("splito")],
  ];

  it("hashes every stylesheet and script in public/", () => {
    assert.deepEqual(Object.keys(ASSET_MANIFEST).sort(), [
      "/device/device.css",
      "/device/device.js",
      "/device/docs.css",
      "/device/docs.js",
      "/drop/drop.css",
      "/drop/drop.js",
      "/home.css",
      "/home.js",
      "/pane/pane.css",
      "/product.css",
      "/releases.css",
      "/splito/splito.css",
      "/styles.css",
    ]);
  });

  it("builds Device's docs from the Markdown it also serves, with every in-page link landing", () => {
    const markdown = readFileSync(new URL("../content/device/docs.md", import.meta.url), "utf8");
    assert.equal(readFileSync(new URL("device/docs.md", site), "utf8"), markdown);
    const html = readFileSync(new URL("device/docs/index.html", site), "utf8");
    const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id));
    const product = readFileSync(new URL("device/index.html", site), "utf8");
    const targets = [
      ...[...html.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id),
      ...[...product.matchAll(/href="\/device\/docs#([^"]+)"/g)].map(([, id]) => id),
    ];
    assert.ok(targets.length > 20);
    for (const id of targets) assert.ok(ids.has(id), id);
    assert.equal(html.split(SPECULATION_RULES).length, 2);
    assert.ok(!/<style|\sstyle=/i.test(html));
  });

  it("links only hashed names, from every built page and every Worker page", () => {
    assert.ok(builtPages.length >= 9, "the static pages and the legal pages");
    for (const [where, html] of [...builtPages, ...workerPages]) {
      assert.deepEqual(unhashedReferences(html, ASSET_MANIFEST), [], where);
      assert.ok(html.includes('rel="stylesheet"'), where);
    }
  });

  it("carry the Web Analytics tag once, in the head, on every built page and every Worker page", () => {
    for (const [where, html] of [...builtPages, ...workerPages]) {
      assert.equal(html.split(ANALYTICS).length, 2, where);
      assert.ok(html.indexOf(ANALYTICS) < html.indexOf("</head>"), where);
    }
  });

  it("adds the Web Analytics tag only to a page with one head, once", () => {
    assert.equal(withAnalytics("<head></head><body>"), `<head>${ANALYTICS}\n</head><body>`);
    assert.throws(() => withAnalytics("<body>", "/x.html"), /\/x\.html needs exactly one <\/head>/);
    assert.throws(() => withAnalytics(withAnalytics("<head></head>")), /already has/);
  });

  it("serves the hashed files immutable and not the plain names", () => {
    const headers = readFileSync(new URL("_headers", site), "utf8");
    for (const [plain, hashed] of Object.entries(ASSET_MANIFEST)) {
      assert.ok(existsSync(new URL(`.${hashed}`, site)), hashed);
      assert.ok(!existsSync(new URL(`.${plain}`, site)), plain);
      assert.ok(headers.includes(`${hashed}\n  Cache-Control: public, max-age=31536000, immutable\n`), hashed);
    }
    assert.ok(headers.includes("/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n"));
  });

  it("fails loudly for a file the build didn't hash", () => {
    assert.equal(assetPath("/styles.css"), ASSET_MANIFEST["/styles.css"]);
    assert.throws(() => assetPath("/missing.css"), /isn't in dist\/asset-manifest\.json/);
  });
});
