"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatMinorUnits } from "@/lib/ledger-engine";
import { VaultProgressRing } from "@/components/charts/SaldoCharts";
import { BillReconciliationRow } from "@/components/domain/BillReconciliationRow";
import {
  GlassCard,
  HankoStamp,
  HardwareButton,
} from "@/components/hardware/HardwarePrimitives";
import { PlusIcon } from "@/components/hardware/Icons";
import { useLedger } from "@/components/providers/LedgerProvider";
import {
  formatMoneyDisplay,
  parseDecimalToMinor,
  SUPPORTED_CURRENCIES,
} from "@/lib/storage/fx-defaults";
import { playSwitchSnap } from "@/lib/toy/soundEngine";
import type { BillCadence, RecurringBillRecord } from "@/lib/storage/types";

const BILL_CATEGORIES = [
  "housing",
  "utilities",
  "subscriptions",
  "insurance",
  "health",
  "travel",
  "debt",
  "other",
] as const;

export default function VaultBillsPage() {
  const {
    state,
    activeCycle,
    activeSummary,
    activeBills,
    addRecurringBill,
    updateRecurringBill,
    archiveRecurringBill,
    updateSettings,
  } = useLedger();

  const [tab, setTab] = useState<"month" | "rules">("month");
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingRule, setEditingRule] = useState<RecurringBillRecord | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("utilities");
  const [amountRaw, setAmountRaw] = useState("");
  const [currency, setCurrency] = useState(state?.settings.base_currency ?? "THB");
  const [cadence, setCadence] = useState<BillCadence>("monthly");
  const [dueDay, setDueDay] = useState("1");
  const [dueMonth, setDueMonth] = useState("11");
  const [isVariable, setIsVariable] = useState(false);
  const [isAutopay, setIsAutopay] = useState(false);
  const [sinkingEnabled, setSinkingEnabled] = useState(false);
  const [sinkingStartingRaw, setSinkingStartingRaw] = useState("0");
  const [formError, setFormError] = useState<string | null>(null);

  const [editingSavings, setEditingSavings] = useState(false);
  const [savingsDraft, setSavingsDraft] = useState("");

  const regularBills = useMemo(
    () => activeBills.filter((b) => !b.is_sinking_allocation),
    [activeBills],
  );
  const sinkingAllocations = useMemo(
    () => activeBills.filter((b) => b.is_sinking_allocation),
    [activeBills],
  );
  const activeTemplates = useMemo(
    () => (state?.recurring_bills ?? []).filter((r) => r.is_active && !r.deleted_at),
    [state?.recurring_bills],
  );

  if (!state || !state.settings.onboarded || !activeSummary || !activeCycle) {
    return (
      <GlassCard className="space-y-4 p-6 text-center">
        <h1 className="text-xl font-bold text-ink">Bills &amp; Reserves</h1>
        <p className="text-sm text-ink-secondary">
          Complete setup or explore the live demo to track your protected monthly bills.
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
  const nonSkipped = activeBills.filter((b) => b.status !== "skipped");
  const paidCount = nonSkipped.filter((b) => b.status === "paid").length;
  const billsTotalMinor = activeSummary.paid_vault_minor + activeSummary.pending_vault_minor;

  const openCreateForm = () => {
    setEditingRule(null);
    setName("");
    setCategory("utilities");
    setAmountRaw("");
    setCurrency(base);
    setCadence("monthly");
    setDueDay("1");
    setDueMonth("11");
    setIsVariable(false);
    setIsAutopay(false);
    setSinkingEnabled(false);
    setSinkingStartingRaw("0");
    setFormError(null);
    setShowAddForm(true);
  };

  const openEditForm = (rule: RecurringBillRecord) => {
    setEditingRule(rule);
    setName(rule.name);
    setCategory(rule.category);
    setAmountRaw(formatMinorUnits(rule.expected_minor, rule.currency).replaceAll(",", ""));
    setCurrency(rule.currency);
    setCadence(rule.cadence);
    setDueDay(String(rule.due_day));
    setDueMonth(String(rule.due_month ?? 11));
    setIsVariable(rule.is_variable);
    setIsAutopay(rule.is_autopay);
    setSinkingEnabled(rule.sinking_fund_enabled);
    setSinkingStartingRaw(
      formatMinorUnits(rule.sinking_starting_minor, rule.currency).replaceAll(",", ""),
    );
    setFormError(null);
    setShowAddForm(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const expectedMinor = parseDecimalToMinor(amountRaw, currency);
    const startingMinor = parseDecimalToMinor(sinkingStartingRaw || "0", currency) ?? 0;
    const parsedDay = Number.parseInt(dueDay, 10);
    const parsedMonth = Number.parseInt(dueMonth, 10);

    if (!name.trim()) {
      setFormError("Enter a bill name.");
      return;
    }
    if (!expectedMinor || expectedMinor <= 0) {
      setFormError("Enter an amount greater than 0.");
      return;
    }
    if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 31) {
      setFormError("Due day must be 1–31.");
      return;
    }

    const payload = {
      name: name.trim(),
      category,
      expected_minor: expectedMinor,
      currency,
      cadence,
      due_day: parsedDay,
      due_month: cadence === "annual" || cadence === "quarterly" ? parsedMonth : null,
      is_variable: isVariable,
      is_autopay: isAutopay,
      sinking_fund_enabled: (cadence === "annual" || cadence === "quarterly") && sinkingEnabled,
      sinking_starting_minor:
        (cadence === "annual" || cadence === "quarterly") && sinkingEnabled ? startingMinor : 0,
    };

    if (editingRule) {
      await updateRecurringBill(editingRule.id, { ...payload, applyToCurrentPending: true });
    } else {
      await addRecurringBill(payload);
    }
    setShowAddForm(false);
    setEditingRule(null);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Bills Hero Summary Card */}
      <GlassCard className="p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <VaultProgressRing
              paidMinor={activeSummary.paid_vault_minor}
              totalMinor={billsTotalMinor}
              paidCount={paidCount}
              totalCount={nonSkipped.length}
            />
            <div>
              <span className="text-xs font-semibold text-ink-muted">Protected this month</span>
              <h1 className="mt-0.5 text-2xl font-extrabold tracking-[-0.035em] text-ink tabular-readout sm:text-3xl">
                {formatMoneyDisplay(activeSummary.total_vault_minor, base, {
                  hideZeroDecimals: true,
                })}
              </h1>
              <p className="mt-0.5 text-xs text-ink-secondary tabular-readout">
                {formatMoneyDisplay(activeSummary.pending_vault_minor, base, {
                  hideZeroDecimals: true,
                })}{" "}
                in bills left to pay
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:items-end">
            {/* Monthly Savings Goal */}
            <div className="bevel-well flex items-center justify-between gap-4 px-4 py-2.5 sm:min-w-52">
              <div>
                <div className="text-[11px] font-medium text-ink-muted">Monthly savings goal</div>
                {editingSavings ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const minor = parseDecimalToMinor(savingsDraft || "0", base);
                      if (minor === null || minor < 0) return;
                      await updateSettings({ savings_target_minor: minor });
                      setEditingSavings(false);
                    }}
                    className="mt-1 flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      inputMode="decimal"
                      value={savingsDraft}
                      onChange={(e) => setSavingsDraft(e.target.value)}
                      className="bevel-input min-h-8 w-24 px-2.5 text-xs font-semibold tabular-readout"
                    />
                    <HardwareButton type="submit" variant="mint" size="sm">
                      Save
                    </HardwareButton>
                  </form>
                ) : (
                  <div className="text-base font-bold text-mint tabular-readout">
                    {formatMoneyDisplay(activeSummary.savings_target_minor, base, {
                      hideZeroDecimals: true,
                    })}
                  </div>
                )}
              </div>
              {!editingSavings && (
                <button
                  type="button"
                  onClick={() => {
                    playSwitchSnap();
                    setSavingsDraft(
                      formatMinorUnits(activeSummary.savings_target_minor, base).replaceAll(",", ""),
                    );
                    setEditingSavings(true);
                  }}
                  className="cursor-pointer text-xs font-semibold text-ai hover:underline"
                >
                  Edit
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <div className="bevel-segment inline-flex">
                <button
                  type="button"
                  onClick={() => {
                    playSwitchSnap();
                    setTab("month");
                  }}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    tab === "month"
                      ? "bg-surface text-ink shadow-xs"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  This month
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSwitchSnap();
                    setTab("rules");
                  }}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    tab === "rules"
                      ? "bg-surface text-ink shadow-xs"
                      : "text-ink-muted hover:text-ink"
                  }`}
                >
                  Recurring ({activeTemplates.length})
                </button>
              </div>
              <HardwareButton variant="primary" size="sm" onClick={openCreateForm}>
                <PlusIcon className="h-3.5 w-3.5" />
                <span>New bill</span>
              </HardwareButton>
            </div>
          </div>
        </div>
      </GlassCard>

      {showAddForm && (
        <GlassCard className="p-5">
          <form onSubmit={(e) => void handleSaveRule(e)} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-ink">
                {editingRule ? `Edit ${editingRule.name}` : "Add recurring bill"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setEditingRule(null);
                }}
                className="cursor-pointer text-xs font-semibold text-ink-muted hover:text-ink"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Bill name (e.g. Condo Rent)"
                className="bevel-input min-h-10 px-3.5 text-sm"
                required
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountRaw}
                  onChange={(e) => setAmountRaw(e.target.value)}
                  placeholder="Amount"
                  className="bevel-input min-h-10 w-full px-3.5 text-sm font-semibold tabular-readout"
                  required
                />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="bevel-input min-h-10 px-2.5 text-xs font-bold"
                >
                  {SUPPORTED_CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="bevel-input min-h-10 px-3.5 text-sm capitalize"
              >
                {BILL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <select
                value={cadence}
                onChange={(e) => setCadence(e.target.value as BillCadence)}
                className="bevel-input min-h-10 px-3.5 text-sm"
              >
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly (÷ 3)</option>
                <option value="annual">Annual (÷ 12)</option>
                <option value="weekly">Weekly</option>
              </select>
              <input
                type="number"
                min={1}
                max={31}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                placeholder="Due day (1–31)"
                className="bevel-input min-h-10 px-3.5 text-sm font-semibold tabular-readout"
              />
              {(cadence === "annual" || cadence === "quarterly") && (
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={dueMonth}
                  onChange={(e) => setDueMonth(e.target.value)}
                  placeholder="Due month (1–12)"
                  className="bevel-input min-h-10 px-3.5 text-sm font-semibold tabular-readout"
                />
              )}
            </div>

            <div className="flex flex-wrap gap-4 text-sm text-ink-secondary">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={isVariable}
                  onChange={(e) => setIsVariable(e.target.checked)}
                />
                <span>Variable estimate (adjust actual when paying)</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={isAutopay}
                  onChange={(e) => setIsAutopay(e.target.checked)}
                />
                <span>Autopay</span>
              </label>
              {(cadence === "annual" || cadence === "quarterly") && (
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={sinkingEnabled}
                    onChange={(e) => setSinkingEnabled(e.target.checked)}
                  />
                  <span>Set aside monthly reserve</span>
                </label>
              )}
            </div>

            {(cadence === "annual" || cadence === "quarterly") && sinkingEnabled && (
              <div className="max-w-xs">
                <label className="mb-1 block text-xs font-medium text-ink-muted">
                  Already saved ({currency})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={sinkingStartingRaw}
                  onChange={(e) => setSinkingStartingRaw(e.target.value)}
                  className="bevel-input min-h-10 w-full px-3.5 text-sm font-semibold tabular-readout"
                />
              </div>
            )}

            {formError && <p className="text-xs font-semibold text-shu">{formError}</p>}

            <HardwareButton type="submit" variant="primary" size="md">
              {editingRule ? "Save changes" : "Add bill"}
            </HardwareButton>
          </form>
        </GlassCard>
      )}

      {tab === "month" ? (
        <>
          <GlassCard className="overflow-hidden">
            <div className="border-b border-subtle px-5 py-3.5">
              <h2 className="text-sm font-bold text-ink">Monthly bills</h2>
            </div>
            {regularBills.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-ink-secondary">
                No bills scheduled for this cycle.
              </p>
            ) : (
              regularBills.map((bill) => (
                <BillReconciliationRow key={bill.id} bill={bill} baseCurrency={base} />
              ))
            )}
          </GlassCard>

          {sinkingAllocations.length > 0 && (
            <GlassCard className="overflow-hidden">
              <div className="border-b border-subtle px-5 py-3.5">
                <h2 className="text-sm font-bold text-ink">Annual &amp; quarterly reserves</h2>
                <p className="text-xs text-ink-muted">
                  Small monthly slices set aside so big bills never surprise you
                </p>
              </div>
              {sinkingAllocations.map((bill) => (
                <BillReconciliationRow key={bill.id} bill={bill} baseCurrency={base} />
              ))}
            </GlassCard>
          )}
        </>
      ) : (
        <GlassCard className="overflow-hidden">
          <div className="border-b border-subtle px-5 py-3.5">
            <h2 className="text-sm font-bold text-ink">Recurring bill rules</h2>
          </div>
          {activeTemplates.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-ink-secondary">No recurring rules yet.</p>
          ) : (
            <ul className="divide-y divide-subtle">
              {activeTemplates.map((rule) => (
                <li
                  key={rule.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-ink">{rule.name}</span>
                      <HankoStamp variant="vaulted">{rule.cadence}</HankoStamp>
                      {rule.is_variable && <HankoStamp variant="gold">Estimate</HankoStamp>}
                      {rule.sinking_fund_enabled && <HankoStamp variant="expected">Reserve</HankoStamp>}
                    </div>
                    <p className="mt-0.5 text-xs text-ink-muted tabular-readout">
                      Day {rule.due_day} ·{" "}
                      {formatMoneyDisplay(rule.expected_minor, rule.currency, {
                        hideZeroDecimals: true,
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <HardwareButton variant="ghost" size="sm" onClick={() => openEditForm(rule)}>
                      Edit
                    </HardwareButton>
                    <HardwareButton
                      variant="ghost"
                      size="sm"
                      onClick={() => void archiveRecurringBill(rule.id)}
                    >
                      Remove
                    </HardwareButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      )}
    </div>
  );
}
