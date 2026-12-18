# Saldo — Full Implementation Specification (Phases 0–3)

> **Purpose:** Complete engineering blueprint for **Saldo** — a forward-looking monthly bill vault and weekly Safe-to-Spend ledger, shipped as an offline-first PWA backed by a scalable, native-mobile-ready **Go + PostgreSQL** API and sync engine.
>
> **Companion Document:** [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md) (*Washi & Chassis* visual specification).
>
> **Lifecycle Rule:** Delete or archive this file once all phases are implemented and covered by automated tests.

---

## 1. Product Model & Core User Experience

### 1.1 The Problem Saldo Solves
People rarely run out of money because they don't know what they spent last month; they run out of money because **fixed monthly obligations (rent, electricity, phone, gym, subscriptions, annual renewals) sit mixed inside the same checking balance as daily spending money**.

Saldo separates cashflow into two clear layers:
1. **The Vault (Obligations & Protection):** Every recurring monthly bill, amortized annual/quarterly bill (*sinking fund*), and mandatory savings transfer is reserved up front for the current billing cycle.
2. **Safe-to-Spend (Weekly Allowance + Daily Pace):** Everything left over is divided cleanly across the remaining days/weeks of the cycle so the user always knows one live, trustworthy number: **"How much can I spend freely this week without breaking end-of-month bills?"**

### 1.2 Supported Real-World Cashflow Patterns (From Phase 1)
- **Monthly Billing Cycle + Flexible Income Cadence:**
  - **Billing Cycles** are always monthly (anchored on `cycle_anchor_day` `1–31`, e.g., the 1st or 25th) so monthly obligations like rent never create alternating "rent paycheck vs. windfall paycheck" distortions. For mid-cycle onboarding, the first cycle is a partial cycle `[onboarding_date, first_cycle_end]`.
  - **Income Sources** run independently on any cadence:
    - `monthly` (pay day `1–31`)
    - `biweekly` / fortnightly (anchor date + every 14 days — naturally generates 2 income instances in standard months and 3 in 3-payday months)
    - `weekly` (anchor date + every 7 days)
    - `irregular` / manual inflows (freelance invoices logged directly into the cycle as ad-hoc income transactions)
- **Obligation Types:**
  - **Fixed Monthly Bills:** Rent, phone, gym, streaming, cloud bills.
  - **Variable Bills:** Electricity, water, gas — carries an `expected_minor` estimate; when marked **Paid** with the real invoice amount, the variance (`expected − actual`) flows immediately back into or out of the cycle's Free-to-Spend pool.
  - **Sinking Funds (Quarterly / Annual):** E.g., domain renewal `1,200/yr` → reserves `100/mo` into the vault each cycle (with optional `sinking_starting_minor` if onboarding mid-year); when the actual invoice comes due, accrued reserves offset the due bill so annual renewals never create a shock month.
  - **Pay-Yourself-First Savings:** Treated as a first-class Vault line item so savings are protected before computing Safe-to-Spend.
- **Multi-Currency First-Class:**
  - User chooses one `base_currency` (e.g., `THB`, `USD`, `AUD`, `COP`).
  - Any income source, recurring bill, or transaction can be recorded in its **original currency** (`currency`, `amount_minor`) alongside its converted **base-currency equivalent** (`base_amount_minor`, `fx_rate_e9`).
  - Phase 1 supports manual/cached default FX rates locally; Phase 2/3 adds automated daily FX snapshots from the Go backend (Frankfurter v2 covering 200+ currencies including `COP`, `THB`, `AUD`, `USD`, `VND`).
- **Guest Mode + Seamless Sync Upgrade:**
  - Anyone can open `saldo.jotadebeese.com` and use the complete app locally in IndexedDB with zero login wall.
  - A 1-click **"Load Sample Ledger"** button launches an isolated Demo Mode IndexedDB namespace (`saldo_demo`) so portfolio visitors can test realistic bills, multi-currency subscriptions, and reconciliation flows in 2 seconds without overwriting personal data or ever leaking into a real synced account.
  - Creating an account (6-digit email OTP) merges the local personal guest ledger into PostgreSQL via idempotent bootstrap sync with zero data loss.

---

## 2. Deterministic Financial Engine Specification

All budget calculations live in a **pure, side-effect-free engine** implemented identically in:
- `apps/web/src/lib/ledger-engine/` (TypeScript — powers instant offline PWA UI)
- `backend/internal/ledger/` (Go — powers authoritative server summaries, reminder evaluations, and future native iOS/Android parity)

Both implementations MUST pass **100% of `spec/golden-vectors.json`**.

### 2.1 Representation Rules
- **Money:** Strictly `int64` minor units (e.g., `150050` = `1,500.50 THB` or `$1,500.50`). Zero floating-point arithmetic anywhere in storage or summation.
- **Currency Precision Table:** Built-in ISO 4217 minor-unit exponent map (`0` for `JPY`, `KRW`, `VND`; `2` for `THB`, `USD`, `AUD`, `EUR`, `GBP`, `COP`; `3` for `KWD`, `BHD`).
- **Civil Dates:** All cycle boundaries, bill due dates, and transaction dates (`occurred_on`, `due_date`, `expected_date`) are calendar dates (`YYYY-MM-DD`) in the user's configured IANA timezone (`Asia/Bangkok`, `America/Bogota`, `Australia/Melbourne`) — never UTC-shifted midnight timestamps that break around midnight.
- **FX Conversion Integer Math (`fx_rate_e9` + BigInt):**
  - Store `fx_rate_e9` as `int64` nano-units (`rate × 1,000,000,000`, e.g., `1 AUD = 22.350000000 THB` → `22_350_000_000`; `1 COP = 0.000238000 USD` → `238_000`). Nano-unit scaling preserves 6+ significant digits even on weak-to-strong pairs like `COP → USD` or `VND → USD`.
  - Converting from currency $A$ (exponent $e_A$) to base currency $B$ (exponent $e_B$):
    $$\text{base\_minor} = \operatorname{round\_half\_even}\!\left(\frac{\text{amount\_minor} \times \text{fx\_rate\_e9} \times 10^{e_B}}{10^{e_A} \times 10^9}\right)$$
  - **MANDATORY Overflow Guard:** Intermediate products on high-magnitude pairs (e.g., `USD → COP` or `USD → VND`) exceed JS `Number.MAX_SAFE_INTEGER` (`9e15`) and can approach `int64` limits. Implementations **MUST** use `BigInt` in TypeScript and `math/big` in Go for FX conversion (never JS `Number` or raw `int64` multiplication).
- **Signed Integer Floor Division (`floorDiv`):**
  - Go `/` and JS `BigInt` `/` both truncate toward zero (`-5 / 2 = -2`), whereas mathematical floor is `-3`. Both engines **MUST** implement an explicit `floorDiv(a, b)` for `b > 0`: `q = a / b; if (a % b != 0 && a < 0) q -= 1`.

### 2.2 Safe-to-Spend Formulas

Given an active billing cycle $[C_{\text{start}}, C_{\text{end}}]$ (inclusive civil dates, total length $D_{\text{total}}$ days) and current civil date $T \in [C_{\text{start}}, C_{\text{end}}]$:

1. **Total Cycle Income ($I$):**
   Sum of:
   - Every non-skipped `income_instance` in the cycle: `actual_base_minor` if `status == 'received'`, else `expected_base_minor` if `status == 'expected'` (flagged clearly in UI as `CONFIRMED` vs `EXPECTED`).
   - Plus all ad-hoc `transactions` in the cycle where `type == 'income'` (e.g., freelance invoices or one-off inflows).
2. **Total Vault Obligations ($V$):**
   Sum of:
   - For every non-skipped `bill_instance` in the cycle:
     - Let `bill_cost = (status == 'paid') ? actual_base_minor : expected_base_minor`.
     - If `is_sinking_allocation == true`: contributes `bill_cost` (monthly sinking reserve set aside this cycle).
     - If `is_sinking_allocation == false`: contributes `bill_cost - sinking_reserve_applied_minor`. *(For regular bills, `sinking_reserve_applied_minor = 0`. For a due annual/quarterly sinking bill, `sinking_reserve_applied_minor` equals the accrued reserve drawn down—so paying an exact-estimate annual bill creates `0` shock in the due month, while any overage/savings variance `actual − reserve` flows immediately out of or back into Free-to-Spend.)*
   - Plus cycle `savings_target_minor`.
   *(Note: If a variable bill is paid for LESS than expected, $V$ drops immediately and the surplus flows into Free-to-Spend. If paid for MORE than expected, $V$ rises and Free-to-Spend shrinks immediately.)*
3. **Total Discretionary Spend ($S$):**
   Sum of `base_amount_minor` for all `transactions` in the cycle where `type == 'expense'`. *(Single source of truth: `bill_instances` are never duplicated into `transactions`; `/ledger` projects paid `bill_instances` and received `income_instances` read-only alongside `transactions`.)*
4. **Cycle Free-to-Spend Pool ($F_{\text{total}}$) & Remaining Free Pool ($F_{\text{rem}}$):**
   $$F_{\text{total}} = I - V$$
   $$F_{\text{rem}} = F_{\text{total}} - S$$
5. **Current Week Window ($[W_{\text{start}}, W_{\text{end}}]$):**
   - Partition the cycle into contiguous calendar weeks aligned to the user's `week_start_day` (default: Monday), clamped cleanly to $[C_{\text{start}}, C_{\text{end}}]$ so the first/last partial week never spills outside the cycle. *(For mid-cycle onboarding, the initial cycle's $C_{\text{start}}$ is the onboarding date, so clamping automatically prorates only over remaining days of that join week and cycle.)*
   - Let:
     - $D_{\text{rem\_cycle}} = \text{days}(T \to C_{\text{end}}) + 1$ (days remaining in cycle, including today)
     - $D_{\text{week\_len}} = \text{days}(W_{\text{start}} \to W_{\text{end}}) + 1$ (length of current week slice, `1..7`)
     - $D_{\text{rem\_week}} = \text{days}(T \to W_{\text{end}}) + 1$ (days remaining in current week, including today)
     - $S_{\text{prior\_weeks}}$ = discretionary spend on dates $< W_{\text{start}}$
     - $S_{\text{this\_week}}$ = discretionary spend on dates $\in [W_{\text{start}}, W_{\text{end}}]$
6. **Weekly Safe-to-Spend Allocation ($A_{\text{week}}$) & Remaining This Week ($R_{\text{week}}$):**
   - Pool available at the start of the current week:
     $$F_{\text{week\_start}} = F_{\text{total}} - S_{\text{prior\_weeks}}$$
   - Days from start of current week through end of cycle:
     $$D_{\text{from\_week\_start}} = \text{days}(W_{\text{start}} \to C_{\text{end}}) + 1$$
   - **This Week's Allowance (Dynamic Rollover + Cycle Deficit Honesty):**
     $$A_{\text{week}} = \begin{cases} \operatorname{floorDiv}(F_{\text{week\_start}} \times D_{\text{week\_len}},\; D_{\text{from\_week\_start}}) & \text{if } F_{\text{week\_start}} \ge 0 \\ 0 & \text{if } F_{\text{week\_start}} < 0 \end{cases}$$
   - **Hero Number — Safe to Spend This Week:**
     $$R_{\text{week}} = A_{\text{week}} - S_{\text{this\_week}}$$
   - **Secondary Number — Daily Pace (for remaining days of this week):**
     $$P_{\text{daily}} = \begin{cases} \operatorname{floorDiv}(R_{\text{week}},\; D_{\text{rem\_week}}) & \text{if } R_{\text{week}} > 0 \\ 0 & \text{otherwise} \end{cases}$$
   - **Cycle Deficit Flag:** Engine also returns `cycle_free_remaining_minor` ($F_{\text{rem}}$) and `is_cycle_deficit = (F_rem < 0)`.

**Why this formula is rock-solid:**
- **Automatic Rollover:** Spend less in Week 1 → $F_{\text{week\_start}}$ is larger in Week 2 → Week 2–4 allowances smoothly increase.
- **Automatic Self-Correction:** Overspend in Week 1 → Week 2–4 allowances smoothly shrink so you still cover every end-of-month bill.
- **Zero Mid-Week Shock:** Buying groceries on Monday shrinks $R_{\text{week}}$ directly, while $A_{\text{week}}$ stays anchored for the week — no confusing moving-goalpost cap while you're mid-week.
- **Variable Bill Instant Sync:** Reconciling electricity lower/higher updates $V \to F_{\text{total}} \to A_{\text{week}} \to R_{\text{week}}$ deterministically.
- **Deficit Honesty:** If $R_{\text{week}} < 0$, Saldo shows the exact weekly overspend in *Shu* Vermilion Red (`−฿420 OVER CAP`). If the entire cycle is in deficit ($F_{\text{week\_start}} < 0$ or $F_{\text{rem}} < 0$), $A_{\text{week}}$ clamps to `0` rather than prorating a negative number into a misleadingly small weekly figure, and the faceplate displays the true `CYCLE DEFICIT` (`F_rem`).

### 2.3 Mandatory Edge Cases Covered in `spec/golden-vectors.json`
1. **Month-end due-day clamping:** A bill set to `due_day = 31` maps to `Feb 28` (non-leap), `Feb 29` (leap year), and `Apr 30`.
2. **Mid-cycle onboarding:** User joins on Thu Dec 18 of a monthly cycle anchored on the 1st → initial partial cycle `[2026-12-18, 2026-12-31]` has `D_week_len = 4` (Thu–Sun) over `D_from_week_start = 14`, prorating cleanly without counting Mon–Wed or prior weeks.
3. **Fortnightly income:** Anchor date every 14 days generates 2 `income_instances` in normal monthly cycles and 3 in 3-payday months, reconciling received amount variance without mutating prior cycles.
4. **Sinking fund accrual & drawdown:** Annual bill (`12,000 THB`, due Nov) accrues `1,000 THB/mo` across 12 cycles; in November, the due `bill_instance` carries `sinking_reserve_applied_minor = 1200000`, so paying `12,000` adds `0` shock to November's Vault and paying `12,400` deducts only the `+400` variance from Free-to-Spend.
5. **Rule edits never rewrite history:** Increasing gym membership from `1,500` to `1,800` (or changing salary) updates templates for *future* cycles (and optionally current pending instances), never mutating closed `billing_cycles` or finalized instances.
6. **High-magnitude & weak-to-strong FX (`BigInt` + `fx_rate_e9`):** Zero-decimal `JPY`/`VND` mixed with 2-decimal `THB`/`AUD`/`USD`/`COP`, specifically verifying `10,000 USD → COP` (no JS `Number` overflow) and `5,000,000 COP → USD` / `1,000,000 VND → USD` (`fx_rate_e9` precision + half-even tie rounding).
7. **Over-budget week recovery & full-cycle deficit:** Overspending Week 1 reduces Weeks 2–4 proportionally while keeping Vault obligations 100% protected; when $F_{\text{week\_start}} < 0$, $A_{\text{week}} = 0$ and `cycle_free_remaining_minor` exposes the full negative deficit; negative `floorDiv` parity tested identically in TS and Go.

---

## 3. Repository Structure

Single clean repo with strict separation between PWA frontend, Go backend, and shared contracts (ready to add `apps/ios` or `apps/android` later without touching backend architecture):

```text
saldo/
├── AGENTS.md
├── DESIGN_SYSTEM.md
├── IMPLEMENTATION_SPEC.md
├── README.md
├── spec/
│   ├── openapi.yaml                 # Single source of truth API contract (Web + future iOS/Android)
│   └── golden-vectors.json          # Cross-language ledger calculation test fixtures
├── apps/
│   └── web/                         # Next.js (App Router) + React + TS + Tailwind v4 PWA
│       ├── public/
│       │   ├── manifest.webmanifest
│       │   ├── sw.js                # Offline shell cache + Web Push receiver
│       │   └── icons/               # Maskable PWA icons (Washi + Sumi + Shu mark)
│       └── src/
│           ├── app/                 # Routes: /, /bills, /ledger, /cycle, /setup, /settings
│           ├── components/
│           │   ├── hardware/        # LCD readout, 24-seg meter, keypad, hanko stamp, LED pip, dock
│           │   └── domain/          # BillRow, QuickAddDrawer, SlipScanner, SyncStatusBar
│           └── lib/
│               ├── ledger-engine/   # Pure TS Safe-to-Spend engine + golden-vector tests
│               ├── storage/         # Typed IndexedDB store + outbox mutation queue
│               ├── sync/            # Delta push/pull engine + guest bootstrap merge
│               └── demo/            # Deterministic sample ledger generator
├── backend/                         # Go single static binary API + worker daemon
│   ├── cmd/saldo-server/main.go     # Entry point, graceful shutdown, worker supervisor
│   ├── internal/
│   │   ├── config/                  # Strict env config validation
│   │   ├── db/                      # sqlc-generated queries + pgxpool setup
│   │   ├── auth/                    # 6-digit OTP email auth, JWT access + rotating refresh tokens
│   │   ├── ledger/                  # Pure Go Safe-to-Spend engine + golden-vector tests
│   │   ├── sync/                    # Idempotent delta push/pull + guest bootstrap handler
│   │   ├── api/                     # chi router, v1 handlers, middleware (auth, rate limit, slog, CORS)
│   │   ├── worker/                  # Native goroutine pools: FX sync, cycle materializer, reminders
│   │   ├── receipts/                # Gemini Interactions API receipt/e-slip parser (store=false)
│   │   ├── notify/                  # Resend email + Web Push VAPID (APNs/FCM interface ready)
│   │   └── invariants/              # Go architectural invariant tests
│   ├── migrations/                  # Ordered SQL migrations (goose / golang-migrate)
│   ├── sqlc.yaml
│   └── Dockerfile                   # Multi-stage scratch/distroless build (<20MB binary)
├── tests/
│   └── invariants.test.mjs          # Cross-repo build-gate architectural invariants
└── docker-compose.yml               # Local PostgreSQL 16 + Mailpit (dev OTP email inspection)
```

---

## 4. Robust, Native-Ready Backend Architecture (Go + PostgreSQL)

Designed specifically so launching a native **Swift (iOS)** or **Kotlin (Android)** app later requires **zero backend rewrites**.

### 4.1 Mobile-Native Design Decisions Built In From Day 1
1. **Dual-Transport Auth (Cookie + Bearer):**
   - Short-lived Access JWT (`15 min`, Ed25519 / HS256) + long-lived opaque Refresh Token (`30 days`, stored as SHA-256 hash in `auth_sessions` with `device_id`, `platform` (`web_pwa | ios | android`), and automatic token-family revocation on reuse detection).
   - **Web PWA:** Refresh token sent via `HttpOnly; Secure; SameSite=Lax` cookie; access token in memory. The Go API **must** be deployed on a same-site origin (`api.saldo.jotadebeese.com` or behind a Next.js `/api/*` rewrite on `saldo.jotadebeese.com`) so `SameSite=Lax` cookies are never dropped cross-site, and cookie-authenticated mutations (`/auth/refresh`, `/auth/logout`) enforce strict `Origin` + `X-Saldo-Client` header CSRF checks.
   - **Multi-Tab Refresh Grace Window:** Track `replaced_by_id` + `rotated_at` on `auth_sessions` with a short `10s` same-`device_id` grace window (paired with a PWA `navigator.locks` mutex) so concurrent tab refreshes don't trigger false replay revocations while real token theft still revokes the entire `family_id`.
   - **Native iOS / Android:** Same `/api/v1/auth/refresh` endpoint accepts refresh token in JSON body / header and returns fresh tokens for Keychain / Keystore storage.
2. **Passwordless 6-Digit Email OTP (No Fragile Magic-Link Redirects):**
   - Magic links break awkwardly inside iOS PWAs and native WebViews. A 6-digit one-time code sent via Resend (valid 10 min, max 5 attempts, Argon2id/HMAC hashed) works cleanly on desktop web, installed iOS PWA, Android, and future native apps.
   - Phase 2.5 optional upgrade: Passkeys (WebAuthn) on top of the same `users` + `auth_sessions` tables.
3. **Collision-Free IDs (`UUIDv7` + Deterministic `UUIDv5`):**
   - **User-created records** (`transactions`, `income_sources`, `recurring_bills`, ad-hoc bills/incomes) mint time-sortable `UUIDv7` IDs locally offline.
   - **Materialized cycle singletons** (`billing_cycles`, rule-derived `bill_instances`, and rule-derived `income_instances`) use deterministic `UUIDv5(SALDO_NS, ...)` keys:
     - `billing_cycles`: `(user_id, "cycle", start_date, end_date)`
     - `bill_instances`: `(cycle_id, "bill", recurring_bill_id, occurrence_index, is_sinking_allocation)`
     - `income_instances`: `(cycle_id, "income", income_source_id, occurrence_index)`
     If phone, laptop, and `cycle-materializer-worker` all materialize a new month independently offline, they converge onto identical IDs with zero FK violations and zero duplicate bills. During Guest → Account bootstrap (`POST /api/v1/sync/bootstrap`), local guest-scoped cycle/instance IDs are deterministically remapped to the authenticated `user_id` atomically on the server (and Demo Mode data is strictly excluded from bootstrap).
4. **Monotonic Server Sync Cursor (`change_seq BIGSERIAL`):**
   - Never rely on client wall-clock timestamps for delta sync (device clocks drift). Every write increments a monotonic server `sync_seq` per mutation log row, so `GET /api/v1/sync/pull?cursor=<seq>&limit=200` is 100% deterministic and resumable across unreliable mobile networks. If `sync_changelog` is ever compacted past a stale client cursor, `/sync/pull` returns `410 Gone` (`code: "resync_required"`) to trigger a clean snapshot pull.
5. **Idempotent Mutations:**
   - Every write endpoint and sync batch item carries an `Idempotency-Key` (`UUIDv4`) stored in `idempotency_keys` (48h TTL) alongside a SHA-256 `request_hash` and `in_progress` lock state. Retried requests on flaky mobile 4G/5G return the exact original result without duplicating expenses or double-paying bills, and key reuse with a different payload returns `422`.
6. **Unified Push Notification Device Registry:**
   - `device_push_tokens` stores `channel` (`web_push | apns | fcm`) + JSON payload (`endpoint/p256dh/auth` for Web Push now, device token string for APNs/FCM later). The reminder goroutine worker dispatches through a clean `Notifier` interface.

### 4.2 PostgreSQL Schema (Core Tables)

All tables use `UUID` primary keys (`UUIDv7` for user-created rows, deterministic `UUIDv5` for materialized cycles/instances), `TIMESTAMPTZ` audit columns, soft deletes (`deleted_at`) for offline sync propagation, and strict foreign-key + `CHECK` constraints (`amount_minor >= 0`, valid 3-char uppercase ISO `currency`, `due_day BETWEEN 1 AND 31`).

```sql
-- 1. Identity & Multi-Device Auth
CREATE TABLE users (
  id              UUID PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE CHECK (email = lower(btrim(email))),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE auth_otp_challenges (
  id              UUID PRIMARY KEY,
  email           TEXT NOT NULL CHECK (email = lower(btrim(email))),
  code_hash       BYTEA NOT NULL,         -- HMAC-SHA256(pepper, code)
  attempts        SMALLINT NOT NULL DEFAULT 0,
  expires_at      TIMESTAMPTZ NOT NULL,
  consumed_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE auth_sessions (
  id              UUID PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id       UUID NOT NULL,          -- Revoke whole family on refresh replay
  token_hash      BYTEA NOT NULL UNIQUE,  -- SHA-256 of opaque refresh token
  replaced_by_id  UUID REFERENCES auth_sessions(id) ON DELETE SET NULL,
  rotated_at      TIMESTAMPTZ,            -- Enables 10s same-device grace window
  device_id       TEXT NOT NULL,
  platform        TEXT NOT NULL CHECK (platform IN ('web_pwa', 'ios', 'android')),
  user_agent      TEXT NOT NULL DEFAULT '',
  expires_at      TIMESTAMPTZ NOT NULL,
  revoked_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. User Ledger Calibration (Monthly Billing Cycle; Income Cadence Lives on income_sources)
CREATE TABLE ledger_settings (
  user_id                 UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  base_currency           CHAR(3) NOT NULL DEFAULT 'THB',
  cycle_anchor_day        SMALLINT NOT NULL DEFAULT 1 CHECK (cycle_anchor_day BETWEEN 1 AND 31),
  week_start_day          SMALLINT NOT NULL DEFAULT 1 CHECK (week_start_day BETWEEN 0 AND 6), -- 1=Mon
  savings_target_minor    BIGINT NOT NULL DEFAULT 0 CHECK (savings_target_minor >= 0),
  timezone                TEXT NOT NULL DEFAULT 'Asia/Bangkok',
  reminders_enabled       BOOLEAN NOT NULL DEFAULT true,
  reminder_days_before    SMALLINT NOT NULL DEFAULT 3 CHECK (reminder_days_before BETWEEN 0 AND 14),
  version                 INT NOT NULL DEFAULT 1,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Recurring Income Templates
CREATE TABLE income_sources (
  id                  UUID PRIMARY KEY,
  user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                TEXT NOT NULL,
  expected_minor      BIGINT NOT NULL CHECK (expected_minor > 0),
  currency            CHAR(3) NOT NULL,
  cadence             TEXT NOT NULL CHECK (cadence IN ('monthly', 'biweekly', 'weekly', 'irregular')),
  pay_day             SMALLINT CHECK (pay_day BETWEEN 1 AND 31),
  anchor_date         DATE,               -- Required for biweekly/weekly cadence
  is_active           BOOLEAN NOT NULL DEFAULT true,
  version             INT NOT NULL DEFAULT 1,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at          TIMESTAMPTZ
);

-- 4. Recurring Obligation Templates (The Vault Rules)
CREATE TABLE recurring_bills (
  id                      UUID PRIMARY KEY,
  user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name                    TEXT NOT NULL,
  category                TEXT NOT NULL,
  expected_minor          BIGINT NOT NULL CHECK (expected_minor > 0),
  currency                CHAR(3) NOT NULL,
  cadence                 TEXT NOT NULL CHECK (cadence IN ('monthly', 'quarterly', 'annual', 'weekly')),
  due_day                 SMALLINT NOT NULL CHECK (due_day BETWEEN 1 AND 31),
  due_month               SMALLINT CHECK (due_month BETWEEN 1 AND 12), -- For annual/quarterly
  is_variable             BOOLEAN NOT NULL DEFAULT false,
  is_autopay              BOOLEAN NOT NULL DEFAULT false,
  sinking_fund_enabled    BOOLEAN NOT NULL DEFAULT false,
  sinking_starting_minor  BIGINT NOT NULL DEFAULT 0 CHECK (sinking_starting_minor >= 0),
  is_active               BOOLEAN NOT NULL DEFAULT true,
  version                 INT NOT NULL DEFAULT 1,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at              TIMESTAMPTZ
);

-- 5. Materialized Billing Cycles (Snapshots Protect History; Deterministic UUIDv5 IDs)
CREATE TABLE billing_cycles (
  id                    UUID PRIMARY KEY,
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date            DATE NOT NULL,
  end_date              DATE NOT NULL CHECK (end_date >= start_date),
  base_currency         CHAR(3) NOT NULL,
  savings_target_minor  BIGINT NOT NULL DEFAULT 0 CHECK (savings_target_minor >= 0),
  status                TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  version               INT NOT NULL DEFAULT 1,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at            TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_billing_cycles_user_dates
  ON billing_cycles (user_id, start_date, end_date) WHERE deleted_at IS NULL;

-- 6. Concrete Scheduled Income Instances Inside a Cycle (Symmetric to bill_instances)
CREATE TABLE income_instances (
  id                    UUID PRIMARY KEY,
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_id              UUID NOT NULL REFERENCES billing_cycles(id) ON DELETE CASCADE,
  income_source_id      UUID REFERENCES income_sources(id) ON DELETE SET NULL,
  occurrence_index      SMALLINT NOT NULL DEFAULT 1 CHECK (occurrence_index >= 1),
  name                  TEXT NOT NULL,
  expected_date         DATE NOT NULL,
  currency              CHAR(3) NOT NULL,
  expected_minor        BIGINT NOT NULL CHECK (expected_minor >= 0),
  expected_base_minor   BIGINT NOT NULL CHECK (expected_base_minor >= 0),
  actual_minor          BIGINT CHECK (actual_minor >= 0),
  actual_base_minor     BIGINT CHECK (actual_base_minor >= 0),
  fx_rate_e9            BIGINT NOT NULL DEFAULT 1000000000 CHECK (fx_rate_e9 > 0),
  status                TEXT NOT NULL DEFAULT 'expected'
                          CHECK (status IN ('expected', 'received', 'skipped')),
  received_at           TIMESTAMPTZ,
  version               INT NOT NULL DEFAULT 1,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at            TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_income_instances_rule_occ
  ON income_instances (cycle_id, income_source_id, occurrence_index)
  WHERE income_source_id IS NOT NULL AND deleted_at IS NULL;

-- 7. Concrete Bill Instances Inside a Cycle (Single Source of Truth for Bill Payments)
CREATE TABLE bill_instances (
  id                             UUID PRIMARY KEY,
  user_id                        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_id                       UUID NOT NULL REFERENCES billing_cycles(id) ON DELETE CASCADE,
  recurring_bill_id              UUID REFERENCES recurring_bills(id) ON DELETE SET NULL,
  occurrence_index               SMALLINT NOT NULL DEFAULT 1 CHECK (occurrence_index >= 1),
  name                           TEXT NOT NULL,
  category                       TEXT NOT NULL,
  due_date                       DATE NOT NULL,
  currency                       CHAR(3) NOT NULL,
  expected_minor                 BIGINT NOT NULL CHECK (expected_minor >= 0),
  expected_base_minor            BIGINT NOT NULL CHECK (expected_base_minor >= 0),
  actual_minor                   BIGINT CHECK (actual_minor >= 0),
  actual_base_minor              BIGINT CHECK (actual_base_minor >= 0),
  sinking_reserve_applied_minor  BIGINT NOT NULL DEFAULT 0 CHECK (sinking_reserve_applied_minor >= 0),
  fx_rate_e9                     BIGINT NOT NULL DEFAULT 1000000000 CHECK (fx_rate_e9 > 0),
  is_variable                    BOOLEAN NOT NULL DEFAULT false,
  is_sinking_allocation          BOOLEAN NOT NULL DEFAULT false,
  status                         TEXT NOT NULL DEFAULT 'pending'
                                   CHECK (status IN ('pending', 'paid', 'skipped')),
  paid_at                        TIMESTAMPTZ,
  version                        INT NOT NULL DEFAULT 1,
  created_at                     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                     TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at                     TIMESTAMPTZ
);
CREATE UNIQUE INDEX uq_bill_instances_rule_occ
  ON bill_instances (cycle_id, recurring_bill_id, occurrence_index, is_sinking_allocation)
  WHERE recurring_bill_id IS NOT NULL AND deleted_at IS NULL;

-- 8. Transactions (Discretionary Expenses & Ad-Hoc/Irregular Income Only)
-- Paid bills & scheduled income live solely in bill_instances / income_instances (projected into /ledger)
CREATE TABLE transactions (
  id                  UUID PRIMARY KEY,
  user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cycle_id            UUID NOT NULL REFERENCES billing_cycles(id) ON DELETE CASCADE,
  type                TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  occurred_on         DATE NOT NULL,
  amount_minor        BIGINT NOT NULL CHECK (amount_minor > 0),
  currency            CHAR(3) NOT NULL,
  base_amount_minor   BIGINT NOT NULL CHECK (base_amount_minor > 0),
  fx_rate_e9          BIGINT NOT NULL DEFAULT 1000000000 CHECK (fx_rate_e9 > 0),
  category            TEXT NOT NULL,
  merchant            TEXT NOT NULL DEFAULT '',
  note                TEXT NOT NULL DEFAULT '',
  source              TEXT NOT NULL DEFAULT 'manual'
                        CHECK (source IN ('manual', 'receipt_scan')),
  version             INT NOT NULL DEFAULT 1,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at          TIMESTAMPTZ
);

-- 9. Sync Change Log, Idempotency, FX Cache, Push Tokens & Reminder Deduplication
CREATE TABLE sync_changelog (
  seq           BIGSERIAL PRIMARY KEY,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entity_type   TEXT NOT NULL,  -- settings|income_source|recurring_bill|cycle|income_instance|bill_instance|transaction
  entity_id     UUID NOT NULL,
  op            TEXT NOT NULL CHECK (op IN ('upsert', 'delete')),
  payload       JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sync_changelog_user_seq ON sync_changelog (user_id, seq);

CREATE TABLE idempotency_keys (
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key           TEXT NOT NULL,
  request_hash  BYTEA NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('in_progress', 'completed')),
  response_code SMALLINT,
  response_body JSONB,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);

CREATE TABLE fx_rates (
  base_currency   CHAR(3) NOT NULL,
  quote_currency  CHAR(3) NOT NULL,
  rate_date       DATE NOT NULL,
  rate_e9         BIGINT NOT NULL CHECK (rate_e9 > 0),
  provider        TEXT NOT NULL DEFAULT 'frankfurter_v2',
  fetched_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (base_currency, quote_currency, rate_date)
);

CREATE TABLE device_push_tokens (
  id            UUID PRIMARY KEY,
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id     TEXT NOT NULL,
  channel       TEXT NOT NULL CHECK (channel IN ('web_push', 'apns', 'fcm')),
  credentials   JSONB NOT NULL,
  active        BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, device_id, channel)
);

CREATE TABLE reminder_deliveries (
  id                UUID PRIMARY KEY,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bill_instance_id  UUID NOT NULL REFERENCES bill_instances(id) ON DELETE CASCADE,
  reminder_kind     TEXT NOT NULL CHECK (reminder_kind IN ('upcoming', 'due_today', 'overdue_1d')),
  channel           TEXT NOT NULL CHECK (channel IN ('email', 'web_push', 'apns', 'fcm')),
  sent_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (bill_instance_id, reminder_kind, channel)
);

-- 10. Operational Query & Worker Indexes
CREATE INDEX idx_auth_otp_email_created ON auth_otp_challenges (email, created_at DESC);
CREATE INDEX idx_auth_sessions_user_family ON auth_sessions (user_id, family_id);
CREATE INDEX idx_income_instances_user_cycle ON income_instances (user_id, cycle_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_bill_instances_user_cycle ON bill_instances (user_id, cycle_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_bill_instances_pending_due ON bill_instances (due_date, user_id) WHERE status = 'pending' AND deleted_at IS NULL;
CREATE INDEX idx_transactions_user_cycle_date ON transactions (user_id, cycle_id, occurred_on DESC) WHERE deleted_at IS NULL;
```

### 4.3 Versioned REST API Surface (`/api/v1`)

All endpoints return strict structured JSON envelopes (`{ "data": ..., "meta": ... }` or `{ "error": { "code": "...", "message": "...", "details": ... } }`) documented in `spec/openapi.yaml`.

| Group | Endpoint | Purpose |
| :--- | :--- | :--- |
| **Health** | `GET /healthz`, `GET /readyz` | Liveness + PostgreSQL pool readiness probe |
| **Auth** | `POST /api/v1/auth/otp/request` | Sends 6-digit OTP via Resend (rate-limited per IP + email) |
| | `POST /api/v1/auth/otp/verify` | Verifies OTP, issues Access JWT + rotating Refresh Token |
| | `POST /api/v1/auth/refresh` | Rotates Refresh Token (cookie or body), revokes family on replay |
| | `POST /api/v1/auth/logout` | Revokes active session |
| | `GET /api/v1/auth/me` | Returns authenticated user + active devices |
| **Sync** | `POST /api/v1/sync/bootstrap` | First-time idempotent merge of Guest IndexedDB ledger → server (remaps guest-scoped UUIDv5 singletons to `user_id`; rejects Demo Mode payloads) |
| | `POST /api/v1/sync/push` | Batch-applies client outbox mutations in topological order with per-item `idempotency_key` & optimistic `base_version` check |
| | `GET /api/v1/sync/pull?cursor=0&limit=200` | Streams ordered deltas since `cursor` + returns `next_cursor` & `has_more` (`410 resync_required` if compacted) |
| **Ledger (Summary & Optional Thin REST)** | `GET /api/v1/cycles/current/summary` | Server-computed Safe-to-Spend readout + upcoming bills |
| | *(Optional thin wrappers over shared Go domain service)* `/api/v1/income-sources`, `/api/v1/recurring-bills`, `/api/v1/bill-instances/{id}/pay`, `/api/v1/transactions` | Defer or expose thinly once a non-sync thin client needs direct CRUD (all writes still append to `sync_changelog`) |
| **FX Rates** | `GET /api/v1/fx/latest?base=THB` | Returns cached `rate_e9` snapshot table from `fx_rates` |
| | `GET /api/v1/fx/historical?base=THB&date=2026-12-15` | Historical FX lookup for backdated entries |
| **Push / Reminders** | `PUT /api/v1/devices/push-token` | Registers Web Push subscription (or future APNs/FCM token) |
| | `DELETE /api/v1/devices/push-token/{device_id}` | Unregisters push channel |
| **Phase 3 Receipts** | `POST /api/v1/receipts/parse` | Accepts compressed image or PDF (`<= 4MB`), runs Gemini structured parse (`store=false`, `thinking=low`), returns prefill draft |
| **Export** | `GET /api/v1/export/json`, `GET /api/v1/export/csv` | Full portable ledger export |

### 4.4 Offline-First Delta Sync Protocol
1. Every UI mutation writes **first to IndexedDB** and appends an operation to `local_outbox` (`idempotency_key`, `entity_type`, `entity_id`, `op`, `base_version`, `payload`). UI updates in `<16ms`.
2. When authenticated and online, the sync manager flushes `local_outbox` via `POST /api/v1/sync/push` in **topological dependency order** (`settings → cycles → income_sources/recurring_bills → income_instances/bill_instances → transactions`), then immediately calls `GET /api/v1/sync/pull?cursor=<last_seq>`.
3. **Conflict Resolution:**
   - Append-only entities (`transactions`) have unique client-minted `UUIDv7` IDs → zero insert conflicts.
   - Materialized singletons (`billing_cycles`, rule-derived `bill_instances`, `income_instances`) share deterministic `UUIDv5` IDs across clients and server workers → offline materializations converge onto the same primary key without FK errors or duplicates.
   - Mutable entities (`recurring_bills`, `income_sources`, `ledger_settings`, `bill_instances`, `income_instances`) compare `base_version` vs. current server `version`. If diverged, server returns the authoritative latest entity in the push response (`status: "conflict_resolved"`) using deterministic field merge (e.g., `paid`/`received` beats `pending`/`expected`; otherwise server-latest wins cleanly and notifies the client without blocking the queue).
4. **Sync Triggers:** On app open, `online` browser event, `visibilitychange` (returning to PWA tab), debounced `1.5s` after any local write, and manual "Sync Now" press.

### 4.5 Native Go Goroutine Workers (Inside `saldo-server`)
Supervised cleanly under the server's `signal.NotifyContext` with panic recovery and PostgreSQL advisory locks (`pg_try_advisory_lock`) so running 2+ replicas on Railway/Fly/Cloud Run never double-runs jobs:
1. **`fx-sync-worker`:** Runs daily at `06:00 UTC` (plus on startup if table empty). Fetches latest daily rates from **Frankfurter v2** (`api.frankfurter.dev/v2/rates`, 200+ currencies including `COP`, `THB`, `AUD`, `USD`, `VND`), computes exact `rate_e9` cross-rates, and upserts into `fx_rates`.
2. **`cycle-materializer-worker`:** Runs hourly. For every user whose current cycle ends within 48 hours (or lacks an open cycle), idempotently creates the next `billing_cycles` row and materializes all active `income_sources` into `income_instances` and `recurring_bills` into `bill_instances` (using the shared deterministic `UUIDv5` generator, clamping `due_day` to month length, computing accrued `sinking_reserve_applied_minor`, and locking in the current `fx_rate_e9`).
3. **`reminder-dispatcher-worker`:** Runs every 15 minutes. Queries unpaid `bill_instances` via `idx_bill_instances_pending_due` matching each user's local timezone `reminder_days_before` / due-today window, deduplicates via `reminder_deliveries` unique constraint (`upcoming | due_today | overdue_1d`), and fans out via a bounded goroutine pool (e.g., 8 workers) to Resend Email and/or Web Push VAPID.
4. **`cleanup-worker`:** Daily sweep purging expired `auth_otp_challenges`, revoked/expired `auth_sessions`, and `idempotency_keys` older than 48h.

### 4.6 Phase 3: Gemini Multimodal Receipt & E-Slip Parsing (`backend/internal/receipts`)
- **Use case:** Snap or upload a Thai PromptPay bank e-slip, restaurant thermal receipt, or utility PDF/screenshot → prefill the Quick-Add drawer in ~1.5 seconds for 1-tap human confirmation.
- **SDK & Model:** Official Go SDK (`google.golang.org/genai` Interactions API) targeting `gemini-4-hydrogen` with thinking level `low` (configurable fallback `gemini-3.5-flash-lite` via env var `SALDO_RECEIPT_MODEL`).
- **Privacy & Security Guardrails:**
  - Set `Store: ptr(false)` on every Gemini interaction so private financial slips are never retained server-side by the model API.
  - Validate magic bytes (`image/jpeg`, `image/png`, `image/webp`, `application/pdf` — all natively supported by `gemini-4-hydrogen`) and reject payloads `> 4MB` before reading into memory.
  - Raw upload bytes live strictly in request RAM and are discarded immediately after returning the JSON draft — zero receipt files persisted in storage.
  - Per-user token-bucket rate limit (e.g., `20 scans / day` on free public tier) to prevent API abuse.
- **Strict Structured Output Schema:**
  ```json
  {
    "amount_minor": 34500,
    "currency": "THB",
    "occurred_on": "2026-12-18",
    "merchant": "7-Eleven Chanthaburi",
    "suggested_category": "groceries",
    "is_bank_slip": true,
    "confidence": 0.94
  }
  ```

---

## 5. PWA & Frontend Screen Map (`apps/web`)

Built with **Next.js (App Router) + React + TypeScript + Tailwind CSS v4** implementing [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md).

| Route | Name | Key Capabilities |
| :--- | :--- | :--- |
| `/` | **Instrument Deck** | Hero **Safe-to-Spend This Week** readout (`IBM Plex Mono` 56–64px), 24-segment Indigo→Vermilion pace meter, Daily Pace + Vault Reserved + Next Bill strip, Upcoming Bills checklist (next 14 days with inline 1-tap `PAY` & variable-bill variance delta), subtle Sync/Guest LED indicator. |
| `/bills` | **The Vault** | Fixed monthly bills, variable utilities (`EST.` stamp), quarterly/annual sinking funds (`ANNUAL ÷ 12`), Pay-Yourself-First savings lock, monthly due-date calendar strip showing bills vs. paydays, add/edit/archive recurring templates. |
| `/ledger` | **Activity Log** | Monospace chronological table (`tabular-nums`) merging `transactions` with read-only rows projected from paid `bill_instances` and received `income_instances`, category & currency filters, search, swipe/tap edit or delete, direct `SCAN SLIP` entry trigger (Phase 3). |
| `/cycle` | **Cashflow & Forecast** | Income inflows (confirmed vs. expected), full Safe-to-Spend math breakdown (`Income − Vault − Prior Weeks = Weekly Cap`), week-by-week rollover history, closed past cycles archive, live FX conversion table. |
| `/setup` | **3-Step Calibration** | Fast first-run hardware wizard: (1) Currency, Monthly Cycle Anchor & Income Sources → (2) Fixed Bills, Sinking Funds & Savings Target → (3) Live Safe-to-Spend reveal. Includes **"Try Sample Data"** shortcut (isolated `saldo_demo` IndexedDB) on step 1. |
| `/settings` | **System & Sync** | Reachable via top-right Sync/Guest LED faceplate strip on mobile. Account sign-in (6-digit OTP) & device sync status, Push/Email reminder toggles (with iOS "Add to Home Screen" hint when not standalone), Safari 7-day guest storage persistence note, Base Currency & FX rates, Export JSON / CSV, Import JSON backup, Wipe Local Data / Exit Demo Mode. |
| *(Global Overlay)* | **Quick-Add Keypad** | Opened via vermilion `+` dock key or `N` shortcut. Tactile 3×4 numpad (auto-collapses when optional merchant/note input focuses on mobile), currency switch, 1-tap category chips, Phase 3 `SCAN SLIP` camera trigger. |

**Offline App Router & Service Worker Strategy:**
- All data routes (`/`, `/bills`, `/ledger`, `/cycle`, `/setup`, `/settings`) render strictly client-side from IndexedDB so `public/sw.js` only precaches the versioned app shell and static assets (network-first HTML, cache-first hashed `/_next/static/*`, and **never** caching `/api/*`), preventing stale RSC payload breakage across deployments.

---

## 6. Phased Execution Roadmap

### Phase 0 — Scaffolding, Contracts & Golden Engine (Days 1–2)
**Goal:** Lock every architectural boundary before writing UI or API handlers.
- Initialize git repo, `apps/web` (Next.js + Tailwind v4), `backend/` (`go mod init`), `docker-compose.yml` (PostgreSQL 16 + Mailpit).
- Write `spec/openapi.yaml` (v1 contract) and `spec/golden-vectors.json` (15+ tricky financial edge cases).
- Implement pure Safe-to-Spend engine in both TypeScript (`apps/web/src/lib/ledger-engine`) and Go (`backend/internal/ledger`).
- Add `tests/invariants.test.mjs` + `backend/internal/invariants/invariants_test.go` (enforce zero float money fields, SQL `user_id` scoping, design token discipline).
- **Definition of Done:** Both TS and Go pass 100% of `golden-vectors.json` identically; invariant checks green.

### Phase 1 — Local-First PWA & *Washi & Chassis* UI (Weekends 1–2)
**Goal:** Ship a daily-usable, installable offline PWA you can immediately put on your phone and share publicly for free.
- Implement `DESIGN_SYSTEM.md` tokens in `globals.css` (`IBM Plex Mono` + `IBM Plex Sans`, zero gradients, tactile `2px` press hardware primitives).
- Build typed IndexedDB storage layer (`idb`) with `UUIDv7` (user records) + deterministic `UUIDv5` (materialized cycles/instances), isolated `saldo_demo` namespace, and write-ahead `local_outbox` (ready for Phase 2 sync without refactoring!).
- Build all core screens: `/setup` (3-step wizard + 1-click Demo Mode), `/` (Instrument Deck + 24-segment meter + inline bill reconciliation), `/bills` (Vault + sinking funds + due-date timeline), `/ledger` (chronological activity), `/cycle` (math transparency + rollover), `/settings` (JSON/CSV export & import), and tactile Quick-Add Keypad drawer.
- Configure `manifest.webmanifest`, maskable icons, iOS standalone meta tags, and Service Worker offline caching.
- Deploy live to Vercel (`saldo.jotadebeese.com`).
- **Definition of Done:** Installable on iOS & Android Home Screen, works 100% offline, <3-second expense logging, visually verified on mobile (`390×844`) and desktop (`1280×800`), Lighthouse PWA & Accessibility >= 95.

### Phase 2 — Production Go Backend, Auth, Delta Sync & Reminders (Weekends 3–4)
**Goal:** Turn Saldo into a rock-solid, multi-device, native-mobile-ready cloud ledger.
- Write ordered PostgreSQL migrations (`001_init.sql`) and generate type-safe queries with `sqlc`.
- Build Go `chi` server: structured `slog` logging, CORS allowlist, per-IP/per-user token-bucket rate limiter, `/healthz` & `/readyz`, graceful shutdown.
- Implement 6-digit OTP email auth (Resend + local Mailpit) + Access JWT + rotating device-bound Refresh Tokens (dual cookie + bearer support).
- Implement `/api/v1/sync/bootstrap`, `/api/v1/sync/push` (topologically ordered, idempotent + conflict handling), and `/api/v1/sync/pull` (monotonic `sync_seq` cursor + `410 resync_required`), plus `/api/v1/cycles/current/summary` and shared Go domain services.
- Wire PWA `SyncManager` to flush `local_outbox` automatically on sign-in, reconnect, and visibility change (with clean Guest → Account data merge).
- Implement supervised Go goroutine workers: `fx-sync-worker`, `cycle-materializer-worker`, `reminder-dispatcher-worker` (Resend Email + Web Push VAPID), and `cleanup-worker`.
- Write multi-stage Dockerfile (`<20MB` stripped binary), deploy Go backend + managed PostgreSQL (Railway / Fly.io + Neon), and verify end-to-end sync across phone + laptop.
- **Definition of Done:** `go test -race ./...` passes including PostgreSQL integration tests (sync conflicts, replay revocation, reminder deduplication); live phone ↔ laptop sync verified.

### Phase 3 — Multi-Currency FX Snapshots & Gemini Receipt / E-Slip Parsing (Weekend 5)
**Goal:** Add the high-leverage power features that make Saldo genuinely indispensable and a standout portfolio showcase.
- Wire historical FX snapshot fetching (`GET /api/v1/fx/latest` & `/historical`) into multi-currency bill/expense entry, displaying exact conversion rates (`1 AUD = 22.35 THB`) alongside `base_amount_minor`.
- Build `POST /api/v1/receipts/parse` in Go using `google.golang.org/genai` Interactions API (`gemini-4-hydrogen`, `thinking=low`, `Store: false`, strict JSON response schema, JPEG/PNG/WebP/PDF magic-byte check, per-user daily quota).
- Build mobile camera / photo upload flow (`SCAN SLIP` key inside Quick-Add Keypad) with client-side image compression (`<= 1200px` JPEG via Canvas before upload for instant 4G latency) → prefill keypad → 1-tap user verification.
- Add portfolio walkthrough video/case study entry on `jotadebeese.com` linking to live `saldo.jotadebeese.com` (with Demo Mode enabled for frictionless public trial).
- **Definition of Done:** Thai PromptPay e-slips and printed receipts parse cleanly into prefilled expenses in <2.5s; zero receipt images persisted; multi-currency cycle totals match golden vectors; archive `IMPLEMENTATION_SPEC.md` once shipped.

---

## 7. Security, Privacy & Reliability Checklist

- **Financial Privacy:** Guest users keep 100% of data on-device in IndexedDB. Synced users get TLS in transit, row-level `user_id` isolation on every SQL query, and `store=false` zero-retention receipt parsing.
- **Auth Hardening:** Hashed OTP codes & refresh tokens (never plaintext in DB), refresh token family revocation on replay detection, strict rate limiting on OTP request/verify and receipt parsing.
- **Zero Lock-In:** Full JSON + CSV export available to both Guest and Synced users at any time.
- **Observability:** Structured JSON logs (`request_id`, `user_id`, `latency_ms`, `status`), worker heartbeat logs, and zero silent swallowed errors.
