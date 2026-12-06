# SafeAI service usage dashboard

An operations lead has ten minutes to decide which service to investigate. The default view flags **Search**. Its request error rate rose from **0.84% to 2.70%** between Oct 17–23 and Oct 24–30, 2026. Focus the service to see the daily trend and the values behind it.

[Live demo](https://safeai-usage-dashboard-alpha.vercel.app/)

## Run locally

With Node.js 24 and pnpm 12.26.0 available, clone the repository and run this from its root.

```sh
pnpm install --frozen-lockfile && pnpm build && pnpm start
```

Open [the dashboard](http://localhost:3000). For development with fast refresh, run `pnpm dev` after installing dependencies.

## What to try

- Select **Focus search** to scope the metrics, trend and comparison to one service. Select **All services** to return to the fleet view.
- Apply a date range or search the service comparison. Open **View daily values** to inspect the chart as a table. Select **web-gateway** to see the Oct 19 gap.
- Open **Data coverage and methods** to see the issues found in the source.

The three signals measure request-weighted error rate, the highest median of a service's reported daily p95 values, and cost per 1,000 requests with usable cost. The page uses the latest seven days in the selection, or the full selection when it is shorter. Week-over-week comparisons require two calendar weeks and sufficient coverage. Error-rate and unit-cost deltas compare the same service-days with usable observations in both weeks. The current levels use all usable observations. The investigation ranks increases of at least 0.25 percentage points with five or more matched service days. The UI rounds each displayed value independently.

## API and source data

`GET /api/usage` returns the normalized observations and the dataset-wide issue list. Pass `service`, `from` and `to` to filter observations. Dates are inclusive, in `YYYY-MM-DD` format. Invalid values and repeated filters return HTTP 400.

```sh
curl "http://localhost:3000/api/usage?service=search&from=2026-10-24&to=2026-10-30"
```

The file contains 241 input rows for eight services over October 1–30, 2026. The app uses 239 observations after normalization. The original fixture is included for reproducibility. [SafeAI dataset](https://hiring.safeai.global/datasets/service-usage.json)

| Finding | Handling |
| --- | --- |
| Exact `payments-api` duplicate on Oct 12 | Count it once and report the duplicate. |
| Null p95 on Oct 5 for `media-resize` and Oct 15 for `auth-api` | Keep the other measurements. Exclude the null values from latency and display them as unavailable. |
| `search` cost of −$130.28 on Oct 9 | Exclude that cost and its request volume from unit cost. Keep traffic, errors and latency. |
| Ambiguous `Payments-API` row on Oct 19 | The canonical `payments-api` already has a row, and `web-gateway` is missing. Quarantine the ambiguous row and show a coverage gap. |
| Real Search spike near month-end | Preserve it in the trend and call out the error-rate increase. |

## Code and verification

The page and API import the same normalized snapshot from `src/lib/snapshot.ts`. The page sends this small snapshot with its initial render so filters can respond locally. The feed has one region per service. The normalized record key is the service and UTC calendar date. Metric rules live in `src/lib/review.ts`. The chart's daily values and the chart itself read from the same observations.

```sh
pnpm test
pnpm lint
pnpm typecheck
pnpm build
pnpm exec playwright install chromium
pnpm test:browser
```

The two data tests cover the actual fixture repairs and the matched-week Search signal. Three Playwright checks cover the keyboard workflow and filter recovery, reflow with increased text spacing, chart labels at 200% text size, dark forced colors, reduced motion, automated axe scans at 320, 360 and 1440 pixels, and the API contract. The browser suite uses a production build. To use an installed Chrome binary, set `PLAYWRIGHT_CHANNEL=chrome`.

## Built with Codex

This project used a spec-first, AI-assisted workflow. The source data audit and the approved [implementation spec](SPEC.md) came before app code. The spec fixes the decision, data rules, metric formulas and acceptance checks in Git. The [dashboard direction](docs/dashboard-direction.md) defines the first-screen hierarchy and motion. [AGENTS.md](AGENTS.md) records the working rules for future changes.

| Skill | Applied to |
| --- | --- |
| [Grill Me](https://github.com/mattpocock/skills/tree/f72828b1963140a33111a18bb3c4c64ebac305bc/skills/productivity/grill-me) | Confirmed the stack, initial investigation, comparison window, ambiguous row handling and publication timing. |
| [Impeccable](https://github.com/pbakaus/impeccable/tree/2c8eadfe116fd49e53ac8bc7e0b90495758335e5/.agents/skills/impeccable) | Defined the visual hierarchy and motion. Used its critique and polish guidance and ran its local design detector. |
| [Playwright CLI](https://github.com/microsoft/playwright-cli/tree/bca79d3697a752a0b7fbfaeb09bcff18b9dab0a2/skills/playwright-cli) | Inspected rendered Chrome layouts and console output. Added repeatable production browser tests with Playwright Test. |
| [Caveman](https://github.com/JuliusBrussee/caveman/tree/c1b12c1771c2314a7f2ea0ec7d503f50e323f6c4/skills/caveman) | Kept Codex chat and progress updates concise. |
| Codex skill-installer and Karpathy guidelines | Installed pinned project-local skill sources and used the acceptance criteria to scope edits and checks. |

Git history records the spec, implementation, verification and the pre-publication hardening review. The linked skill sources are pinned for review. The local skill installs are development tools. The dashboard and its tests run from the lockfile.

## One thing I’d change

I’d give each service a stable ID and check it when the data arrives. On October 19, one record had an ambiguous service name, so the dashboard showed a gap. Checking IDs earlier would help the data owner catch and correct that record before it affects the report.
