/**
 * Content-hashed file names for the site's CSS and JS, so browsers can keep
 * them for a year: a changed file gets a new name, and the HTML that links it
 * changes with it. `scripts/build.mjs` applies these to the built site.
 */
import { createHash } from "node:crypto";

/** The file types that get a hash in their name. */
export const FINGERPRINTED = /\.(css|js)$/;

/** How many hex characters of the SHA-256 go in a name. */
const HASH_LENGTH = 10;

/** How long a browser may keep a fingerprinted file: a year, never revalidated. */
export const IMMUTABLE = "public, max-age=31536000, immutable";

/**
 * `/styles.css` and its bytes → `/styles.<hash>.css`.
 *
 * @param {string} path a site path starting with `/`
 * @param {Uint8Array | string} content
 */
export function fingerprintPath(path, content) {
  const hash = createHash("sha256").update(content).digest("hex").slice(0, HASH_LENGTH);
  return path.replace(FINGERPRINTED, `.${hash}.$1`);
}

/** A same-origin `href` or `src` to a CSS or JS file, with its query or fragment. */
const REFERENCE = /\b(href|src)="(\/[^"?#]*\.(?:css|js))([?#][^"]*)?"/g;

/**
 * Points every `href` and `src` to a site CSS or JS file at its hashed name.
 * Throws on a link to a file the manifest doesn't have, so a typo or a
 * missing file fails the build instead of shipping an unstyled page.
 *
 * @param {string} html
 * @param {Record<string, string>} manifest plain path → hashed path
 * @param {string} [where] the page, for the error
 */
export function rewriteReferences(html, manifest, where = "a page") {
  return html.replace(REFERENCE, (_, attribute, path, rest = "") => {
    const hashed = manifest[path];
    if (!hashed) throw new Error(`${where} links ${path}, which isn't in public/`);
    return `${attribute}="${hashed}${rest}"`;
  });
}

/**
 * Every same-origin CSS or JS path the HTML links that isn't a hashed name
 * from the manifest. Empty when the page is fully fingerprinted.
 *
 * @param {string} html
 * @param {Record<string, string>} manifest
 */
export function unhashedReferences(html, manifest) {
  const hashed = new Set(Object.values(manifest));
  return [...html.matchAll(REFERENCE)].map((match) => match[2]).filter((path) => !hashed.has(path));
}

/**
 * The `_headers` rules that make each hashed file immutable, appended to the
 * site's own `_headers`.
 *
 * Each file is named, never a whole folder: Cloudflare sends a rule's headers with a 404
 * too, so a missing file under a wildcard would be kept for a year as missing.
 *
 * @param {Record<string, string>} manifest
 * @param {string[]} [fonts] site paths of the fonts, which get a new name when they change
 */
export function immutableHeaders(manifest, fonts = []) {
  const rules = [...Object.values(manifest), ...fonts]
    .sort()
    .map((path) => `${path}\n  Cache-Control: ${IMMUTABLE}`);
  return `\n# Built by scripts/build.mjs: CSS and JS named by their content hash, and fonts, never change under a name.\n${rules.join("\n")}\n`;
}
