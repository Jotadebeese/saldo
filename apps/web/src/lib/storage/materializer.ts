import {
  clampDay,
  convertToBaseMinor,
  deterministicBillInstanceId,
  deterministicCycleId,
  deterministicIncomeInstanceId,
  expandOccurrencesInCycle,
  floorDiv,
  monthlyCycleBounds,
  parseCivilDate,
  toEpochDay,
  type CivilDate,
} from "@/lib/ledger-engine";
import { resolveRateE9 } from "./fx-defaults";
import type {
  BillingCycleRecord,
  BillInstanceRecord,
  IncomeInstanceRecord,
  IncomeSourceRecord,
  LedgerSettingsRecord,
  RecurringBillRecord,
} from "./types";

/**
 * Returns today's civil date YYYY-MM-DD in the user's configured IANA timezone
 * without UTC midnight rollover bugs.
 */
export function todayCivilDateInTimezone(timezone: string, now: Date = new Date()): CivilDate {
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const parts = fmt.formatToParts(now);
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    const y = String(now.getFullYear()).padStart(4, "0");
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
}

function isQuarterlyMonthDue(targetMonth: number, dueMonth: number): boolean {
  return (targetMonth - dueMonth + 12) % 3 === 0;
}

function findMonthDueDatesInCycle(
  cycleStart: CivilDate,
  cycleEnd: CivilDate,
  cadence: "quarterly" | "annual",
  dueDay: number,
  dueMonth: number,
): CivilDate[] {
  const startEpoch = toEpochDay(cycleStart);
  const endEpoch = toEpochDay(cycleEnd);
  const s = parseCivilDate(cycleStart);
  const e = parseCivilDate(cycleEnd);
  const out: CivilDate[] = [];

  let cy = s.year;
  let cm = s.month;
  while (cy < e.year || (cy === e.year && cm <= e.month)) {
    const matches =
      cadence === "annual" ? cm === dueMonth : isQuarterlyMonthDue(cm, dueMonth);
    if (matches) {
      const candidate = clampDay(cy, cm, dueDay);
      const ce = toEpochDay(candidate);
      if (ce >= startEpoch && ce <= endEpoch) {
        out.push(candidate);
      }
    }
    cm += 1;
    if (cm > 12) {
      cm = 1;
      cy += 1;
    }
  }
  return out;
}

export interface MaterializeCycleParams {
  userScope: string;
  settings: LedgerSettingsRecord;
  fxRatesE9: Readonly<Record<string, number>>;
  incomeSources: readonly IncomeSourceRecord[];
  recurringBills: readonly RecurringBillRecord[];
  existingBillInstances?: readonly BillInstanceRecord[];
  referenceDate: CivilDate;
  /** When onboarding mid-cycle, clamps cycle.start_date to onboardingDate. */
  partialStartDate?: CivilDate;
  nowIso?: string;
}

export interface MaterializedCycleBundle {
  cycle: BillingCycleRecord;
  incomeInstances: IncomeInstanceRecord[];
  billInstances: BillInstanceRecord[];
}

/**
 * Deterministically materializes a billing cycle and its income/bill instances
 * using shared UUIDv5 keys so offline clients and server workers converge cleanly.
 */
export function materializeCycleForDate(params: MaterializeCycleParams): MaterializedCycleBundle {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const bounds = monthlyCycleBounds(params.referenceDate, params.settings.cycle_anchor_day);
  const startDate =
    params.partialStartDate && toEpochDay(params.partialStartDate) > toEpochDay(bounds.start_date)
      ? params.partialStartDate
      : bounds.start_date;
  const endDate = bounds.end_date;

  const cycleId = deterministicCycleId(params.userScope, startDate, endDate);
  const cycle: BillingCycleRecord = {
    id: cycleId,
    start_date: startDate,
    end_date: endDate,
    base_currency: params.settings.base_currency,
    savings_target_minor: params.settings.savings_target_minor,
    status: "open",
    version: 1,
    created_at: nowIso,
    updated_at: nowIso,
    deleted_at: null,
  };

  const incomeInstances: IncomeInstanceRecord[] = [];
  for (const src of params.incomeSources) {
    if (!src.is_active || src.deleted_at || src.cadence === "irregular") {
      continue;
    }
    const dates = expandOccurrencesInCycle(
      startDate,
      endDate,
      src.cadence,
      src.anchor_date,
      src.pay_day,
    );
    const rateE9 = resolveRateE9(src.currency, params.settings.base_currency, params.fxRatesE9);
    const expectedBase = convertToBaseMinor(
      src.expected_minor,
      src.currency,
      params.settings.base_currency,
      rateE9,
    );

    dates.forEach((expectedDate, idx) => {
      const occ = idx + 1;
      incomeInstances.push({
        id: deterministicIncomeInstanceId(cycleId, src.id, occ),
        cycle_id: cycleId,
        income_source_id: src.id,
        occurrence_index: occ,
        name: src.name,
        expected_date: expectedDate,
        currency: src.currency,
        expected_minor: src.expected_minor,
        expected_base_minor: expectedBase,
        actual_minor: null,
        actual_base_minor: null,
        fx_rate_e9: rateE9,
        status: "expected",
        received_at: null,
        version: 1,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      });
    });
  }

  const priorBills = params.existingBillInstances ?? [];
  const billInstances: BillInstanceRecord[] = [];

  for (const rule of params.recurringBills) {
    if (!rule.is_active || rule.deleted_at) {
      continue;
    }
    const rateE9 = resolveRateE9(rule.currency, params.settings.base_currency, params.fxRatesE9);

    if (rule.cadence === "monthly" || rule.cadence === "weekly") {
      const anchorForWeekly = rule.cadence === "weekly" ? startDate : null;
      const dates = expandOccurrencesInCycle(
        startDate,
        endDate,
        rule.cadence,
        anchorForWeekly,
        rule.due_day,
      );
      const expectedBase = convertToBaseMinor(
        rule.expected_minor,
        rule.currency,
        params.settings.base_currency,
        rateE9,
      );

      dates.forEach((dueDate, idx) => {
        const occ = idx + 1;
        billInstances.push({
          id: deterministicBillInstanceId(cycleId, rule.id, occ, false),
          cycle_id: cycleId,
          recurring_bill_id: rule.id,
          occurrence_index: occ,
          name: rule.name,
          category: rule.category,
          due_date: dueDate,
          currency: rule.currency,
          expected_minor: rule.expected_minor,
          expected_base_minor: expectedBase,
          actual_minor: null,
          actual_base_minor: null,
          sinking_reserve_applied_minor: 0,
          fx_rate_e9: rateE9,
          is_variable: rule.is_variable,
          is_sinking_allocation: false,
          status: "pending",
          paid_at: null,
          version: 1,
          created_at: nowIso,
          updated_at: nowIso,
          deleted_at: null,
        });
      });
      continue;
    }

    // Quarterly or Annual bill
    const monthsPerTerm = rule.cadence === "annual" ? 12 : 3;
    const dueMonth = rule.due_month ?? parseCivilDate(startDate).month;

    if (rule.sinking_fund_enabled) {
      const monthlySliceMinor = floorDiv(rule.expected_minor + monthsPerTerm - 1, monthsPerTerm);
      const monthlySliceBase = convertToBaseMinor(
        monthlySliceMinor,
        rule.currency,
        params.settings.base_currency,
        rateE9,
      );
      billInstances.push({
        id: deterministicBillInstanceId(cycleId, rule.id, 1, true),
        cycle_id: cycleId,
        recurring_bill_id: rule.id,
        occurrence_index: 1,
        name: `${rule.name} (Reserve)`,
        category: rule.category,
        due_date: endDate,
        currency: rule.currency,
        expected_minor: monthlySliceMinor,
        expected_base_minor: monthlySliceBase,
        actual_minor: null,
        actual_base_minor: null,
        sinking_reserve_applied_minor: 0,
        fx_rate_e9: rateE9,
        is_variable: false,
        is_sinking_allocation: true,
        status: "pending",
        paid_at: null,
        version: 1,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      });
    }

    const dueDates = findMonthDueDatesInCycle(
      startDate,
      endDate,
      rule.cadence,
      rule.due_day,
      dueMonth,
    );
    const fullExpectedBase = convertToBaseMinor(
      rule.expected_minor,
      rule.currency,
      params.settings.base_currency,
      rateE9,
    );

    const priorAccrued = priorBills
      .filter(
        (b) =>
          !b.deleted_at &&
          b.recurring_bill_id === rule.id &&
          b.is_sinking_allocation &&
          b.status !== "skipped",
      )
      .reduce(
        (sum, b) => sum + (b.status === "paid" ? (b.actual_base_minor ?? b.expected_base_minor) : b.expected_base_minor),
        0,
      );
    const thisMonthAlloc = rule.sinking_fund_enabled
      ? convertToBaseMinor(
          floorDiv(rule.expected_minor + monthsPerTerm - 1, monthsPerTerm),
          rule.currency,
          params.settings.base_currency,
          rateE9,
        )
      : 0;
    const startingBase = convertToBaseMinor(
      rule.sinking_starting_minor,
      rule.currency,
      params.settings.base_currency,
      rateE9,
    );
    const availableReserve = rule.sinking_fund_enabled
      ? Math.min(fullExpectedBase, startingBase + priorAccrued + thisMonthAlloc)
      : 0;

    dueDates.forEach((dueDate, idx) => {
      const occ = idx + 1;
      billInstances.push({
        id: deterministicBillInstanceId(cycleId, rule.id, occ, false),
        cycle_id: cycleId,
        recurring_bill_id: rule.id,
        occurrence_index: occ,
        name: rule.name,
        category: rule.category,
        due_date: dueDate,
        currency: rule.currency,
        expected_minor: rule.expected_minor,
        expected_base_minor: fullExpectedBase,
        actual_minor: null,
        actual_base_minor: null,
        sinking_reserve_applied_minor: availableReserve,
        fx_rate_e9: rateE9,
        is_variable: rule.is_variable,
        is_sinking_allocation: false,
        status: "pending",
        paid_at: null,
        version: 1,
        created_at: nowIso,
        updated_at: nowIso,
        deleted_at: null,
      });
    });
  }

  return { cycle, incomeInstances, billInstances };
}
