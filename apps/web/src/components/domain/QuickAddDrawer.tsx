"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { convertToBaseMinor, currencyMinorExponent } from "@/lib/ledger-engine";
import { HardwareButton } from "@/components/hardware/HardwarePrimitives";
import { CloseIcon } from "@/components/hardware/Icons";
import { CategoryGlyph } from "@/components/icons/SaldoGlyphs";
import { useLedger } from "@/components/providers/LedgerProvider";
import {
  CURRENCY_SYMBOL,
  formatMoneyDisplay,
  formatRateE9,
  parseDecimalToMinor,
  resolveRateE9,
  SUPPORTED_CURRENCIES,
} from "@/lib/storage/fx-defaults";
import { useToyGame } from "@/lib/toy/gameState";
import { playKeyThock, playSwitchSnap } from "@/lib/toy/soundEngine";

const EXPENSE_CATEGORIES = [
  { id: "coffee", label: "Coffee" },
  { id: "food", label: "Food" },
  { id: "groceries", label: "Groceries" },
  { id: "transit", label: "Transit" },
  { id: "health", label: "Health" },
  { id: "other", label: "Other" },
] as const;

const INCOME_CATEGORIES = [
  { id: "freelance", label: "Freelance" },
  { id: "bonus", label: "Bonus" },
  { id: "refund", label: "Refund" },
  { id: "other", label: "Other" },
] as const;

const KEYPAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"] as const;
const HIGH_UNIT_CURRENCIES = new Set(["THB", "JPY", "KRW", "MXN", "COP", "IDR", "VND"]);

function getQuickAddSteps(currency: string): number[] {
  return HIGH_UNIT_CURRENCIES.has(currency.toUpperCase()) ? [50, 100, 250, 500] : [5, 10, 25, 50];
}

export function QuickAddDrawer() {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const {
    quickAddOpen,
    quickAddPresetCategory,
    quickAddPresetAmount,
    closeQuickAdd,
    state,
    activeCycle,
    today,
    logTransaction,
  } = useLedger();
  const { announceExpense, announceIncome } = useToyGame();

  const baseCurrency = activeCycle?.base_currency ?? state?.settings.base_currency ?? "THB";
  const [txType, setTxType] = useState<"expense" | "income">("expense");
  const [rawAmount, setRawAmount] = useState("");
  const [currency, setCurrency] = useState(baseCurrency);
  const [category, setCategory] = useState("coffee");
  const [merchant, setMerchant] = useState("");
  const [occurredOn, setOccurredOn] = useState(today);
  const [showDetails, setShowDetails] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (quickAddOpen) {
      setCurrency(baseCurrency);
      setOccurredOn(today);
      setRawAmount(quickAddPresetAmount || "");
      setMerchant("");
      setTxType("expense");
      setCategory(quickAddPresetCategory || "coffee");
      setShowDetails(false);
      setFormError(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [quickAddOpen, quickAddPresetCategory, quickAddPresetAmount, baseCurrency, today]);

  // Safari fallback for <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const maxDecimals = currencyMinorExponent(currency);
  const sym = (CURRENCY_SYMBOL[currency.toUpperCase()] ?? "").trim();

  const pressKey = (key: string) => {
    setFormError(null);
    if (/^[1-9]$/.test(key)) {
      playKeyThock(Number(key) - 1);
    } else if (key === "0") {
      playKeyThock(0);
    } else {
      playSwitchSnap();
    }

    if (key === "⌫") {
      setRawAmount((prev) => prev.slice(0, -1));
      return;
    }
    if (key === ".") {
      if (maxDecimals === 0) return;
      setRawAmount((prev) => {
        if (prev.includes(".")) return prev;
        return prev === "" ? "0." : `${prev}.`;
      });
      return;
    }
    setRawAmount((prev) => {
      if (prev.length >= 12) return prev;
      const dotIdx = prev.indexOf(".");
      if (dotIdx !== -1 && prev.length - dotIdx - 1 >= maxDecimals) return prev;
      if (prev === "0") return key;
      return `${prev}${key}`;
    });
  };

  const addQuickChip = (wholeStep: number) => {
    setFormError(null);
    playKeyThock(4);
    setRawAmount((prev) => {
      const currentWhole = prev ? Number.parseInt(prev.split(".")[0] || "0", 10) : 0;
      const frac = prev.includes(".") ? `.${prev.split(".")[1]}` : "";
      const next = (Number.isFinite(currentWhole) ? currentWhole : 0) + wholeStep;
      return `${next}${frac}`;
    });
  };

  useEffect(() => {
    if (!quickAddOpen || showDetails) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")
      ) {
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pressKey(e.key);
      } else if (e.key === ".") {
        e.preventDefault();
        pressKey(".");
      } else if (e.key === "Backspace") {
        e.preventDefault();
        pressKey("⌫");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const parsedMinor = useMemo(
    () => parseDecimalToMinor(rawAmount, currency),
    [rawAmount, currency],
  );

  const fxPreview = useMemo(() => {
    if (!state || !parsedMinor || parsedMinor <= 0) return null;
    if (currency.toUpperCase() === baseCurrency.toUpperCase()) return null;
    const rateE9 = resolveRateE9(currency, baseCurrency, state.fx_rates_e9);
    const converted = convertToBaseMinor(parsedMinor, currency, baseCurrency, rateE9);
    return { converted, rateE9 };
  }, [baseCurrency, currency, parsedMinor, state]);

  const categories = txType === "expense" ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const quickSteps = getQuickAddSteps(currency);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedMinor || parsedMinor <= 0) {
      setFormError("Enter an amount first.");
      return;
    }
    setSubmitting(true);
    try {
      await logTransaction({
        type: txType,
        amount_minor: parsedMinor,
        currency,
        category,
        merchant,
        note: "",
        occurred_on: occurredOn,
      });
      if (txType === "expense") {
        announceExpense(parsedMinor, currency, category);
      } else {
        announceIncome(parsedMinor, currency, merchant.trim() || category);
      }
      closeQuickAdd();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save entry.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={(e) => {
        e.currentTarget.returnValue = "";
        closeQuickAdd();
      }}
      className="bevel-dialog fixed inset-x-0 bottom-0 mx-auto mt-auto mb-0 w-full max-w-[430px] sm:inset-0 sm:m-auto"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="bevel-card flex max-h-[92dvh] flex-col overflow-y-auto rounded-t-[28px] rounded-b-none sm:rounded-[28px]"
      >
        <div className="flex justify-center pt-2.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-inset" aria-hidden="true" />
        </div>

        <div className="flex items-center justify-between px-5 pt-3 pb-2">
          <h1 id={titleId} className="sr-only">
            Add transaction
          </h1>
          <div className="bevel-segment inline-flex">
            <button
              type="button"
              onClick={() => {
                playSwitchSnap();
                setTxType("expense");
                setCategory("coffee");
              }}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                txType === "expense"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => {
                playSwitchSnap();
                setTxType("income");
                setCategory("freelance");
              }}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                txType === "income"
                  ? "bg-surface text-mint shadow-xs"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              Income
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              playSwitchSnap();
              closeQuickAdd();
            }}
            aria-label="Close"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-elevated text-ink-secondary transition-colors hover:bg-inset hover:text-ink"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Amount Readout */}
        <div className="px-5 pt-3 pb-2 text-center">
          <div className="inline-flex items-baseline justify-center gap-2">
            <label htmlFor="quick-currency" className="sr-only">
              Currency
            </label>
            <select
              id="quick-currency"
              value={currency}
              onChange={(e) => {
                playSwitchSnap();
                setCurrency(e.target.value);
                if (currencyMinorExponent(e.target.value) === 0 && rawAmount.includes(".")) {
                  setRawAmount(rawAmount.split(".")[0] ?? "");
                }
              }}
              className="cursor-pointer rounded-full bg-elevated px-2.5 py-1 text-xs font-bold text-ink-secondary transition-colors hover:bg-inset"
            >
              {SUPPORTED_CURRENCIES.map((c) => (
                <option key={c} value={c} className="bg-surface text-ink">
                  {c}
                </option>
              ))}
            </select>

            <span
              className={`text-4xl font-extrabold tracking-[-0.04em] tabular-readout sm:text-5xl ${
                txType === "income" ? "text-mint" : "text-ink"
              }`}
            >
              {txType === "income" ? "+" : ""}
              {sym}
              {rawAmount || (maxDecimals === 0 ? "0" : "0.00")}
            </span>
          </div>

          <div className="mt-1.5 min-h-4 text-xs text-ink-muted tabular-readout">
            {fxPreview
              ? `≈ ${formatMoneyDisplay(fxPreview.converted, baseCurrency)} at ${formatRateE9(fxPreview.rateE9, 2)}`
              : "Tap a preset or type an amount"}
          </div>

          <div className="mt-3 flex items-center justify-center gap-1.5">
            {quickSteps.map((step) => (
              <button
                key={step}
                type="button"
                onClick={() => addQuickChip(step)}
                className="cursor-pointer rounded-full bg-elevated px-3 py-1.5 text-xs font-semibold text-ink-secondary tabular-readout transition-colors hover:bg-inset hover:text-ink active:scale-95"
              >
                +{sym}
                {step}
              </button>
            ))}
            {rawAmount && (
              <button
                type="button"
                onClick={() => {
                  playSwitchSnap();
                  setRawAmount("");
                }}
                className="cursor-pointer rounded-full px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-shu"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Duotone Vector Category Pills (Zero Emojis) */}
        <div
          className="flex flex-wrap justify-center gap-1.5 px-5 py-2.5"
          role="radiogroup"
          aria-label="Category"
        >
          {categories.map((cat) => {
            const selected = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  playSwitchSnap();
                  setCategory(cat.id);
                }}
                className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-all ${
                  selected
                    ? "bg-obsidian text-ink-inverse shadow-xs"
                    : "bg-elevated text-ink-secondary hover:bg-inset hover:text-ink"
                }`}
              >
                <CategoryGlyph category={cat.id} className="h-3.5 w-3.5" />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Optional Note & Date */}
        <div className="px-5 pb-2.5">
          {!showDetails ? (
            <button
              type="button"
              onClick={() => {
                playSwitchSnap();
                setShowDetails(true);
              }}
              className="mx-auto block cursor-pointer text-xs font-medium text-ai hover:underline"
            >
              {merchant || occurredOn !== today
                ? `${merchant || "Add place"} · ${occurredOn}`
                : "+ Add place or change date"}
            </button>
          ) : (
            <div className="grid grid-cols-5 gap-2">
              <input
                type="text"
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder="Where? (optional)"
                aria-label="Place or note"
                className="bevel-input col-span-3 min-h-10 px-3 text-sm"
              />
              <input
                type="date"
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
                aria-label="Date"
                className="bevel-input col-span-2 min-h-10 px-2.5 text-xs tabular-readout"
              />
              <button
                type="button"
                onClick={() => setShowDetails(false)}
                className="col-span-5 cursor-pointer text-center text-xs font-medium text-ai"
              >
                Done · show keypad
              </button>
            </div>
          )}
        </div>

        {!showDetails && (
          <div className="grid grid-cols-3 gap-2 bg-canvas/65 px-5 py-3">
            {KEYPAD_KEYS.map((key) => {
              const disabled = key === "." && maxDecimals === 0;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={disabled}
                  onClick={() => pressKey(key)}
                  className="bevel-keypad-key flex min-h-12 cursor-pointer items-center justify-center text-xl font-semibold text-ink disabled:opacity-30"
                >
                  {key}
                </button>
              );
            })}
          </div>
        )}

        {formError && (
          <p role="alert" className="bg-shu-soft px-5 py-2 text-center text-xs font-semibold text-shu">
            {formError}
          </p>
        )}

        <div className="bg-surface px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <HardwareButton
            type="submit"
            silent
            variant="mint"
            size="lg"
            disabled={submitting || !parsedMinor || parsedMinor <= 0}
            className="w-full"
          >
            {submitting
              ? "Saving…"
              : txType === "expense"
                ? "Save expense"
                : "Add income"}
          </HardwareButton>
        </div>
      </form>
    </dialog>
  );
}
