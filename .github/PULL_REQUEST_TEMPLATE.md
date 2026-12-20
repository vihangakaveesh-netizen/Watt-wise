## Change Request Summary

<!-- One or two sentences: what changes and who is affected. Link the ticket / issue. -->

**Ticket / Issue:** 

## Change Type

- [ ] **CR** (Change Request: planned change to existing behaviour, tariff rates or configuration)
- [ ] **Feature** (new capability)
- [ ] **Bugfix** (defect correction)
- [ ] **KTLO** (keep-the-lights-on: dependency bumps, maintenance, docs, CI)

**Risk:** [ ] Low  [ ] Medium  [ ] High

## Root Cause / Motivation

<!-- Bugfix: what failed, why, and how this change prevents it. CR / Feature: the business or operational reason. -->

## Impact Assessment

- [ ] Express API contract (`backend-wattwise/src/routes/`)
- [ ] ML service contract or model (`ml_service.py`, `rf_energy_model.pkl`) — new `metrics.json` attached
- [ ] CEB tariff blocks (`compute_bill_lkr()` and `frontend-wattwise/src/utils/cebTariff.js` kept in sync)
- [ ] MongoDB document shape (Mongoose models)
- [ ] Kubernetes manifests (`k8s/`) or Terraform (`infra/terraform/`)
- [ ] New or changed environment variables (documented in `.env.example` / `render.yaml`)

## Automated Validation Checklist

- [ ] **Unit tests:** `cd backend-wattwise && npm test` passes
- [ ] **Model retrain (if ML changed):** `python src/services/train.py` run; test RMSE / R² compared with the previous `metrics.json` and the physics baseline
- [ ] **Frontend build:** `cd frontend-wattwise && npm run build` passes
- [ ] **Postman / API validation:** `npx newman run postman/wattwise.postman_collection.json --env-var "demoPassword=<value>"` passes (tariff maths assertions included)
- [ ] **Security / secrets:** secret scan clean (Gitleaks); no `.env`, `MONGO_URI`, `JWT_SECRET` or demo password committed
- [ ] **Observability:** `GET /health` returns `200` on both `wattwise-api` and `wattwise-ml`; `GET /metrics` returns Prometheus text
- [ ] **IaC (if changed):** `terraform fmt -check && terraform validate`; `kubectl apply --dry-run=client -f k8s/`

## Evidence

<!-- Screenshots, Newman summary, metrics.json diff, or log excerpts. -->

## Rollback Plan

<!-- Fill in the exact steps for this change. Defaults: -->

1. **API and ML (Render):** roll back each service to its previous deploy (Deploys → Rollback), or `git revert <sha>` and push. Roll back `wattwise-ml` first if the change touched the model contract.
2. **Model artifact:** restore the previous `rf_energy_model.pkl` from Git history; never overwrite it without keeping the old file recoverable.
3. **Frontend (Vercel):** promote the previous production deployment.
4. **Data:** describe any document migration and its reverse, or the Atlas snapshot to restore: 
5. **Verify after rollback:** both `/health` endpoints 200, Newman suite green.

## Post-Deployment Verification

- [ ] `/api/version` `git_sha` matches this merge
- [ ] Demo sign-in, usage forecast and tariff simulator work on the live frontend
- [ ] portfolio-hub status badge shows `UP`
