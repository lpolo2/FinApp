# FinApp · Public portfolio demo

A browser-only showcase fork of the original FinApp university project. Visitors can explore the landing page, switch between three fictional profiles, edit financial graphs and budgets, inspect sample investment charts, and run educational forecasts. No account is required.

This fork has no backend service, database, authentication, Google sign-in, mail service, AI provider, API key, bank integration, file upload, or download. Edits and saved forecasts stay in the visitor's browser. Use fictional values only. **Reset demo** clears this site's FinApp demo data and restores the samples.

## Model and security boundaries

Stock, crypto and exchange-rate displays are illustrative sample data. Forecasts use a bounded browser model with 256 reproducible paths, simplified monthly cash flow and editable assumptions. They do not use live historical calibration. The regime model uses illustrative transitions. Debt models compare avalanche and snowball with the same payment budget. Recurring ledger entries are excluded from forecasts; modeled flows come from the Node Graph. These are educational examples, not financial advice or production financial calculations.

The site sets a Content Security Policy that blocks connections, frames, workers, plugins, and form navigation. It allows local scripts/assets and inline styles needed by React charts. There are no server endpoints for visitors to mutate or query. Browser storage belongs to each visitor and can be changed or cleared by them. No application can promise zero vulnerabilities; keep dependencies updated and preserve the static-only deployment boundary.

The original Java/Python services, authentication pages, proxy, server launchers and service-specific tests were removed from this fork. Historical project documents under `docs/` and `arch/` describe the original class project and are not instructions for this deployment. The current implementation and deployment instructions are this README, `render.yaml`, and [the portfolio demo notes](docs/portfolio-demo.md).

Built from the original FinApp Software Engineering team project at Rowan University. This showcase retains its interactive React, D3, Recharts, TypeScript and Tailwind interface while replacing connected services with fictional local data.
