"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { computeCycleSummary, monthlyCycleBounds } from "@/lib/ledger-engine";
import { AllocationCapsuleBar } from "@/components/charts/SaldoCharts";
import {
  GlassCard,
  HankoStamp,
  HardwareButton,
} from "@/components/hardware/HardwarePrimitives";
import { SaloMascot } from "@/components/mascot/SaloMascot";
import { useLedger } from "@/components/providers/LedgerProvider";
import {
  formatMoneyDisplay,
  parseDecimalToMinor,
  SUPPORTED_CURRENCIES,
} from "@/lib/storage/fx-defaults";
import type { BillCadence, IncomeCadence } from "@/lib/storage/types";

interface DraftIncome {
  id: string;
  name: string;
  amount: string;
  currency: string;
  cadence: IncomeCadence;
  payDay: string;
  anchorDate: string;
  receivedNow: boolean;
}

interface DraftBill {
  id: string;
  name: string;
  category: string;
  amount: string;
  currency: string;
  cadence: BillCadence;
  dueDay: string;
  isVariable: boolean;
  sinkingEnabled: boolean;
  paidNow: boolean;
}

const BILL_PRESETS: Array<Omit<DraftBill, "id" | "currency">> = [
  {
    name: "Rent",
    category: "housing",
    amount: "15000",
    cadence: "monthly",
    dueDay: "1",
    isVariable: false,
    sinkingEnabled: false,
    paidNow: false,
  },
  {
    name: "Electricity",
    category: "utilities",
    amount: "2500",
    cadence: "monthly",
    dueDay: "20",
    isVariable: true,
    sinkingEnabled: false,
    paidNow: false,
  },
  {
    name: "Internet & phone",
    category: "utilities",
    amount: "1200",
    cadence: "monthly",
    dueDay: "15",
    isVariable: false,
    sinkingEnabled: false,
    paidNow: false,
  },
  {
    name: "Annual insurance",
    category: "insurance",
    amount: "18000",
    cadence: "annual",
    dueDay: "15",
    isVariable: false,
    sinkingEnabled: true,
    paidNow: false,
  },
];

export default function SetupPage() {
  const router = useRouter();
  const { today, completeSetup, enterDemoMode } = useLedger();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [baseCurrency, setBaseCurrency] = useState("THB");
  const [anchorDay, setAnchorDay] = useState("1");
  const [weekStartDay, setWeekStartDay] = useState("1");
  const [midCyclePartial, setMidCyclePartial] = useState(false);
  const [startingCashRaw, setStartingCashRaw] = useState("");
  const [savingsRaw, setSavingsRaw] = useState("5000");

  const [incomes, setIncomes] = useState<DraftIncome[]>([
    {
      id: "inc-1",
      name: "Monthly salary",
      amount: "60000",
      currency: "THB",
      cadence: "monthly",
      payDay: "1",
      anchorDate: today,
      receivedNow: true,
    },
  ]);

  const [bills, setBills] = useState<DraftBill[]>([
    {
      id: "bill-1",
      name: "Rent",
      category: "housing",
      amount: "15000",
      currency: "THB",
      cadence: "monthly",
      dueDay: "1",
      isVariable: false,
      sinkingEnabled: false,
      paidNow: false,
    },
    {
      id: "bill-2",
      name: "Electricity",
      category: "utilities",
      amount: "2500",
      currency: "THB",
      cadence: "monthly",
      dueDay: "22",
      isVariable: true,
      sinkingEnabled: false,
      paidNow: false,
    },
  ]);

  const [saving, setSaving] = useState(false);

  const previewSummary = useMemo(() => {
    const parsedAnchor = Math.min(31, Math.max(1, Number.parseInt(anchorDay, 10) || 1));
    const bounds = monthlyCycleBounds(today, parsedAnchor);
    const cycleStart = midCyclePartial ? today : bounds.start_date;
    const savingsMinor = parseDecimalToMinor(savingsRaw || "0", baseCurrency) ?? 0;
    const startingCashMinor = parseDecimalToMinor(startingCashRaw || "0", baseCurrency) ?? 0;

    const incInputs = incomes
      .map((i) => {
        const m = parseDecimalToMinor(i.amount, baseCurrency) ?? 0;
        return {
          expected_base_minor: m,
          actual_base_minor: i.receivedNow ? m : null,
          status: (i.receivedNow ? "received" : "expected") as "received" | "expected",
        };
      })
      .filter((i) => i.expected_base_minor > 0);

    const billInputs = bills
      .map((b) => {
        const raw = parseDecimalToMinor(b.amount, baseCurrency) ?? 0;
        const monthlySlice =
          b.sinkingEnabled && b.cadence === "annual"
            ? Math.ceil(raw / 12)
            : b.sinkingEnabled && b.cadence === "quarterly"
              ? Math.ceil(raw / 3)
              : raw;
        return {
          expected_base_minor: monthlySlice,
          actual_base_minor: b.paidNow ? monthlySlice : null,
          sinking_reserve_applied_minor: 0,
          is_sinking_allocation: b.sinkingEnabled && b.cadence !== "monthly",
          status: (b.paidNow ? "paid" : "pending") as "paid" | "pending",
        };
      })
      .filter((b) => b.expected_base_minor > 0);

    const txs =
      midCyclePartial && startingCashMinor > 0
        ? [{ type: "income" as const, occurred_on: today, base_amount_minor: startingCashMinor }]
        : [];

    return computeCycleSummary({
      cycle_start: cycleStart,
      cycle_end: bounds.end_date,
      as_of: today,
      week_start_day: Number.parseInt(weekStartDay, 10) || 1,
      base_currency: baseCurrency,
      savings_target_minor: savingsMinor,
      income_instances: incInputs,
      bill_instances: billInputs,
      transactions: txs,
    });
  }, [anchorDay, baseCurrency, bills, incomes, midCyclePartial, savingsRaw, startingCashRaw, today, weekStartDay]);

  const handleActivate = async () => {
    setSaving(true);
    try {
      const parsedAnchor = Math.min(31, Math.max(1, Number.parseInt(anchorDay, 10) || 1));
      const savingsMinor = parseDecimalToMinor(savingsRaw || "0", baseCurrency) ?? 0;
      const startingCashMinor =
        midCyclePartial && startingCashRaw.trim()
          ? parseDecimalToMinor(startingCashRaw, baseCurrency)
          : null;

      await completeSetup({
        base_currency: baseCurrency,
        cycle_anchor_day: parsedAnchor,
        week_start_day: Number.parseInt(weekStartDay, 10) || 1,
        savings_target_minor: savingsMinor,
        mid_cycle_partial: midCyclePartial,
        starting_cash_minor: startingCashMinor,
        income_sources: incomes
          .map((i) => ({
            name: i.name.trim(),
            expected_minor: parseDecimalToMinor(i.amount, i.currency) ?? 0,
            currency: i.currency,
            cadence: i.cadence,
            pay_day: i.cadence === "monthly" ? Number.parseInt(i.payDay, 10) || 1 : null,
            anchor_date: i.cadence === "biweekly" || i.cadence === "weekly" ? i.anchorDate : null,
            mark_received_now: i.receivedNow,
          }))
          .filter((i) => i.name && i.expected_minor > 0),
        recurring_bills: bills
          .map((b) => ({
            name: b.name.trim(),
            category: b.category,
            expected_minor: parseDecimalToMinor(b.amount, b.currency) ?? 0,
            currency: b.currency,
            cadence: b.cadence,
            due_day: Math.min(31, Math.max(1, Number.parseInt(b.dueDay, 10) || 1)),
            due_month: b.cadence === "annual" || b.cadence === "quarterly" ? 11 : null,
            is_variable: b.isVariable,
            is_autopay: false,
            sinking_fund_enabled: b.sinkingEnabled && b.cadence !== "monthly",
            sinking_starting_minor: 0,
            mark_paid_now: b.paidNow,
          }))
          .filter((b) => b.name && b.expected_minor > 0),
      });
      router.push("/");
    } finally {
      setSaving(false);
    }
  };

  return (
    <GlassCard className="mx-auto max-w-[720px] p-5 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-5">
        <div className="flex items-center gap-3">
          <SaloMascot mood={step === 3 ? "thriving" : "steady"} streakCount={step} size="sm" interactive={false} />
          <div>
            <span className="text-xs font-semibold text-ink-muted">Step {step} of 3</span>
            <h1 className="text-xl font-extrabold tracking-[-0.03em] text-ink sm:text-2xl">
              {step === 1
                ? "Currency & income"
                : step === 2
                  ? "Bills & monthly savings"
                  : "Your weekly Safe-to-Spend"}
            </h1>
          </div>
        </div>
        {step === 1 && (
          <HardwareButton
            variant="neutral"
            size="sm"
            onClick={async () => {
              await enterDemoMode();
              router.push("/");
            }}
          >
            Try live demo
          </HardwareButton>
        )}
      </div>

      {step === 1 && (
        <div className="mt-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                Main currency
              </label>
              <select
                value={baseCurrency}
                onChange={(e) => {
                  const next = e.target.value;
                  setBaseCurrency(next);
                  setIncomes((prev) => prev.map((x) => ({ ...x, currency: next })));
                  setBills((prev) => prev.map((x) => ({ ...x, currency: next })));
                }}
                className="bevel-input min-h-11 w-full px-3.5 text-sm font-semibold"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                Month starts on day
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={anchorDay}
                onChange={(e) => setAnchorDay(e.target.value)}
                className="bevel-input min-h-11 w-full px-3.5 text-sm font-semibold tabular-readout"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                Week starts on
              </label>
              <select
                value={weekStartDay}
                onChange={(e) => setWeekStartDay(e.target.value)}
                className="bevel-input min-h-11 w-full px-3.5 text-sm"
              >
                <option value="1">Monday</option>
                <option value="0">Sunday</option>
              </select>
            </div>
          </div>

          <div className="bevel-well space-y-3 p-4">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={midCyclePartial}
                onChange={(e) => setMidCyclePartial(e.target.checked)}
              />
              <span>I&apos;m starting mid-month (prorate from today)</span>
            </label>
            {midCyclePartial && (
              <input
                type="text"
                inputMode="decimal"
                value={startingCashRaw}
                onChange={(e) => setStartingCashRaw(e.target.value)}
                placeholder={`Cash on hand right now (${baseCurrency})`}
                className="bevel-input min-h-10 w-full max-w-xs px-3.5 text-sm font-semibold tabular-readout"
              />
            )}
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-ink">Income sources</span>
              <HardwareButton
                variant="ghost"
                size="sm"
                onClick={() =>
                  setIncomes((prev) => [
                    ...prev,
                    {
                      id: `inc-${Date.now()}`,
                      name: "",
                      amount: "",
                      currency: baseCurrency,
                      cadence: "monthly",
                      payDay: "25",
                      anchorDate: today,
                      receivedNow: false,
                    },
                  ])
                }
              >
                + Add source
              </HardwareButton>
            </div>

            {incomes.map((inc, idx) => (
              <div
                key={inc.id}
                className="bevel-well grid grid-cols-1 gap-2 p-3 sm:grid-cols-12"
              >
                <input
                  type="text"
                  value={inc.name}
                  onChange={(e) =>
                    setIncomes((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                    )
                  }
                  placeholder="Salary, freelance…"
                  className="bevel-input min-h-10 px-3 text-sm sm:col-span-4"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={inc.amount}
                  onChange={(e) =>
                    setIncomes((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)),
                    )
                  }
                  placeholder="Amount"
                  className="bevel-input min-h-10 px-3 text-sm font-semibold tabular-readout sm:col-span-3"
                />
                <select
                  value={inc.cadence}
                  onChange={(e) =>
                    setIncomes((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, cadence: e.target.value as IncomeCadence } : x,
                      ),
                    )
                  }
                  className="bevel-input min-h-10 px-2.5 text-sm sm:col-span-2"
                >
                  <option value="monthly">Monthly</option>
                  <option value="biweekly">Biweekly</option>
                  <option value="weekly">Weekly</option>
                </select>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-ink sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={inc.receivedNow}
                    onChange={(e) =>
                      setIncomes((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, receivedNow: e.target.checked } : x,
                        ),
                      )
                    }
                  />
                  <span>Received</span>
                </label>
                <button
                  type="button"
                  onClick={() => setIncomes((prev) => prev.filter((_, i) => i !== idx))}
                  className="cursor-pointer text-xs font-semibold text-shu sm:col-span-1"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <HardwareButton variant="primary" size="lg" onClick={() => setStep(2)}>
              Next: Bills &amp; savings
            </HardwareButton>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="mt-6 space-y-5">
          <div className="bevel-well p-4">
            <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
              Monthly savings goal ({baseCurrency})
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={savingsRaw}
              onChange={(e) => setSavingsRaw(e.target.value)}
              className="bevel-input min-h-11 w-full max-w-xs px-3.5 text-base font-bold tabular-readout"
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-ink">Recurring bills</span>
              <div className="flex flex-wrap gap-1.5">
                {BILL_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      setBills((prev) => [
                        ...prev,
                        {
                          ...preset,
                          id: `b-${Date.now()}-${Math.random()}`,
                          currency: baseCurrency,
                        },
                      ])
                    }
                    className="bevel-btn bevel-btn-neutral cursor-pointer px-3 py-1 text-xs font-medium text-ink-secondary"
                  >
                    + {preset.name}
                  </button>
                ))}
              </div>
            </div>

            {bills.map((b, idx) => (
              <div
                key={b.id}
                className="bevel-well grid grid-cols-1 gap-2 p-3 sm:grid-cols-12"
              >
                <input
                  type="text"
                  value={b.name}
                  onChange={(e) =>
                    setBills((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                    )
                  }
                  placeholder="Bill name"
                  className="bevel-input min-h-10 px-3 text-sm sm:col-span-4"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  value={b.amount}
                  onChange={(e) =>
                    setBills((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)),
                    )
                  }
                  placeholder="Amount"
                  className="bevel-input min-h-10 px-3 text-sm font-semibold tabular-readout sm:col-span-3"
                />
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={b.dueDay}
                  onChange={(e) =>
                    setBills((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, dueDay: e.target.value } : x)),
                    )
                  }
                  placeholder="Day"
                  className="bevel-input min-h-10 px-2.5 text-sm font-semibold tabular-readout sm:col-span-2"
                />
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-ink sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={b.paidNow}
                    onChange={(e) =>
                      setBills((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, paidNow: e.target.checked } : x)),
                      )
                    }
                  />
                  <span>Paid</span>
                </label>
                <button
                  type="button"
                  onClick={() => setBills((prev) => prev.filter((_, i) => i !== idx))}
                  className="cursor-pointer text-xs font-semibold text-shu sm:col-span-1"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <HardwareButton variant="ghost" size="lg" onClick={() => setStep(1)}>
              Back
            </HardwareButton>
            <HardwareButton variant="primary" size="lg" onClick={() => setStep(3)}>
              Preview my budget
            </HardwareButton>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="mt-6 space-y-6">
          <div className="bevel-well space-y-5 p-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-ink-secondary">
                Safe to spend this week
              </span>
              <HankoStamp variant={previewSummary.is_cycle_deficit ? "overdue" : "paid"}>
                {previewSummary.week_days_remaining} days left
              </HankoStamp>
            </div>
            <div
              className={`text-5xl font-extrabold tracking-[-0.04em] tabular-readout ${
                previewSummary.is_cycle_deficit ? "text-shu" : "text-ink"
              }`}
            >
              {formatMoneyDisplay(previewSummary.week_remaining_minor, baseCurrency, {
                hideZeroDecimals: true,
              })}
            </div>
            <p className="text-sm text-ink-secondary">
              About{" "}
              <span className="font-bold text-mint tabular-readout">
                {formatMoneyDisplay(previewSummary.daily_pace_minor, baseCurrency, {
                  hideZeroDecimals: true,
                })}
              </span>{" "}
              per day after all bills and savings are protected.
            </p>
            <AllocationCapsuleBar
              billsMinor={previewSummary.paid_vault_minor + previewSummary.pending_vault_minor}
              savingsMinor={previewSummary.savings_target_minor}
              freeMinor={previewSummary.cycle_free_pool_minor}
              baseCurrency={baseCurrency}
            />
          </div>

          <div className="flex items-center justify-between">
            <HardwareButton variant="ghost" size="lg" onClick={() => setStep(2)}>
              Adjust bills
            </HardwareButton>
            <HardwareButton
              variant="mint"
              size="lg"
              disabled={saving}
              onClick={() => void handleActivate()}
            >
              {saving ? "Saving…" : "Start using Saldo"}
            </HardwareButton>
          </div>
        </div>
      )}
    </GlassCard>
  );
}
