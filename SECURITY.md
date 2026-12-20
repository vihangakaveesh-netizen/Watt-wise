# Security Policy

## Supported Versions

| Version | Supported |
|---|---|
| `main` branch / current production deployment | Yes |
| Older commits, tags and forks | No |

This is a portfolio project maintained by one person. Fixes land on `main` only.

## Secret Management

- All secrets are read from environment variables. Placeholders live in `backend-wattwise/.env.example` and `frontend-wattwise/.env.example`; real `.env` files are git-ignored and must never be committed.
- Production secrets are set in the Render and Vercel dashboards: `MONGO_URI`, `JWT_SECRET`, `DEMO_USER_PASSWORD`, optional `EMAIL_USER` / `EMAIL_PASS`.
- The demo password is never committed. `VITE_DEMO_EMAIL` / `VITE_DEMO_PASSWORD` are bundled into the public JS, so they must only point at a demo-only account.
- Kubernetes manifests (`k8s/`) and Terraform (`infra/terraform/`) reference secrets by name only (Kubernetes Secrets / AWS Secrets Manager); values are set out-of-band.
- Scan for secrets with Gitleaks before pushing. If a secret is exposed, rotate it first, then remove it from history.

## Security Controls in Place

- Bcrypt password hashing (Mongoose pre-save hook) and JWT authentication.
- Rate limiting on `/api/users` (40 requests/min per client).
- Security headers (`nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`) and an `X-Request-ID` on every response.
- Pydantic validation on every ML service request.
- Power BI CSV export neutralises spreadsheet formula injection.

## Reporting a Vulnerability

Please **do not open a public issue**. Report privately by either:

- GitHub: **Security → Report a vulnerability** on this repository (private vulnerability reporting), or
- Email: [vihangapalliyage@gmail.com](mailto:vihangapalliyage@gmail.com) with the subject `SECURITY: WattWise`.

Include the affected endpoint or file, reproduction steps and the impact you observed. You can expect an acknowledgement within 3 business days and a status update within 14 days (best effort). Please give a reasonable window to fix the issue before public disclosure. Testing must stay within your own local deployment or the public demo account; do not run denial-of-service or data-destructive tests against the live demo.
