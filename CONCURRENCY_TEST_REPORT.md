# Concurrency & Multi-User Reliability Report (Phase 1.8.8)

## Test Environment
- **Backend**: Django 6.1.4 + Gunicorn/Runserver on `127.0.0.1:8000` (local SQLite)
- **Frontend**: Next.js 16.5.3 production build on `localhost:3000`
- **Isolation**: Separate `http.cookiejar` / Playwright `BrowserContext` sessions per user (never shared tabs).

## Observed Results

### 1. Backend Pytest Concurrent Thread Test (`test_phase188_concurrent_independent_sessions`)
- **5 independent authenticated users** (`ThreadPoolExecutor(max_workers=5)`) executing `/auth/me/`, `/employees/`, `/departments/`, and `POST /employees/drafts/`:
  - **PASS**: All 5 sessions returned HTTP `200` on reads, HTTP `201` on draft creation (5 unique `draft_id`s), zero duplicate IDs, zero cross-user leakage.

### 2. Playwright Multi-Context Test (`phase188_unified_and_persistence.spec.ts`)
- **2 independent browser contexts** (`Developer` + `arun` logging in and loading `/reports/employees/nmc-faculty` and `/reports/students` concurrently):
  - **PASS**: Both sessions isolated, zero unexpected redirects to `/login`.

### 3. Live Loopback Benchmark (1, 5, 10 Concurrent Users from `127.0.0.1`)
- **1 user**: `ok=6`, `429=0`, `5xx=0`, `median=9.0ms`, `p95=78.5ms`, `max=259.5ms`
- **5 users**: `ok=12`, `429=3` (per-IP `/auth/login/` rate limit), `5xx=0`, `median=4.4ms`, `p95=170.3ms`, `max=314.0ms`
- **10 users**: `429=10` (per-IP `/auth/login/` rate limit from shared loopback IP), `5xx=0`, `median=11.1ms`, `p95=13.4ms`, `max=14.1ms`

## Notes & Limitations
- Login throttling intentionally rate-limits (`HTTP 429`) burst login attempts from a single IP address (`127.0.0.1` in local benchmarks); frontend `AppProviders.tsx` no longer logs out authenticated sessions on `429` or `502/503/504`.
- SQLite serializes concurrent writes (`PRAGMA busy_timeout=10000`); production PostgreSQL handles concurrent multi-user writes without SQLite file locks.
