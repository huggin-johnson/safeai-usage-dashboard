# Service usage dashboard

## Goal

An operations lead has ten minutes to decide what to investigate. On first load, show the most relevant deterioration, its size, and the affected service. Let the reader select any service and check the underlying daily data.

## Delivery

- A Next.js App Router page at / and a JSON route at /api/usage, built with strict TypeScript, Tailwind CSS and pnpm. Node.js 24 is the supported runtime.
- The original SafeAI JSON is the only runtime data source. One production run command from a clean checkout with Node and pnpm available installs locked dependencies and starts the app. No credentials or database are required.
- The page server and route handler read one normalization pipeline. The browser receives the small normalized snapshot on first render and filters it locally. The API accepts optional service, from and to query parameters, with inclusive ISO dates and HTTP 400 for invalid or repeated filters.
- Keep specs in Git. Publish a small sequence of reviewable commits headed by this spec. Review timing is a separate decision.

## Default workflow

1. Open all services and the full Oct 1–30, 2026 snapshot. Identify the largest qualifying error-rate increase with a direct action to focus that service.
2. Read three signals for the last seven calendar days of the visible range. Compare with the preceding seven calendar days when both windows are inside the range.
3. Inspect daily error rate for the flagged service on the default chart. The selected service takes over the chart on drill-down. Named options cover all eight services.
4. Browse the service comparison and accessible daily values. Search filters the service list, and the inclusive date filter updates every metric and the chart. Clear and empty states provide a way back to results.

## Metric contract

| Signal | Calculation | Decision |
| --- | --- | --- |
| Request error rate | Sum of errors divided by sum of requests over observed rows. Show the change in percentage points. | See whether the share of failed requests grew. |
| Highest typical daily p95 | For each service, take the median of available daily p95 values. Show the highest median in the selection and compare that same service in the preceding window. In single-service scope, show its median. | Identify the service with the slowest typical day and inspect its trajectory. |
| Cost per 1,000 requests | Divide the sum of usable costs by the sum of requests on those same rows, then multiply by 1,000. | See whether the measured unit cost changed as traffic varied. |

Use equal-length calendar windows to control for weekday mix. A range shorter than seven days uses the days available and labels the actual length. Keep a metric unavailable when its denominator or samples are absent. A seven-day comparison requires both complete calendar windows in the selection and sufficient observations for the compared metric. Show coverage and omit unavailable comparisons. Daily p95 values cannot be combined into a cross-request p95 or used to infer an SLA breach.

The investigation callout picks the service with the largest error-rate rise of at least 0.25 percentage points and at least five matched service days across the windows. Compare error rate and unit cost using the same service and weekday in both windows. Each pair must have usable measurements for that metric. Current levels use all usable observations in the latest window. The investigation uses matched service-days. Expose the exact observed rates, percentage-point change, and a linked service view. The threshold is a prioritization heuristic.

## Data rules

The public download matches the supplied attachment byte for byte. The file has 241 input rows, an Oct 1–30 span, and eight canonical services.

| Source finding | Required behavior |
| --- | --- |
| Duplicate payments-api, Oct 12 | Keep one identical observation. Report one duplicate. |
| Missing p95 for media-resize, Oct 5, and auth-api, Oct 15 | Keep the rows and their other fields. Report missing latency and exclude those values from latency statistics. |
| Search cost of −$130.28 on Oct 9 | Keep request, error and latency values. Treat cost as unavailable and exclude its request volume from unit cost. |
| Payments-API on Oct 19 | An ordinary payments-api record is already present and web-gateway is absent. Exclude the ambiguous record. Mark the web-gateway date missing and leave a gap wherever it is plotted. |
| Late-month Search spike | Preserve the observed increase. A valid extreme value can be the day's most important evidence. |

Return normalized rows and a dataset-level list of issues from the API. Keep the original fixture file unchanged. Reject rows with an invalid service identifier or invalid required fields. Keep optional metrics nullable. Surface gap dates without generating synthetic data rows.

## Verification criteria

- Running the documented command serves the dashboard and JSON API. Filtering by search returns the selected service and date range only. Unsupported services and invalid dates return HTTP 400 with an explanatory message.
- The fixture yields 239 usable rows, eight services, two latency gaps, one rejected cost and one missing service-day. Duplicate traffic and the ambiguous record contribute nothing to results.
- The latest Search error rate is about 2.70%, up from 0.84% over the previous seven days. The callout opens Search, service and date filters stay in sync, and October 19 for web-gateway is disclosed as missing.
- A keyboard user can operate filters and inspect findings. The chart has a text description and daily data alternative. The page keeps a readable layout from 320 px to 1440 px. Verify text spacing at narrow widths, non-text contrast, dark forced colors and reduced motion. Chart dates must align with their observations and remain legible at intermediate widths when text is enlarged. In the daily table, provide an accessible label for missing measurements.
- Run data tests, static checks and a production build. Exercise the first-screen workflow with Playwright, check the browser console, and report the accessibility checks performed.

## Scope

A single review screen with fixed source data. The next production improvement would validate service identity and each metric at ingestion, with quarantined records reviewed by the feed owner.
