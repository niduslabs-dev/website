// Builds Device's docs page from `content/device/docs.md`, the one place the wording lives, and publishes
// the Markdown beside it (`/device/docs.md`) for agents. The page uses the Device page's own design:
// `/device/device.css`, then `/device/docs.css`. `scripts/build.mjs` calls it before it hashes the CSS.
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { marked } from "marked";

import { SPECULATION_RULES } from "../src/speculation-rules.js";

const source = new URL("../content/device/docs.md", import.meta.url);
const description =
  "How to install and use Device: commands, reading the screen, sessions, limits and answers.";

/** A heading's plain words, from its HTML. */
const plain = (html) =>
  html
    .replace(/<[^>]+>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");

const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Gives every heading an id and collects the contents list: the h2s, each with its h3s. */
function outline(html) {
  const contents = [];
  const used = new Set();
  const body = html.replace(/<h([234])>(.+?)<\/h\1>/g, (_, level, inner) => {
    const text = plain(inner);
    const id = slug(text);
    if (used.has(id))
      throw new Error(`content/device/docs.md has two headings with the id "${id}"`);
    used.add(id);
    if (level === "2") contents.push({ id, text, children: [] });
    if (level === "3") contents.at(-1).children.push({ id, text });
    return `<h${level} id="${id}"><a href="#${id}">${inner}</a></h${level}>`;
  });
  return { body, contents };
}

const list = (entries) =>
  `<ul>${entries
    .map(
      ({ id, text, children }) =>
        `<li><a href="#${id}">${text}</a>${children?.length ? list(children) : ""}</li>`,
    )
    .join("")}</ul>`;

const page = ({ body, contents }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Device docs · Nidus Labs</title>
<meta name="description" content="${description}">
<meta property="og:title" content="Device docs">
<meta property="og:description" content="${description}">
<meta property="og:url" content="https://niduslabs.dev/device/docs">
<meta property="og:image" content="https://niduslabs.dev/device/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://niduslabs.dev/device/og.png">
<link rel="canonical" href="https://niduslabs.dev/device/docs">
<link rel="alternate" href="/device/docs.md" type="text/markdown">
<link rel="icon" href="/device/favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="/device/apple-touch-icon.png">
<link rel="preload" href="/fonts/geist-736d7ef4fd-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/device/device.css">
<link rel="stylesheet" href="/device/docs.css">
<script defer src="/device/docs.js"></script>
${SPECULATION_RULES}
</head>
<body class="docs">
<a class="skip" href="#content">Skip to content</a>
<nav aria-label="Device">
<a class="brand" href="/device"><img src="/device/icon.svg" width="32" height="32" alt="">Device</a>
<div class="links"><a href="/device/docs" aria-current="page">Docs</a><a href="https://github.com/niduslabs-dev/device" target="_blank" rel="noopener">GitHub<span class="arrow" aria-hidden="true"></span></a></div>
</nav>
<div class="layout">
<details class="contents" open><summary>On this page</summary><div role="navigation" aria-label="On this page">${list(contents)}</div></details>
<main id="content">
${body}</main>
</div>
<footer>
<a href="/">Device by Nidus Labs</a>
<a href="/device/docs.md">Read as Markdown</a>
</footer>
</body>
</html>
`;

/**
 * Writes the docs page and its Markdown into a built site folder.
 *
 * @param {string} site the folder that becomes the site's root
 */
export async function buildDocs(site) {
  const html = marked
    .parse(await readFile(source, "utf8"))
    .replaceAll("<table>", '<div class="table"><table>')
    .replaceAll("</table>", "</table></div>");
  const directory = join(site, "device", "docs");
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "index.html"), page(outline(html)));
  await copyFile(source, join(site, "device", "docs.md"));
}
