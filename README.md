# Saldo

**Forward-looking cashflow & Safe-to-Spend ledger — built as an offline-first PWA backed by a native-ready Go + PostgreSQL sync engine.**

Most budget apps look backward and draw pie charts of money you already ruined. **Saldo** locks away every recurring obligation (rent, utilities, subscriptions, annual renewals amortized monthly, and your savings target) up front, then gives you one clear, honest number: **how much money is actually safe to spend this week** — with a daily pace guide so end-of-month bills are never a surprise.

---

## Core Design Principles

1. **Forward-Looking, Not Guilt Charts:** Monthly Bill Vault → Weekly Safe-to-Spend (hero readout) → Daily Pace (secondary guide).
2. **Local-First & Zero-Friction:** Works immediately offline in IndexedDB with zero account required (and a 1-click sample ledger for instant evaluation). Signing in smoothly hydrates local data into the Go sync backend.
3. **Integer-Cent Deterministic Ledger:** All money is stored as `int64` minor units + ISO 4217 currency code. Both TypeScript (offline client) and Go (authoritative backend) execute identical calculations verified against shared golden test vectors.
4. **Native-Ready Backend from Day 1:** Versioned `/api/v1` REST + delta sync (`UUIDv7` client IDs, monotonic server cursor, `Idempotency-Key` writes, device-bound rotating refresh tokens, OpenAPI 3.1 contract, and push-token abstraction ready for Web Push now and APNs/FCM later).
5. **Washi & Chassis Visual Language:** Precision tactile hardware instrument geometry paired with a traditional Japanese woodblock scroll palette (warm washi beige, sumi charcoal ink, *shu* vermilion red, and *ai* indigo blue).

---

## Target Architecture

```text
  [ Next.js PWA (Offline-First) ]       [ Future Native iOS / Android ]
     IndexedDB + Outbox Queue               Swift / Kotlin + SQLite
     Shared TS Ledger Engine                  Shared Golden Vectors
                │                                       │
                └────────── HTTPS /api/v1 (JSON) ───────┘
                            JWT + Rotating Refresh
                            Idempotent Delta Sync
                                      │
                        ┌─────────────▼─────────────┐
                        │   Go API Server (chi)     │
                        │  • REST & Delta Sync      │
                        │  • Auth (OTP + Refresh)   │
                        │  • Receipt Parse (Gemini) │
                        │  • Goroutine Workers:     │
                        │    - Daily FX Sync        │
                        │    - Cycle Materializer   │
                        │    - Bill Reminders       │
                        └─────────────┬─────────────┘
                                      │ pgx/v5 + sqlc
                        ┌─────────────▼─────────────┐
                        │      PostgreSQL 16+       │
                        └───────────────────────────┘
```

---

## Tech Stack

* **Frontend / PWA (`apps/web`):** Next.js (App Router), React, TypeScript, Tailwind CSS v4, IndexedDB (`idb`), Service Worker + Web Push.
* **Backend (`backend`):** Go (`net/http` + `chi`), PostgreSQL (`pgx/v5` + `sqlc`), native goroutine worker pools, `google.golang.org/genai` (Phase 3 receipt/e-slip parsing), Resend (email OTP + bill reminders).
* **Shared Contracts (`spec`):** OpenAPI 3.1 (`openapi.yaml`) and cross-language financial calculation test vectors (`golden-vectors.json`).

---

## Documentation

* [`IMPLEMENTATION_SPEC.md`](./IMPLEMENTATION_SPEC.md) — Full product model, financial formulas, edge cases, PostgreSQL schema, sync protocol, Go backend architecture, and Phase 0–3 roadmap.
* [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) — Complete *Washi & Chassis* visual specification (palette, WCAG contrast ratios, typography scale, hardware surface grammar, core components, and Tailwind v4 `@theme` tokens).
* [`AGENTS.md`](./AGENTS.md) — Minimal verification commands and non-negotiable architectural invariants.

---

## Project Status

- [x] Architecture, Financial Engine Spec & Design System defined
- [x] **Phase 0:** Repo scaffold, OpenAPI contract, TS + Go golden-vector parity suite
- [ ] **Phase 1:** Local-First PWA, Hardware UI kit, Safe-to-Spend deck, Bill Vault, Quick-Add keypad
- [ ] **Phase 2:** Go + PostgreSQL backend, OTP/Refresh auth, delta sync, goroutine reminder workers
- [ ] **Phase 3:** Historical multi-currency FX snapshots & Gemini multimodal receipt / e-slip parsing
