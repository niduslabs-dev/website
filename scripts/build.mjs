/**
 * Builds the site into `dist/public/`, the folder cf serves and deploys:
 *
 * 1. copies `public/` (hand-written pages keep linking plain names like `/styles.css`);
 * 2. builds Splito's legal pages (`build-legal.mjs`) and Device's docs (`build-docs.mjs`) into it;
 * 3. renames every CSS and JS file by its content hash (`styles.<hash>.css`) and
 *    points every page's links at the new names; the plain names aren't served;
 * 4. adds the Cloudflare Web Analytics tag to every page (`src/analytics.js`);
 * 5. marks the hashed files immutable in `_headers`;
 * 6. writes `dist/asset-manifest.json` (plain path → hashed path), which the
 *    Worker imports for the releases pages.
 *
 * It builds into a staging folder and swaps it in, so `cf dev` never serves a
 * half-built site. `pnpm dev`, `pnpm check`, `pnpm test` and cf's own build
 * (`wrangler.config.ts`) all run it.
 */
import { appendFile, cp, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { basename, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { withAnalytics } from "../src/analytics.js";
import { buildDocs } from "./build-docs.mjs";
import { buildLegal } from "./build-legal.mjs";
import {
  FINGERPRINTED,
  fingerprintPath,
  immutableHeaders,
  rewriteReferences,
  unhashedReferences,
} from "./fingerprint.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = join(root, "public");
const dist = join(root, "dist");
const site = join(dist, "public");
const staging = join(dist, ".staging");

/** Every file under a folder, as absolute paths. */
async function files(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

/** A file's path on the site: `/splito/splito.css`. */
const sitePath = (file) => `/${relative(staging, file).split(sep).join("/")}`;

await rm(staging, { recursive: true, force: true });
await cp(source, staging, { recursive: true, filter: (path) => basename(path) !== ".DS_Store" });
await buildLegal(staging);
await buildDocs(staging);

const all = await files(staging);
const manifest = {};
for (const file of all.filter((path) => FINGERPRINTED.test(path)).sort()) {
  const path = sitePath(file);
  manifest[path] = fingerprintPath(path, await readFile(file));
  await rename(file, join(staging, ...manifest[path].split("/")));
}

for (const file of all.filter((path) => path.endsWith(".html"))) {
  const where = sitePath(file);
  const html = withAnalytics(
    rewriteReferences(await readFile(file, "utf8"), manifest, where),
    where,
  );
  const left = unhashedReferences(html, manifest);
  if (left.length) throw new Error(`${where} still links ${left.join(", ")}`);
  await writeFile(file, html);
}

const fonts = all.filter((path) => path.endsWith(".woff2")).map(sitePath);
await appendFile(join(staging, "_headers"), immutableHeaders(manifest, fonts));

await rm(site, { recursive: true, force: true });
await rename(staging, site);
await writeFile(join(dist, "asset-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

console.log(
  `Built dist/public: ${Object.keys(manifest).length} files hashed (${Object.keys(manifest).join(", ")}).`,
);
