# Relay | Service operations

[Open the live dashboard](https://tanmay9tailed.github.io/service-usage-dashboard/)

GitHub Pages hosts the static frontend and JSON snapshot. The browser runs the same cleaning function as the Node API. Run locally to use the HTTP API.

Run **npm start** with Node.js 20 or later, then open http://127.0.0.1:3000. No install, credentials or database required. Set PORT to change the port. Run **npm test** for the six Node tests.

## Morning review

Start with search. From Oct 17–23 to Oct 24–30, its error rate rose from 0.84% to 2.70% while requests fell from 1,605,568 to 1,564,182. Peak daily p95 rose from 598 to 1,389 ms. Check the search service's deployments and upstream dependencies around Oct 21. These readings alone do not identify a cause.

Click **Inspect search** to isolate it. The service and inclusive date filters update the cards, chart, notes, table and CSV. Text search narrows only the table by name or region. Column headings sort the results. The CSV contains cleaned daily records with blanks for unknown fields.

## Implementation

- server.js serves an explicit list of assets and GET /api/usage. Try /api/usage?service=search&from=2026-10-24&to=2026-10-30. Invalid ranges and unknown services return 400.
- usage.js cleans the fixed snapshot once at startup. The local dashboard fetches the 239 retained readings once and uses the same module for local aggregation. This keeps filtering responsive for the small dataset.
- app.js renders native controls, SVG trends and the service table. The tests exercise the real fixture, aggregation, alerts and HTTP handler in memory.
- The overall rate is total errors divided by total requests. Spend is summed in cents. Peak p95 means the largest observed daily p95. Daily percentiles cannot recover a pooled percentile.
- The alert compares the last two equal windows of up to seven days within the selection, requiring at least three days each and complete service coverage. It shows the largest rise of at least 0.5 percentage points and 50% relative. These are triage heuristics, not contractual thresholds.

## Data decisions

The original service-usage.json is unchanged. The expected grain is one service, region and date. The snapshot has one region per service.

| October 2026 | Action |
| --- | --- |
| 5 and 15 | Keep media-resize and auth-api readings with missing p95. Ignore only the missing metric. |
| 9 | Exclude the negative search charge of −$130.28 pending confirmation of a possible credit. Spend represents reported nonnegative charges. |
| 12 | Drop the identical payments-api duplicate. |
| 19 | Normalize names and prefer the lowercase payments-api row over the conflicting Payments-API record. web-gateway is missing that day. Avoid inferring a replacement from traffic alone. |

After cleaning, 239 of 240 expected service-days contribute 44,229,319 requests, 167,518 errors and $16,713.25 in reported charges. Missing service-days are left blank. Fleet totals on Oct 19 are partial.

## With more time

I'd reconcile the Oct 19 conflict against stable service IDs from the source and add a coverage check against an independent calendar and service registry. The current gap check only detects dates present somewhere in the snapshot.

