import { diffDays, findWeekWindow, partitionCycleWeeks, toEpochDay } from "./dates";
import { assertSafeInt, bigIntToSafeInt, floorDivBigInt } from "./math";
import type { CycleSummary, CycleSummaryInput } from "./types";

/**
 * Pure, deterministic Safe-to-Spend engine matching backend/internal/ledger/engine.go
 * and verified against spec/golden-vectors.json.
 */
export function computeCycleSummary(input: CycleSummaryInput): CycleSummary {
  const cycleStartEpoch = toEpochDay(input.cycle_start);
  const cycleEndEpoch = toEpochDay(input.cycle_end);
  const asOfEpoch = toEpochDay(input.as_of);

  if (cycleEndEpoch < cycleStartEpoch) {
    throw new RangeError(`cycle_end (${input.cycle_end}) before cycle_start (${input.cycle_start})`);
  }
  if (asOfEpoch < cycleStartEpoch || asOfEpoch > cycleEndEpoch) {
    throw new RangeError(
      `as_of (${input.as_of}) must fall within [${input.cycle_start}, ${input.cycle_end}]`,
    );
  }

  assertSafeInt(input.savings_target_minor, "savings_target_minor");
  if (input.savings_target_minor < 0) {
    throw new RangeError("savings_target_minor must be >= 0");
  }

  const weeks = partitionCycleWeeks(input.cycle_start, input.cycle_end, input.week_start_day);
  const activeWeek = findWeekWindow(weeks, input.as_of);
  const weekStartEpoch = toEpochDay(activeWeek.start_date);
  const weekEndEpoch = toEpochDay(activeWeek.end_date);

  // 1. Total Cycle Income (I)
  let confirmedIncome = 0n;
  let expectedIncome = 0n;

  for (const inc of input.income_instances) {
    assertSafeInt(inc.expected_base_minor, "income.expected_base_minor");
    if (inc.status === "skipped") {
      continue;
    }
    if (inc.status === "received") {
      const actual = inc.actual_base_minor ?? inc.expected_base_minor;
      assertSafeInt(actual, "income.actual_base_minor");
      confirmedIncome += BigInt(actual);
    } else {
      expectedIncome += BigInt(inc.expected_base_minor);
    }
  }

  // Ad-hoc income transactions + discretionary expenses
  let totalDiscretionary = 0n;
  let priorWeeksSpend = 0n;
  let thisWeekSpend = 0n;

  for (const tx of input.transactions) {
    assertSafeInt(tx.base_amount_minor, "transaction.base_amount_minor");
    const txEpoch = toEpochDay(tx.occurred_on);
    if (txEpoch < cycleStartEpoch || txEpoch > cycleEndEpoch) {
      continue;
    }
    const amt = BigInt(tx.base_amount_minor);
    if (tx.type === "income") {
      confirmedIncome += amt;
    } else {
      totalDiscretionary += amt;
      if (txEpoch < weekStartEpoch) {
        priorWeeksSpend += amt;
      } else if (txEpoch <= weekEndEpoch) {
        thisWeekSpend += amt;
      }
    }
  }

  const totalIncome = confirmedIncome + expectedIncome;

  // 2. Total Vault Obligations (V)
  let paidVault = 0n;
  let pendingVault = 0n;

  for (const bill of input.bill_instances) {
    assertSafeInt(bill.expected_base_minor, "bill.expected_base_minor");
    assertSafeInt(bill.sinking_reserve_applied_minor, "bill.sinking_reserve_applied_minor");
    if (bill.status === "skipped") {
      continue;
    }
    const billCost =
      bill.status === "paid"
        ? BigInt(assertSafeInt(bill.actual_base_minor ?? bill.expected_base_minor, "bill.actual_base_minor"))
        : BigInt(bill.expected_base_minor);

    // Sinking reserve drawdown offsets due bills so annual renewals never shock the due month.
    const netImpact = bill.is_sinking_allocation
      ? billCost
      : billCost - BigInt(bill.sinking_reserve_applied_minor);

    if (bill.status === "paid") {
      paidVault += netImpact;
    } else {
      pendingVault += netImpact;
    }
  }

  const savingsTarget = BigInt(input.savings_target_minor);
  const totalVault = paidVault + pendingVault + savingsTarget;

  // 3-6. Free Pool, Weekly Safe-to-Spend Allowance (A_week), Remaining (R_week), Daily Pace (P_daily)
  const cycleFreePool = totalIncome - totalVault;
  const cycleFreeRemaining = cycleFreePool - totalDiscretionary;
  const weekStartPool = cycleFreePool - priorWeeksSpend;

  const cycleDaysTotal = diffDays(input.cycle_start, input.cycle_end) + 1;
  const cycleDaysRemaining = diffDays(input.as_of, input.cycle_end) + 1;
  const weekDaysTotal = activeWeek.days;
  const weekDaysRemaining = diffDays(input.as_of, activeWeek.end_date) + 1;
  const daysFromWeekStart = diffDays(activeWeek.start_date, input.cycle_end) + 1;

  const weekAllowance =
    weekStartPool >= 0n
      ? floorDivBigInt(weekStartPool * BigInt(weekDaysTotal), BigInt(daysFromWeekStart))
      : 0n;

  const weekRemaining = weekAllowance - thisWeekSpend;
  const dailyPace =
    weekRemaining > 0n ? floorDivBigInt(weekRemaining, BigInt(weekDaysRemaining)) : 0n;

  return {
    cycle_start: input.cycle_start,
    cycle_end: input.cycle_end,
    as_of: input.as_of,
    base_currency: input.base_currency.toUpperCase(),
    total_income_minor: bigIntToSafeInt(totalIncome, "total_income_minor"),
    confirmed_income_minor: bigIntToSafeInt(confirmedIncome, "confirmed_income_minor"),
    expected_income_minor: bigIntToSafeInt(expectedIncome, "expected_income_minor"),
    total_vault_minor: bigIntToSafeInt(totalVault, "total_vault_minor"),
    paid_vault_minor: bigIntToSafeInt(paidVault, "paid_vault_minor"),
    pending_vault_minor: bigIntToSafeInt(pendingVault, "pending_vault_minor"),
    savings_target_minor: input.savings_target_minor,
    total_discretionary_minor: bigIntToSafeInt(totalDiscretionary, "total_discretionary_minor"),
    prior_weeks_spend_minor: bigIntToSafeInt(priorWeeksSpend, "prior_weeks_spend_minor"),
    this_week_spend_minor: bigIntToSafeInt(thisWeekSpend, "this_week_spend_minor"),
    cycle_free_pool_minor: bigIntToSafeInt(cycleFreePool, "cycle_free_pool_minor"),
    cycle_free_remaining_minor: bigIntToSafeInt(cycleFreeRemaining, "cycle_free_remaining_minor"),
    week_start_pool_minor: bigIntToSafeInt(weekStartPool, "week_start_pool_minor"),
    week_allowance_minor: bigIntToSafeInt(weekAllowance, "week_allowance_minor"),
    week_remaining_minor: bigIntToSafeInt(weekRemaining, "week_remaining_minor"),
    daily_pace_minor: bigIntToSafeInt(dailyPace, "daily_pace_minor"),
    is_week_over_cap: weekRemaining < 0n,
    is_cycle_deficit: cycleFreeRemaining < 0n,
    week_index: activeWeek.index,
    total_weeks: weeks.length,
    week_start: activeWeek.start_date,
    week_end: activeWeek.end_date,
    week_days_total: weekDaysTotal,
    week_days_remaining: weekDaysRemaining,
    cycle_days_total: cycleDaysTotal,
    cycle_days_remaining: cycleDaysRemaining,
  };
}
