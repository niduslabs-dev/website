import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { readTokens, withTokens } from "../scripts/tokens.mjs";

const COPY = readFileSync(new URL("../tokens/tokens.generated.css", import.meta.url), "utf8");
const STAMP = /^.*tokens-stamp: source=[0-9a-f]{12} body=([0-9a-f]{12}).*\n/m;
const tokens = readTokens(COPY);

/** The generated tokens carry a hash of their own text. To change one, edit tokens.json in the assets repo and sync. */
const isAsGenerated = (text) =>
  text.match(STAMP)?.[1] ===
  createHash("sha256").update(text.replace(STAMP, "")).digest("hex").slice(0, 12);

describe("tokens.generated.css", () => {
  it("is not edited by hand", () => {
    assert.ok(isAsGenerated(COPY));
    assert.ok(!isAsGenerated(`${COPY} `));
  });

  it("gives a value for light, dark and Increase Contrast", () => {
    assert.equal(tokens.base.get("--space-s"), "8px");
    const [dark, contrast, darkContrast] = tokens.looks;
    for (const { values } of [dark, contrast, darkContrast]) {
      assert.ok(values.has("--color-role-hairline"));
    }
  });
});

describe("withTokens", () => {
  it("adds only the tokens a stylesheet reads", () => {
    assert.equal(
      withTokens("a{gap:var(--space-s);color:var(--ink)}", tokens),
      ":root{--space-s:8px}\na{gap:var(--space-s);color:var(--ink)}",
    );
  });

  it("leaves a stylesheet that reads none as it was", () => {
    const css = "/* var(--space-s) */ :root{--ink:#000}\na{color:var(--ink)}";
    assert.equal(withTokens(css, tokens), css);
  });

  it("keeps a name the stylesheet declares itself", () => {
    const css = ":root{--space-s:1rem}a{gap:var(--space-s)}";
    assert.equal(withTokens(css, tokens), css);
  });

  it("adds the other looks only for a token that changes with them", () => {
    const css = withTokens(
      "a{color:var(--color-role-text-primary);gap:var(--space-s);background:var(--color-brand-ink)}",
      tokens,
    );
    const looks = css.split("\n").filter((line) => line.startsWith("@media"));
    assert.ok(looks.length >= 2);
    for (const line of looks) {
      assert.match(line, /--color-role-text-primary:/);
      assert.doesNotMatch(line, /--space-s|--color-brand-ink/);
    }
  });

  it("throws on a token that isn't there", () => {
    assert.throws(
      () => withTokens("a{gap:var(--space-huge)}", tokens, "/a.css"),
      /\/a\.css reads --space-huge/,
    );
  });
});
