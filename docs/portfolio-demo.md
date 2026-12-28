# Portfolio demo conversion

The public fork is a static site built from `frontend/landing` and `frontend/dashboard`. Render serves only `frontend/build/site`. No Java, Python, Express, database, local inference runtime, or API service is deployed.

The authenticated application has been removed. Dashboard entry always chooses demo mode, regardless of URL flags. Session cookies and tokens are not read or sent. Deleted authentication URLs return 404. Sample profile IDs are restricted to 1, 2 and 3.

All application data calls go through `dashboard/src/demo/request.ts`. This local adapter returns fictional fixtures or runs `demo/simulation.ts`; it never calls `fetch`, opens a socket, or delegates unknown routes. Unknown endpoints and writes fail closed. Sample transactions, graph edits, watchlists and saved forecasts are scoped to the visitor's browser. The reset action removes this origin's FinApp-prefixed storage entries.

File selection, uploads, CSV/JSON downloads, clipboard export, profile-photo editing, Google sign-in, external market/news integrations and model-provider controls were removed. The Scenario guide performs local baseline/stress comparisons. Static chart and currency figures are labeled as illustrative data.

`render.yaml` defines one static site and blocks connections with `connect-src 'none'`, embedding with `frame-ancestors 'none'`, and form navigation with `form-action 'none'`. Script sources are restricted to this origin. Inline CSS is allowed for chart and React rendering. MIME, referrer and browser-permission headers are also configured. The local preview mirrors these headers so browser tests exercise them before deployment.

The original backend and deployment source was removed from the current tree; historical Git commits and class-project documents were not rewritten. A content-pattern scan of the working tree found no private keys or common live API-token formats. This is a limited check, not a claim about every historical commit or every possible secret format.

The Render account, repository access and deployment remain under the owner's control. No deployment is implied by a successful local build. After connecting the fork, confirm that the Render resource is a Static Site, that no extra paid resources were added, that the public URLs work, and that LinkedIn's preview uses the correct hosted image address.
