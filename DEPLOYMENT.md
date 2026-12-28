# Deployment Guide (Vercel + Neon PostgreSQL + Django Backend)

## Architecture & Vercel Django Compatibility Evaluation
- **Frontend (`frontend/`)**: Deploys natively to **Vercel** as a Next.js 16 App Router application (`frontend/vercel.json`).
- **Database**: **Neon PostgreSQL** (`DATABASE_URL` with `sslmode=require` and `conn_max_age=600`).
- **Backend (`backend/`) Compatibility Assessment**:
  - Django + DRF + ReportLab + OpenPyXL + Pillow + Psycopg + Gunicorn + local backup storage (`BACKUP_ROOT`) exceeds Vercel's stateless Python serverless constraints (ephemeral read-only filesystem breaks local `BACKUP_ROOT` snapshots and uploaded `MEDIA_ROOT` logos, and large PDF/Excel exports risk serverless execution timeouts).
  - **Recommended Hosting**: Deploy `backend/` on a persistent Python PaaS (**Render**, **Railway**, or **Fly.io**) using `backend/Procfile` (`gunicorn config.wsgi:application`), and point Vercel's `INTERNAL_API_URL` environment variable to the backend URL so Next.js rewrites keep session cookies first-party.

## Free-Tier & Operating Cost Notes
- **Vercel Hobby**: Free for non-commercial/internal evaluation; commercial/team production requires Vercel Pro (\$20/seat/mo).
- **Neon Free Tier**: 0.5 GB storage, auto-suspend after 5 min inactivity (cold start ~1–2s), 7-day point-in-time history. Production institutions should budget for Neon Launch (\$19/mo) for always-on compute and longer retention.
- **Backend PaaS (Render/Railway)**: Free tiers sleep on inactivity; always-on starter instances typically cost \$5–\$7/mo.

## Production Environment Variables
1. **Backend**: `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=False`, `DJANGO_ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `SESSION_COOKIE_SECURE=True`, `CSRF_COOKIE_SECURE=True`.
2. **Frontend (Vercel)**: `INTERNAL_API_URL=https://your-backend-host/api/v1`.
3. Run `uv run python manage.py migrate` and `uv run python manage.py collectstatic --noinput` on deploy.
