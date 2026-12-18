"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  computeCycleSummary,
  convertToBaseMinor,
  toEpochDay,
  type CivilDate,
  type CurrencyCode,
  type CycleSummary,
  type MinorUnits,
} from "@/lib/ledger-engine";
import { buildSampleLedger } from "@/lib/demo/sample-ledger";
import {
  buildExportEnvelope,
  buildLedgerCSV,
  commitLedgerBatch,
  getSavedLedgerMode,
  loadFullLedger,
  replaceFullLedger,
  setSavedLedgerMode,
  wipeLedgerDB,
  type BatchWriteOperation,
} from "@/lib/storage/db";
import { buildDefaultFxTable, resolveRateE9 } from "@/lib/storage/fx-defaults";
import { materializeCycleForDate, todayCivilDateInTimezone } from "@/lib/storage/materializer";
import type {
  BillCadence,
  BillingCycleRecord,
  BillInstanceRecord,
  IncomeCadence,
  IncomeInstanceRecord,
  IncomeSourceRecord,
  LedgerDataState,
  LedgerExportEnvelope,
  LedgerMode,
  LedgerSettingsRecord,
  RecurringBillRecord,
  TransactionRecord,
} from "@/lib/storage/types";
import { uuidv7 } from "@/lib/storage/uuidv7";

export interface SetupPayload {
  base_currency: CurrencyCode;
  cycle_anchor_day: number;
  week_start_day: number;
  savings_target_minor: MinorUnits;
  mid_cycle_partial: boolean;
  starting_cash_minor: MinorUnits | null;
  income_sources: Array<{
    name: string;
    expected_minor: MinorUnits;
    currency: CurrencyCode;
    cadence: IncomeCadence;
    pay_day: number | null;
    anchor_date: CivilDate | null;
    mark_received_now?: boolean;
  }>;
  recurring_bills: Array<{
    name: string;
    category: string;
    expected_minor: MinorUnits;
    currency: CurrencyCode;
    cadence: BillCadence;
    due_day: number;
    due_month: number | null;
    is_variable: boolean;
    is_autopay: boolean;
    sinking_fund_enabled: boolean;
    sinking_starting_minor: MinorUnits;
    mark_paid_now?: boolean;
  }>;
}

export interface LogTransactionInput {
  type: "expense" | "income";
  amount_minor: MinorUnits;
  currency: CurrencyCode;
  category: string;
  merchant: string;
  note: string;
  occurred_on?: CivilDate;
}

export interface AddRecurringBillInput {
  name: string;
  category: string;
  expected_minor: MinorUnits;
  currency: CurrencyCode;
  cadence: BillCadence;
  due_day: number;
  due_month: number | null;
  is_variable: boolean;
  is_autopay: boolean;
  sinking_fund_enabled: boolean;
  sinking_starting_minor: MinorUnits;
}

export interface AddIncomeSourceInput {
  name: string;
  expected_minor: MinorUnits;
  currency: CurrencyCode;
  cadence: IncomeCadence;
  pay_day: number | null;
  anchor_date: CivilDate | null;
}

export interface LedgerContextValue {
  ready: boolean;
  error: string | null;
  mode: LedgerMode;
  isOnline: boolean;
  state: LedgerDataState | null;
  today: CivilDate;
  activeCycle: BillingCycleRecord | null;
  activeSummary: CycleSummary | null;
  activeBills: BillInstanceRecord[];
  activeIncomes: IncomeInstanceRecord[];
  activeTransactions: TransactionRecord[];
  quickAddOpen: boolean;
  quickAddPresetCategory: string | null;
  quickAddPresetAmount: string | null;
  openQuickAdd: (presetCategory?: string, presetAmount?: string) => void;
  closeQuickAdd: () => void;
  enterDemoMode: () => Promise<void>;
  exitDemoMode: () => Promise<void>;
  completeSetup: (payload: SetupPayload) => Promise<void>;
  logTransaction: (input: LogTransactionInput) => Promise<void>;
  updateTransaction: (
    id: string,
    patch: Partial<Pick<TransactionRecord, "amount_minor" | "currency" | "category" | "merchant" | "note" | "occurred_on">>,
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  payBillInstance: (id: string, actualMinor: MinorUnits) => Promise<void>;
  reopenBillInstance: (id: string) => Promise<void>;
  skipBillInstance: (id: string) => Promise<void>;
  receiveIncomeInstance: (id: string, actualMinor: MinorUnits) => Promise<void>;
  reopenIncomeInstance: (id: string) => Promise<void>;
  skipIncomeInstance: (id: string) => Promise<void>;
  addRecurringBill: (input: AddRecurringBillInput) => Promise<void>;
  updateRecurringBill: (
    id: string,
    patch: Partial<AddRecurringBillInput> & { applyToCurrentPending?: boolean },
  ) => Promise<void>;
  archiveRecurringBill: (id: string) => Promise<void>;
  addIncomeSource: (input: AddIncomeSourceInput) => Promise<void>;
  archiveIncomeSource: (id: string) => Promise<void>;
  updateSettings: (
    patch: Partial<
      Pick<
        LedgerSettingsRecord,
        | "base_currency"
        | "cycle_anchor_day"
        | "week_start_day"
        | "savings_target_minor"
        | "timezone"
        | "reminders_enabled"
        | "reminder_days_before"
      >
    >,
  ) => Promise<void>;
  updateFxRate: (currency: CurrencyCode, rateE9: number) => Promise<void>;
  exportJSON: () => string;
  exportCSV: () => string;
  importJSON: (raw: string) => Promise<void>;
  wipePersonalData: () => Promise<void>;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

export function LedgerProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<LedgerMode>("personal");
  const [state, setState] = useState<LedgerDataState | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddPresetCategory, setQuickAddPresetCategory] = useState<string | null>(null);
  const [quickAddPresetAmount, setQuickAddPresetAmount] = useState<string | null>(null);

  const hydrate = useCallback(async (targetMode: LedgerMode) => {
    try {
      setError(null);
      let loaded = await loadFullLedger(targetMode);

      if (targetMode === "demo" && !loaded.settings.onboarded) {
        const todayIso = todayCivilDateInTimezone("Asia/Bangkok");
        const sample = buildSampleLedger(todayIso);
        await replaceFullLedger("demo", sample);
        loaded = await loadFullLedger("demo");
      } else if (loaded.settings.onboarded) {
        const todayIso = todayCivilDateInTimezone(loaded.settings.timezone);
        const todayEpoch = toEpochDay(todayIso);
        const hasCoveringCycle = loaded.cycles.some(
          (c) =>
            !c.deleted_at &&
            todayEpoch >= toEpochDay(c.start_date) &&
            todayEpoch <= toEpochDay(c.end_date),
        );
        if (!hasCoveringCycle) {
          const bundle = materializeCycleForDate({
            userScope: loaded.user_scope,
            settings: loaded.settings,
            fxRatesE9: loaded.fx_rates_e9,
            incomeSources: loaded.income_sources,
            recurringBills: loaded.recurring_bills,
            existingBillInstances: loaded.bill_instances,
            referenceDate: todayIso,
          });
          const ops: BatchWriteOperation[] = [
            {
              store: "billing_cycles",
              entityType: "cycle",
              record: bundle.cycle,
              op: "upsert",
              baseVersion: 0,
            },
            ...bundle.incomeInstances.map<BatchWriteOperation>((inc) => ({
              store: "income_instances",
              entityType: "income_instance",
              record: inc,
              op: "upsert",
              baseVersion: 0,
            })),
            ...bundle.billInstances.map<BatchWriteOperation>((bill) => ({
              store: "bill_instances",
              entityType: "bill_instance",
              record: bill,
              op: "upsert",
              baseVersion: 0,
            })),
          ];
          await commitLedgerBatch(targetMode, { operations: ops });
          loaded = await loadFullLedger(targetMode);
        }
      }

      setMode(targetMode);
      setState(loaded);
      setReady(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to initialize local IndexedDB ledger");
      setReady(true);
    }
  }, []);

  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const saved = getSavedLedgerMode();
    void hydrate(saved);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [hydrate]);

  // Global desktop shortcut: press 'N' to open tactile Quick-Add Keypad
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "n" && e.key !== "N") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (state?.settings.onboarded) {
        e.preventDefault();
        setQuickAddOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state?.settings.onboarded]);

  const today: CivilDate = useMemo(() => {
    const tz = state?.settings.timezone ?? "Asia/Bangkok";
    return todayCivilDateInTimezone(tz);
  }, [state?.settings.timezone]);

  const activeCycle = useMemo<BillingCycleRecord | null>(() => {
    if (!state) return null;
    const valid = state.cycles.filter((c) => !c.deleted_at);
    if (valid.length === 0) return null;
    const todayEpoch = toEpochDay(today);
    const covering = valid.find(
      (c) => todayEpoch >= toEpochDay(c.start_date) && todayEpoch <= toEpochDay(c.end_date),
    );
    return covering ?? valid[0] ?? null;
  }, [state, today]);

  const activeBills = useMemo(() => {
    if (!state || !activeCycle) return [];
    return state.bill_instances
      .filter((b) => !b.deleted_at && b.cycle_id === activeCycle.id)
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
  }, [state, activeCycle]);

  const activeIncomes = useMemo(() => {
    if (!state || !activeCycle) return [];
    return state.income_instances
      .filter((i) => !i.deleted_at && i.cycle_id === activeCycle.id)
      .sort((a, b) => a.expected_date.localeCompare(b.expected_date));
  }, [state, activeCycle]);

  const activeTransactions = useMemo(() => {
    if (!state || !activeCycle) return [];
    return state.transactions
      .filter((t) => !t.deleted_at && t.cycle_id === activeCycle.id)
      .sort((a, b) => {
        const d = b.occurred_on.localeCompare(a.occurred_on);
        return d !== 0 ? d : b.created_at.localeCompare(a.created_at);
      });
  }, [state, activeCycle]);

  const activeSummary = useMemo<CycleSummary | null>(() => {
    if (!state || !activeCycle) return null;
    const startE = toEpochDay(activeCycle.start_date);
    const endE = toEpochDay(activeCycle.end_date);
    const todayE = toEpochDay(today);
    const clampedAsOf =
      todayE < startE
        ? activeCycle.start_date
        : todayE > endE
          ? activeCycle.end_date
          : today;

    return computeCycleSummary({
      cycle_start: activeCycle.start_date,
      cycle_end: activeCycle.end_date,
      as_of: clampedAsOf,
      week_start_day: state.settings.week_start_day,
      base_currency: activeCycle.base_currency,
      savings_target_minor: activeCycle.savings_target_minor,
      income_instances: activeIncomes,
      bill_instances: activeBills,
      transactions: activeTransactions,
    });
  }, [state, activeCycle, today, activeIncomes, activeBills, activeTransactions]);

  const enterDemoMode = useCallback(async () => {
    const todayIso = todayCivilDateInTimezone("Asia/Bangkok");
    const sample = buildSampleLedger(todayIso);
    await replaceFullLedger("demo", sample);
    setSavedLedgerMode("demo");
    await hydrate("demo");
  }, [hydrate]);

  const exitDemoMode = useCallback(async () => {
    setSavedLedgerMode("personal");
    await hydrate("personal");
  }, [hydrate]);

  const completeSetup = useCallback(
    async (payload: SetupPayload) => {
      if (!state) return;
      const nowIso = new Date().toISOString();
      const tz = state.settings.timezone;
      const todayIso = todayCivilDateInTimezone(tz);
      const nextSettings: LedgerSettingsRecord = {
        ...state.settings,
        base_currency: payload.base_currency.toUpperCase(),
        cycle_anchor_day: payload.cycle_anchor_day,
        week_start_day: payload.week_start_day,
        savings_target_minor: payload.savings_target_minor,
        onboarded: true,
        version: state.settings.version + 1,
        updated_at: nowIso,
      };
      const fxRates = buildDefaultFxTable(nextSettings.base_currency);

      const createdIncomes: IncomeSourceRecord[] = payload.income_sources.map((src) => ({
        id: uuidv7(),
        name: src.name.trim(),
        expected_minor: src.expected_minor,
        currency: src.currency.toUpperCase(),
        cadence: src.cadence,
        pay_day: src.pay_day,
        anchor_date: src.anchor_date,
        is_active: true,
        version: 1,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      }));

      const createdBills: RecurringBillRecord[] = payload.recurring_bills.map((b) => ({
        id: uuidv7(),
        name: b.name.trim(),
        category: b.category,
        expected_minor: b.expected_minor,
        currency: b.currency.toUpperCase(),
        cadence: b.cadence,
        due_day: b.due_day,
        due_month: b.due_month,
        is_variable: b.is_variable,
        is_autopay: b.is_autopay,
        sinking_fund_enabled: b.sinking_fund_enabled,
        sinking_starting_minor: b.sinking_starting_minor,
        is_active: true,
        version: 1,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      }));

      const bundle = materializeCycleForDate({
        userScope: state.user_scope,
        settings: nextSettings,
        fxRatesE9: fxRates,
        incomeSources: createdIncomes,
        recurringBills: createdBills,
        referenceDate: todayIso,
        partialStartDate: payload.mid_cycle_partial ? todayIso : undefined,
        nowIso,
      });

      // Respect initial received/paid flags from wizard
      createdIncomes.forEach((src, i) => {
        if (payload.income_sources[i]?.mark_received_now) {
          for (const inst of bundle.incomeInstances) {
            if (inst.income_source_id === src.id) {
              inst.status = "received";
              inst.actual_minor = inst.expected_minor;
              inst.actual_base_minor = inst.expected_base_minor;
              inst.received_at = nowIso;
            }
          }
        }
      });

      createdBills.forEach((rule, i) => {
        if (payload.recurring_bills[i]?.mark_paid_now) {
          for (const inst of bundle.billInstances) {
            if (inst.recurring_bill_id === rule.id && !inst.is_sinking_allocation) {
              inst.status = "paid";
              inst.actual_minor = inst.expected_minor;
              inst.actual_base_minor = inst.expected_base_minor;
              inst.paid_at = nowIso;
            }
          }
        }
      });

      const ops: BatchWriteOperation[] = [
        { store: "billing_cycles", entityType: "cycle", record: bundle.cycle, op: "upsert", baseVersion: 0 },
        ...createdIncomes.map<BatchWriteOperation>((r) => ({
          store: "income_sources",
          entityType: "income_source",
          record: r,
          op: "upsert",
          baseVersion: 0,
        })),
        ...createdBills.map<BatchWriteOperation>((r) => ({
          store: "recurring_bills",
          entityType: "recurring_bill",
          record: r,
          op: "upsert",
          baseVersion: 0,
        })),
        ...bundle.incomeInstances.map<BatchWriteOperation>((r) => ({
          store: "income_instances",
          entityType: "income_instance",
          record: r,
          op: "upsert",
          baseVersion: 0,
        })),
        ...bundle.billInstances.map<BatchWriteOperation>((r) => ({
          store: "bill_instances",
          entityType: "bill_instance",
          record: r,
          op: "upsert",
          baseVersion: 0,
        })),
      ];

      if (payload.starting_cash_minor && payload.starting_cash_minor > 0) {
        const cashTx: TransactionRecord = {
          id: uuidv7(),
          cycle_id: bundle.cycle.id,
          type: "income",
          occurred_on: todayIso,
          amount_minor: payload.starting_cash_minor,
          currency: nextSettings.base_currency,
          base_amount_minor: payload.starting_cash_minor,
          fx_rate_e9: 1_000_000_000,
          category: "starting_balance",
          merchant: "Starting Balance",
          note: "Mid-cycle onboarding balance",
          source: "manual",
          version: 1,
          created_at: nowIso,
          updated_at: nowIso,
          deleted_at: null,
        };
        ops.push({
          store: "transactions",
          entityType: "transaction",
          record: cashTx,
          op: "upsert",
          baseVersion: 0,
        });
      }

      await commitLedgerBatch(mode, {
        settings: { value: nextSettings, baseVersion: state.settings.version },
        fxRatesE9: fxRates,
        operations: ops,
      });

      const refreshed = await loadFullLedger(mode);
      setState(refreshed);
    },
    [mode, state],
  );

  const logTransaction = useCallback(
    async (input: LogTransactionInput) => {
      if (!state || !activeCycle) return;
      const nowIso = new Date().toISOString();
      const currency = input.currency.toUpperCase();
      const rateE9 = resolveRateE9(currency, activeCycle.base_currency, state.fx_rates_e9);
      const baseMinor = convertToBaseMinor(
        input.amount_minor,
        currency,
        activeCycle.base_currency,
        rateE9,
      );
      const occurred = input.occurred_on ?? today;

      const record: TransactionRecord = {
        id: uuidv7(),
        cycle_id: activeCycle.id,
        type: input.type,
        occurred_on: occurred,
        amount_minor: input.amount_minor,
        currency,
        base_amount_minor: baseMinor,
        fx_rate_e9: rateE9,
        category: input.category,
        merchant: input.merchant.trim(),
        note: input.note.trim(),
        source: "manual",
        version: 1,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      };

      await commitLedgerBatch(mode, {
        operations: [
          { store: "transactions", entityType: "transaction", record, op: "upsert", baseVersion: 0 },
        ],
      });
      setState(await loadFullLedger(mode));
    },
    [activeCycle, mode, state, today],
  );

  const updateTransaction = useCallback(
    async (
      id: string,
      patch: Partial<Pick<TransactionRecord, "amount_minor" | "currency" | "category" | "merchant" | "note" | "occurred_on">>,
    ) => {
      if (!state || !activeCycle) return;
      const existing = state.transactions.find((t) => t.id === id);
      if (!existing) return;
      const currency = (patch.currency ?? existing.currency).toUpperCase();
      const amount = patch.amount_minor ?? existing.amount_minor;
      const rateE9 =
        currency === existing.currency
          ? existing.fx_rate_e9
          : resolveRateE9(currency, activeCycle.base_currency, state.fx_rates_e9);
      const baseMinor = convertToBaseMinor(amount, currency, activeCycle.base_currency, rateE9);

      const updated: TransactionRecord = {
        ...existing,
        ...patch,
        currency,
        amount_minor: amount,
        base_amount_minor: baseMinor,
        fx_rate_e9: rateE9,
        version: existing.version + 1,
        updated_at: new Date().toISOString(),
      };
      await commitLedgerBatch(mode, {
        operations: [
          {
            store: "transactions",
            entityType: "transaction",
            record: updated,
            op: "upsert",
            baseVersion: existing.version,
          },
        ],
      });
      setState(await loadFullLedger(mode));
    },
    [activeCycle, mode, state],
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      if (!state) return;
      const existing = state.transactions.find((t) => t.id === id);
      if (!existing) return;
      const nowIso = new Date().toISOString();
      const deleted: TransactionRecord = {
        ...existing,
        version: existing.version + 1,
        updated_at: nowIso,
        deleted_at: nowIso,
      };
      await commitLedgerBatch(mode, {
        operations: [
          {
            store: "transactions",
            entityType: "transaction",
            record: deleted,
            op: "delete",
            baseVersion: existing.version,
          },
        ],
      });
      setState(await loadFullLedger(mode));
    },
    [mode, state],
  );

  const payBillInstance = useCallback(
    async (id: string, actualMinor: MinorUnits) => {
      if (!state || !activeCycle) return;
      const existing = state.bill_instances.find((b) => b.id === id);
      if (!existing) return;
      const nowIso = new Date().toISOString();
      const actualBase = convertToBaseMinor(
        actualMinor,
        existing.currency,
        activeCycle.base_currency,
        existing.fx_rate_e9,
      );
      const updated: BillInstanceRecord = {
        ...existing,
        actual_minor: actualMinor,
        actual_base_minor: actualBase,
        status: "paid",
        paid_at: nowIso,
        version: existing.version + 1,
        updated_at: nowIso,
      };
      await commitLedgerBatch(mode, {
        operations: [
          {
            store: "bill_instances",
            entityType: "bill_instance",
            record: updated,
            op: "upsert",
            baseVersion: existing.version,
          },
        ],
      });
      setState(await loadFullLedger(mode));
    },
    [activeCycle, mode, state],
  );

  const reopenBillInstance = useCallback(
    async (id: string) => {
      if (!state) return;
      const existing = state.bill_instances.find((b) => b.id === id);
      if (!existing) return;
      const updated: BillInstanceRecord = {
        ...existing,
        status: "pending",
        actual_minor: null,
        actual_base_minor: null,
        paid_at: null,
        version: existing.version + 1,
        updated_at: new Date().toISOString(),
      };
      await commitLedgerBatch(mode, {
        operations: [
          {
            store: "bill_instances",
            entityType: "bill_instance",
            record: updated,
            op: "upsert",
            baseVersion: existing.version,
          },
        ],
      });
      setState(await loadFullLedger(mode));
    },
    [mode, state],
  );

  const skipBillInstance = useCallback(
    async (id: string) => {
      if (!state) return;
      const existing = state.bill_instances.find((b) => b.id === id);
      if (!existing) return;
      const updated: BillInstanceRecord = {
        ...existing,
        status: "skipped",
        paid_at: null,
        version: existing.version + 1,
        updated_at: new Date().toISOString(),
      };
      await commitLedgerBatch(mode, {
        operations: [
          {
            store: "bill_instances",
            entityType: "bill_instance",
            record: updated,
            op: "upsert",
            baseVersion: existing.version,
          },
        ],
      });
      setState(await loadFullLedger(mode));
    },
    [mode, state],
  );

  const receiveIncomeInstance = useCallback(
    async (id: string, actualMinor: MinorUnits) => {
      if (!state || !activeCycle) return;
      const existing = state.income_instances.find((i) => i.id === id);
      if (!existing) return;
      const nowIso = new Date().toISOString();
      const actualBase = convertToBaseMinor(
        actualMinor,
        existing.currency,
        activeCycle.base_currency,
        existing.fx_rate_e9,
      );
      const updated: IncomeInstanceRecord = {
        ...existing,
        actual_minor: actualMinor,
        actual_base_minor: actualBase,
        status: "received",
        received_at: nowIso,
        version: existing.version + 1,
        updated_at: nowIso,
      };
      await commitLedgerBatch(mode, {
        operations: [
          {
            store: "income_instances",
            entityType: "income_instance",
            record: updated,
            op: "upsert",
            baseVersion: existing.version,
          },
        ],
      });
      setState(await loadFullLedger(mode));
    },
    [activeCycle, mode, state],
  );

  const reopenIncomeInstance = useCallback(
    async (id: string) => {
      if (!state) return;
      const existing = state.income_instances.find((i) => i.id === id);
      if (!existing) return;
      const updated: IncomeInstanceRecord = {
        ...existing,
        status: "expected",
        actual_minor: null,
        actual_base_minor: null,
        received_at: null,
        version: existing.version + 1,
        updated_at: new Date().toISOString(),
      };
      await commitLedgerBatch(mode, {
        operations: [
          {
            store: "income_instances",
            entityType: "income_instance",
            record: updated,
            op: "upsert",
            baseVersion: existing.version,
          },
        ],
      });
      setState(await loadFullLedger(mode));
    },
    [mode, state],
  );

  const skipIncomeInstance = useCallback(
    async (id: string) => {
      if (!state) return;
      const existing = state.income_instances.find((i) => i.id === id);
      if (!existing) return;
      const updated: IncomeInstanceRecord = {
        ...existing,
        status: "skipped",
        received_at: null,
        version: existing.version + 1,
        updated_at: new Date().toISOString(),
      };
      await commitLedgerBatch(mode, {
        operations: [
          {
            store: "income_instances",
            entityType: "income_instance",
            record: updated,
            op: "upsert",
            baseVersion: existing.version,
          },
        ],
      });
      setState(await loadFullLedger(mode));
    },
    [mode, state],
  );

  const addRecurringBill = useCallback(
    async (input: AddRecurringBillInput) => {
      if (!state || !activeCycle) return;
      const nowIso = new Date().toISOString();
      const rule: RecurringBillRecord = {
        id: uuidv7(),
        name: input.name.trim(),
        category: input.category,
        expected_minor: input.expected_minor,
        currency: input.currency.toUpperCase(),
        cadence: input.cadence,
        due_day: input.due_day,
        due_month: input.due_month,
        is_variable: input.is_variable,
        is_autopay: input.is_autopay,
        sinking_fund_enabled: input.sinking_fund_enabled,
        sinking_starting_minor: input.sinking_starting_minor,
        is_active: true,
        version: 1,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      };

      const materialized = materializeCycleForDate({
        userScope: state.user_scope,
        settings: { ...state.settings, base_currency: activeCycle.base_currency },
        fxRatesE9: state.fx_rates_e9,
        incomeSources: [],
        recurringBills: [rule],
        existingBillInstances: state.bill_instances,
        referenceDate: activeCycle.start_date,
        partialStartDate: activeCycle.start_date,
        nowIso,
      });

      const ops: BatchWriteOperation[] = [
        { store: "recurring_bills", entityType: "recurring_bill", record: rule, op: "upsert", baseVersion: 0 },
        ...materialized.billInstances.map<BatchWriteOperation>((inst) => ({
          store: "bill_instances",
          entityType: "bill_instance",
          record: { ...inst, cycle_id: activeCycle.id },
          op: "upsert",
          baseVersion: 0,
        })),
      ];
      await commitLedgerBatch(mode, { operations: ops });
      setState(await loadFullLedger(mode));
    },
    [activeCycle, mode, state],
  );

  const updateRecurringBill = useCallback(
    async (
      id: string,
      patch: Partial<AddRecurringBillInput> & { applyToCurrentPending?: boolean },
    ) => {
      if (!state || !activeCycle) return;
      const existing = state.recurring_bills.find((r) => r.id === id);
      if (!existing) return;
      const nowIso = new Date().toISOString();
      const updatedRule: RecurringBillRecord = {
        ...existing,
        name: patch.name !== undefined ? patch.name.trim() : existing.name,
        category: patch.category ?? existing.category,
        expected_minor: patch.expected_minor ?? existing.expected_minor,
        currency: (patch.currency ?? existing.currency).toUpperCase(),
        cadence: patch.cadence ?? existing.cadence,
        due_day: patch.due_day ?? existing.due_day,
        due_month: patch.due_month !== undefined ? patch.due_month : existing.due_month,
        is_variable: patch.is_variable ?? existing.is_variable,
        is_autopay: patch.is_autopay ?? existing.is_autopay,
        sinking_fund_enabled: patch.sinking_fund_enabled ?? existing.sinking_fund_enabled,
        sinking_starting_minor: patch.sinking_starting_minor ?? existing.sinking_starting_minor,
        version: existing.version + 1,
        updated_at: nowIso,
      };

      const ops: BatchWriteOperation[] = [
        {
          store: "recurring_bills",
          entityType: "recurring_bill",
          record: updatedRule,
          op: "upsert",
          baseVersion: existing.version,
        },
      ];

      // Rule edits NEVER rewrite paid bills or closed cycles; optionally update pending instance in open cycle.
      if (patch.applyToCurrentPending !== false) {
        const rateE9 = resolveRateE9(updatedRule.currency, activeCycle.base_currency, state.fx_rates_e9);
        for (const inst of activeBills) {
          if (inst.recurring_bill_id === id && inst.status === "pending" && !inst.is_sinking_allocation) {
            const nextExpectedBase = convertToBaseMinor(
              updatedRule.expected_minor,
              updatedRule.currency,
              activeCycle.base_currency,
              rateE9,
            );
            ops.push({
              store: "bill_instances",
              entityType: "bill_instance",
              record: {
                ...inst,
                name: updatedRule.name,
                category: updatedRule.category,
                currency: updatedRule.currency,
                expected_minor: updatedRule.expected_minor,
                expected_base_minor: nextExpectedBase,
                fx_rate_e9: rateE9,
                is_variable: updatedRule.is_variable,
                version: inst.version + 1,
                updated_at: nowIso,
              },
              op: "upsert",
              baseVersion: inst.version,
            });
          }
        }
      }

      await commitLedgerBatch(mode, { operations: ops });
      setState(await loadFullLedger(mode));
    },
    [activeBills, activeCycle, mode, state],
  );

  const archiveRecurringBill = useCallback(
    async (id: string) => {
      if (!state) return;
      const existing = state.recurring_bills.find((r) => r.id === id);
      if (!existing) return;
      const nowIso = new Date().toISOString();
      const archived: RecurringBillRecord = {
        ...existing,
        is_active: false,
        version: existing.version + 1,
        updated_at: nowIso,
        deleted_at: nowIso,
      };
      const ops: BatchWriteOperation[] = [
        {
          store: "recurring_bills",
          entityType: "recurring_bill",
          record: archived,
          op: "delete",
          baseVersion: existing.version,
        },
      ];
      // Remove only unpaid instances in the current cycle; paid history remains immutable
      for (const inst of activeBills) {
        if (inst.recurring_bill_id === id && inst.status === "pending") {
          ops.push({
            store: "bill_instances",
            entityType: "bill_instance",
            record: { ...inst, version: inst.version + 1, updated_at: nowIso, deleted_at: nowIso },
            op: "delete",
            baseVersion: inst.version,
          });
        }
      }
      await commitLedgerBatch(mode, { operations: ops });
      setState(await loadFullLedger(mode));
    },
    [activeBills, mode, state],
  );

  const addIncomeSource = useCallback(
    async (input: AddIncomeSourceInput) => {
      if (!state || !activeCycle) return;
      const nowIso = new Date().toISOString();
      const source: IncomeSourceRecord = {
        id: uuidv7(),
        name: input.name.trim(),
        expected_minor: input.expected_minor,
        currency: input.currency.toUpperCase(),
        cadence: input.cadence,
        pay_day: input.pay_day,
        anchor_date: input.anchor_date,
        is_active: true,
        version: 1,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      };
      const materialized = materializeCycleForDate({
        userScope: state.user_scope,
        settings: { ...state.settings, base_currency: activeCycle.base_currency },
        fxRatesE9: state.fx_rates_e9,
        incomeSources: [source],
        recurringBills: [],
        referenceDate: activeCycle.start_date,
        partialStartDate: activeCycle.start_date,
        nowIso,
      });

      const ops: BatchWriteOperation[] = [
        { store: "income_sources", entityType: "income_source", record: source, op: "upsert", baseVersion: 0 },
        ...materialized.incomeInstances.map<BatchWriteOperation>((inst) => ({
          store: "income_instances",
          entityType: "income_instance",
          record: { ...inst, cycle_id: activeCycle.id },
          op: "upsert",
          baseVersion: 0,
        })),
      ];
      await commitLedgerBatch(mode, { operations: ops });
      setState(await loadFullLedger(mode));
    },
    [activeCycle, mode, state],
  );

  const archiveIncomeSource = useCallback(
    async (id: string) => {
      if (!state) return;
      const existing = state.income_sources.find((s) => s.id === id);
      if (!existing) return;
      const nowIso = new Date().toISOString();
      const archived: IncomeSourceRecord = {
        ...existing,
        is_active: false,
        version: existing.version + 1,
        updated_at: nowIso,
        deleted_at: nowIso,
      };
      const ops: BatchWriteOperation[] = [
        {
          store: "income_sources",
          entityType: "income_source",
          record: archived,
          op: "delete",
          baseVersion: existing.version,
        },
      ];
      for (const inst of activeIncomes) {
        if (inst.income_source_id === id && inst.status === "expected") {
          ops.push({
            store: "income_instances",
            entityType: "income_instance",
            record: { ...inst, version: inst.version + 1, updated_at: nowIso, deleted_at: nowIso },
            op: "delete",
            baseVersion: inst.version,
          });
        }
      }
      await commitLedgerBatch(mode, { operations: ops });
      setState(await loadFullLedger(mode));
    },
    [activeIncomes, mode, state],
  );

  const updateSettings = useCallback(
    async (
      patch: Partial<
        Pick<
          LedgerSettingsRecord,
          | "base_currency"
          | "cycle_anchor_day"
          | "week_start_day"
          | "savings_target_minor"
          | "timezone"
          | "reminders_enabled"
          | "reminder_days_before"
        >
      >,
    ) => {
      if (!state) return;
      const nowIso = new Date().toISOString();
      const nextCurrency = (patch.base_currency ?? state.settings.base_currency).toUpperCase();
      const nextSettings: LedgerSettingsRecord = {
        ...state.settings,
        ...patch,
        base_currency: nextCurrency,
        version: state.settings.version + 1,
        updated_at: nowIso,
      };
      const fxRates =
        nextCurrency !== state.settings.base_currency
          ? buildDefaultFxTable(nextCurrency)
          : undefined;

      const ops: BatchWriteOperation[] = [];
      if (activeCycle && patch.savings_target_minor !== undefined) {
        ops.push({
          store: "billing_cycles",
          entityType: "cycle",
          record: {
            ...activeCycle,
            savings_target_minor: patch.savings_target_minor,
            version: activeCycle.version + 1,
            updated_at: nowIso,
          },
          op: "upsert",
          baseVersion: activeCycle.version,
        });
      }

      await commitLedgerBatch(mode, {
        settings: { value: nextSettings, baseVersion: state.settings.version },
        fxRatesE9: fxRates,
        operations: ops,
      });
      setState(await loadFullLedger(mode));
    },
    [activeCycle, mode, state],
  );

  const updateFxRate = useCallback(
    async (currency: CurrencyCode, rateE9: number) => {
      if (!state) return;
      const next = { ...state.fx_rates_e9, [currency.toUpperCase()]: rateE9 };
      await commitLedgerBatch(mode, { fxRatesE9: next, skipOutbox: true });
      setState(await loadFullLedger(mode));
    },
    [mode, state],
  );

  const exportJSON = useCallback(() => {
    if (!state) return "{}";
    return JSON.stringify(buildExportEnvelope(state), null, 2);
  }, [state]);

  const exportCSV = useCallback(() => {
    if (!state) return "";
    return buildLedgerCSV(state);
  }, [state]);

  const importJSON = useCallback(
    async (raw: string) => {
      const parsed = JSON.parse(raw) as Partial<LedgerExportEnvelope>;
      if (parsed.app !== "saldo" || parsed.schema_version !== 1 || !parsed.settings) {
        throw new Error("Invalid Saldo JSON backup file");
      }
      await replaceFullLedger(mode, {
        user_scope: parsed.user_scope ?? uuidv7(),
        settings: parsed.settings,
        fx_rates_e9: parsed.fx_rates_e9 ?? buildDefaultFxTable(parsed.settings.base_currency),
        income_sources: parsed.income_sources ?? [],
        recurring_bills: parsed.recurring_bills ?? [],
        cycles: parsed.cycles ?? [],
        income_instances: parsed.income_instances ?? [],
        bill_instances: parsed.bill_instances ?? [],
        transactions: parsed.transactions ?? [],
      });
      setState(await loadFullLedger(mode));
    },
    [mode],
  );

  const wipePersonalData = useCallback(async () => {
    await wipeLedgerDB("personal");
    setSavedLedgerMode("personal");
    await hydrate("personal");
  }, [hydrate]);

  const value = useMemo<LedgerContextValue>(
    () => ({
      ready,
      error,
      mode,
      isOnline,
      state,
      today,
      activeCycle,
      activeSummary,
      activeBills,
      activeIncomes,
      activeTransactions,
      quickAddOpen,
      quickAddPresetCategory,
      quickAddPresetAmount,
      openQuickAdd: (presetCategory?: string, presetAmount?: string) => {
        setQuickAddPresetCategory(typeof presetCategory === "string" ? presetCategory : null);
        setQuickAddPresetAmount(typeof presetAmount === "string" ? presetAmount : null);
        setQuickAddOpen(true);
      },
      closeQuickAdd: () => {
        setQuickAddOpen(false);
        setQuickAddPresetCategory(null);
        setQuickAddPresetAmount(null);
      },
      enterDemoMode,
      exitDemoMode,
      completeSetup,
      logTransaction,
      updateTransaction,
      deleteTransaction,
      payBillInstance,
      reopenBillInstance,
      skipBillInstance,
      receiveIncomeInstance,
      reopenIncomeInstance,
      skipIncomeInstance,
      addRecurringBill,
      updateRecurringBill,
      archiveRecurringBill,
      addIncomeSource,
      archiveIncomeSource,
      updateSettings,
      updateFxRate,
      exportJSON,
      exportCSV,
      importJSON,
      wipePersonalData,
    }),
    [
      ready,
      error,
      mode,
      isOnline,
      state,
      today,
      activeCycle,
      activeSummary,
      activeBills,
      activeIncomes,
      activeTransactions,
      quickAddOpen,
      quickAddPresetCategory,
      quickAddPresetAmount,
      enterDemoMode,
      exitDemoMode,
      completeSetup,
      logTransaction,
      updateTransaction,
      deleteTransaction,
      payBillInstance,
      reopenBillInstance,
      skipBillInstance,
      receiveIncomeInstance,
      reopenIncomeInstance,
      skipIncomeInstance,
      addRecurringBill,
      updateRecurringBill,
      archiveRecurringBill,
      addIncomeSource,
      archiveIncomeSource,
      updateSettings,
      updateFxRate,
      exportJSON,
      exportCSV,
      importJSON,
      wipePersonalData,
    ],
  );

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger(): LedgerContextValue {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error("useLedger must be used inside LedgerProvider");
  }
  return ctx;
}
