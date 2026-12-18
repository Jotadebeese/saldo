"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  diffDays,
  floorDiv,
  formatMinorUnits,
  partitionCycleWeeks,
  toEpochDay,
} from "@/lib/ledger-engine";
import { WeeklyRolloverBarChart } from "@/components/charts/SaldoCharts";
import {
  GlassCard,
  HankoStamp,
  HardwareButton,
  LedPip,
} from "@/components/hardware/HardwarePrimitives";
import { CheckIcon, ChevronDownIcon, PlusIcon } from "@/components/hardware/Icons";
import { FlameGlyph, MilestoneGlyph } from "@/components/icons/SaldoGlyphs";
import { SaloMascot } from "@/components/mascot/SaloMascot";
import { useLedger } from "@/components/providers/LedgerProvider";
import {
  formatMoneyDisplay,
  formatRateE9,
  parseDecimalToMinor,
  parseRateStringToE9,
  resolveRateE9,
  SUPPORTED_CURRENCIES,
} from "@/lib/storage/fx-defaults";
import { useToyGame } from "@/lib/toy/gameState";
import { playSwitchSnap } from "@/lib/toy/soundEngine";
import type { IncomeCadence } from "@/lib/storage/types";

export default function PlanPage() {
  const {
    state,
    activeCycle,
    activeSummary,
    activeIncomes,
    activeTransactions,
    receiveIncomeInstance,
    reopenIncomeInstance,
    skipIncomeInstance,
    addIncomeSource,
    archiveIncomeSource,
    updateFxRate,
  } = useLedger();

  const {
    saloMood,
    streakCount,
    milestones,
    unlockedMilestoneCount,
    stageTitle,
    stageProgressPct,
    billBonusSavedMinor,
    cosmetics,
    openSanctuary,
    announceIncome,
  } = useToyGame();

  const [showAddIncome, setShowAddIncome] = useState(false);
  const [incName, setIncName] = useState("");
  const [incAmountRaw, setIncAmountRaw] = useState("");
  const [incCurrency, setIncCurrency] = useState(state?.settings.base_currency ?? "THB");
  const [incCadence, setIncCadence] = useState<IncomeCadence>("monthly");
  const [incPayDay, setIncPayDay] = useState("1");
  const [incAnchorDate, setIncAnchorDate] = useState("2026-12-01");

  const [editingIncomeId, setEditingIncomeId] = useState<string | null>(null);
  const [receiveDraft, setReceiveDraft] = useState("");

  const [editingFxCode, setEditingFxCode] = useState<string | null>(null);
  const [fxDraft, setFxDraft] = useState("");

  const weeksChartData = useMemo(() => {
    if (!state || !activeCycle || !activeSummary) return [];
    const slices = partitionCycleWeeks(
      activeCycle.start_date,
      activeCycle.end_date,
      state.settings.week_start_day,
    );
    let runningSpent = 0;
    const futurePoolStart = Math.max(
      0,
      activeSummary.cycle_free_pool_minor -
        activeSummary.prior_weeks_spend_minor -
        activeSummary.this_week_spend_minor -
        Math.max(0, activeSummary.week_remaining_minor),
    );
    const futureDaysTotal = slices
      .filter((s) => s.index > activeSummary.week_index)
      .reduce((acc, s) => acc + s.days, 0);

    return slices.map((w) => {
      const ws = toEpochDay(w.start_date);
      const we = toEpochDay(w.end_date);
      const spent = activeTransactions
        .filter((t) => t.type === "expense")
        .filter((t) => {
          const e = toEpochDay(t.occurred_on);
          return e >= ws && e <= we;
        })
        .reduce((acc, t) => acc + t.base_amount_minor, 0);

      let allowance: number;
      if (w.index <= activeSummary.week_index) {
        const daysFromStart = diffDays(w.start_date, activeCycle.end_date) + 1;
        const poolAtWeekStart = activeSummary.cycle_free_pool_minor - runningSpent;
        allowance =
          poolAtWeekStart > 0 ? floorDiv(poolAtWeekStart * w.days, daysFromStart) : 0;
      } else {
        // Project remaining post-current-week free pool evenly by days across future weeks
        allowance =
          futureDaysTotal > 0 ? floorDiv(futurePoolStart * w.days, futureDaysTotal) : 0;
      }

      runningSpent += spent;
      return { index: w.index, label: `W${w.index}`, allowance, spent };
    });
  }, [activeCycle, activeSummary, activeTransactions, state]);

  if (!state || !state.settings.onboarded || !activeSummary || !activeCycle) {
    return (
      <GlassCard className="space-y-4 p-6 text-center">
        <h1 className="text-xl font-bold text-ink">Monthly Plan</h1>
        <p className="text-sm text-ink-secondary">
          Complete setup or explore the live demo to manage income, rollover, and exchange rates.
        </p>
        <div className="flex justify-center">
          <Link href="/setup">
            <HardwareButton variant="primary">Set up my budget</HardwareButton>
          </Link>
        </div>
      </GlassCard>
    );
  }

  const base = activeSummary.base_currency;
  const activeSources = state.income_sources.filter((s) => s.is_active && !s.deleted_at);

  const handleAddIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    const minor = parseDecimalToMinor(incAmountRaw, incCurrency);
    if (!incName.trim() || !minor || minor <= 0) return;
    await addIncomeSource({
      name: incName.trim(),
      expected_minor: minor,
      currency: incCurrency,
      cadence: incCadence,
      pay_day: incCadence === "monthly" ? Number.parseInt(incPayDay, 10) || 1 : null,
      anchor_date: incCadence === "biweekly" || incCadence === "weekly" ? incAnchorDate : null,
    });
    setIncName("");
    setIncAmountRaw("");
    setShowAddIncome(false);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 1. Weekly Rollover Visualization */}
      <GlassCard className="p-5 sm:p-6">
        <WeeklyRolloverBarChart
          weeks={weeksChartData}
          activeWeekIndex={activeSummary.week_index}
          baseCurrency={base}
        />
      </GlassCard>

      {/* 2. Monthly Income & Inflows */}
      <GlassCard className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-subtle px-5 py-4">
          <div>
            <h2 className="text-base font-bold tracking-[-0.02em] text-ink">Monthly income</h2>
            <p className="text-xs text-ink-muted tabular-readout">
              Total expected:{" "}
              <strong className="font-semibold text-mint">
                {formatMoneyDisplay(activeSummary.total_income_minor, base, {
                  hideZeroDecimals: true,
                })}
              </strong>
            </p>
          </div>
          <HardwareButton
            variant="primary"
            size="sm"
            onClick={() => {
              setIncCurrency(base);
              setShowAddIncome((v) => !v);
            }}
          >
            <PlusIcon className="h-3.5 w-3.5" />
            <span>{showAddIncome ? "Close" : "Add income"}</span>
          </HardwareButton>
        </div>

        {showAddIncome && (
          <form
            onSubmit={(e) => void handleAddIncome(e)}
            className="space-y-3 border-b border-subtle bg-elevated p-4 sm:px-5"
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
              <input
                type="text"
                value={incName}
                onChange={(e) => setIncName(e.target.value)}
                placeholder="Name (e.g. Salary)"
                className="bevel-input min-h-10 px-3 text-sm"
                required
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  inputMode="decimal"
                  value={incAmountRaw}
                  onChange={(e) => setIncAmountRaw(e.target.value)}
                  placeholder="Amount"
                  className="bevel-input min-h-10 w-full px-3 text-sm font-semibold tabular-readout"
                  required
                />
                <select
                  value={incCurrency}
                  onChange={(e) => setIncCurrency(e.target.value)}
                  className="bevel-input min-h-10 px-2 text-xs font-bold"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <select
                value={incCadence}
                onChange={(e) => setIncCadence(e.target.value as IncomeCadence)}
                className="bevel-input min-h-10 px-3 text-sm"
              >
                <option value="monthly">Monthly</option>
                <option value="biweekly">Every 2 weeks</option>
                <option value="weekly">Weekly</option>
              </select>
              {incCadence === "monthly" ? (
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={incPayDay}
                  onChange={(e) => setIncPayDay(e.target.value)}
                  placeholder="Pay day (1–31)"
                  className="bevel-input min-h-10 px-3 text-sm font-semibold tabular-readout"
                />
              ) : (
                <input
                  type="date"
                  value={incAnchorDate}
                  onChange={(e) => setIncAnchorDate(e.target.value)}
                  className="bevel-input min-h-10 px-3 text-xs tabular-readout"
                />
              )}
            </div>
            <HardwareButton type="submit" variant="mint" size="sm">
              Save income source
            </HardwareButton>
          </form>
        )}

        <ul className="divide-y divide-subtle">
          {activeIncomes.map((inc) => {
            const isExpanded = editingIncomeId === inc.id;
            const effectiveBase =
              inc.status === "received"
                ? (inc.actual_base_minor ?? inc.expected_base_minor)
                : inc.expected_base_minor;
            return (
              <li key={inc.id} className="px-5 py-3.5">
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <LedPip size="md" tone={inc.status === "received" ? "mint" : "ai"} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-ink">{inc.name}</span>
                        {inc.status === "expected" && (
                          <HankoStamp variant="expected">Expected</HankoStamp>
                        )}
                      </div>
                      <p className="text-xs text-ink-muted tabular-readout">
                        {inc.expected_date}
                        {inc.currency !== base &&
                          ` · ${formatMoneyDisplay(inc.actual_minor ?? inc.expected_minor, inc.currency, { hideZeroDecimals: true })}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="whitespace-nowrap text-sm font-bold text-mint tabular-readout">
                      +{formatMoneyDisplay(effectiveBase, base, { hideZeroDecimals: true })}
                    </span>
                    {inc.status === "expected" ? (
                      <HardwareButton
                        variant="neutral"
                        size="sm"
                        onClick={() => {
                          setEditingIncomeId(isExpanded ? null : inc.id);
                          setReceiveDraft(
                            formatMinorUnits(inc.expected_minor, inc.currency).replaceAll(",", ""),
                          );
                        }}
                      >
                        {isExpanded ? "Close" : "Receive"}
                      </HardwareButton>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          playSwitchSnap();
                          void reopenIncomeInstance(inc.id);
                        }}
                        className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full bg-mint-soft px-3 text-xs font-semibold text-mint transition-colors hover:bg-mint hover:text-ink-inverse"
                      >
                        <CheckIcon className="h-3.5 w-3.5" />
                        <span>Received</span>
                      </button>
                    )}
                  </div>
                </div>

                {isExpanded && inc.status === "expected" && (
                  <div className="bevel-well mt-3 flex flex-wrap items-end justify-between gap-3 p-3.5">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                        Actual received ({inc.currency})
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={receiveDraft}
                        onChange={(e) => setReceiveDraft(e.target.value)}
                        className="bevel-input min-h-9 w-36 px-3 text-sm font-semibold tabular-readout"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <HardwareButton
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          await skipIncomeInstance(inc.id);
                          setEditingIncomeId(null);
                        }}
                      >
                        Skip
                      </HardwareButton>
                      <HardwareButton
                        variant="mint"
                        size="sm"
                        silent
                        onClick={async () => {
                          const minor = parseDecimalToMinor(receiveDraft, inc.currency);
                          if (minor === null || minor < 0) return;
                          await receiveIncomeInstance(inc.id, minor);
                          announceIncome(minor, inc.currency, inc.name);
                          setEditingIncomeId(null);
                        }}
                      >
                        Mark received
                      </HardwareButton>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {activeSources.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-subtle bg-elevated/70 px-5 py-3 text-xs text-ink-muted">
            <span className="font-medium">Sources:</span>
            {activeSources.map((src) => (
              <span
                key={src.id}
                className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 font-medium text-ink shadow-2xs"
              >
                <span>{src.name}</span>
                <button
                  type="button"
                  onClick={() => void archiveIncomeSource(src.id)}
                  className="cursor-pointer font-bold text-ink-muted hover:text-shu"
                  aria-label={`Remove ${src.name}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </GlassCard>

      {/* 3. Exact Safe-to-Spend Math Breakdown */}
      <GlassCard className="p-5 sm:p-6">
        <h2 className="text-base font-bold tracking-[-0.02em] text-ink">How your number is calculated</h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Cycle {activeCycle.start_date} to {activeCycle.end_date}
        </p>

        <div className="mt-4 divide-y divide-subtle text-sm">
          <div className="flex justify-between py-2.5">
            <span className="text-ink-secondary">Monthly income</span>
            <span className="font-semibold text-mint tabular-readout">
              +{formatMoneyDisplay(activeSummary.total_income_minor, base)}
            </span>
          </div>
          <div className="flex justify-between py-2.5">
            <span className="text-ink-secondary">Bills &amp; savings locked</span>
            <span className="font-semibold text-ink tabular-readout">
              {"\u2212"}
              {formatMoneyDisplay(activeSummary.total_vault_minor, base)}
            </span>
          </div>
          <div className="flex justify-between py-2.5">
            <span className="text-ink-secondary">Spent earlier weeks</span>
            <span className="font-semibold text-ink tabular-readout">
              {"\u2212"}
              {formatMoneyDisplay(activeSummary.prior_weeks_spend_minor, base)}
            </span>
          </div>
          <div className="flex justify-between py-2.5">
            <span className="text-ink-secondary">This week&apos;s allowance</span>
            <span className="font-semibold text-ink tabular-readout">
              {formatMoneyDisplay(activeSummary.week_allowance_minor, base)}
            </span>
          </div>
          <div className="flex justify-between py-2.5">
            <span className="text-ink-secondary">Spent this week</span>
            <span className="font-semibold text-ink tabular-readout">
              {"\u2212"}
              {formatMoneyDisplay(activeSummary.this_week_spend_minor, base)}
            </span>
          </div>
          <div className="flex justify-between pt-3 font-bold">
            <span className="text-ink">Safe to spend now</span>
            <span className="text-mint tabular-readout">
              {formatMoneyDisplay(activeSummary.week_remaining_minor, base)}
            </span>
          </div>
        </div>
      </GlassCard>

      {/* 4. Salo Companion Growth & Real-Win Milestones */}
      <GlassCard className="space-y-5 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <SaloMascot
              mood={saloMood}
              streakCount={streakCount}
              wearables={cosmetics.equipped}
              size="md"
              onPoke={openSanctuary}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold tracking-[-0.02em] text-ink">
                  Salo · {stageTitle}
                </h2>
                <HankoStamp variant="gold">
                  <FlameGlyph className="h-3 w-3" />
                  <span>{streakCount}d streak</span>
                </HankoStamp>
              </div>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {unlockedMilestoneCount} of {milestones.length} sanctuary milestones earned
                {billBonusSavedMinor > 0 &&
                  ` · ${formatMoneyDisplay(billBonusSavedMinor, base, { hideZeroDecimals: true })} saved beating estimates`}
              </p>
              <div className="mt-2.5 h-2 w-48 overflow-hidden rounded-full bg-inset">
                <div
                  style={{ width: `${Math.max(8, stageProgressPct)}%` }}
                  className="h-full rounded-full bg-mint transition-all duration-500"
                />
              </div>
            </div>
          </div>

          <HardwareButton variant="neutral" size="sm" onClick={openSanctuary}>
            Customize Sanctuary
          </HardwareButton>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {milestones.map((m) => (
            <div
              key={m.id}
              className={`rounded-2xl border p-3.5 transition-colors ${
                m.unlocked
                  ? "border-hairline bg-elevated"
                  : "border-subtle bg-elevated/40 opacity-55"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-xl ${
                    m.tone === "gold"
                      ? "bg-gold-soft text-gold"
                      : m.tone === "mint"
                        ? "bg-mint-soft text-mint"
                        : "bg-ai-soft text-ai"
                  }`}
                >
                  <MilestoneGlyph id={m.id} className="h-4 w-4" />
                </span>
                {m.unlocked && (
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-mint-soft text-mint">
                    <CheckIcon className="h-3 w-3" />
                  </span>
                )}
              </div>
              <div className="mt-2.5 text-xs font-bold text-ink">{m.title}</div>
              <div className="mt-0.5 text-[11px] leading-snug text-ink-muted">{m.hint}</div>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* 5. Exchange Rates (Collapsible) */}
      <GlassCard className="overflow-hidden">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-bold text-ink">
            <span>Exchange rates ({base})</span>
            <ChevronDownIcon className="h-4 w-4 text-ink-muted transition-transform group-open:rotate-180" />
          </summary>
          <div className="grid grid-cols-1 gap-2 p-5 pt-0 sm:grid-cols-2">
            {SUPPORTED_CURRENCIES.filter((c) => c !== base).map((code) => {
              const rateE9 = resolveRateE9(code, base, state.fx_rates_e9);
              const isEditing = editingFxCode === code;
              return (
                <div
                  key={code}
                  className="bevel-well flex items-center justify-between px-3.5 py-2.5 text-xs"
                >
                  <span className="font-mono font-semibold text-ink tabular-readout">
                    1 {code} ={" "}
                    {isEditing ? (
                      <input
                        type="text"
                        inputMode="decimal"
                        value={fxDraft}
                        onChange={(e) => setFxDraft(e.target.value)}
                        className="bevel-input ml-1 inline-block w-24 px-2 py-0.5 font-mono text-xs tabular-readout"
                      />
                    ) : (
                      <span className="text-ai">{formatRateE9(rateE9, 3)}</span>
                    )}{" "}
                    {base}
                  </span>

                  {isEditing ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const parsed = parseRateStringToE9(fxDraft);
                          if (!parsed) return;
                          await updateFxRate(code, parsed);
                          setEditingFxCode(null);
                        }}
                        className="cursor-pointer font-semibold text-mint-hover"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingFxCode(null)}
                        className="cursor-pointer text-ink-muted"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFxCode(code);
                        setFxDraft(formatRateE9(rateE9, 6));
                      }}
                      className="cursor-pointer font-semibold text-ink-muted hover:text-ink"
                    >
                      Edit
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </details>
      </GlassCard>
    </div>
  );
}
