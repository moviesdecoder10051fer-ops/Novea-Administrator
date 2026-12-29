# Production Deployment & Rollback Guide

## Architecture
- **Frontend (Vercel)**: `https://vmch.vercel.app` (Next.js App Router, `frontend/` root directory, `master` branch)
- **Backend (Render)**: `https://vmch-backend.onrender.com` (Django REST Framework + Gunicorn, `https://vmch-backend.onrender.com/api/v1/health/`)
- **Database**: Render Managed PostgreSQL (existing production database; never reset or seeded with local synthetic records)

## Deployment Steps
1. Verify local backend (`uv run pytest -v`) and frontend (`npm run lint && npx tsc --noEmit && npx next build --webpack`) pass.
2. Push verified commits to `origin master` (`git push origin master`).
3. Vercel automatically builds and deploys `frontend/` from `master`. If needed, trigger/inspect via Vercel CLI (`vercel --prod` or Vercel dashboard).
4. If backend changes were made, monitor Render deployment logs and verify `GET https://vmch-backend.onrender.com/api/v1/health/` returns HTTP `200`.

## Rollback Procedure
- **Frontend (Vercel)**: In Vercel Dashboard → Deployments, select the previous `READY` deployment and click **Promote to Production** (or `vercel rollback`).
- **Git**: Revert the offending commit with `git revert <commit>` and push to `origin master` (never force-push `master`).
