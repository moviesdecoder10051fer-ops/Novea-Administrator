# Phase 1.8.9 Production Migration Readiness (`core/0008`)

## Migration Inspected
- **File**: `backend/core/migrations/0008_countrymaster_search_name_districtmaster_search_name_and_more.py`
- **Operations**:
  1. `AddField` `search_name` (`CharField`, `db_index=True`, `default=""`) on `CountryMaster`, `DistrictMaster`, `LocationMaster`, `StateMaster`.
  2. `AddIndex` on `LocationMaster(state, is_active, search_name)` and `LocationMaster(country, is_active, search_name)`.
  3. `RunPython(backfill_search_names, noop)`:
     - Backfills `CountryMaster` (252), `StateMaster` (36), `DistrictMaster` (763) in chunks of 1,000.
     - Runs `UPDATE core_locationmaster SET search_name = LOWER(name) WHERE search_name = ''` for all 558,037 rows.
     - Folds non-ASCII names using PostgreSQL/SQLite-safe regex `filter(name__regex=r"[^ -~]")` in chunks of 2,000.

## Estimates for 558,037 `LocationMaster` Rows (PostgreSQL)
- **PostgreSQL Table & Index Storage Estimate**:
  - `search_name` column (`varchar(200)`, avg ~12 bytes): ~6.7 MB heap growth (initially metadata-only `AddField`, rewritten on `UPDATE`).
  - `UPDATE` dead-tuple/WAL overhead before autovacuum: ~45–70 MB transient.
  - 3 new B-tree indexes (`search_name`, `(state_id, is_active, search_name)`, `(country_id, is_active, search_name)`): ~45–65 MB total index storage.
  - **Total additional storage needed**: **~110–140 MB** (including transient WAL/bloat).
- **Estimated Migration Duration**: **~10–30 seconds** on Render Managed PostgreSQL (`AddField` is instant metadata-only in PG 11+; `UPDATE` of 558k rows + 3 `CREATE INDEX` statements take ~10–25s).
- **Locking & Deployment Timeout Risk**:
  - `UPDATE` acquires row locks on `core_locationmaster`, and `CREATE INDEX` (non-concurrent inside Django migration transaction) acquires `SHARE` lock (blocks writes to `core_locationmaster`, allows reads) for ~5–15s.
  - **Render deploy risk**: Low-to-moderate if Render build/pre-deploy command has a tight timeout (<60s); safe if run as a pre-deploy/one-off migration or if Render's migration timeout is >=120s.
- **Repeatability & Safety**:
  - `WHERE search_name = ''` makes the `UPDATE` idempotent/resumable if re-run.
  - Regex `r"[^ -~]"` avoids `\x00` null-byte errors in PostgreSQL POSIX regex (fixed in Phase 1.8.9).
  - **Action Required Before Production**: Verify available Render PostgreSQL free disk space is **>= 250 MB** before running `migrate`.
