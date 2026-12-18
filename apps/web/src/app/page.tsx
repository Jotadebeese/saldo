"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { currencyMinorExponent, diffDays, floorDiv } from "@/lib/ledger-engine";
import {
  AllocationCapsuleBar,
  BevelMetricRing,
  BevelSegmentedArcGauge,
  WeeklyPaceChart,
} from "@/components/charts/SaldoCharts";
import { BillReconciliationRow } from "@/components/domain/BillReconciliationRow";
import {
  GlassCard,
  HardwareButton,
} from "@/components/hardware/HardwarePrimitives";
import { ArrowRightIcon, PlusIcon } from "@/components/hardware/Icons";
import {
  CategoryGlyph,
  SlidersGlyph,
  SparkleGlyph,
} from "@/components/icons/SaldoGlyphs";
import type { SaloMood } from "@/components/mascot/SaloMascot";
import { useLedger } from "@/components/providers/LedgerProvider";
import { SaloSanctuaryScene } from "@/components/sanctuary/SaloSanctuaryScene";
import { formatMoneyDisplay } from "@/lib/storage/fx-defaults";
import { useToyGame } from "@/lib/toy/gameState";
import { playSwitchSnap } from "@/lib/toy/soundEngine";

const QUICK_CATEGORIES = [
  { id: "coffee", label: "Coffee", tone: "text-shu" },
  { id: "food", label: "Food", tone: "text-gold" },
  { id: "groceries", label: "Market", tone: "text-mint" },
  { id: "transit", label: "Transit", tone: "text-ai" },
] as const;

function shortMonthDay(iso: string): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = Number.parseInt(iso.slice(5, 7), 10) - 1;
  const d = Number.parseInt(iso.slice(8, 10), 10);
  return `${months[m] ?? ""} ${d}`;
}

function capitalize(s: string): string {
  return s ? `${s[0]!.toUpperCase()}${s.slice(1)}` : s;
}

export default function HomePage() {
  const {
    state,
    activeCycle,
    activeSummary,
    activeBills,
    activeTransactions,
    today,
    openQuickAdd,
    enterDemoMode,
  } = useLedger();

  const {
    saloMood,
    saloHeadline,
    activeInsight,
    cycleInsight,
    streakCount,
    paceScore,
    weekTiles,
    worldProps,
    cosmetics,
    openSanctuary,
    burstSeq,
  } = useToyGame();

  // Interactive "What-If" spend simulator (whole base-currency units)
  const [showSim, setShowSim] = useState(false);
  const [simWhole, setSimWhole] = useState(0);

  const upcomingBills = useMemo(() => {
    return activeBills
      .filter((b) => b.status === "pending" && diffDays(today, b.due_date) <= 14)
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
  }, [activeBills, today]);

  const recentEntries = useMemo(() => activeTransactions.slice(0, 5), [activeTransactions]);

  // First-Run Full-Bleed Living Sanctuary Welcome
  if (!state || !state.settings.onboarded || !activeSummary || !activeCycle) {
    return (
      <div className="mx-auto max-w-[620px] px-3.5 pt-2 sm:px-0 sm:pt-0">
        <div className="bevel-card overflow-hidden">
          <SaloSanctuaryScene
            mood="thriving"
            streakCount={5}
            wearables={{ scarf: true, glasses: false, crown: false }}
            worldProps={{
              lanternLit: true,
              pondUnlocked: true,
              blossomTree: true,
              skyLanterns: true,
            }}
          />

          <div className="px-6 pt-3 pb-9 text-center sm:px-10 sm:pb-11">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-mint-soft px-3 py-1 text-xs font-semibold text-mint">
              <SparkleGlyph className="h-3.5 w-3.5" />
              <span>Meet Salo · Your Living Safe-to-Spend Sanctuary</span>
            </div>

            <h1 className="mt-4 text-3xl leading-[1.08] font-extrabold tracking-[-0.035em] text-ink sm:text-4xl">
              Bills protected.
              <br />
              Weekly peace unlocked.
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-secondary">
              Saldo locks rent, bills, and savings first, then gives you one clear weekly number —
              while every real win grows Salo&apos;s island.
            </p>

            <div className="mx-auto mt-7 flex max-w-sm flex-col gap-2.5 sm:flex-row">
              <HardwareButton
                variant="mint"
                size="lg"
                className="w-full flex-1"
                onClick={() => void enterDemoMode()}
              >
                Explore live demo
              </HardwareButton>
              <Link href="/setup" className="block flex-1">
                <HardwareButton variant="neutral" size="lg" className="w-full">
                  Set up my budget
                </HardwareButton>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const base = activeSummary.base_currency;
  const exp = currencyMinorExponent(base);
  const unitFactor = 10 ** exp;
  const simMinor = simWhole * unitFactor;
  const isSimulating = showSim && simWhole > 0;

  // Live simulated metrics if dragging the What-If scrubber
  const effectiveRemainingMinor = activeSummary.week_remaining_minor - (showSim ? simMinor : 0);
  const effectiveIsOver =
    activeSummary.is_cycle_deficit || effectiveRemainingMinor < 0;
  const effectiveDailyMinor = effectiveIsOver
    ? 0
    : floorDiv(effectiveRemainingMinor, Math.max(1, activeSummary.week_days_remaining));
  const safeRatioPct =
    activeSummary.week_allowance_minor > 0 && !effectiveIsOver
      ? Math.min(
          100,
          Math.max(0, Math.round((effectiveRemainingMinor / activeSummary.week_allowance_minor) * 100)),
        )
      : 0;

  const liveSceneMood: SaloMood = isSimulating
    ? effectiveIsOver
      ? "alert"
      : safeRatioPct < 25
        ? "tight"
        : safeRatioPct >= 55
          ? "thriving"
          : "steady"
    : saloMood;

  const sliderMaxWhole = Math.max(
    exp === 0 ? 5000 : 1000,
    Math.min(
      exp === 0 ? 100000 : 25000,
      Math.ceil(Math.max(activeSummary.week_remaining_minor, 5000 * unitFactor) / unitFactor / 100) * 100,
    ),
  );
  const sliderStep = sliderMaxWhole >= 5000 ? 100 : 10;

  const billsOnlyMinor = activeSummary.paid_vault_minor + activeSummary.pending_vault_minor;
  const nonSkippedBills = activeBills.filter((b) => b.status !== "skipped");
  const paidBillsCount = nonSkippedBills.filter((b) => b.status === "paid").length;
  const billsPaidPct =
    nonSkippedBills.length > 0 ? Math.round((paidBillsCount / nonSkippedBills.length) * 100) : 100;
  const nextDueBill = upcomingBills[0] ?? null;
  const unlockedWorldCount = [
    worldProps.lanternLit,
    worldProps.pondUnlocked,
    worldProps.blossomTree,
    worldProps.skyLanterns,
  ].filter(Boolean).length;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 1. FULL-BLEED LIVING SANCTUARY + 36-TICK BEVEL ARC GAUGE + WHAT-IF SCRUBBER */}
      <section className="sanctuary-stage overflow-hidden">
        <div className="relative">
          <SaloSanctuaryScene
            mood={liveSceneMood}
            streakCount={streakCount}
            wearables={{
              ...cosmetics.equipped,
              umbrella: liveSceneMood === "alert",
            }}
            worldProps={worldProps}
            burstSeq={burstSeq}
            onPokeSalo={cycleInsight}
          />

          {/* Floating Sanctuary Customize Pill on top-right of sky */}
          <button
            type="button"
            onClick={openSanctuary}
            className="bevel-dock absolute top-3 right-3.5 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-ink transition-transform active:scale-95"
          >
            <SparkleGlyph className="h-3.5 w-3.5 text-gold" />
            <span>Sanctuary</span>
          </button>

          {/* Subtle mood status tag on top-left of sky */}
          <div className="bevel-dock pointer-events-none absolute top-3 left-3.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-ink">
            <span
              className={`h-2 w-2 rounded-full ${
                liveSceneMood === "alert"
                  ? "bg-shu"
                  : liveSceneMood === "tight"
                    ? "bg-gold-bright"
                    : "bg-mint"
              }`}
            />
            <span>{isSimulating ? "What-if preview" : saloHeadline}</span>
          </div>
        </div>

        {/* Precision 36-Tick Bevel Arc Gauge */}
        <div className="px-4 pt-1 pb-5 sm:px-6 sm:pb-6">
          <BevelSegmentedArcGauge
            amountMinor={effectiveRemainingMinor}
            dailyPaceMinor={effectiveDailyMinor}
            baseCurrency={base}
            ratioPct={safeRatioPct}
            daysRemaining={activeSummary.week_days_remaining}
            weekIndex={activeSummary.week_index}
            totalWeeks={activeSummary.total_weeks}
            isAlert={effectiveIsOver}
            isSimulating={isSimulating}
          />

          {/* Salo's Live Whisper Strip */}
          <button
            type="button"
            onClick={cycleInsight}
            className="bevel-well mt-3 flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-inset"
          >
            <p className="text-xs leading-relaxed text-ink-secondary">{activeInsight}</p>
            <span className="shrink-0 text-[11px] font-semibold text-mint">Next</span>
          </button>

          {/* Interactive Live What-If Spend Simulator */}
          <div className="mt-3">
            {!showSim ? (
              <div className="flex items-center justify-between gap-2 px-1 text-xs">
                <span className="text-ink-muted tabular-readout">
                  {formatMoneyDisplay(activeSummary.total_income_minor, base, { hideZeroDecimals: true })}{" "}
                  in −{" "}
                  {formatMoneyDisplay(activeSummary.total_vault_minor, base, { hideZeroDecimals: true })}{" "}
                  locked
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playSwitchSnap();
                    setSimWhole(0);
                    setShowSim(true);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-elevated px-3 py-1 font-semibold text-ai transition-colors hover:bg-inset"
                >
                  <SlidersGlyph className="h-3.5 w-3.5" />
                  <span>Try a purchase</span>
                </button>
              </div>
            ) : (
              <div className="bevel-well space-y-3 p-3.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-ink">
                    What if I spend{" "}
                    <strong className="text-ai tabular-readout">
                      {formatMoneyDisplay(simMinor, base, { hideZeroDecimals: true })}
                    </strong>
                    ?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      playSwitchSnap();
                      setSimWhole(0);
                      setShowSim(false);
                    }}
                    className="cursor-pointer font-medium text-ink-muted hover:text-ink"
                  >
                    Done
                  </button>
                </div>

                <input
                  type="range"
                  min={0}
                  max={sliderMaxWhole}
                  step={sliderStep}
                  value={simWhole}
                  onChange={(e) => setSimWhole(Number(e.target.value))}
                  aria-label="Simulate purchase amount"
                  className="bevel-slider"
                />

                {simWhole > 0 && (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-ink-secondary tabular-readout">
                      {effectiveIsOver
                        ? "This puts you over this week's safe cap."
                        : `Leaves ${formatMoneyDisplay(effectiveDailyMinor, base, { hideZeroDecimals: true })}/day for the rest of the week.`}
                    </span>
                    <HardwareButton
                      variant="mint"
                      size="sm"
                      onClick={() => {
                        const preset = String(simWhole);
                        setSimWhole(0);
                        setShowSim(false);
                        openQuickAdd("other", preset);
                      }}
                    >
                      Log {formatMoneyDisplay(simMinor, base, { hideZeroDecimals: true })}
                    </HardwareButton>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Content padding wrapper on mobile below the full-bleed stage */}
      <div className="space-y-4 px-3.5 sm:space-y-5 sm:px-0">
        {/* 2. BESPOKE 5-COLUMN QUICK-SPEND DOCK (Zero Emojis, Zero Scrollbar) */}
        <div className="grid grid-cols-5 gap-2">
          {QUICK_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                playSwitchSnap();
                openQuickAdd(cat.id);
              }}
              className="bevel-card flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl py-3 transition-transform hover:bg-elevated active:scale-95"
            >
              <CategoryGlyph category={cat.id} className={`h-5 w-5 ${cat.tone}`} />
              <span className="text-[11px] font-semibold text-ink-secondary">{cat.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              playSwitchSnap();
              openQuickAdd();
            }}
            className="bevel-card flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl bg-mint-soft py-3 text-mint transition-transform active:scale-95"
          >
            <PlusIcon className="h-5 w-5" />
            <span className="text-[11px] font-semibold">More</span>
          </button>
        </div>

        {/* 3. ASYMMETRIC 2-COLUMN BENTO METRIC TILES (Side-by-side even on 390px mobile!) */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          {/* Left Bento Tile: Bills Vault */}
          <Link
            href="/bills"
            onClick={() => playSwitchSnap()}
            className="bevel-card flex flex-col justify-between p-4 transition-colors hover:bg-elevated/60"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-ink">Bills Vault</span>
              <ArrowRightIcon className="h-3.5 w-3.5 text-ink-muted" />
            </div>

            <div className="my-3 flex justify-center">
              <BevelMetricRing
                valueLabel={`${paidBillsCount}/${nonSkippedBills.length}`}
                percent={billsPaidPct}
                tone="ai"
                size={74}
              />
            </div>

            <div>
              <div className="text-xs font-bold text-ink tabular-readout">
                {activeSummary.pending_vault_minor > 0
                  ? `${formatMoneyDisplay(activeSummary.pending_vault_minor, base, { hideZeroDecimals: true })} left`
                  : "All bills paid"}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-ink-muted">
                {nextDueBill ? `Next: ${nextDueBill.name}` : "Cycle protected"}
              </div>
            </div>
          </Link>

          {/* Right Bento Tile: Calm Rhythm & Sanctuary */}
          <button
            type="button"
            onClick={openSanctuary}
            className="bevel-card flex cursor-pointer flex-col justify-between p-4 text-left transition-colors hover:bg-elevated/60"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-ink">Calm Rhythm</span>
              <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-bold text-gold tabular-readout">
                {paceScore}
              </span>
            </div>

            {/* 7-Day Vertical Luminous Bar Mini-Equalizer */}
            <div className="my-3 flex h-[74px] items-end justify-between gap-1.5 px-0.5" aria-label="7-day calm rhythm">
              {weekTiles.map((tile) => {
                const isCalm = tile.state === "calm" || tile.state === "today_calm";
                const isToday = tile.state === "today_calm";
                const isOver = tile.state === "over";
                return (
                  <div key={tile.date} className="flex flex-1 flex-col items-center gap-1.5">
                    <div
                      className={`w-full rounded-full transition-all ${
                        isToday
                          ? "h-12 bg-mint"
                          : isCalm
                            ? "h-9 bg-mint/65"
                            : isOver
                              ? "h-6 bg-shu"
                              : "h-4 bg-inset"
                      }`}
                    />
                    <span
                      className={`text-[10px] font-semibold ${
                        isToday ? "text-ink" : "text-ink-muted"
                      }`}
                    >
                      {tile.shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>

            <div>
              <div className="text-xs font-bold text-ink tabular-readout">
                {streakCount}d calm streak
              </div>
              <div className="mt-0.5 truncate text-[11px] text-ink-muted">
                {unlockedWorldCount}/4 island props lit
              </div>
            </div>
          </button>
        </div>

        {/* 4. SCRUBBABLE CUBIC BEZIER PACE SPLINE + MONTHLY SPLIT */}
        <GlassCard className="space-y-5 p-4 sm:p-5">
          <WeeklyPaceChart
            weekStart={activeSummary.week_start}
            weekEnd={activeSummary.week_end}
            asOf={activeSummary.as_of}
            allowanceMinor={activeSummary.week_allowance_minor}
            baseCurrency={base}
            isAlert={activeSummary.is_week_over_cap || activeSummary.is_cycle_deficit}
            transactions={activeTransactions}
          />

          <AllocationCapsuleBar
            billsMinor={billsOnlyMinor}
            savingsMinor={activeSummary.savings_target_minor}
            freeMinor={activeSummary.cycle_free_pool_minor}
            baseCurrency={base}
          />
        </GlassCard>

        {/* 5. UPCOMING BILLS & RECENT SPENDING */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-5">
          <GlassCard className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
              <div>
                <h2 className="text-[15px] font-bold tracking-[-0.02em] text-ink">Upcoming bills</h2>
                <p className="text-xs text-ink-muted">Beat an estimate to bloom Salo&apos;s tree</p>
              </div>
              <Link
                href="/bills"
                onClick={() => playSwitchSnap()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-ai hover:underline"
              >
                <span>All bills</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>

            {upcomingBills.length === 0 ? (
              <div className="px-5 py-8 text-center text-sm text-ink-secondary">
                All upcoming bills are settled.
              </div>
            ) : (
              <div>
                {upcomingBills.map((bill) => (
                  <BillReconciliationRow key={bill.id} bill={bill} baseCurrency={base} />
                ))}
              </div>
            )}
          </GlassCard>

          <GlassCard className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
              <div>
                <h2 className="text-[15px] font-bold tracking-[-0.02em] text-ink">Recent activity</h2>
                <p className="text-xs text-ink-muted">Latest discretionary spending</p>
              </div>
              <Link
                href="/ledger"
                onClick={() => playSwitchSnap()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-ai hover:underline"
              >
                <span>See all</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>

            {recentEntries.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-5 py-8 text-center">
                <p className="text-sm text-ink-secondary">No discretionary spending logged yet.</p>
                <HardwareButton variant="mint" size="sm" onClick={() => openQuickAdd()}>
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Log first expense</span>
                </HardwareButton>
              </div>
            ) : (
              <ul className="divide-y divide-subtle">
                {recentEntries.map((tx) => (
                  <li key={tx.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                          tx.type === "income"
                            ? "bg-mint-soft text-mint"
                            : "bg-elevated text-ink-secondary"
                        }`}
                      >
                        <CategoryGlyph
                          category={tx.type === "income" ? "income" : tx.category}
                          className="h-5 w-5"
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-ink">
                          {tx.merchant || capitalize(tx.category)}
                        </div>
                        <div className="text-xs capitalize text-ink-muted">
                          {shortMonthDay(tx.occurred_on)} · {tx.category}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-readout">
                      <div
                        className={`text-sm font-bold ${
                          tx.type === "income" ? "text-mint" : "text-ink"
                        }`}
                      >
                        {tx.type === "income" ? "+" : "\u2212"}
                        {formatMoneyDisplay(tx.base_amount_minor, base, { hideZeroDecimals: true })}
                      </div>
                      {tx.currency !== base && (
                        <div className="text-[11px] text-ink-muted">
                          {formatMoneyDisplay(tx.amount_minor, tx.currency, {
                            hideZeroDecimals: true,
                          })}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
