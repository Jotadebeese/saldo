export type CivilDate = string; // YYYY-MM-DD
export type CurrencyCode = string; // 3-letter uppercase ISO 4217
export type MinorUnits = number; // Integer minor units (validated via Number.isSafeInteger)

export type IncomeStatus = "expected" | "received" | "skipped";
export type BillStatus = "pending" | "paid" | "skipped";
export type TransactionType = "expense" | "income";
export type OccurrenceCadence = "monthly" | "biweekly" | "weekly";

export interface IncomeInstanceInput {
  expected_base_minor: MinorUnits;
  actual_base_minor: MinorUnits | null;
  status: IncomeStatus;
}

export interface BillInstanceInput {
  expected_base_minor: MinorUnits;
  actual_base_minor: MinorUnits | null;
  sinking_reserve_applied_minor: MinorUnits;
  is_sinking_allocation: boolean;
  status: BillStatus;
}

export interface TransactionInput {
  type: TransactionType;
  occurred_on: CivilDate;
  base_amount_minor: MinorUnits;
}

export interface CycleSummaryInput {
  cycle_start: CivilDate;
  cycle_end: CivilDate;
  as_of: CivilDate;
  week_start_day: number; // 0 = Sunday, 1 = Monday .. 6 = Saturday
  base_currency: CurrencyCode;
  savings_target_minor: MinorUnits;
  income_instances: readonly IncomeInstanceInput[];
  bill_instances: readonly BillInstanceInput[];
  transactions: readonly TransactionInput[];
}

export interface CycleSummary {
  cycle_start: CivilDate;
  cycle_end: CivilDate;
  as_of: CivilDate;
  base_currency: CurrencyCode;
  total_income_minor: MinorUnits;
  confirmed_income_minor: MinorUnits;
  expected_income_minor: MinorUnits;
  total_vault_minor: MinorUnits;
  paid_vault_minor: MinorUnits;
  pending_vault_minor: MinorUnits;
  savings_target_minor: MinorUnits;
  total_discretionary_minor: MinorUnits;
  prior_weeks_spend_minor: MinorUnits;
  this_week_spend_minor: MinorUnits;
  cycle_free_pool_minor: MinorUnits;
  cycle_free_remaining_minor: MinorUnits;
  week_start_pool_minor: MinorUnits;
  week_allowance_minor: MinorUnits;
  week_remaining_minor: MinorUnits;
  daily_pace_minor: MinorUnits;
  is_week_over_cap: boolean;
  is_cycle_deficit: boolean;
  week_index: number;
  total_weeks: number;
  week_start: CivilDate;
  week_end: CivilDate;
  week_days_total: number;
  week_days_remaining: number;
  cycle_days_total: number;
  cycle_days_remaining: number;
}

export interface WeekSlice {
  index: number; // 1-based
  start_date: CivilDate;
  end_date: CivilDate;
  days: number;
}

export interface CycleBounds {
  start_date: CivilDate;
  end_date: CivilDate;
}
