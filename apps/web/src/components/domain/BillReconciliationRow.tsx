"use client";

import { useMemo, useState } from "react";
import { convertToBaseMinor, diffDays, formatMinorUnits } from "@/lib/ledger-engine";
import { HankoStamp, HardwareButton } from "@/components/hardware/HardwarePrimitives";
import { CheckIcon } from "@/components/hardware/Icons";
import { CategoryGlyph } from "@/components/icons/SaldoGlyphs";
import { useLedger } from "@/components/providers/LedgerProvider";
import { formatMoneyDisplay, parseDecimalToMinor } from "@/lib/storage/fx-defaults";
import { useToyGame } from "@/lib/toy/gameState";
import { playSwitchSnap } from "@/lib/toy/soundEngine";
import type { BillInstanceRecord } from "@/lib/storage/types";

function relativeDueCopy(days: number): string {
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due in ${days} days`;
}

export function BillReconciliationRow({
  bill,
  baseCurrency,
}: {
  bill: BillInstanceRecord;
  baseCurrency: string;
}) {
  const { today, payBillInstance, reopenBillInstance, skipBillInstance } = useLedger();
  const { announceBillPaid } = useToyGame();
  const [expanded, setExpanded] = useState(false);
  const [draftAmount, setDraftAmount] = useState(() =>
    formatMinorUnits(bill.actual_minor ?? bill.expected_minor, bill.currency).replaceAll(",", ""),
  );
  const [saving, setSaving] = useState(false);

  const daysUntilDue = diffDays(today, bill.due_date);
  const isOverdue = bill.status === "pending" && daysUntilDue < 0;
  const isDueSoon = bill.status === "pending" && daysUntilDue >= 0 && daysUntilDue <= 5;

  const parsedActual = useMemo(
    () => parseDecimalToMinor(draftAmount, bill.currency),
    [draftAmount, bill.currency],
  );

  const previewDelta = useMemo(() => {
    if (parsedActual === null) return null;
    const actualBase = convertToBaseMinor(
      parsedActual,
      bill.currency,
      baseCurrency,
      bill.fx_rate_e9,
    );
    return bill.expected_base_minor - actualBase;
  }, [baseCurrency, bill.currency, bill.expected_base_minor, bill.fx_rate_e9, parsedActual]);

  const effectiveBase =
    bill.status === "paid"
      ? (bill.actual_base_minor ?? bill.expected_base_minor)
      : bill.expected_base_minor;
  const isForeign = bill.currency.toUpperCase() !== baseCurrency.toUpperCase();

  const confirmAmount = async (actualMinor: number, savedDelta: number) => {
    setSaving(true);
    try {
      await payBillInstance(bill.id, actualMinor);
      announceBillPaid(bill.name, savedDelta, baseCurrency);
      setExpanded(false);
    } finally {
      setSaving(false);
    }
  };

  const handlePrimaryPayClick = () => {
    if (!bill.is_variable) {
      void confirmAmount(bill.expected_minor, 0);
      return;
    }
    setDraftAmount(formatMinorUnits(bill.expected_minor, bill.currency).replaceAll(",", ""));
    setExpanded((v) => !v);
  };

  const iconTone =
    bill.status === "paid"
      ? "bg-mint-soft text-mint"
      : isOverdue
        ? "bg-shu-soft text-shu"
        : bill.is_variable
          ? "bg-gold-soft text-gold"
          : "bg-ai-soft text-ai";

  return (
    <div className="border-b border-subtle last:border-b-0">
      <div className="flex items-center justify-between gap-2.5 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${iconTone}`}
          >
            <CategoryGlyph category={bill.category} className="h-5 w-5" />
          </span>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`truncate text-sm font-semibold ${
                  bill.status === "skipped" ? "text-ink-muted line-through" : "text-ink"
                }`}
              >
                {bill.name}
              </span>
              {bill.is_variable && bill.status === "pending" && (
                <HankoStamp variant="gold">Estimate</HankoStamp>
              )}
              {bill.is_sinking_allocation && <HankoStamp variant="expected">Reserve</HankoStamp>}
            </div>
            <p
              className={`mt-0.5 text-xs ${
                isOverdue ? "font-medium text-shu" : isDueSoon ? "font-medium text-gold" : "text-ink-muted"
              }`}
            >
              {bill.status === "paid"
                ? "Paid"
                : bill.status === "skipped"
                  ? "Skipped"
                  : relativeDueCopy(daysUntilDue)}
              {isForeign &&
                ` · ${formatMoneyDisplay(bill.actual_minor ?? bill.expected_minor, bill.currency, { hideZeroDecimals: true })}`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <div className="text-right">
            <div className="whitespace-nowrap text-sm font-bold text-ink tabular-readout">
              {formatMoneyDisplay(effectiveBase, baseCurrency, { hideZeroDecimals: true })}
            </div>
            {bill.status === "paid" &&
              bill.actual_base_minor !== null &&
              bill.actual_base_minor !== bill.expected_base_minor && (
                <div
                  className={`text-[11px] font-semibold tabular-readout ${
                    bill.actual_base_minor < bill.expected_base_minor ? "text-mint" : "text-shu"
                  }`}
                >
                  {bill.actual_base_minor < bill.expected_base_minor
                    ? `Saved ${formatMoneyDisplay(bill.expected_base_minor - bill.actual_base_minor, baseCurrency, { hideZeroDecimals: true })}`
                    : `+${formatMoneyDisplay(bill.actual_base_minor - bill.expected_base_minor, baseCurrency, { hideZeroDecimals: true })} over`}
                </div>
              )}
          </div>

          {bill.status === "pending" ? (
            <HardwareButton
              variant={isOverdue ? "shu" : bill.is_variable ? "ai" : "neutral"}
              size="sm"
              silent={!bill.is_variable}
              disabled={saving}
              aria-expanded={bill.is_variable ? expanded : undefined}
              onClick={handlePrimaryPayClick}
            >
              {expanded ? "Close" : "Pay"}
            </HardwareButton>
          ) : (
            <button
              type="button"
              onClick={() => {
                playSwitchSnap();
                void reopenBillInstance(bill.id);
              }}
              title="Tap to mark unpaid"
              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full bg-mint-soft px-3 text-xs font-semibold text-mint transition-colors hover:bg-mint hover:text-ink-inverse"
            >
              <CheckIcon className="h-3.5 w-3.5" />
              <span>{bill.status === "paid" ? "Paid" : "Undo"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Variable Bill Actual-Amount Adjuster */}
      {expanded && bill.status === "pending" && (
        <div className="px-4 pb-4 sm:px-5">
          <div className="bevel-well flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5">
              <label
                htmlFor={`reconcile-${bill.id}`}
                className="block text-xs font-semibold text-ink-secondary"
              >
                Actual amount paid ({bill.currency})
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  id={`reconcile-${bill.id}`}
                  type="text"
                  inputMode="decimal"
                  value={draftAmount}
                  onChange={(e) => setDraftAmount(e.target.value)}
                  className="bevel-input min-h-10 w-36 px-3.5 text-sm font-semibold tabular-readout"
                />
                {previewDelta !== null && previewDelta !== 0 && (
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold tabular-readout ${
                      previewDelta > 0
                        ? "bg-mint-soft text-mint"
                        : "bg-shu-soft text-shu"
                    }`}
                  >
                    {previewDelta > 0
                      ? `+${formatMoneyDisplay(previewDelta, baseCurrency, { hideZeroDecimals: true })} back + blooms tree`
                      : `${formatMoneyDisplay(Math.abs(previewDelta), baseCurrency, { hideZeroDecimals: true })} above estimate`}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <HardwareButton
                variant="ghost"
                size="sm"
                onClick={async () => {
                  await skipBillInstance(bill.id);
                  setExpanded(false);
                }}
              >
                Skip
              </HardwareButton>
              <HardwareButton
                variant="mint"
                size="md"
                silent
                disabled={saving || parsedActual === null || parsedActual < 0}
                onClick={() => {
                  if (parsedActual !== null && parsedActual >= 0) {
                    void confirmAmount(parsedActual, previewDelta ?? 0);
                  }
                }}
              >
                {saving ? "Saving…" : "Confirm paid"}
              </HardwareButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
