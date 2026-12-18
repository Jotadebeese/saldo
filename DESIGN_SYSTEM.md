# Saldo — Design System (Bevel Midnight Sanctuary)

Saldo combines **Bevel's** tactile OLED obsidian-and-glass instrument craft with **Salo's Living Sanctuary** — a full-bleed illustrated world and sculpted fox-spirit companion whose sky, island props, and wearable cosmetics evolve directly from your real Safe-to-Spend ledger math.

## 1. Visual Craft Principles

- **OLED Midnight Obsidian First (with 1-Tap Daylight Mode):** True carbon-basalt canvas (`#080A0E`) with satin graphite Bento cards (`#11151D`), delicate `1px` top-edge specular rim light, and zero generic Tailwind purple/indigo/slate slop. Users can toggle to **Porcelain Daylight** (`[data-theme="light"]`) anytime in the Sanctuary sheet or header.
- **Full-Bleed Atmospheric Hero:** No boxed rectangle trapping the top of the phone. The top of `Today` and `Welcome` bleeds edge-to-edge with Salo's living sky, moonlight hills, real-data island props, and lightweight `pointer-events-none` 60fps fireflies/petals/rain.
- **Bespoke Duotone Iconography (Zero OS Emojis):** Every category, bill, activity item, and milestone uses custom-drawn unified duotone SVG glyphs in `apps/web/src/components/icons/SaldoGlyphs.tsx`.
- **Precision Bevel Instruments:**
  - **36-Tick Segmented Radial Arc Gauge** framing the weekly Safe-to-Spend hero readout.
  - **Live "What-If" Spend Scrubber** allowing instant simulation of a purchase before committing it.
  - **Scrubbable Smooth Cubic Bézier Pace Spline** comparing actual cumulative weekly spending against ideal linear pace.
  - **Asymmetric 2-Column Mobile Bento Grid** surfacing Bills Vault and Calm Rhythm side-by-side.

## 2. Core Palette Tokens (`apps/web/src/app/globals.css`)

| Role | Midnight Default | Porcelain Daylight |
| :--- | :--- | :--- |
| Canvas (`--bg-canvas`) | `#080A0E` | `#F3F5F7` |
| Bento Surface (`--bg-surface`) | `#11151D` | `#FFFFFF` |
| Elevated Inset (`--bg-elevated`) | `#171C27` | `#F6F8FA` |
| Primary Ink (`--ink-primary`) | `#F5F6F8` | `#12151C` |
| Safe Jade (`--accent-mint`) | `#2EE59D` | `#10B981` |
| Vault Sky (`--accent-blue`) | `#56A8FF` | `#2563EB` |
| Lantern Gold (`--accent-gold`) | `#FBBF24` | `#D97706` |
| Alert Coral (`--accent-red`) | `#FF6B6B` | `#EF4444` |

## 3. Guardrails

- Zero hardcoded hex colors in `.tsx` files (except `themeColor` in `layout.tsx`), enforced by `tests/invariants.test.mjs`.
- `tabular-nums` (`.tabular-readout`) on all currency and metric readouts.
- Strict integer minor units (`int64` / safe integer TS) and `fx_rate_e9`; zero floats in ledger engine.
