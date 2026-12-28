# Changelog

## [1.1.0-phase1-ui] - 2026-12-28
### Changed & Added
- Redesigned Login page (`/login`) with white institutional header (`Vinayaka Missions Medical College and Hospital - Karaikal` + `CSVS IT Tech`), institutional backdrop, and right-aligned login card.
- Replaced sidebar layout with compact white institutional header + dark navy horizontal navigation bar (`AppShell.tsx`), live date/time, and responsive mobile drawer.
- Redesigned Dashboard with dark-blue module banner, quick search, and 8 colored-left-border KPI cards (`Total Employees`, `Active Employees`, `Inactive / On Leave`, `Employees Joined This Month`, `Total PG Students`, `AY Students`, `PG Joined This Month`, `Active PG Students`).
- Added local environment scripts: `scripts/setup-local.sh`, `scripts/start-local.sh`, `scripts/stop-local.sh`, `scripts/check-local.sh`.
- Added Playwright real-browser E2E suite (`frontend/tests/e2e.spec.ts`) and verified all 11 routes, exports, roles, themes, and 5 responsive viewports with screenshots in `docs/screenshots/`.

## [1.0.0-phase1] - 2026-12-28
### Added
- Initial Phase 1 Django + DRF backend, Next.js 16 frontend, RBAC, audit logging, exports, and documentation.
