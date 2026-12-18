import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from "idb";
import { buildDefaultFxTable } from "./fx-defaults";
import type {
  BillingCycleRecord,
  BillInstanceRecord,
  IncomeInstanceRecord,
  IncomeSourceRecord,
  LedgerDataState,
  LedgerExportEnvelope,
  LedgerMode,
  LedgerSettingsRecord,
  OutboxMutationRecord,
  RecurringBillRecord,
  SyncEntityType,
  TransactionRecord,
} from "./types";
import { uuidv4, uuidv7 } from "./uuidv7";

const DB_VERSION = 1;
const MODE_STORAGE_KEY = "saldo_active_mode";

interface SaldoDBSchema extends DBSchema {
  meta: {
    key: string;
    value: unknown;
  };
  income_sources: {
    key: string;
    value: IncomeSourceRecord;
  };
  recurring_bills: {
    key: string;
    value: RecurringBillRecord;
  };
  billing_cycles: {
    key: string;
    value: BillingCycleRecord;
  };
  income_instances: {
    key: string;
    value: IncomeInstanceRecord;
  };
  bill_instances: {
    key: string;
    value: BillInstanceRecord;
  };
  transactions: {
    key: string;
    value: TransactionRecord;
  };
  local_outbox: {
    key: string;
    value: OutboxMutationRecord;
  };
}

function dbNameForMode(mode: LedgerMode): string {
  return mode === "demo" ? "saldo_demo_v1" : "saldo_personal_v1";
}

export function getSavedLedgerMode(): LedgerMode {
  if (typeof window === "undefined") return "personal";
  const raw = window.localStorage.getItem(MODE_STORAGE_KEY);
  return raw === "demo" ? "demo" : "personal";
}

export function setSavedLedgerMode(mode: LedgerMode): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MODE_STORAGE_KEY, mode);
}

export function createDefaultSettings(): LedgerSettingsRecord {
  const detectedTz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Bangkok"
      : "Asia/Bangkok";
  return {
    base_currency: "THB",
    cycle_anchor_day: 1,
    week_start_day: 1,
    savings_target_minor: 0,
    timezone: detectedTz,
    reminders_enabled: true,
    reminder_days_before: 3,
    onboarded: false,
    version: 1,
    updated_at: new Date().toISOString(),
  };
}

const dbPromiseCache = new Map<LedgerMode, Promise<IDBPDatabase<SaldoDBSchema>>>();

export function openLedgerDB(mode: LedgerMode): Promise<IDBPDatabase<SaldoDBSchema>> {
  const cached = dbPromiseCache.get(mode);
  if (cached) return cached;

  const promise = openDB<SaldoDBSchema>(dbNameForMode(mode), DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
      if (!db.objectStoreNames.contains("income_sources")) {
        db.createObjectStore("income_sources", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("recurring_bills")) {
        db.createObjectStore("recurring_bills", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("billing_cycles")) {
        db.createObjectStore("billing_cycles", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("income_instances")) {
        db.createObjectStore("income_instances", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("bill_instances")) {
        db.createObjectStore("bill_instances", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("transactions")) {
        db.createObjectStore("transactions", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("local_outbox")) {
        db.createObjectStore("local_outbox", { keyPath: "idempotency_key" });
      }
    },
  });

  dbPromiseCache.set(mode, promise);
  return promise;
}

export async function loadFullLedger(mode: LedgerMode): Promise<LedgerDataState> {
  const db = await openLedgerDB(mode);
  const tx = db.transaction(
    [
      "meta",
      "income_sources",
      "recurring_bills",
      "billing_cycles",
      "income_instances",
      "bill_instances",
      "transactions",
      "local_outbox",
    ],
    "readwrite",
  );

  let userScope = (await tx.objectStore("meta").get("user_scope")) as string | undefined;
  if (!userScope) {
    userScope = mode === "demo" ? "01950000-0000-7000-8000-00000000de00" : uuidv7();
    await tx.objectStore("meta").put(userScope, "user_scope");
  }

  let settings = (await tx.objectStore("meta").get("settings")) as LedgerSettingsRecord | undefined;
  if (!settings) {
    settings = createDefaultSettings();
    await tx.objectStore("meta").put(settings, "settings");
  }

  let fxRates = (await tx.objectStore("meta").get("fx_rates_e9")) as
    | Record<string, number>
    | undefined;
  if (!fxRates) {
    fxRates = buildDefaultFxTable(settings.base_currency);
    await tx.objectStore("meta").put(fxRates, "fx_rates_e9");
  }

  const [
    incomeSources,
    recurringBills,
    cycles,
    incomeInstances,
    billInstances,
    transactions,
    outboxCount,
  ] = await Promise.all([
    tx.objectStore("income_sources").getAll(),
    tx.objectStore("recurring_bills").getAll(),
    tx.objectStore("billing_cycles").getAll(),
    tx.objectStore("income_instances").getAll(),
    tx.objectStore("bill_instances").getAll(),
    tx.objectStore("transactions").getAll(),
    tx.objectStore("local_outbox").count(),
  ]);

  await tx.done;

  return {
    user_scope: userScope,
    settings,
    fx_rates_e9: fxRates,
    income_sources: incomeSources,
    recurring_bills: recurringBills,
    cycles: cycles.sort((a, b) => b.start_date.localeCompare(a.start_date)),
    income_instances: incomeInstances,
    bill_instances: billInstances,
    transactions: transactions.sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)),
    outbox_count: outboxCount,
  };
}

function makeOutboxEntry(
  entityType: SyncEntityType,
  entityId: string,
  op: "upsert" | "delete",
  baseVersion: number,
  payload: Record<string, unknown>,
): OutboxMutationRecord {
  return {
    idempotency_key: uuidv4(),
    entity_type: entityType,
    entity_id: entityId,
    op,
    base_version: baseVersion,
    payload,
    created_at: new Date().toISOString(),
  };
}

type EntityStoreName =
  | "income_sources"
  | "recurring_bills"
  | "billing_cycles"
  | "income_instances"
  | "bill_instances"
  | "transactions";

export type SyncableEntityRecord =
  | IncomeSourceRecord
  | RecurringBillRecord
  | BillingCycleRecord
  | IncomeInstanceRecord
  | BillInstanceRecord
  | TransactionRecord;

export interface BatchWriteOperation {
  store: EntityStoreName;
  entityType: SyncEntityType;
  record: SyncableEntityRecord;
  op: "upsert" | "delete";
  baseVersion: number;
}

/**
 * Atomically writes records to IndexedDB and appends write-ahead sync entries
 * to `local_outbox` in personal mode (Demo Mode never queues sync outbox items).
 */
export async function commitLedgerBatch(
  mode: LedgerMode,
  options: {
    settings?: { value: LedgerSettingsRecord; baseVersion: number };
    fxRatesE9?: Record<string, number>;
    operations?: BatchWriteOperation[];
    skipOutbox?: boolean;
  },
): Promise<void> {
  const db = await openLedgerDB(mode);
  const storeNames = new Set<
    | "meta"
    | "income_sources"
    | "recurring_bills"
    | "billing_cycles"
    | "income_instances"
    | "bill_instances"
    | "transactions"
    | "local_outbox"
  >(["local_outbox"]);

  if (options.settings || options.fxRatesE9) storeNames.add("meta");
  for (const op of options.operations ?? []) {
    storeNames.add(op.store);
  }

  const tx = db.transaction(Array.from(storeNames), "readwrite");
  const shouldQueue = mode === "personal" && !options.skipOutbox;

  if (options.settings) {
    await tx.objectStore("meta").put(options.settings.value, "settings");
    if (shouldQueue) {
      await tx.objectStore("local_outbox").put(
        makeOutboxEntry(
          "settings",
          "00000000-0000-0000-0000-000000000000",
          "upsert",
          options.settings.baseVersion,
          options.settings.value as unknown as Record<string, unknown>,
        ),
      );
    }
  }

  if (options.fxRatesE9) {
    await tx.objectStore("meta").put(options.fxRatesE9, "fx_rates_e9");
  }

  for (const op of options.operations ?? []) {
    const store = tx.objectStore(op.store);
    await store.put(op.record as never);
    if (shouldQueue) {
      await tx.objectStore("local_outbox").put(
        makeOutboxEntry(
          op.entityType,
          op.record.id,
          op.op,
          op.baseVersion,
          op.record as unknown as Record<string, unknown>,
        ),
      );
    }
  }

  await tx.done;
}

export async function replaceFullLedger(
  mode: LedgerMode,
  envelope: Omit<LedgerExportEnvelope, "schema_version" | "app" | "exported_at">,
): Promise<void> {
  const db = await openLedgerDB(mode);
  const tx = db.transaction(
    [
      "meta",
      "income_sources",
      "recurring_bills",
      "billing_cycles",
      "income_instances",
      "bill_instances",
      "transactions",
      "local_outbox",
    ],
    "readwrite",
  );

  await Promise.all([
    tx.objectStore("meta").clear(),
    tx.objectStore("income_sources").clear(),
    tx.objectStore("recurring_bills").clear(),
    tx.objectStore("billing_cycles").clear(),
    tx.objectStore("income_instances").clear(),
    tx.objectStore("bill_instances").clear(),
    tx.objectStore("transactions").clear(),
    tx.objectStore("local_outbox").clear(),
  ]);

  await tx.objectStore("meta").put(envelope.user_scope, "user_scope");
  await tx.objectStore("meta").put(envelope.settings, "settings");
  await tx.objectStore("meta").put(envelope.fx_rates_e9, "fx_rates_e9");

  for (const row of envelope.income_sources) await tx.objectStore("income_sources").put(row);
  for (const row of envelope.recurring_bills) await tx.objectStore("recurring_bills").put(row);
  for (const row of envelope.cycles) await tx.objectStore("billing_cycles").put(row);
  for (const row of envelope.income_instances) await tx.objectStore("income_instances").put(row);
  for (const row of envelope.bill_instances) await tx.objectStore("bill_instances").put(row);
  for (const row of envelope.transactions) await tx.objectStore("transactions").put(row);

  await tx.done;
}

export async function wipeLedgerDB(mode: LedgerMode): Promise<void> {
  const existing = dbPromiseCache.get(mode);
  if (existing) {
    const db = await existing;
    db.close();
    dbPromiseCache.delete(mode);
  }
  await deleteDB(dbNameForMode(mode));
}

export function buildExportEnvelope(state: LedgerDataState): LedgerExportEnvelope {
  return {
    schema_version: 1,
    app: "saldo",
    exported_at: new Date().toISOString(),
    user_scope: state.user_scope,
    settings: state.settings,
    fx_rates_e9: state.fx_rates_e9,
    income_sources: state.income_sources,
    recurring_bills: state.recurring_bills,
    cycles: state.cycles,
    income_instances: state.income_instances,
    bill_instances: state.bill_instances,
    transactions: state.transactions,
  };
}

function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replaceAll('"', '""')}"`;
  }
  return value;
}

export function buildLedgerCSV(state: LedgerDataState): string {
  const headers = [
    "date",
    "kind",
    "title",
    "category",
    "currency",
    "amount_minor",
    "base_currency",
    "base_amount_minor",
    "fx_rate_e9",
    "note",
  ];
  const baseCurrency = state.settings.base_currency;

  interface Row {
    date: string;
    cols: string[];
  }
  const rows: Row[] = [];

  for (const tx of state.transactions) {
    if (tx.deleted_at) continue;
    rows.push({
      date: tx.occurred_on,
      cols: [
        tx.occurred_on,
        tx.type === "income" ? "income_adhoc" : "expense",
        tx.merchant || tx.category,
        tx.category,
        tx.currency,
        String(tx.amount_minor),
        baseCurrency,
        String(tx.base_amount_minor),
        String(tx.fx_rate_e9),
        tx.note,
      ],
    });
  }

  for (const bill of state.bill_instances) {
    if (bill.deleted_at || bill.status !== "paid") continue;
    const paidDate = bill.paid_at ? bill.paid_at.slice(0, 10) : bill.due_date;
    rows.push({
      date: paidDate,
      cols: [
        paidDate,
        bill.is_sinking_allocation ? "sinking_allocation" : "bill_paid",
        bill.name,
        bill.category,
        bill.currency,
        String(bill.actual_minor ?? bill.expected_minor),
        baseCurrency,
        String(bill.actual_base_minor ?? bill.expected_base_minor),
        String(bill.fx_rate_e9),
        bill.is_variable ? "reconciled variable bill" : "vault bill",
      ],
    });
  }

  for (const inc of state.income_instances) {
    if (inc.deleted_at || inc.status !== "received") continue;
    const recvDate = inc.received_at ? inc.received_at.slice(0, 10) : inc.expected_date;
    rows.push({
      date: recvDate,
      cols: [
        recvDate,
        "income_scheduled",
        inc.name,
        "income",
        inc.currency,
        String(inc.actual_minor ?? inc.expected_minor),
        baseCurrency,
        String(inc.actual_base_minor ?? inc.expected_base_minor),
        String(inc.fx_rate_e9),
        "scheduled paycheck",
      ],
    });
  }

  rows.sort((a, b) => b.date.localeCompare(a.date));
  return [headers.join(","), ...rows.map((r) => r.cols.map(csvEscape).join(","))].join("\n");
}
