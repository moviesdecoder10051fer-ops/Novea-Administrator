# Phase 1.8.9 Concurrent User Test Results

## Environment & Test Design
- **Server**: Local Django (`127.0.0.1:8000`) + Next.js (`localhost:3000`)
- **Database**: Local SQLite (tested both default rollback mode and `WAL` + `timeout=20`)
- **Isolation**: 10 independent synthetic accounts (`p189_mu_0..9`, `p189_wal_0..9`) with separate `http.cookiejar` sessions and separate Playwright `BrowserContext`s.
- **Security**: Login throttling (`10/min` per IP on `/api/v1/auth/login/`) preserved; `Retry-After` respected for gradual login.

## Measured Results

| Scenario | Users | Successful Requests | HTTP 429 | HTTP 5xx | Empty Dropdowns | Unexpected Logouts | Median Latency | P95 Latency | Max Latency | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| **1. Single User** | 1 | 12 | 0 | 0 | False | False | 12.6 ms | 48.6 ms | 340.6 ms | 1/1 employee created, unique ID |
| **2. Five Simultaneous (Raw Login)** | 5 | 47 | 0 | 5 | False | False | 69.0 ms | 1340.8 ms | 1632.3 ms | 5xx from SQLite concurrent write lock |
| **3. Ten Simultaneous (Raw Login)** | 10 | 38 | 6 | 4 | False | False | 43.5 ms | 1278.9 ms | 1375.9 ms | 6 logins throttled (429) from shared `127.0.0.1` IP |
| **4. Ten Gradual Logins** | 10 | 10 / 10 logins | 0 final | 0 | — | False | — | — | — | Staggered/retried respecting `Retry-After` |
| **5a. Ten Authenticated Simultaneous (Default SQLite)** | 10 (2 rounds) | 180 | 0 | 20 | False | False | 163.9 ms | 1824.5 ms | 4087.3 ms | Reads/exports 100% OK; 20 concurrent SQLite `POST` writes hit lock |
| **5b. Ten Authenticated Simultaneous (SQLite WAL + 20s timeout)** | 10 (2 rounds) | 182 | 0 | 19 | False | False | 93.8 ms | 3691.5 ms | 3875.6 ms | Reads/exports 100% OK; SQLite single-writer lock still serializes 10 simultaneous `POST`s |

## Key Findings
- **Reads, Dropdowns, Searches, Exports**: 100% reliable across all 10 simultaneous authenticated sessions (`0` 429s, `0` empty dropdowns, `0` unexpected logouts).
- **Duplicate IDs / Lost Updates / Cross-User Leakage**: `0` duplicate employee IDs, `0` lost updates, `0` cross-user leakage observed.
- **Limitation**: Local SQLite serializes concurrent writes (`PRAGMA journal_mode=WAL` + `timeout=20` enabled in `settings.py`). Production PostgreSQL is required to verify lock-free 10-user concurrent writes (no isolated local PostgreSQL server was running during this phase).
