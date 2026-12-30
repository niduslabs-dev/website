/**
 * Gives each stylesheet the studio's design tokens it reads, and no others.
 *
 * `tokens/tokens.generated.css` is the whole generated file, copied from the
 * assets repo (`scripts run tokens -- sync website`) and never served. The
 * build puts the declarations a stylesheet needs at its top, so the tokens cost
 * no request and no unused bytes.
 */

/** `--name: value;` inside a block of the generated file. */
const DECLARATION = /^\s*(--[\w-]+): (.+);$/gm;
/** The blocks of the generated file the site can match: it never sets `data-theme` or `data-contrast`. */
const LOOKS = [
  { media: "(prefers-color-scheme: dark)", selector: ":root:not([data-theme])" },
  { media: "(prefers-contrast: more)", selector: ":root:not([data-theme]):not([data-contrast])" },
  {
    media: "(prefers-color-scheme: dark) and (prefers-contrast: more)",
    selector: ":root:not([data-theme]):not([data-contrast])",
  },
];

const declarations = (block) =>
  new Map([...block.matchAll(DECLARATION)].map((match) => [match[1], match[2]]));

/** The text between `opening` and its closing brace on a line of its own. */
function blockAfter(css, opening, indent = "") {
  const start = css.indexOf(opening);
  const end = css.indexOf(`\n${indent}}\n`, start);
  if (start < 0 || end < 0) throw new Error(`the generated tokens have no block ${opening.trim()}`);
  return css.slice(start + opening.length, end);
}

/**
 * Reads the generated file: every token's value, and the values that differ in
 * dark and in Increase Contrast.
 *
 * @param {string} css
 */
export function readTokens(css) {
  const base = declarations(blockAfter(css, ':root, [data-theme="light"] {\n'));
  const looks = LOOKS.map(({ media, selector }) => ({
    media,
    values: declarations(blockAfter(css, `@media ${media} {\n  ${selector} {\n`, "  ")),
  }));
  return { base, looks };
}

/** The first word of a token's name: `space`, `radius`, `motion`. */
const groupOf = (name) => name.split("-")[2];

/** Every `var(--name)` in a stylesheet that the stylesheet doesn't declare itself. */
function readNames(css) {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const own = new Set([...code.matchAll(/(?:^|[;{\s])(--[\w-]+)\s*:/g)].map((match) => match[1]));
  const read = new Set([...code.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1]));
  return [...read].filter((name) => !own.has(name));
}

/**
 * The stylesheet with the tokens it reads declared first. Throws when it reads
 * a name from a token group that has no such token, so a typo or a removed
 * token fails the build instead of leaving a property unset.
 *
 * @param {string} css
 * @param {ReturnType<typeof readTokens>} tokens
 * @param {string} [where] the stylesheet, for the error
 */
export function withTokens(css, { base, looks }, where = "a stylesheet") {
  const groups = new Set([...base.keys()].map(groupOf));
  const names = readNames(css);
  const missing = names.filter((name) => !base.has(name) && groups.has(groupOf(name)));
  if (missing.length) throw new Error(`${where} reads ${missing.join(", ")}, which isn't a token`);

  const used = names.filter((name) => base.has(name)).sort();
  if (used.length === 0) return css;
  const block = (list, values) =>
    `:root{${list.map((name) => `${name}:${values.get(name)}`).join(";")}}`;
  const varies = used.filter((name) =>
    looks.some(({ values }) => values.has(name) && values.get(name) !== base.get(name)),
  );
  const modes = looks.flatMap(({ media, values }) => {
    const list = varies.filter((name) => values.has(name));
    return list.length ? [`@media ${media}{${block(list, values)}}`] : [];
  });
  return `${[block(used, base), ...modes].join("\n")}\n${css}`;
}
