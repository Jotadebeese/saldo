import type {
  BillStatus,
  CivilDate,
  CurrencyCode,
  IncomeStatus,
  MinorUnits,
  TransactionType,
} from "@/lib/ledger-engine";

export type LedgerMode = "personal" | "demo";

export type IncomeCadence = "monthly" | "biweekly" | "weekly" | "irregular";
export type BillCadence = "monthly" | "quarterly" | "annual" | "weekly";
export type TransactionSource = "manual" | "receipt_scan";

export type SyncEntityType =
  | "settings"
  | "income_source"
  | "recurring_bill"
  | "cycle"
  | "income_instance"
  | "bill_instance"
  | "transaction";

export interface LedgerSettingsRecord {
  base_currency: CurrencyCode;
  cycle_anchor_day: number; // 1..31
  week_start_day: number; // 0=Sun..6=Sat (default 1=Mon)
  savings_target_minor: MinorUnits;
  timezone: string;
  reminders_enabled: boolean;
  reminder_days_before: number; // 0..14
  onboarded: boolean;
  version: number;
  updated_at: string;
}

export interface IncomeSourceRecord {
  id: string;
  name: string;
  expected_minor: MinorUnits;
  currency: CurrencyCode;
  cadence: IncomeCadence;
  pay_day: number | null;
  anchor_date: CivilDate | null;
  is_active: boolean;
  version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface RecurringBillRecord {
  id: string;
  name: string;
  category: string;
  expected_minor: MinorUnits;
  currency: CurrencyCode;
  cadence: BillCadence;
  due_day: number;
  due_month: number | null; // 1..12 for annual/quarterly
  is_variable: boolean;
  is_autopay: boolean;
  sinking_fund_enabled: boolean;
  sinking_starting_minor: MinorUnits;
  is_active: boolean;
  version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface BillingCycleRecord {
  id: string;
  start_date: CivilDate;
  end_date: CivilDate;
  base_currency: CurrencyCode;
  savings_target_minor: MinorUnits;
  status: "open" | "closed";
  version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface IncomeInstanceRecord {
  id: string;
  cycle_id: string;
  income_source_id: string | null;
  occurrence_index: number;
  name: string;
  expected_date: CivilDate;
  currency: CurrencyCode;
  expected_minor: MinorUnits;
  expected_base_minor: MinorUnits;
  actual_minor: MinorUnits | null;
  actual_base_minor: MinorUnits | null;
  fx_rate_e9: number;
  status: IncomeStatus;
  received_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface BillInstanceRecord {
  id: string;
  cycle_id: string;
  recurring_bill_id: string | null;
  occurrence_index: number;
  name: string;
  category: string;
  due_date: CivilDate;
  currency: CurrencyCode;
  expected_minor: MinorUnits;
  expected_base_minor: MinorUnits;
  actual_minor: MinorUnits | null;
  actual_base_minor: MinorUnits | null;
  sinking_reserve_applied_minor: MinorUnits;
  fx_rate_e9: number;
  is_variable: boolean;
  is_sinking_allocation: boolean;
  status: BillStatus;
  paid_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface TransactionRecord {
  id: string;
  cycle_id: string;
  type: TransactionType;
  occurred_on: CivilDate;
  amount_minor: MinorUnits;
  currency: CurrencyCode;
  base_amount_minor: MinorUnits;
  fx_rate_e9: number;
  category: string;
  merchant: string;
  note: string;
  source: TransactionSource;
  version: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface OutboxMutationRecord {
  idempotency_key: string;
  entity_type: SyncEntityType;
  entity_id: string;
  op: "upsert" | "delete";
  base_version: number;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface LedgerDataState {
  user_scope: string;
  settings: LedgerSettingsRecord;
  /** Map of CurrencyCode -> rate_e9 (how many base_currency units per 1 unit of CurrencyCode * 1e9) */
  fx_rates_e9: Record<string, number>;
  income_sources: IncomeSourceRecord[];
  recurring_bills: RecurringBillRecord[];
  cycles: BillingCycleRecord[];
  income_instances: IncomeInstanceRecord[];
  bill_instances: BillInstanceRecord[];
  transactions: TransactionRecord[];
  outbox_count: number;
}

export interface LedgerExportEnvelope {
  schema_version: 1;
  app: "saldo";
  exported_at: string;
  user_scope: string;
  settings: LedgerSettingsRecord;
  fx_rates_e9: Record<string, number>;
  income_sources: IncomeSourceRecord[];
  recurring_bills: RecurringBillRecord[];
  cycles: BillingCycleRecord[];
  income_instances: IncomeInstanceRecord[];
  bill_instances: BillInstanceRecord[];
  transactions: TransactionRecord[];
}
