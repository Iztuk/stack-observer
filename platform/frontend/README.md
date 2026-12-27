# Stack Observer frontend

Vite, React, TypeScript, Tailwind CSS, and shadcn UI starter for Stack Observer.

## Run locally

```bash
npm install
npm run dev
```

The Vite dev server serves the UI only. Authenticated API requests need a server at the same origin that routes `/api` to the platform backend. Opening Vite directly without that routing returns HTML for API requests.

## Pages

| Route | Starter page |
| --- | --- |
| `/` | Redirects to the dashboard |
| `/dashboard` | shadcn dashboard with sample data |
| `/sboms` | Live SBOM table from `/api/sboms` |
| `/sboms/:sbomId` | SBOM details, package table, and selected-package dependency graph from `/api/sboms/{id}` |
| `/scans` | Live scans table from `/api/scans` |
| `/scans/:scanId` | Scan summary and vulnerability matches from `/api/scans/{id}` |

Dashboard metrics and table rows are sample data. When platform authentication is enabled, the frontend uses the backend OIDC login and cookie based API session.

API requests use same-origin `/api` paths. Serve the frontend and platform API from the same origin for authenticated use.

Select a package in the SBOM package table to render its upstream dependents and downstream dependencies. The graph reads Syft `dependency-of` relationships and keeps all reachable packages in the selected package's graph.

The frontend follows the system light or dark preference automatically. The application graph uses a white or black canvas with contrasting monochrome dependency lines.

Run `npm run build` and `npm run lint` to check the frontend.
