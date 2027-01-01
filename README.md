# South Shore FinTech — ssft-dashboard

Maritime sanctions screening dashboard for shipping manifests. Live site: https://ssft-dashboard.netlify.app

## What is live today

The production site exposes `/api/agent`, `/api/lists`, and `/api/screen`. This repo contains those three handlers and the ClearManifest Agent. A git deploy needs `netlify.toml` so Netlify maps `/api/*` to Functions.

## Six review agents

1. **Intake** (`/api/intake`) reads CSV, JSON, spreadsheets, emails, text PDFs, and scans (OCR when needed) and extracts parties, vessel, IMO, route, and cargo.
2. **Hit investigator** compares a flagged name with the listed party's DOB, nationality, addresses, aliases, program, and IDs, then recommends `likely false match` or `escalate`. A person still decides.
3. **Vessel and ownership** checks the IMO digit, screens vessel/owner/manager names, matches IMO numbers found on OFAC entries, and applies the 50% rule to reviewer-entered stakes.
4. **Watch** (`/api/watch` plus a daily scheduled function) fingerprints the official lists, re-screens stored manifests after a change, and raises in-app alerts.
5. **Audit file** stores a dated SHA-256 record of lists, inputs, hits, recommendations, and sign-off. Export JSON or printable HTML.
6. **Review queue** runs intake → screening → investigator → vessel checks and holds the report for human sign-off.

Open the **Review** tab to use the pipeline. The original Manifests and Agent screens still work.

## Local run

```bash
npm install
npm test
npm run dev
```

## Timed 10-manifest test

1. `npm run dev`
2. In another terminal: `node scripts/timed-review.mjs`
3. Open the Review tab and time how long it takes a person to check the 10 queued reports and sign off.

Sample files are in `samples/`.

## Environment variables

Existing:

- `OPENAI_API_KEY` and `OPENAI_BASE_URL`, or Netlify AI Gateway `NETLIFY_AI_GATEWAY_KEY` and `NETLIFY_AI_GATEWAY_URL`
- optional `SSFT_AGENT_MODEL` (defaults to `gpt-4.1-mini`)

Optional, free accounts:

- `COMPANIES_HOUSE_API_KEY` — free UK Companies House developer key for PSC ownership suggestions
- `RESEND_API_KEY` — free Resend API key for watch emails
- `WATCH_ALERT_EMAIL` — address that should receive watch alerts
- `EMAIL_FROM` — optional verified sender; defaults to Resend's onboarding sender for tests

If the email variables are missing, watch alerts stay in the dashboard. Netlify Blobs works from the Functions runtime with no extra key. Login is not enabled.

## Coverage limits

- OpenSanctions ownership data is **not** loaded. Commercial use needs a paid license. Reviewers enter ownership stakes for the 50% rule.
- There is no live IMO registry lookup.
- OCR depends on readable scans. If a PDF has no text and no extractable page image, paste the text or upload a PNG/JPEG.
- No email sender is configured, so watch alerts stay in the dashboard.
- Screening support only. Not legal advice or an official OFAC clearance.
