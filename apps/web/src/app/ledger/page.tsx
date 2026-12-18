"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { diffDays, formatMinorUnits } from "@/lib/ledger-engine";
import { CategoryBreakdownBars } from "@/components/charts/SaldoCharts";
import {
  GlassCard,
  HankoStamp,
  HardwareButton,
} from "@/components/hardware/HardwarePrimitives";
import { PlusIcon, SearchIcon } from "@/components/hardware/Icons";
import { CategoryGlyph } from "@/components/icons/SaldoGlyphs";
import { useLedger } from "@/components/providers/LedgerProvider";
import { formatMoneyDisplay, parseDecimalToMinor } from "@/lib/storage/fx-defaults";
import { playSwitchSnap } from "@/lib/toy/soundEngine";
import type { TransactionRecord } from "@/lib/storage/types";

interface ProjectedLedgerRow {
  id: string;
  date: string;
  kind: "expense" | "income" | "bill_paid" | "income_scheduled";
  title: string;
  category: string;
  currency: string;
  amount_minor: number;
  base_amount_minor: number;
  isOutflow: boolean;
  editableTx: TransactionRecord | null;
}

const KIND_TABS = [
  { id: "all", label: "All" },
  { id: "expense", label: "Spending" },
  { id: "bill_paid", label: "Bills" },
  { id: "income_all", label: "Income" },
] as const;

function friendlyDateHeading(iso: string, today: string): string {
  const delta = diffDays(iso, today);
  if (delta === 0) return "Today";
  if (delta === 1) return "Yesterday";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const m = Number.parseInt(iso.slice(5, 7), 10) - 1;
  const d = Number.parseInt(iso.slice(8, 10), 10);
  return `${months[m] ?? ""} ${d}`;
}

export default function LedgerPage() {
  const {
    state,
    today,
    activeCycle,
    activeSummary,
    activeBills,
    activeIncomes,
    activeTransactions,
    openQuickAdd,
    updateTransaction,
    deleteTransaction,
  } = useLedger();

  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMerchant, setEditMerchant] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editAmountRaw, setEditAmountRaw] = useState("");
  const [editDate, setEditDate] = useState("");

  const base = activeCycle?.base_currency ?? state?.settings.base_currency ?? "THB";

  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of activeTransactions) {
      if (tx.type !== "expense") continue;
      map.set(tx.category, (map.get(tx.category) ?? 0) + tx.base_amount_minor);
    }
    return Array.from(map.entries())
      .map(([category, totalMinor]) => ({ category, totalMinor }))
      .sort((a, b) => b.totalMinor - a.totalMinor);
  }, [activeTransactions]);

  const allRows = useMemo<ProjectedLedgerRow[]>(() => {
    const rows: ProjectedLedgerRow[] = [];

    for (const tx of activeTransactions) {
      rows.push({
        id: `tx:${tx.id}`,
        date: tx.occurred_on,
        kind: tx.type,
        title: tx.merchant || (tx.category ? `${tx.category[0]!.toUpperCase()}${tx.category.slice(1)}` : "Expense"),
        category: tx.category,
        currency: tx.currency,
        amount_minor: tx.amount_minor,
        base_amount_minor: tx.base_amount_minor,
        isOutflow: tx.type === "expense",
        editableTx: tx,
      });
    }

    for (const bill of activeBills) {
      if (bill.status !== "paid") continue;
      rows.push({
        id: `bill:${bill.id}`,
        date: bill.paid_at ? bill.paid_at.slice(0, 10) : bill.due_date,
        kind: "bill_paid",
        title: bill.name,
        category: bill.category,
        currency: bill.currency,
        amount_minor: bill.actual_minor ?? bill.expected_minor,
        base_amount_minor: bill.actual_base_minor ?? bill.expected_base_minor,
        isOutflow: true,
        editableTx: null,
      });
    }

    for (const inc of activeIncomes) {
      if (inc.status !== "received") continue;
      rows.push({
        id: `inc:${inc.id}`,
        date: inc.received_at ? inc.received_at.slice(0, 10) : inc.expected_date,
        kind: "income_scheduled",
        title: inc.name,
        category: "income",
        currency: inc.currency,
        amount_minor: inc.actual_minor ?? inc.expected_minor,
        base_amount_minor: inc.actual_base_minor ?? inc.expected_base_minor,
        isOutflow: false,
        editableTx: null,
      });
    }

    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [activeTransactions, activeBills, activeIncomes]);

  const groupedRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = allRows.filter((row) => {
      if (kindFilter === "income_all") {
        if (row.kind !== "income" && row.kind !== "income_scheduled") return false;
      } else if (kindFilter !== "all" && row.kind !== kindFilter) {
        return false;
      }
      if (categoryFilter !== "all" && row.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        row.title.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        row.date.includes(q)
      );
    });

    const groups: Array<{ date: string; rows: ProjectedLedgerRow[] }> = [];
    for (const row of filtered) {
      const last = groups[groups.length - 1];
      if (last && last.date === row.date) {
        last.rows.push(row);
      } else {
        groups.push({ date: row.date, rows: [row] });
      }
    }
    return groups;
  }, [allRows, categoryFilter, kindFilter, query]);

  if (!state || !state.settings.onboarded || !activeCycle || !activeSummary) {
    return (
      <GlassCard className="space-y-4 p-6 text-center">
        <h1 className="text-xl font-bold text-ink">Activity</h1>
        <p className="text-sm text-ink-secondary">
          Complete setup or explore the live demo to browse your spending timeline.
        </p>
        <div className="flex justify-center">
          <Link href="/setup">
            <HardwareButton variant="primary">Set up my budget</HardwareButton>
          </Link>
        </div>
      </GlassCard>
    );
  }

  const startEdit = (tx: TransactionRecord) => {
    setEditingId(tx.id);
    setEditMerchant(tx.merchant);
    setEditCategory(tx.category);
    setEditAmountRaw(formatMinorUnits(tx.amount_minor, tx.currency).replaceAll(",", ""));
    setEditDate(tx.occurred_on);
  };

  const saveEdit = async (tx: TransactionRecord) => {
    const nextMinor = parseDecimalToMinor(editAmountRaw, tx.currency);
    if (!nextMinor || nextMinor <= 0) return;
    await updateTransaction(tx.id, {
      merchant: editMerchant.trim(),
      category: editCategory.trim() || tx.category,
      amount_minor: nextMinor,
      occurred_on: editDate,
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Category Visual Breakdown Card */}
      <GlassCard className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-semibold text-ink-muted">Spending this cycle</span>
            <h1 className="mt-0.5 text-2xl font-extrabold tracking-[-0.035em] text-ink tabular-readout sm:text-3xl">
              {formatMoneyDisplay(activeSummary.total_discretionary_minor, base, {
                hideZeroDecimals: true,
              })}
            </h1>
            <p className="mt-0.5 text-xs text-ink-muted">Tap any category below to filter</p>
          </div>
          <HardwareButton variant="primary" size="sm" onClick={() => openQuickAdd()}>
            <PlusIcon className="h-3.5 w-3.5" />
            <span>Add</span>
          </HardwareButton>
        </div>

        {categoryTotals.length > 0 && (
          <div className="mt-4">
            <CategoryBreakdownBars
              items={categoryTotals}
              selectedCategory={categoryFilter}
              baseCurrency={base}
              onSelect={setCategoryFilter}
            />
          </div>
        )}
      </GlassCard>

      {/* Date-Grouped Activity Timeline */}
      <GlassCard className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-subtle p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="relative flex-1 sm:max-w-xs">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search activity…"
              aria-label="Search activity"
              className="bevel-input min-h-10 w-full pr-3.5 pl-9 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {KIND_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  playSwitchSnap();
                  setKindFilter(t.id);
                }}
                className={`min-h-8 cursor-pointer rounded-full px-3 text-xs font-semibold transition-colors ${
                  kindFilter === t.id
                    ? "bg-obsidian text-ink-inverse"
                    : "bg-elevated text-ink-secondary hover:bg-inset hover:text-ink"
                }`}
              >
                {t.label}
              </button>
            ))}
            {categoryFilter !== "all" && (
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className="min-h-8 cursor-pointer rounded-full bg-ai-soft px-3 text-xs font-semibold text-ai capitalize"
              >
                {categoryFilter} ×
              </button>
            )}
          </div>
        </div>

        {groupedRows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-ink-muted">
            Nothing matches that filter.
          </p>
        ) : (
          <div className="divide-y divide-subtle">
            {groupedRows.map((group) => (
              <div key={group.date}>
                <div className="bg-elevated/75 px-5 py-2 text-[11px] font-semibold text-ink-muted">
                  {friendlyDateHeading(group.date, today)}
                </div>
                <ul className="divide-y divide-subtle">
                  {group.rows.map((row) => {
                    const tx = row.editableTx;
                    const isEditing = tx !== null && editingId === tx.id;

                    if (isEditing && tx) {
                      return (
                        <li key={row.id} className="bg-elevated p-4 sm:px-5">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
                            <input
                              type="date"
                              value={editDate}
                              onChange={(e) => setEditDate(e.target.value)}
                              className="bevel-input min-h-9 px-2.5 text-xs tabular-readout"
                            />
                            <input
                              type="text"
                              value={editMerchant}
                              onChange={(e) => setEditMerchant(e.target.value)}
                              placeholder="Place"
                              className="bevel-input min-h-9 px-3 text-sm"
                            />
                            <input
                              type="text"
                              value={editCategory}
                              onChange={(e) => setEditCategory(e.target.value)}
                              placeholder="Category"
                              className="bevel-input min-h-9 px-3 text-sm"
                            />
                            <input
                              type="text"
                              inputMode="decimal"
                              value={editAmountRaw}
                              onChange={(e) => setEditAmountRaw(e.target.value)}
                              className="bevel-input min-h-9 px-3 text-sm font-semibold tabular-readout"
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <HardwareButton variant="mint" size="sm" onClick={() => void saveEdit(tx)}>
                                Save
                              </HardwareButton>
                              <HardwareButton
                                variant="ghost"
                                size="sm"
                                onClick={() => setEditingId(null)}
                              >
                                Cancel
                              </HardwareButton>
                            </div>
                          </div>
                        </li>
                      );
                    }

                    return (
                      <li key={row.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                              !row.isOutflow
                                ? "bg-mint-soft text-mint"
                                : row.kind === "bill_paid"
                                  ? "bg-ai-soft text-ai"
                                  : "bg-elevated text-ink-secondary"
                            }`}
                          >
                            <CategoryGlyph
                              category={!row.isOutflow ? "income" : row.category}
                              className="h-5 w-5"
                            />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-ink">
                                {row.title}
                              </span>
                              {row.kind === "bill_paid" && <HankoStamp variant="expected">Bill</HankoStamp>}
                              {(row.kind === "income" || row.kind === "income_scheduled") && (
                                <HankoStamp variant="paid">Income</HankoStamp>
                              )}
                            </div>
                            <div className="mt-0.5 flex items-center gap-3 text-xs text-ink-muted">
                              <span className="capitalize">{row.category}</span>
                              {tx && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEdit(tx)}
                                    className="cursor-pointer font-medium text-ink-secondary hover:text-ink"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void deleteTransaction(tx.id)}
                                    className="cursor-pointer font-medium text-shu hover:underline"
                                  >
                                    Delete
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right tabular-readout">
                          <div className={`text-sm font-bold ${row.isOutflow ? "text-ink" : "text-mint"}`}>
                            {row.isOutflow ? "\u2212" : "+"}
                            {formatMoneyDisplay(row.base_amount_minor, base, { hideZeroDecimals: true })}
                          </div>
                          {row.currency !== base && (
                            <div className="text-[11px] text-ink-muted">
                              {formatMoneyDisplay(row.amount_minor, row.currency, {
                                hideZeroDecimals: true,
                              })}
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
