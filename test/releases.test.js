import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  SECURITY_HEADERS,
  escapeHtml,
  parseReleaseNotes,
  renderEmptyPage,
  renderFallbackPage,
  renderReleasesPage,
  serveReleases,
} from "../src/releases.js";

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
    assert.ok(html.includes('<link rel="stylesheet" href="/releases.css">'));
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

  it("has no inline styles or scripts", () => {
    for (const page of [html, renderFallbackPage("drop")]) {
      assert.ok(!/<script|<style|\sstyle=/i.test(page));
    }
  });
});

describe("SECURITY_HEADERS", () => {
  it("matches the default policy in public/_headers", () => {
    const headers = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
    const defaults = headers.split(/\n\S/)[0];
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      assert.ok(defaults.includes(`  ${name}: ${value}\n`), `${name} differs from public/_headers`);
    }
  });
});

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
    const state = { github };
    const serve = async (method = "GET") => {
      const pending = [];
      const response = await serveReleases("drop", {
        method,
        build: "b1",
        fetch: (url, init) => state.github.fetch(url, init),
        cache,
        waitUntil: (p) => pending.push(p),
      });
      await Promise.all(pending);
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
    assert.ok(html.includes('1.0.5 <span class="pill">Latest</span>'));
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
    const html = await (await serve()).text();
    assert.ok(html.includes('1.0.6 <span class="pill">Latest</span>'));
    assert.ok(html.includes("Download 1.0.6"));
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
    assert.ok(text.includes("They're also on GitHub."));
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
    const notes = new RegExp(`^${origin}/splito/releases/([^/]+)/RELEASE_NOTES\\.md$`).exec(url);
    if (notes && files[notes[1]]) return new Response(files[notes[1]]);
    return new Response("Not found", { status: 404 });
  };
  return { fetch, calls };
}

describe("Splito's releases page", () => {
  const notes =
    "# Release notes\n\n## 0.13.4\n\n- Pages no longer jump as they open\n\n## 0.13.2\n\n- Avatar faces show properly (Android)\n";
  const html = renderReleasesPage("splito", "v0.13.4", parseReleaseNotes(notes));

  it("has Splito's bar, title and intro, with the store links instead of a download", () => {
    assert.ok(html.includes("<title>Splito release notes · Nidus Labs</title>"));
    assert.ok(html.includes('<nav class="appbar" aria-label="Splito">'));
    assert.ok(html.includes('<img class="app-icon phone-icon" src="/splito/icon.png"'));
    assert.ok(
      html.includes(
        '<a href="/splito">Overview</a><a href="/splito/releases" aria-current="page">Release notes</a>',
      ),
    );
    assert.ok(html.includes('<a class="button button-small" href="/splito#get">Get the app</a>'));
    assert.ok(html.includes('<a class="menu-download" href="/splito#get">Get the app</a>'));
    assert.ok(html.includes('<p class="sub">Every version of Splito, newest first.</p>'));
    assert.ok(
      html.includes(
        '<a class="button" href="https://apps.apple.com/app/id6820949431">App Store</a>',
      ),
    );
    assert.ok(
      html.includes(
        '<a class="button" href="https://play.google.com/store/apps/details?id=dev.niduslabs.splito">Google Play</a>',
      ),
    );
    assert.ok(!html.includes(".dmg"));
    assert.ok(!html.includes("github.com"));
  });

  it("keeps a line's platform marker and marks the production version Latest", () => {
    assert.ok(html.includes('<h2 id="v0-13-4">0.13.4 <span class="pill">Latest</span></h2>'));
    assert.ok(html.includes("<li>Avatar faces show properly (Android)</li>"));
  });

  it("is noindex until launch, and the Mac apps' pages aren't", () => {
    for (const page of [html, renderFallbackPage("splito"), renderEmptyPage("splito")]) {
      assert.ok(page.includes('<meta name="robots" content="noindex">'));
    }
    assert.ok(!renderReleasesPage("drop", "v1.0.0", []).includes('name="robots"'));
  });

  it("falls back without linking to the private repo", () => {
    const page = renderFallbackPage("splito");
    assert.ok(page.includes("The release notes can't be loaded right now. Try again in a minute."));
    assert.ok(page.includes(">App Store</a>"));
    assert.ok(!page.includes("github.com"));
    assert.ok(!/<script|<style|\sstyle=/i.test(page + html));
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
      await Promise.all(pending);
      return response;
    };
    return { clock, state, serve };
  }

  it("reads the update server's production tag and notes, the tag at most once a minute", async () => {
    const updates = fakeUpdates({ tag: "v0.13.4\n", files: { "v0.13.4": notes } });
    const { clock, serve } = splitoLocation(updates);

    const first = await serve();
    assert.equal(first.status, 200);
    assert.equal(first.headers.get("X-Robots-Tag"), "noindex");
    assert.equal(first.headers.get("Cache-Control"), "public, max-age=60");
    assert.ok((await first.text()).includes('0.13.4 <span class="pill">Latest</span>'));
    assert.deepEqual(updates.calls, [
      "GET https://updates.niduslabs.dev/splito/releases/latest",
      "GET https://updates.niduslabs.dev/splito/releases/v0.13.4/RELEASE_NOTES.md",
    ]);

    clock.now += 30_000;
    await serve();
    assert.equal(updates.calls.length, 2);
    clock.now += 31_000;
    await serve();
    assert.deepEqual(updates.calls.slice(2), [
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

  it("has a quiet empty page with the bar and store links", () => {
    const page = renderEmptyPage("splito");
    assert.ok(page.includes('<p class="sub">Release notes appear here once Splito is out.</p>'));
    assert.ok(page.includes('<nav class="appbar" aria-label="Splito">'));
    assert.ok(page.includes(">App Store</a>") && page.includes(">Google Play</a>"));
    assert.ok(!page.includes("can't be loaded"));
    assert.ok(!page.includes("github.com"));
    assert.ok(!/<script|<style|\sstyle=/i.test(page));
  });

  it("serves the empty page before the first production release, checked once a minute", async () => {
    const updates = fakeUpdates({});
    const { clock, serve } = splitoLocation(updates);
    const response = await serve();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("Cache-Control"), "public, max-age=60");
    assert.equal(response.headers.get("X-Robots-Tag"), "noindex");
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
    assert.ok((await (await serve()).text()).includes('0.13.4 <span class="pill">Latest</span>'));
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
      assert.equal(response.headers.get("X-Robots-Tag"), "noindex");
      const text = await response.text();
      assert.ok(
        text.includes("The release notes can't be loaded right now. Try again in a minute."),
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

  it("ignores an answer that isn't a release tag", async () => {
    const { serve } = splitoLocation(fakeUpdates({ tag: "../../evil", files: {} }));
    assert.equal((await serve()).status, 503);
  });
});
