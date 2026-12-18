"use client";

import { useId, useState } from "react";
import { addDays, currencyMinorExponent, diffDays, type CivilDate } from "@/lib/ledger-engine";
import { CategoryGlyph } from "@/components/icons/SaldoGlyphs";
import { CURRENCY_SYMBOL, formatMoneyDisplay } from "@/lib/storage/fx-defaults";
import { playSwitchSnap } from "@/lib/toy/soundEngine";
import type { TransactionRecord } from "@/lib/storage/types";

function formatCompactMoney(minor: number, currency: string): string {
  const exp = currencyMinorExponent(currency);
  const sym = (CURRENCY_SYMBOL[currency.toUpperCase()] ?? `${currency} `).trim();
  const whole = Math.round(Math.max(0, minor) / 10 ** exp);
  if (whole >= 1000) {
    return `${sym}${(whole / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `${sym}${whole.toLocaleString("en-US")}`;
}

function splitMoneyParts(formatted: string): { whole: string; frac: string | null } {
  const dot = formatted.lastIndexOf(".");
  if (dot === -1) return { whole: formatted, frac: null };
  return { whole: formatted.slice(0, dot), frac: formatted.slice(dot) };
}

/**
 * Signature Bevel 36-Tick Precision 220-Degree Radial Arc Gauge framing the
 * weekly Safe-to-Spend hero figure. Supports live What-If preview shifts.
 */
export function BevelSegmentedArcGauge({
  amountMinor,
  dailyPaceMinor,
  baseCurrency,
  ratioPct,
  daysRemaining,
  weekIndex,
  totalWeeks,
  isAlert,
  isSimulating = false,
}: {
  amountMinor: number;
  dailyPaceMinor: number;
  baseCurrency: string;
  ratioPct: number;
  daysRemaining: number;
  weekIndex: number;
  totalWeeks: number;
  isAlert: boolean;
  isSimulating?: boolean;
}) {
  const tickCount = 36;
  const clamped = Math.max(0, Math.min(100, ratioPct));
  const litTicks = isAlert ? 0 : Math.round((clamped / 100) * tickCount);

  const cx = 160;
  const cy = 148;
  const rInner = 112;
  const rOuter = 130;
  const startDeg = -188;
  const sweepDeg = 196;

  const activeColor = isAlert
    ? "var(--accent-red)"
    : clamped < 25
      ? "var(--accent-gold)"
      : isSimulating
        ? "var(--accent-blue)"
        : "var(--accent-mint)";

  const parts = splitMoneyParts(
    formatMoneyDisplay(amountMinor, baseCurrency, { hideZeroDecimals: true }),
  );

  return (
    <div className="relative mx-auto flex w-full max-w-[340px] flex-col items-center">
      <svg
        viewBox="0 0 320 174"
        className="w-full"
        role="img"
        aria-label={`Weekly safe to spend gauge at ${clamped} percent remaining`}
      >
        {Array.from({ length: tickCount }).map((_, i) => {
          const frac = i / (tickCount - 1);
          const angle = ((startDeg + frac * sweepDeg) * Math.PI) / 180;
          const isLit = i < litTicks;
          const isTip = i === litTicks - 1 && litTicks > 0;
          const outer = isTip ? rOuter + 4 : rOuter;
          const x1 = cx + Math.cos(angle) * rInner;
          const y1 = cy + Math.sin(angle) * rInner;
          const x2 = cx + Math.cos(angle) * outer;
          const y2 = cy + Math.sin(angle) * outer;

          return (
            <line
              key={i}
              x1={x1.toFixed(1)}
              y1={y1.toFixed(1)}
              x2={x2.toFixed(1)}
              y2={y2.toFixed(1)}
              stroke={isLit ? activeColor : "var(--bg-inset)"}
              strokeWidth={isTip ? 4.4 : 3.2}
              strokeLinecap="round"
              opacity={isLit ? (isTip ? 1 : 0.72 + frac * 0.28) : 0.9}
              style={{ transition: "stroke 240ms ease, opacity 240ms ease" }}
            />
          );
        })}
      </svg>

      {/* Hero Readout Nestled Cleanly Inside the Precision Semicircle Arc */}
      <div className="pointer-events-none -mt-[100px] flex flex-col items-center pb-3 text-center">
        <span className="text-[11px] font-semibold tracking-[0.04em] text-ink-muted uppercase tabular-readout">
          {isSimulating
            ? "Simulated after spend"
            : `Safe to spend · W${weekIndex}/${totalWeeks}`}
        </span>

        <div
          className={`mt-1 text-[clamp(2.25rem,10vw,3rem)] leading-none font-extrabold tracking-[-0.045em] tabular-readout ${
            isAlert ? "text-shu" : isSimulating ? "text-ai" : "text-ink"
          }`}
        >
          <span>{parts.whole}</span>
          {parts.frac && (
            <span className="text-[0.52em] font-semibold tracking-[-0.02em] text-ink-muted">
              {parts.frac}
            </span>
          )}
        </div>

        <div className="mt-2 flex items-center gap-2 text-xs tabular-readout">
          <span
            className={`rounded-full px-2.5 py-0.5 font-semibold ${
              isAlert
                ? "bg-shu-soft text-shu"
                : isSimulating
                  ? "bg-ai-soft text-ai"
                  : "bg-mint-soft text-mint"
            }`}
          >
            {isAlert
              ? "Over cap"
              : `${formatMoneyDisplay(dailyPaceMinor, baseCurrency, { hideZeroDecimals: true })}/day`}
          </span>
          <span className="text-ink-muted">
            {daysRemaining}d left · {clamped}%
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Compact 24-tick precision ring used inside Bento tiles and the Bills Vault hero.
 */
export function BevelMetricRing({
  valueLabel,
  label,
  sublabel,
  percent,
  tone,
  size = 76,
}: {
  valueLabel: string;
  label?: string;
  sublabel?: string;
  percent: number;
  tone: "mint" | "ai" | "gold" | "shu";
  size?: number;
}) {
  const uid = useId().replaceAll(":", "");
  const clamped = Math.max(0, Math.min(100, percent));
  const stroke = 7;
  const radius = (size - stroke * 2) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  const gradStart =
    tone === "mint"
      ? "var(--accent-mint-ring-hi)"
      : tone === "ai"
        ? "var(--accent-blue-ring-hi)"
        : tone === "gold"
          ? "var(--accent-gold-ring-hi)"
          : "var(--accent-red-ring-hi)";

  const gradEnd =
    tone === "mint"
      ? "var(--accent-mint-ring-lo)"
      : tone === "ai"
        ? "var(--accent-blue-ring-lo)"
        : tone === "gold"
          ? "var(--accent-gold-ring-lo)"
          : "var(--accent-red-ring-lo)";

  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-ring`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={gradStart} />
              <stop offset="100%" stopColor={gradEnd} />
            </linearGradient>
          </defs>
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="var(--bg-inset)"
            strokeWidth={stroke}
          />
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke={`url(#${uid}-ring)`}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${cx} ${cy})`}
            style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm leading-none font-bold tracking-[-0.02em] text-ink tabular-readout">
            {valueLabel}
          </span>
        </div>
      </div>
      {label && <span className="mt-2 text-xs font-semibold text-ink">{label}</span>}
      {sublabel && (
        <span className="mt-0.5 text-[11px] text-ink-muted tabular-readout">{sublabel}</span>
      )}
    </div>
  );
}

/**
 * Smooth Cubic Bezier Weekly Pace Curve with interactive day-by-day scrubbing.
 */
export function WeeklyPaceChart({
  weekStart,
  weekEnd,
  asOf,
  allowanceMinor,
  baseCurrency,
  isAlert,
  transactions,
}: {
  weekStart: CivilDate;
  weekEnd: CivilDate;
  asOf: CivilDate;
  allowanceMinor: number;
  baseCurrency: string;
  isAlert: boolean;
  transactions: TransactionRecord[];
}) {
  const uid = useId().replaceAll(":", "");
  const totalDays = Math.max(1, diffDays(weekStart, weekEnd) + 1);
  const clampedTodayIdx = Math.min(totalDays - 1, Math.max(0, diffDays(weekStart, asOf)));
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const dailySpend: number[] = Array.from({ length: totalDays }, () => 0);
  for (const tx of transactions) {
    if (tx.type !== "expense") continue;
    const idx = diffDays(weekStart, tx.occurred_on);
    if (idx >= 0 && idx < totalDays) {
      dailySpend[idx] = (dailySpend[idx] ?? 0) + tx.base_amount_minor;
    }
  }

  const cumulative: number[] = [];
  let running = 0;
  for (let i = 0; i <= clampedTodayIdx; i += 1) {
    running += dailySpend[i] ?? 0;
    cumulative.push(running);
  }

  const maxSpent = cumulative[cumulative.length - 1] ?? 0;
  const safeCap = Math.max(1, allowanceMinor);
  const yMax = Math.max(safeCap, maxSpent) * 1.18;

  const W = 380;
  const H = 138;
  const padL = 10;
  const padR = 12;
  const padT = 16;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xFor = (i: number) =>
    totalDays === 1 ? padL + plotW / 2 : padL + (i / (totalDays - 1)) * plotW;
  const yFor = (val: number) => padT + plotH - (val / yMax) * plotH;

  const capY = yFor(safeCap);
  const pts = cumulative.map((v, i) => ({ x: xFor(i), y: yFor(v) }));

  // Build smooth monotone-friendly cubic Bezier spline
  const buildSmoothPath = (points: Array<{ x: number; y: number }>) => {
    if (points.length === 0) return "";
    if (points.length === 1) return `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
    let d = `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i += 1) {
      const p0 = points[i]!;
      const p1 = points[i + 1]!;
      const midX = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${midX} ${p0.y.toFixed(1)}, ${midX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(pts);
  const areaPath =
    pts.length > 0
      ? `${linePath} L ${pts[pts.length - 1]!.x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0]!.x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : "";

  const inspectedIdx = activeIdx !== null && activeIdx <= clampedTodayIdx ? activeIdx : clampedTodayIdx;
  const inspectedPt = pts[inspectedIdx] ?? { x: padL, y: padT + plotH };
  const inspectedCum = cumulative[inspectedIdx] ?? 0;
  const inspectedDay = dailySpend[inspectedIdx] ?? 0;

  const strokeVar = isAlert ? "var(--accent-red)" : "var(--accent-mint)";
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const labelForDay = (idx: number) => {
    const iso = addDays(weekStart, idx);
    const dt = new Date(`${iso}T12:00:00Z`);
    return dayNames[dt.getUTCDay()] ?? `D${idx + 1}`;
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <span className="font-bold text-ink">Weekly pace</span>
          <span className="ml-2 text-ink-muted tabular-readout">
            {inspectedIdx === clampedTodayIdx ? "Today" : labelForDay(inspectedIdx)}:{" "}
            {formatMoneyDisplay(inspectedDay, baseCurrency, { hideZeroDecimals: true })}
          </span>
        </div>
        <span className="text-ink-muted tabular-readout">
          <strong className="font-semibold text-ink">
            {formatMoneyDisplay(inspectedCum, baseCurrency, { hideZeroDecimals: true })}
          </strong>{" "}
          / {formatCompactMoney(Math.max(0, allowanceMinor), baseCurrency)}
        </span>
      </div>

      <div className="bevel-well px-3 pt-3 pb-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-32 w-full overflow-visible"
          role="img"
          aria-label="Interactive weekly cumulative spending spline"
        >
          <defs>
            <linearGradient id={`${uid}-pace-fill`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeVar} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeVar} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Weekly ceiling line */}
          <line
            x1={padL}
            y1={capY}
            x2={W - padR}
            y2={capY}
            stroke="var(--border-strong)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {/* Ideal linear pace guide */}
          <line
            x1={xFor(0)}
            y1={yFor(0)}
            x2={xFor(totalDays - 1)}
            y2={capY}
            stroke="var(--accent-blue)"
            strokeOpacity="0.35"
            strokeWidth="1.4"
            strokeDasharray="3 4"
          />

          {/* Vertical guide on inspected day */}
          <line
            x1={inspectedPt.x}
            y1={padT}
            x2={inspectedPt.x}
            y2={padT + plotH}
            stroke={strokeVar}
            strokeOpacity="0.25"
            strokeWidth="1"
          />

          {areaPath && <path d={areaPath} fill={`url(#${uid}-pace-fill)`} />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={strokeVar}
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          )}

          {/* Glowing inspected point */}
          <circle cx={inspectedPt.x} cy={inspectedPt.y} r="8" fill={strokeVar} opacity="0.2" />
          <circle
            cx={inspectedPt.x}
            cy={inspectedPt.y}
            r="4.2"
            fill="var(--bg-surface)"
            stroke={strokeVar}
            strokeWidth="2.6"
          />

          {/* Interactive hit targets & day axis labels */}
          {Array.from({ length: totalDays }).map((_, idx) => {
            const isToday = idx === clampedTodayIdx;
            const isSelected = idx === inspectedIdx;
            const canSelect = idx <= clampedTodayIdx;
            return (
              <g
                key={idx}
                className={canSelect ? "cursor-pointer" : undefined}
                onClick={() => {
                  if (!canSelect) return;
                  playSwitchSnap();
                  setActiveIdx(idx);
                }}
                onMouseEnter={() => {
                  if (canSelect) setActiveIdx(idx);
                }}
              >
                <rect
                  x={xFor(idx) - plotW / (totalDays * 2)}
                  y={0}
                  width={plotW / totalDays}
                  height={H}
                  fill="transparent"
                />
                <text
                  x={xFor(idx)}
                  y={H - 4}
                  textAnchor={idx === 0 ? "start" : idx === totalDays - 1 ? "end" : "middle"}
                  fill={isSelected ? "var(--ink-primary)" : "var(--ink-muted)"}
                  fontSize="10"
                  fontWeight={isSelected ? "700" : "500"}
                >
                  {isToday ? "Today" : labelForDay(idx)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/**
 * Clean 3-part monthly allocation capsule bar (Bills · Savings · Free pool).
 */
export function AllocationCapsuleBar({
  billsMinor,
  savingsMinor,
  freeMinor,
  baseCurrency,
}: {
  billsMinor: number;
  savingsMinor: number;
  freeMinor: number;
  baseCurrency: string;
}) {
  const b = Math.max(0, billsMinor);
  const s = Math.max(0, savingsMinor);
  const f = Math.max(0, freeMinor);
  const total = Math.max(1, b + s + f);

  const bPct = Math.round((b / total) * 100);
  const sPct = Math.round((s / total) * 100);
  const fPct = Math.max(0, 100 - bPct - sPct);

  return (
    <div className="space-y-3">
      <div className="flex h-2.5 w-full gap-1 overflow-hidden rounded-full bg-inset p-0.5">
        {b > 0 && (
          <div
            style={{ width: `${Math.max(4, bPct)}%` }}
            className="h-full rounded-full bg-ai transition-all duration-500"
          />
        )}
        {s > 0 && (
          <div
            style={{ width: `${Math.max(4, sPct)}%` }}
            className="h-full rounded-full bg-gold-bright transition-all duration-500"
          />
        )}
        {f > 0 && (
          <div
            style={{ width: `${Math.max(4, fPct)}%` }}
            className="h-full rounded-full bg-mint transition-all duration-500"
          />
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="flex flex-col">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
            <span className="h-2 w-2 rounded-full bg-ai" />
            <span>Bills</span>
          </span>
          <span className="mt-0.5 font-semibold text-ink tabular-readout">
            {formatMoneyDisplay(b, baseCurrency, { hideZeroDecimals: true })}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
            <span className="h-2 w-2 rounded-full bg-gold-bright" />
            <span>Savings</span>
          </span>
          <span className="mt-0.5 font-semibold text-ink tabular-readout">
            {formatMoneyDisplay(s, baseCurrency, { hideZeroDecimals: true })}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
            <span className="h-2 w-2 rounded-full bg-mint" />
            <span>Free pool</span>
          </span>
          <span className="mt-0.5 font-semibold text-mint tabular-readout">
            {formatMoneyDisplay(freeMinor, baseCurrency, { hideZeroDecimals: true })}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Large Bevel Vault Progress Ring for the Bills screen.
 */
export function VaultProgressRing({
  paidMinor,
  totalMinor,
  paidCount,
  totalCount,
}: {
  paidMinor: number;
  totalMinor: number;
  paidCount: number;
  totalCount: number;
}) {
  const uid = useId().replaceAll(":", "");
  const ratio = totalMinor > 0 ? Math.min(1, Math.max(0, paidMinor / totalMinor)) : 1;
  const pct = Math.round(ratio * 100);
  const size = 96;
  const stroke = 9;
  const r = (size - stroke * 2) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - ratio);

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-vault`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--accent-blue-ring-hi)" />
            <stop offset="100%" stopColor="var(--accent-mint)" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--bg-inset)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${uid}-vault)`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg leading-none font-bold text-ink tabular-readout">{pct}%</span>
        <span className="mt-1 text-[11px] font-medium text-ink-muted tabular-readout">
          {paidCount}/{totalCount} paid
        </span>
      </div>
    </div>
  );
}

/**
 * Bevel weekly rollover capsule chart for the Plan screen.
 */
export function WeeklyRolloverBarChart({
  weeks,
  activeWeekIndex,
  baseCurrency,
}: {
  weeks: Array<{ index: number; label: string; allowance: number; spent: number }>;
  activeWeekIndex: number;
  baseCurrency: string;
}) {
  const maxVal = Math.max(
    1,
    ...weeks.map((w) => Math.max(Math.max(0, w.allowance), Math.max(0, w.spent))),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold tracking-[-0.02em] text-ink">Weekly rollover</h2>
          <p className="text-xs text-ink-muted">Unspent allowance flows cleanly into next week</p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-medium text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-inset" />
            <span>Cap</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-mint" />
            <span>Spent</span>
          </span>
        </div>
      </div>

      <div className="bevel-well p-4">
        <div
          className="grid h-40 items-end gap-3"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, weeks.length)}, minmax(0, 1fr))` }}
        >
          {weeks.map((w) => {
            const allowPct = Math.max(12, Math.round((Math.max(0, w.allowance) / maxVal) * 100));
            const spentPct =
              w.spent > 0 ? Math.max(7, Math.round((w.spent / maxVal) * 100)) : 0;
            const isActive = w.index === activeWeekIndex;
            const isOver = w.spent > w.allowance && w.allowance >= 0;
            return (
              <div key={w.index} className="flex h-full flex-col items-center justify-end gap-2">
                <span className="text-[11px] font-semibold text-ink-muted tabular-readout">
                  {formatCompactMoney(Math.max(0, w.allowance), baseCurrency)}
                </span>
                <div className="relative flex h-28 w-full max-w-12 items-end justify-center">
                  <div
                    style={{ height: `${allowPct}%` }}
                    className={`w-full rounded-2xl transition-all duration-500 ${
                      isActive ? "bg-mint-soft ring-1 ring-mint/30" : "bg-inset"
                    }`}
                  />
                  {spentPct > 0 && (
                    <div
                      style={{ height: `${Math.min(100, spentPct)}%` }}
                      className={`absolute inset-x-1 bottom-0 rounded-xl transition-all duration-500 ${
                        isOver ? "bg-shu" : isActive ? "bg-mint" : "bg-ai"
                      }`}
                    />
                  )}
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    isActive ? "bg-obsidian text-ink-inverse" : "text-ink-muted"
                  }`}
                >
                  {w.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const CAT_TONE: Record<string, { bar: string; icon: string }> = {
  food: { bar: "bg-gold-bright", icon: "text-gold" },
  groceries: { bar: "bg-mint", icon: "text-mint" },
  transit: { bar: "bg-ai", icon: "text-ai" },
  coffee: { bar: "bg-shu", icon: "text-shu" },
  health: { bar: "bg-mint", icon: "text-mint" },
  other: { bar: "bg-ai", icon: "text-ai" },
};

/**
 * Clickable duotone category breakdown bars (zero emojis).
 */
export function CategoryBreakdownBars({
  items,
  selectedCategory,
  baseCurrency,
  onSelect,
}: {
  items: Array<{ category: string; totalMinor: number }>;
  selectedCategory: string;
  baseCurrency: string;
  onSelect: (category: string) => void;
}) {
  const sum = Math.max(
    1,
    items.reduce((acc, it) => acc + it.totalMinor, 0),
  );
  const maxMinor = Math.max(1, ...items.map((it) => it.totalMinor));

  return (
    <div className="space-y-1.5">
      {items.map((item) => {
        const tone = CAT_TONE[item.category] ?? { bar: "bg-ai", icon: "text-ai" };
        const pctWidth = Math.max(6, Math.round((item.totalMinor / maxMinor) * 100));
        const sharePct = Math.round((item.totalMinor / sum) * 100);
        const active = selectedCategory === item.category;

        return (
          <button
            key={item.category}
            type="button"
            onClick={() => {
              playSwitchSnap();
              onSelect(active ? "all" : item.category);
            }}
            className={`w-full cursor-pointer rounded-2xl p-2.5 text-left transition-colors ${
              active ? "bg-mint-soft ring-1 ring-mint/30" : "hover:bg-elevated"
            }`}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-2 font-semibold capitalize text-ink">
                <CategoryGlyph category={item.category} className={`h-4 w-4 ${tone.icon}`} />
                <span>{item.category}</span>
                <span className="font-normal text-ink-muted tabular-readout">{sharePct}%</span>
              </span>
              <span className="font-semibold text-ink tabular-readout">
                {formatMoneyDisplay(item.totalMinor, baseCurrency, { hideZeroDecimals: true })}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-inset">
              <div
                style={{ width: `${pctWidth}%` }}
                className={`h-full rounded-full ${tone.bar} transition-all duration-500`}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}
