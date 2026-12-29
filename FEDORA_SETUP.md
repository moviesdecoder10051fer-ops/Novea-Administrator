# Fedora Linux Setup & Cross-Platform Sync Guide

## Prerequisites (Fedora 44)
- Python 3.12+ (managed by `uv`)
- `uv` (`curl -LsSf https://astral.sh/uv/install.sh | sh`)
- Node.js 20+ & `npm`
- Native libraries for WeasyPrint (`pango`, `cairo`, `gdk-pixbuf2`, `harfbuzz`, `fontconfig`, `freetype`)

## Local Scripts
- `./scripts/setup-local.sh` — Check dependencies, sync backend/frontend, run migrations (pass `--seed` only when explicitly seeding synthetic demo data).
- `./scripts/start-local.sh` — Start persistent `systemd --user` units (`vmch-backend.service` on `127.0.0.1:8000`, `vmch-frontend.service` on `localhost:3000`).
- `./scripts/stop-local.sh` — Stop both local services cleanly.
- `./scripts/check-local.sh` — Verify systemd status and HTTP 200 health on `/api/v1/health/` and `localhost:3000`.
- `./scripts/backup-local.sh` — Create an integrity-checked SQLite + `.env` + private uploads backup in `~/Documents/VMCH_BACKUPS/`.
- `./scripts/update-local.sh` — Safe Windows-to-Fedora sync workflow (verifies clean tracked tree, guards against production `DATABASE_URL`, backs up, pulls `--ff-only`, syncs deps, migrates, builds, restarts, and checks health).

## Recommended Windows ↔ Fedora Workflow
1. On Windows: commit and push changes to `origin/master` (`scripts/backup-local.ps1` before major changes).
2. On Fedora: run `./scripts/update-local.sh` to safely pull, migrate local SQLite, rebuild, and restart `systemd --user` services.
3. Never commit `.env`, `db.sqlite3`, `private_declarations/`, `private_recruitment/`, or backups.
