/**
 * Prerenders a same-origin page when a visitor hovers or presses a link to it (Chromium only; Safari and
 * Firefox ignore it). Leaves out the Markdown the Splito app reads, `download` links, and every other origin
 * and scheme (store links, DMGs, mailto), which `/*` never matches. Every page carries this exact block: the
 * Content-Security-Policy allows it by its hash, and a test checks each page and the policies against it.
 */
export const SPECULATION_RULES = `<script type="speculationrules">{"prerender":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/*.md"}},{"not":{"selector_matches":"[download]"}}]},"eagerness":"moderate"}]}</script>`;
