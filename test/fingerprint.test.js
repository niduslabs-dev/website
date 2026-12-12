import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  fingerprintPath,
  immutableHeaders,
  rewriteReferences,
  unhashedReferences,
} from "../scripts/fingerprint.mjs";

const MANIFEST = {
  "/styles.css": "/styles.0123456789.css",
  "/splito/splito.css": "/splito/splito.abcdef0123.css",
};

describe("fingerprintPath", () => {
  it("puts ten hex characters of the content's hash before the extension", () => {
    assert.match(fingerprintPath("/styles.css", "body{}"), /^\/styles\.[0-9a-f]{10}\.css$/);
    assert.match(fingerprintPath("/app/main.js", "1"), /^\/app\/main\.[0-9a-f]{10}\.js$/);
  });

  it("changes with the content and only with it", () => {
    assert.equal(fingerprintPath("/a.css", "x"), fingerprintPath("/a.css", "x"));
    assert.notEqual(fingerprintPath("/a.css", "x"), fingerprintPath("/a.css", "y"));
  });
});

describe("rewriteReferences", () => {
  it("rewrites href and src, keeping a query or fragment", () => {
    const html = '<link rel="stylesheet" href="/styles.css"><link href="/splito/splito.css?v=1">';
    assert.equal(
      rewriteReferences(html, MANIFEST),
      '<link rel="stylesheet" href="/styles.0123456789.css"><link href="/splito/splito.abcdef0123.css?v=1">',
    );
  });

  it("leaves other links and other origins alone", () => {
    const html =
      '<a href="/splito">x</a><link href="https://example.com/styles.css"><img src="/mark.svg">';
    assert.equal(rewriteReferences(html, MANIFEST), html);
  });

  it("throws on a stylesheet public/ doesn't have", () => {
    assert.throws(
      () => rewriteReferences('<link href="/gone.css">', MANIFEST, "/index.html"),
      /\/index\.html links \/gone\.css/,
    );
  });
});

describe("unhashedReferences", () => {
  it("lists plain names and passes hashed ones", () => {
    const html =
      '<link href="/styles.0123456789.css"><link href="/styles.css"><script src="/app.js"></script>';
    assert.deepEqual(unhashedReferences(html, MANIFEST), ["/styles.css", "/app.js"]);
  });
});

describe("immutableHeaders", () => {
  it("adds one immutable rule per hashed file", () => {
    const rules = immutableHeaders(MANIFEST);
    for (const hashed of Object.values(MANIFEST)) {
      assert.ok(
        rules.includes(`${hashed}\n  Cache-Control: public, max-age=31536000, immutable\n`),
      );
    }
  });
});
