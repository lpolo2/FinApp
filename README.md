# FinApp · Public portfolio demo

A browser-only showcase fork of the original FinApp university project. Visitors can explore the landing page, switch between three fictional profiles, edit financial graphs and budgets, inspect sample investment charts, and run educational forecasts. No account is required.

This fork has no backend service, database, authentication, Google sign-in, mail service, AI provider, API key, bank integration, file upload, or download. Edits and saved forecasts stay in the visitor's browser. Use fictional values only. **Reset demo** clears this site's FinApp demo data and restores the samples.

## Run locally

Use Node.js 24 and npm. From the repository root:

```powershell
npm ci --include=dev --prefix frontend
npm ci --include=dev --prefix frontend/landing
npm ci --include=dev --prefix frontend/dashboard
npm run build --prefix frontend
npm run preview --prefix frontend
```

Open [localhost:8080](http://localhost:8080). The preview server binds only to the local computer. No Docker, Java, Python, Ollama, `.env` file, credentials, or database setup is needed.

## Deploy to Render for free

1. Push this fork and its changes to your own GitHub repository.
2. In your own [Render dashboard](https://dashboard.render.com), choose **New → Blueprint**, connect the repository, and select its deployment branch.
3. Review the generated resources. There should be **one Static Site**, named `finapp-portfolio-demo`, and no databases or other services. Apply the Blueprint.
4. After the build succeeds, open the actual `https://…onrender.com` address shown by Render. Use that address on LinkedIn or your resume. The landing page is `/`; the demo is `/dashboard/`.

[render.yaml](render.yaml) contains the complete static-site build, routes, and security headers. The publish directory is **`frontend/build/site`** relative to the repository, or **`build/site`** with Render's root directory set to `frontend`. Do not deploy the repository root as static files or use a Docker/Web Service deployment.

The Blueprint creates no paid resources and requests no secrets. Render static sites have no instance charge or idle spin-down. Build and bandwidth usage still fall under your workspace's included allowances; stay within them and do not enable paid upgrades or services. See [Render free hosting](https://render.com/docs/free) and [static sites](https://render.com/docs/static-sites).

No Render password or API token needs to be shared with anyone. Use the hosted URL Render actually assigns; the configured site name does not guarantee an available subdomain. Existing resources in a Render account are managed separately: this configuration does not delete or stop older services.

## LinkedIn preview

The landing pages include Open Graph metadata and a local 1200×630 PNG preview. During deployment, the build uses Render's automatically supplied public site URL to write absolute image and page URLs. No credentials or manual URL configuration are needed. Once the site is live, use [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/) to check the public link.

## Checks

```powershell
npm run check --prefix frontend
npm run test:browser --prefix frontend
npm audit --prefix frontend
npm audit --prefix frontend/dashboard
npm audit --prefix frontend/landing
```

The browser checks require Chrome or Edge. They use an isolated temporary browser profile and a local server, and verify landing pages, dashboard tabs, fictional profiles, forecasts, local reset, and mobile layout. They reject data requests, external requests, downloads, password fields, file inputs, and Content Security Policy violations.

The production build publishes an explicit asset set and rejects authentication assets, file-transfer code, backend URLs, and unexpected output types. Only `build/site` is published; browser-test screenshots and temporary profiles live outside it.

## Model and security boundaries

Stock, crypto and exchange-rate displays are illustrative sample data. Forecasts use a bounded browser model with 256 reproducible paths, simplified monthly cash flow and editable assumptions. They do not use live historical calibration. The regime model uses illustrative transitions. Debt models compare avalanche and snowball with the same payment budget. Recurring ledger entries are excluded from forecasts; modeled flows come from the Node Graph. These are educational examples, not financial advice or production financial calculations.

The site sets a Content Security Policy that blocks connections, frames, workers, plugins, and form navigation. It allows local scripts/assets and inline styles needed by React charts. There are no server endpoints for visitors to mutate or query. Browser storage belongs to each visitor and can be changed or cleared by them. No application can promise zero vulnerabilities; keep dependencies updated and preserve the static-only deployment boundary.

The original Java/Python services, authentication pages, proxy, server launchers and service-specific tests were removed from this fork. Historical project documents under `docs/` and `arch/` describe the original class project and are not instructions for this deployment. The current implementation and deployment instructions are this README, `render.yaml`, and [the portfolio demo notes](docs/portfolio-demo.md).

Built from the original FinApp Software Engineering team project at Rowan University. This showcase retains its interactive React, D3, Recharts, TypeScript and Tailwind interface while replacing connected services with fictional local data.
