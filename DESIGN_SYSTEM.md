# Saldo — Design System Specification ("Washi & Chassis")

> **Aesthetic Direction:** Precision tactile hardware instrument geometry (distilled from structural measurements of `spec-01.vercel.app`) fused with a traditional Japanese woodblock scroll (*ukiyo-e* / *washi* stationery) pigment palette.
>
> **Core Feeling:** Calm, unmistakable, tactile, and physical — like holding a finely machined Japanese pocket calculator printed on unbleached rice paper with sumi ink, vermilion hanko stamps, and Prussian indigo markings. Zero generic fintech gloss.

---

## 1. Compact Design Spec (4-Line Summary)

- **Palette Roles:** Washi beige scroll canvas (`#EAE4D7`), pale rice-paper faceplate (`#F4F0E6`), pressed-linen inset bay (`#E1DACB`), sumi charcoal ink (`#1C1B18` / `#524D45` / `#5F584E`), hanko vermilion red (`#A62A1A`), and woodblock indigo blue (`#1F476B`).
- **Typography:** `IBM Plex Mono` (`300`/`400`/`500`/`600`) for giant display readouts (`56px–64px`, weight `300`, `-0.04em`), uppercase faceplate engravings (`10px/12px`, weight `500`, `+0.08em`), buttons, and all tabular currency values; `IBM Plex Sans` (`400`/`500`/`600`) for readable names, descriptions, and onboarding copy.
- **Geometry & Motion:** Crisp `1px` hairline technical rules (`#C8C0B0`) + `2px` sumi chassis frames (`#1C1B18`); sharp `2px` inner keys/bays, `16px` outer instrument shell, `50%` circular LED indicator pips; mechanical `60ms–120ms` detent motion (`cubic-bezier(0.3, 0, 0.6, 1)`) with `2px` tactile button press travel.
- **Avoid:** Gradients, soft blurry shadows (`shadow-lg`/`shadow-xl`), neon SaaS greens/purples, `rounded-3xl` floating cards, nested cards-inside-cards, decorative blur orbs, and backward-looking pie charts on the home deck.

---

## 2. Color System & Verified WCAG 2.1 Contrast Ratios

Every ink/accent combination below is mathematically verified to pass WCAG 2.1 AA (`>= 4.5:1`) for normal text across all primary surfaces.

### Surfaces (Scroll & Chassis)

| Semantic Token | Pigment Name | Hex | Role |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | Aged Washi (*Kōzo*) | `#EAE4D7` | App viewport & desk backdrop (warm stone gray-beige) |
| `--bg-surface` | Rice Paper (*Kinari*) | `#F4F0E6` | Primary instrument faceplate, module panels, keypad caps |
| `--bg-inset` | Pressed Linen | `#E1DACB` | Recessed meter wells, input bays, secondary pressed panels |
| `--bg-obsidian` | Deep Sumi | `#1C1B18` | High-contrast dark display bezels, active toggle caps, inverted hardware strips |

### Inks (Sumi Brush Hierarchy)

| Semantic Token | Pigment Name | Hex | Contrast on Surface (`#F4F0E6`) | Contrast on Canvas (`#EAE4D7`) | Contrast on Inset (`#E1DACB`) | Role |
| :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| `--ink-primary` | Sumi Black | `#1C1B18` | **15.13:1 (AAA)** | **13.60:1 (AAA)** | **12.37:1 (AAA)** | Hero numbers, bill titles, primary borders, active icons |
| `--ink-secondary` | Sumi Wash | `#524D45` | **7.36:1 (AAA)** | **6.61:1 (AA+)** | **6.02:1 (AA+)** | Supporting copy, notes, dates, secondary stats |
| `--ink-muted` | Engraved Graphite | `#5F584E` | **6.17:1 (AA+)** | **5.54:1 (AA)** | **5.04:1 (AA)** | Uppercase micro-labels (`10px` on surface / `11px+` in controls), grid ticks, inactive tabs |
| `--ink-inverse` | Paper White | `#F4F0E6` | — | — | — | Text on `--bg-obsidian` (`15.13:1`), `--accent-blue` (`8.50:1`), or `--accent-red` (`6.22:1`) |

### Two-Pigment Woodblock Accents

Discipline rule: Saldo uses **only two chromatic pigments** across the entire UI — *Ai* (Indigo Blue) and *Shu* (Vermilion Red). Healthy/positive headroom is **Indigo Blue** (not neon fintech green); obligations, warnings, and primary physical record triggers are **Vermilion Red**.

| Semantic Token | Pigment Name | Hex | Contrast (Surface / Canvas / Inset) | Role |
| :--- | :--- | :--- | :---: | :--- |
| `--accent-blue` | Woodblock Indigo (*Ai-iro*) | `#1F476B` | **8.50:1 / 7.63:1 / 6.95:1 (AAA/AA+)** | Safe-to-Spend headroom, income inflows, savings vault, on-pace meter segments (`7.23:1` on `--accent-blue-soft`) |
| `--accent-blue-hover` | Deep Indigo | `#163450` | **11.24:1** (surface) | Active/pressed indigo buttons & links |
| `--accent-blue-soft` | Indigo Wash | `rgba(31, 71, 107, 0.10)` | — | Subtle highlight row for income / vaulted savings |
| `--accent-blue-darkbay` | Indigo LCD | `#6DA3CE` | **6.38:1** on `#1C1B18` | Indigo text/segments inside dark Sumi display bays |
| `--accent-red` | Hanko Vermilion (*Shu-iro*) | `#A62A1A` | **6.22:1 / 5.59:1 / 5.09:1 (AA+)** | Fixed bill obligations, over-cap / deficit alerts, primary `+` hardware action key, `DUE` / `OVER` hanko stamps (`5.30:1` on `--accent-red-soft` over surface) |
| `--accent-red-led` | Cinnabar LED | `#C83E2B` | — | Small status LED dots, focus rings, icon accents (non-small-text) |
| `--accent-red-hover` | Pressed Vermilion | `#8B2113` | **7.94:1** (surface) | Pressed red hardware keys; also used for red text inside `--accent-red-soft` over `--bg-inset` (`5.58:1`) |
| `--accent-red-soft` | Vermilion Wash | `rgba(166, 42, 26, 0.10)` | — | Over-pace warning bay tint, unpaid overdue bill strip |
| `--accent-red-darkbay` | Vermilion LCD | `#E25D4A` | **4.84:1** on `#1C1B18` | Alert text/segments inside dark Sumi display bays |

### Structural Lines & Hardware Borders

| Semantic Token | Value | Role |
| :--- | :--- | :--- |
| `--border-hairline` | `#C8C0B0` | `1px` internal faceplate grid dividers, table rules |
| `--border-subtle` | `rgba(28, 27, 24, 0.10)` | `1px` faint tick marks & inset grooves |
| `--border-strong` | `#1C1B18` | `2px` outer chassis frames, active switches, hanko stamps |
| `--border-bezel` | `#161513` | `4px–6px` heavy outer instrument bezel (desktop showcase frame only) |

---

## 3. Typography Scale & Numeric Rules

Open-license font pairing via `next/font/google`: **`IBM Plex Mono`** + **`IBM Plex Sans`**.

| Token / Role | Family | Size / Line-Height | Weight | Tracking | Case / Features |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **Display Readout (Hero)** | `IBM Plex Mono` | `clamp(2.75rem, 8vw, 4rem)` / `1.0` | `300` | `-0.04em` | `tabular-nums`, `zero` (slashed zero off or clean lining) |
| **Section Readout (KPI)** | `IBM Plex Mono` | `1.5rem` (24px) / `1.15` | `400` | `-0.03em` | `tabular-nums` |
| **Faceplate Engraving (Label)** | `IBM Plex Mono` | `0.625rem` (10px) / `0.75rem` (12px) | `500` | `+0.08em` | `UPPERCASE` |
| **Control / Button** | `IBM Plex Mono` | `0.75rem` (12px) / `0.875rem` (14px) | `500` | `+0.08em` | `UPPERCASE` |
| **Ledger Amount** | `IBM Plex Mono` | `0.875rem` (14px) / `1.25rem` (20px) | `500` | `-0.01em` | `tabular-nums`, right-aligned |
| **Heading (Panel Title)** | `IBM Plex Sans` | `1rem` (16px) / `1.35` | `600` | `-0.01em` | Sentence case |
| **Body / Item Name** | `IBM Plex Sans` | `0.9375rem` (15px) / `1.45` | `400` | `0` | Sentence case |
| **Caption / Meta** | `IBM Plex Sans` | `0.8125rem` (13px) / `1.4` | `400` | `0` | Sentence case |

**Numeric Layout Invariants:**
1. Every monetary value, day countdown, FX rate, and percentage MUST use `font-variant-numeric: tabular-nums`.
2. Currency symbols and minor units render with consistent fixed width or muted superscript/suffix (e.g., `฿4,250.00` or `4,250 THB`) so toggling weeks or adding expenses causes **zero horizontal jitter (CLS = 0)**.
3. Signed flows use explicit mono prefixes: `−` (true Unicode minus `U+2212`) for outflows, `+` for inflows, never raw hyphen `-`.

---

## 4. Hardware Geometry, Elevation & Motion

Distilled directly from `spec-01.vercel.app`'s physical cadence:

- **Radii:**
  - `--radius-key: 2px` — tactile buttons, keypad keys, input fields, hanko badges, LCD meter cells.
  - `--radius-panel: 4px` — internal module bays and recessed trays.
  - `--radius-chassis: 16px` — outer desktop device frame (mobile PWA fills edge-to-edge cleanly without wasted bezel).
  - `--radius-led: 9999px` — `6px` / `8px` circular status LED indicators (solid indigo = synced/on-pace, solid vermilion = due soon/over-cap, hollow ringed = offline/guest).
- **Physical Depth (No Blurry SaaS Shadows):**
  - Resting hardware key: `border: 1.5px solid var(--border-strong); box-shadow: 0 2px 0 var(--border-strong);`
  - Pressed (`:active`): `transform: translateY(2px); box-shadow: 0 0 0 var(--border-strong);`
  - Recessed bay: `background: var(--bg-inset); border: 1px solid var(--border-hairline); box-shadow: inset 0 1px 2px rgba(28, 27, 24, 0.08);`
- **Mechanical Detent Motion:**
  - `--motion-press: 60ms ease` (keypad/button press)
  - `--motion-switch: 90ms cubic-bezier(0.3, 0, 0.6, 1)` (segmented toggle & tab switches)
  - `--motion-meter: 120ms ease` (meter tick fill updates)
  - Respect `prefers-reduced-motion: reduce` globally.
- **Layout Grid:**
  - Max desktop instrument width: `960px` (`--container-max: 960px`) centered on `#EAE4D7` scroll canvas, framed as a crisp modular bento-strip of machined panels divided by `1px` `#C8C0B0` hairlines (no cards floating inside cards).
  - Mobile PWA (`< 640px`): edge-to-edge `#F4F0E6` faceplate with `16px` safe padding, `44px × 44px` minimum touch targets, and fixed bottom instrument dock respecting `env(safe-area-inset-bottom)`.

---

## 5. Signature Hardware Components

### 5.1 Safe-to-Spend Instrument Bay (Home Hero)
- Top faceplate strip: `CYCLE 2026·12` (left), circular LED status pip + `WEEK 3 OF 4 · 5D LEFT` (right, tapping opens `/settings` on mobile with a `44px` hit target), in `10px` uppercase mono.
- Hero number: `฿4,250` in `56px–64px` light `IBM Plex Mono` (`--accent-blue` when positive, `--accent-red` when in deficit). If the entire cycle is in deficit (`cycle_free_remaining_minor < 0`), surface the full cycle deficit explicitly (`CYCLE DEFICIT −฿1,000`) alongside the weekly readout so negative headroom is never masked by partial-week proration.
- **24-Segment Pace Bar:** 24 crisp `2px`-radius vertical tick blocks inside a recessed `#E1DACB` track. Filled blocks render in `--accent-blue` while within weekly allowance; blocks past the cap switch to `--accent-red` with a vertical `2px` hairline marker showing today's expected pace position.
- Footer readout strip (3 hairline-divided cells):
  - `DAILY PACE` → `฿850 / DAY`
  - `VAULT RESERVED` → `฿18,400`
  - `NEXT BILL` → `ELEC · 3D`

### 5.2 Tactile Quick-Add Keypad (Drawer / Modal)
- Triggered from the vermilion `+` hardware key in the bottom dock (mobile) or keyboard shortcut `N` (desktop).
- Recessed top LCD display showing typed amount + currency selector switch (`THB`, `AUD`, `USD`, `COP`).
- 1-tap horizontal category chip strip (`FOOD`, `TRANSIT`, `GROCERIES`, `COFFEE`, `OTHER`).
- Full tactile 3×4 numeric keypad (`1–9`, `.`, `0`, `⌫`) with `2px` mechanical press travel + full-width vermilion `LOG EXPENSE` bar (and compact `SCAN SLIP` camera key in Phase 3).
- Mobile keyboard ergonomics: focusing the optional `merchant / note` text input collapses the custom 3×4 numeric keypad so the native iOS/Android keyboard never pushes the input off-screen on compact (`390×844`) viewports; tapping the LCD amount display restores the custom keypad immediately.
- Target completion time: **< 3 seconds from tap to logged**.

### 5.3 Hanko Stamp Badges
Inspired by Japanese *hanko* ink seals — sharp `1.5px` bordered uppercase monospace stamps (`2px` radius, subtle rotated or squared engraving):
- `PAID` — `--accent-blue` border + text on transparent/wash bg.
- `DUE 3D` / `OVERDUE` — `--accent-red` border + text on `--accent-red-soft`.
- `VAULTED` / `SINKING` — `--ink-secondary` border + text on `--bg-inset`.
- `EST.` — tiny muted tag indicating a variable utility bill whose final amount will reconcile when marked paid.

### 5.4 Bill Reconciliation Row
- Single crisp hairline-separated row: `[LED pip] [Bill Name + Due Day + EST tag] [Right-aligned tabular amount] [Tactile "PAY" switch]`.
- Tapping `PAY` expands an inline recessed reconciliation strip prefilled with `expected_amount`, letting you confirm in 1 tap or adjust the actual amount (immediately showing `DELTA +฿400 → FREE POOL` or `−฿350 FROM FREE POOL` before confirming).

### 5.5 Bottom Instrument Dock (Mobile PWA)
5 fixed mechanical keys along the bottom edge (`1px` top hairline in `#1C1B18`):
1. `DECK` (Home Safe-to-Spend — `/`)
2. `VAULT` (Recurring Bills & Sinking Funds — `/bills`)
3. `[ + ]` (Elevated Vermilion Hardware Key — Quick Add)
4. `LEDGER` (Chronological Transactions — `/ledger`)
5. `CYCLE` (Income, Rollover & FX — `/cycle`)

`/settings` (Account OTP sign-in, sync diagnostics, reminders, JSON/CSV export, Demo Mode toggle) is always reachable on mobile via the top-right Sync/Guest LED hardware strip on the faceplate (`44px` minimum hit target) and via the top utility bar on desktop.

---

## 6. Tailwind CSS v4 Token Blueprint (`apps/web/src/app/globals.css`)

```css
@import "tailwindcss";

:root {
  --bg-canvas: #eae4d7;
  --bg-surface: #f4f0e6;
  --bg-inset: #e1dacb;
  --bg-obsidian: #1c1b18;

  --ink-primary: #1c1b18;
  --ink-secondary: #524d45;
  --ink-muted: #5f584e;
  --ink-inverse: #f4f0e6;

  --accent-blue: #1f476b;
  --accent-blue-hover: #163450;
  --accent-blue-soft: rgba(31, 71, 107, 0.10);
  --accent-blue-darkbay: #6da3ce;

  --accent-red: #a62a1a;
  --accent-red-led: #c83e2b;
  --accent-red-hover: #8b2113;
  --accent-red-soft: rgba(166, 42, 26, 0.10);
  --accent-red-darkbay: #e25d4a;

  --border-hairline: #c8c0b0;
  --border-subtle: rgba(28, 27, 24, 0.10);
  --border-strong: #1c1b18;
  --border-bezel: #161513;

  --radius-key: 2px;
  --radius-panel: 4px;
  --radius-chassis: 16px;

  --motion-press: 60ms ease;
  --motion-switch: 90ms cubic-bezier(0.3, 0, 0.6, 1);
  --motion-meter: 120ms ease;
}

@theme inline {
  --color-canvas: var(--bg-canvas);
  --color-surface: var(--bg-surface);
  --color-inset: var(--bg-inset);
  --color-obsidian: var(--bg-obsidian);

  --color-ink: var(--ink-primary);
  --color-ink-secondary: var(--ink-secondary);
  --color-ink-muted: var(--ink-muted);
  --color-ink-inverse: var(--ink-inverse);

  --color-ai: var(--accent-blue);
  --color-ai-hover: var(--accent-blue-hover);
  --color-ai-soft: var(--accent-blue-soft);
  --color-ai-darkbay: var(--accent-blue-darkbay);
  --color-shu: var(--accent-red);
  --color-shu-led: var(--accent-red-led);
  --color-shu-hover: var(--accent-red-hover);
  --color-shu-soft: var(--accent-red-soft);
  --color-shu-darkbay: var(--accent-red-darkbay);

  --color-hairline: var(--border-hairline);
  --color-frame: var(--border-strong);
  --color-bezel: var(--border-bezel);

  --radius-key: var(--radius-key);
  --radius-panel: var(--radius-panel);
  --radius-chassis: var(--radius-chassis);

  --font-mono: var(--font-ibm-plex-mono), ui-monospace, SFMono-Regular, monospace;
  --font-sans: var(--font-ibm-plex-sans), system-ui, -apple-system, sans-serif;
}
```

---

## 7. Explicit Anti-Slop Checklist (Enforced on Every PR)

- [ ] Zero CSS gradients anywhere in the app.
- [ ] Zero blurred SaaS drop shadows (`shadow-md`, `shadow-lg`, `shadow-xl`); only flat `0 2px 0` tactile press depth or `inset 0 1px 2px` bay wells.
- [ ] Zero colors outside Washi / Sumi / *Ai* Indigo / *Shu* Vermilion.
- [ ] Zero unformatted or non-tabular currency numbers.
- [ ] Zero layout shift when toggling paid status, switching weeks, or opening the quick-add keypad.
- [ ] Real empty states, offline banner state, sync error state, and demo-mode banner designed in the exact hardware language.
