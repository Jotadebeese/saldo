# Saldo — AGENTS.md

## Verify
- Web: `pnpm --dir apps/web typecheck && pnpm --dir apps/web test && pnpm --dir apps/web build`
- Go: `cd backend && go test -race ./...`
- SQL: `cd backend && sqlc generate && git diff --exit-code internal/db`
- Invariants: `node tests/invariants.test.mjs`

## Invariants
- Money is strictly integer minor units (`int64` Go / integer TS) + ISO 4217 `currency`; zero floats.
- TS (`apps/web/src/lib/ledger-engine`) and Go (`backend/internal/ledger`) must pass identical `spec/golden-vectors.json` tests.
- Scope every user-owned SQL query explicitly by `user_id`.
- Use semantic tokens from `apps/web/src/app/globals.css` (`DESIGN_SYSTEM.md`); `tabular-nums` on all numeric readouts.
- Archive/delete `IMPLEMENTATION_SPEC.md` once all phases ship.
