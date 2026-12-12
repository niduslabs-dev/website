/**
 * Cloudflare Web Analytics: cookieless page-view counts. Every page carries
 * this tag before `</head>`: `scripts/build.mjs` adds it to the static and
 * legal pages, and the Worker's `head()` functions to the releases pages. The
 * token is public. The Content-Security-Policy allows the script's origin in
 * `script-src` and the beacon's in `connect-src` (a test checks both).
 */
export const ANALYTICS_SCRIPT_ORIGIN = "https://static.cloudflareinsights.com";
export const ANALYTICS_BEACON_ORIGIN = "https://cloudflareinsights.com";

export const ANALYTICS = `<script type="module" src="${ANALYTICS_SCRIPT_ORIGIN}/beacon.min.js" data-cf-beacon='{"token": "6b728c8e3b64470d805108066d6afaec"}'></script>`;

/**
 * Adds the tag just before `</head>`. Throws on a page without exactly one
 * `</head>`, or one that already has it.
 *
 * @param {string} html
 * @param {string} [where] the page, for the error
 */
export function withAnalytics(html, where = "a page") {
  if (html.includes(ANALYTICS)) throw new Error(`${where} already has the analytics tag`);
  const parts = html.split("</head>");
  if (parts.length !== 2) throw new Error(`${where} needs exactly one </head>`);
  return `${parts[0]}${ANALYTICS}\n</head>${parts[1]}`;
}
