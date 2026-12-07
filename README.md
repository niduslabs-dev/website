# niduslabs.dev

The website of Nidus Labs, a one-person app studio. Live at [niduslabs.dev](https://niduslabs.dev).

## What's on it

| Page | Path |
|---|---|
| Studio home | `/` |
| App pages | `/splito`, `/drop`, `/pane` |
| Splito's privacy policy and terms | `/splito/privacy`, `/splito/terms` |
| The same policies as Markdown (the Splito app shows these) | `/splito/privacy.md`, `/splito/terms.md` |
| Release notes (rendered live by the Worker) | `/drop/releases`, `/pane/releases`, `/splito/releases` |

## How it works

- Plain HTML and CSS in `public/`.
- Served by a Cloudflare Worker with static assets.
- Splito's privacy policy and terms are written in Markdown in `content/splito/`. `pnpm build` turns them into the pages and also publishes the Markdown itself.
- The three release-notes pages are the only paths that run Worker code (`src/`). Drop's and Pane's read their GitHub releases. Splito's reads Nidus Labs' update server.

## Run it

Needs Node and pnpm.

```sh
pnpm install
pnpm build    # the Splito legal pages and their Markdown, from content/splito
pnpm dev      # build, then http://localhost:8787
pnpm check    # build, then wrangler's dry-run deploy: reads the config and public/, uploads nothing
pnpm test     # the release-notes Worker's tests (node --test)
```

**Release notes against a local update server:**
- Run the update server's own `pnpm dev` (port 8795).
- Put `UPDATES_ORIGIN=http://127.0.0.1:8795` in `.dev.vars` (gitignored).
- Splito's API also uses 8787, so run this site on another port when both are up: `pnpm build && npx wrangler dev --port 8796`.

## Deploying

Only CI deploys (`.github/workflows/ci.yml`). Never `wrangler deploy` from a laptop.

| When | What runs |
|---|---|
| Pull request | `pnpm check` |
| Push to main | `pnpm check`, then deploy in the same job |
| By hand: `gh workflow run ci.yml -R niduslabs-dev/website` | Checks and deploys main as it is |
| Commit touching only Markdown outside `content/`, or `docs/` | Nothing (CI skips) |

**The deploy:**
1. `wrangler deploy`, tagged with the commit.
2. Fetches the live `/splito/privacy` and `/splito/privacy.md` and looks for the policy's newest sentence.
3. When that sentence changes, update `expected` in both steps of the workflow.

**Secrets and runners:**
- Needs the repo secret `CLOUDFLARE_API_TOKEN`: the shared Nidus Labs token, with Workers deploy rights on the account in `wrangler.jsonc`.
- Deploying runs use the `LINUX_RUNNER` variable when set, else `ubuntu-latest`. Reason given: the zone's Bot Fight Mode challenges GitHub's own runners, so the live check can't pass from them. (check: Bot Fight Mode has been off since 2026-11-16)
- Pull requests (forks too) run on GitHub's own `ubuntu-latest`, without the secret, and never on the self-hosted Mac.

## Assets

| What | Comes from |
|---|---|
| Icons, the mark, the link-preview image | [niduslabs-dev/assets](https://github.com/niduslabs-dev/assets): `web/`, `logo/`, `social/og-image.png` |
| Drop's page icons (`public/drop/`) | `apps/drop/Drop.iconset`: `icon_32x32`, and `icon_512x512@2x` shrunk by `sips` to 180 and 168 |
| Pane's page icons (`public/pane/`) | `apps/pane/favicon-32.png`, and `png/icon-1024.png` shrunk by `sips` to 180 and 168 |
| Drop's two screenshots | Real captures of the app's popup |

- Copy the icons, the mark and the link-preview image again when the assets change.
- Drop's styles live in `public/drop/drop.css`, so the default Content-Security-Policy applies.

## Working on it

Part of the Nidus Labs workspace (`~/Work/personal/niduslabs`). Start with the workspace guide `../AGENTS.md` and `../STATUS.md`, then this repo's [AGENTS.md](AGENTS.md).

## License

No license file yet (check).
