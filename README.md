# niduslabs.dev

The website of Nidus Labs, a one-person app studio. Live at [niduslabs.dev](https://niduslabs.dev).

## What's on it

| Page | Path |
|---|---|
| Studio home | `/` |
| App pages | `/splito`, `/drop`, `/pane`, `/device` |
| Join Splito's Android test (not in search) | `/splito/android` |
| Splito's privacy policy and terms | `/splito/privacy`, `/splito/terms` |
| The same policies as Markdown (the Splito app shows these) | `/splito/privacy.md`, `/splito/terms.md` |
| Release notes (rendered live by the Worker) | `/drop/releases`, `/pane/releases`, `/splito/releases` |

## How it works

- HTML and CSS live in `public/`. The home page's script opens its rooms. Device's replays a simulator session and copies the Homebrew command. Its installer stays at `/device/install`
- `pnpm build` makes the served site in `dist/public/` (gitignored): `public/`, plus the legal pages, with every CSS and JS file renamed by its content hash (`styles.<hash>.css`) so browsers can cache it for a year.
- The studio's design tokens are in `tokens/tokens.generated.css`, copied from the [assets repo](https://github.com/niduslabs-dev/assets) and never edited here. The build adds to each stylesheet only the tokens it reads.
- Served by a Cloudflare Worker with static assets.
- Splito's privacy policy and terms are written in Markdown in `content/splito/`. The build turns them into the pages and also publishes the Markdown itself.
- The three release-notes pages and the Android join page's API (`/api/android-join`) are the only paths that run Worker code (`src/`). Drop's and Pane's read their GitHub releases. Splito's reads Nidus Labs' update server. The API adds people to Google Play's tester list with a Google session kept, encrypted, in a Durable Object.

## Run it

Needs Node and pnpm.

```sh
pnpm install
pnpm build    # dist/public: public/, the legal pages, CSS and JS renamed by content hash
pnpm dev      # build, then http://localhost:8787 (rebuilds when public/, content/ or tokens/ change)
pnpm check    # build, then cf's dry-run deploy: reads the config and dist/public, uploads nothing
pnpm test     # build, then the tests (node --test)
```

**Release notes against a local update server:**
- Run the update server's own `pnpm dev` (port 8795).
- Put `UPDATES_ORIGIN=http://127.0.0.1:8795` in `.dev.vars` (gitignored).
- Splito's API also uses 8787, so run this site on another port when both are up: `pnpm dev --port 8796`.

**The Android join page:**

```sh
cp .dev.vars.example .dev.vars    # test values for this machine only
pnpm dev --port 8797              # then http://localhost:8797/splito/android
```

- With no Google session loaded, Join answers "Couldn’t add you right now".
- How the session is doing: `curl -H "Authorization: Bearer local-session-token" http://localhost:8797/api/android-join/session`
- The two schedules don't run by themselves locally. Hourly check: `curl "http://localhost:8797/cdn-cgi/local/scheduled?cron=17+*+*+*+*"`. Renewal: the same with `cron=*/10+*+*+*+*`
- A real session and list number would change the real tester list, even from a dev copy.

## Deploying

Only CI deploys (`.github/workflows/ci.yml`). Never `cf deploy` from a laptop.

| When | What runs |
|---|---|
| Pull request | `pnpm check` |
| Push to main | `pnpm check`, then deploy in the same job |
| By hand: `gh workflow run ci.yml -R niduslabs-dev/website` | Checks and deploys main as it is |
| Commit touching only Markdown outside `content/`, or `docs/` | Nothing (CI skips) |

**The deploy:**
1. `cf deploy`, tagged with the commit.
2. Fetches the live `/splito/privacy` and `/splito/privacy.md` and looks for the policy's newest sentence.
3. When that sentence changes, update `expected` in both steps of the workflow.

**Secrets and runners:**
- The Worker's own secrets (`bindings.secret()` in `cloudflare.config.ts`) must be set before a deploy.
- Needs `CLOUDFLARE_API_TOKEN` in the `production` environment (main only): a token that can deploy the `niduslabs-website` Worker and nothing else.
- Deploying runs use the `LINUX_RUNNER` variable when set, else `ubuntu-latest`. Reason given: the zone's Bot Fight Mode challenges GitHub's own runners, so the live check can't pass from them. (check: Bot Fight Mode has been off since 2026-11-16)
- Pull requests (forks too) run on GitHub's own `ubuntu-latest`, without the secret, and never on the self-hosted Mac.

## Assets

| What | Comes from |
|---|---|
| Icons, the mark, the link-preview image, and every app page's icons | [niduslabs-dev/assets](https://github.com/niduslabs-dev/assets): its build makes every size, and `npm run icons:sync` there copies them in (list: its `icons.consumers.json`) |
| Drop's panels (`public/drop/*.webp`) | Real captures of the app, light and dark |
| Device’s four demo screens | iOS Simulator captures from the editorial board |

- Never resize or edit an icon here. Change it in the assets repo, build, run `npm run icons:sync` there, and commit the copies here.
- Drop's styles and demos live in `public/drop/drop.css` and `drop.js`, so the default Content-Security-Policy applies.
- Link CSS and JS by their plain names (`/styles.css`); the build swaps in the hashed one.

## Working on it

Part of the Nidus Labs workspace (`~/Work/personal/niduslabs`). Start with the workspace guide `../AGENTS.md` and `../STATUS.md`, then this repo's [AGENTS.md](AGENTS.md).

## License

No license file yet (check).
