import {
  addDays,
  convertToBaseMinor,
  monthlyCycleBounds,
  parseCivilDate,
  toEpochDay,
  type CivilDate,
} from "@/lib/ledger-engine";
import { buildDefaultFxTable, resolveRateE9 } from "@/lib/storage/fx-defaults";
import { materializeCycleForDate } from "@/lib/storage/materializer";
import type {
  IncomeSourceRecord,
  LedgerExportEnvelope,
  LedgerSettingsRecord,
  RecurringBillRecord,
  TransactionRecord,
} from "@/lib/storage/types";

const DEMO_SCOPE = "01950000-0000-7000-8000-00000000de00";

function clampToCycle(date: CivilDate, start: CivilDate, end: CivilDate): CivilDate {
  const e = toEpochDay(date);
  if (e < toEpochDay(start)) return start;
  if (e > toEpochDay(end)) return end;
  return date;
}

/**
 * Generates a realistic, deterministic multi-currency Demo Mode ledger anchored
 * around `today` so portfolio evaluators can test Safe-to-Spend, variable bill
 * reconciliation, sinking funds, and FX conversion in 2 seconds.
 */
export function buildSampleLedger(
  today: CivilDate,
): Omit<LedgerExportEnvelope, "schema_version" | "app" | "exported_at"> {
  const nowIso = `${today}T09:00:00.000Z`;
  const settings: LedgerSettingsRecord = {
    base_currency: "THB",
    cycle_anchor_day: 1,
    week_start_day: 1,
    savings_target_minor: 1_000_000, // ฿10,000.00
    timezone: "Asia/Bangkok",
    reminders_enabled: true,
    reminder_days_before: 3,
    onboarded: true,
    version: 1,
    updated_at: nowIso,
  };

  const fxRates = buildDefaultFxTable("THB");
  const bounds = monthlyCycleBounds(today, settings.cycle_anchor_day);
  const todayParts = parseCivilDate(today);
  const dueSoonDay = parseCivilDate(clampToCycle(addDays(today, 3), bounds.start_date, bounds.end_date)).day;
  const dueLaterDay = parseCivilDate(clampToCycle(addDays(today, 6), bounds.start_date, bounds.end_date)).day;

  const incomeSources: IncomeSourceRecord[] = [
    {
      id: "01950000-0000-7000-8000-000000001001",
      name: "Engineering Salary",
      expected_minor: 7_500_000, // ฿75,000.00
      currency: "THB",
      cadence: "monthly",
      pay_day: 1,
      anchor_date: null,
      is_active: true,
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: "01950000-0000-7000-8000-000000001002",
      name: "Client Retainer (AU)",
      expected_minor: 120_000, // A$1,200.00
      currency: "AUD",
      cadence: "monthly",
      pay_day: 25,
      anchor_date: null,
      is_active: true,
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const annualDueMonth = todayParts.month === 12 ? 11 : todayParts.month + 1;
  const quarterlyDueMonth = ((todayParts.month + 1) % 12) + 1;

  const recurringBills: RecurringBillRecord[] = [
    {
      id: "01950000-0000-7000-8000-000000002001",
      name: "Condo Rent",
      category: "housing",
      expected_minor: 1_650_000, // ฿16,500
      currency: "THB",
      cadence: "monthly",
      due_day: 1,
      due_month: null,
      is_variable: false,
      is_autopay: false,
      sinking_fund_enabled: false,
      sinking_starting_minor: 0,
      is_active: true,
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: "01950000-0000-7000-8000-000000002002",
      name: "PEA Electricity",
      category: "utilities",
      expected_minor: 280_000, // ฿2,800 est.
      currency: "THB",
      cadence: "monthly",
      due_day: dueSoonDay,
      due_month: null,
      is_variable: true,
      is_autopay: false,
      sinking_fund_enabled: false,
      sinking_starting_minor: 0,
      is_active: true,
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: "01950000-0000-7000-8000-000000002003",
      name: "AIS Fiber & 5G",
      category: "utilities",
      expected_minor: 119_900, // ฿1,199
      currency: "THB",
      cadence: "monthly",
      due_day: dueLaterDay,
      due_month: null,
      is_variable: false,
      is_autopay: true,
      sinking_fund_enabled: false,
      sinking_starting_minor: 0,
      is_active: true,
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: "01950000-0000-7000-8000-000000002004",
      name: "Cloud & Domains",
      category: "subscriptions",
      expected_minor: 4_200, // $42.00 USD
      currency: "USD",
      cadence: "monthly",
      due_day: 5,
      due_month: null,
      is_variable: false,
      is_autopay: true,
      sinking_fund_enabled: false,
      sinking_starting_minor: 0,
      is_active: true,
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: "01950000-0000-7000-8000-000000002005",
      name: "Muay Thai & Gym",
      category: "health",
      expected_minor: 150_000, // ฿1,500
      currency: "THB",
      cadence: "monthly",
      due_day: 4,
      due_month: null,
      is_variable: false,
      is_autopay: false,
      sinking_fund_enabled: false,
      sinking_starting_minor: 0,
      is_active: true,
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: "01950000-0000-7000-8000-000000002006",
      name: "Annual Health Insurance",
      category: "insurance",
      expected_minor: 2_400_000, // ฿24,000 / yr -> ฿2,000 / mo
      currency: "THB",
      cadence: "annual",
      due_day: 15,
      due_month: annualDueMonth,
      is_variable: false,
      is_autopay: false,
      sinking_fund_enabled: true,
      sinking_starting_minor: 1_000_000,
      is_active: true,
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
    {
      id: "01950000-0000-7000-8000-000000002007",
      name: "Visa & Flights Buffer",
      category: "travel",
      expected_minor: 900_000, // ฿9,000 / qtr -> ฿3,000 / mo
      currency: "THB",
      cadence: "quarterly",
      due_day: 20,
      due_month: quarterlyDueMonth,
      is_variable: false,
      is_autopay: false,
      sinking_fund_enabled: true,
      sinking_starting_minor: 300_000,
      is_active: true,
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    },
  ];

  const current = materializeCycleForDate({
    userScope: DEMO_SCOPE,
    settings,
    fxRatesE9: fxRates,
    incomeSources,
    recurringBills,
    referenceDate: today,
    nowIso,
  });

  // Mark salary received; keep AUD retainer expected if later in month
  for (const inc of current.incomeInstances) {
    if (inc.income_source_id === "01950000-0000-7000-8000-000000001001") {
      inc.status = "received";
      inc.actual_minor = inc.expected_minor;
      inc.actual_base_minor = inc.expected_base_minor;
      inc.received_at = `${inc.expected_date}T08:30:00.000Z`;
    }
  }

  // Mark Rent, Cloud & Domains, and Gym paid so both paid & upcoming bills show cleanly
  const paidRuleIds = new Set([
    "01950000-0000-7000-8000-000000002001",
    "01950000-0000-7000-8000-000000002004",
    "01950000-0000-7000-8000-000000002005",
  ]);
  for (const bill of current.billInstances) {
    if (bill.recurring_bill_id && paidRuleIds.has(bill.recurring_bill_id) && !bill.is_sinking_allocation) {
      bill.status = "paid";
      bill.actual_minor = bill.expected_minor;
      bill.actual_base_minor = bill.expected_base_minor;
      bill.paid_at = `${bill.due_date}T10:00:00.000Z`;
    }
  }

  const usdRate = resolveRateE9("USD", "THB", fxRates);
  const sampleExpenses: Array<{
    id: string;
    daysAgo: number;
    amount_minor: number;
    currency: string;
    category: string;
    merchant: string;
    note: string;
  }> = [
    {
      id: "01950000-0000-7000-8000-000000003001",
      daysAgo: 9,
      amount_minor: 145_000,
      currency: "THB",
      category: "groceries",
      merchant: "Tops Market",
      note: "Weekly produce & pantry",
    },
    {
      id: "01950000-0000-7000-8000-000000003002",
      daysAgo: 7,
      amount_minor: 48_000,
      currency: "THB",
      category: "food",
      merchant: "Khao Soi House",
      note: "Dinner with friends",
    },
    {
      id: "01950000-0000-7000-8000-000000003003",
      daysAgo: 5,
      amount_minor: 32_000,
      currency: "THB",
      category: "transit",
      merchant: "BTS Rabbit Top-up",
      note: "Commute pass",
    },
    {
      id: "01950000-0000-7000-8000-000000003004",
      daysAgo: 2,
      amount_minor: 1_499,
      currency: "USD",
      category: "other",
      merchant: "Kindle Books",
      note: "Technical reference book",
    },
    {
      id: "01950000-0000-7000-8000-000000003005",
      daysAgo: 1,
      amount_minor: 86_500,
      currency: "THB",
      category: "groceries",
      merchant: "7-Eleven & Fresh Market",
      note: "Fruit, oats, coffee beans",
    },
    {
      id: "01950000-0000-7000-8000-000000003006",
      daysAgo: 0,
      amount_minor: 14_500,
      currency: "THB",
      category: "coffee",
      merchant: "Factory Coffee",
      note: "Iced americano + pastry",
    },
  ];

  const transactions: TransactionRecord[] = sampleExpenses.map((item) => {
    const rate = item.currency === "USD" ? usdRate : 1_000_000_000;
    const baseAmt = convertToBaseMinor(item.amount_minor, item.currency, "THB", rate);
    return {
      id: item.id,
      cycle_id: current.cycle.id,
      type: "expense",
      occurred_on: clampToCycle(addDays(today, -item.daysAgo), bounds.start_date, today),
      amount_minor: item.amount_minor,
      currency: item.currency,
      base_amount_minor: baseAmt,
      fx_rate_e9: rate,
      category: item.category,
      merchant: item.merchant,
      note: item.note,
      source: "manual",
      version: 1,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    };
  });

  return {
    user_scope: DEMO_SCOPE,
    settings,
    fx_rates_e9: fxRates,
    income_sources: incomeSources,
    recurring_bills: recurringBills,
    cycles: [current.cycle],
    income_instances: current.incomeInstances,
    bill_instances: current.billInstances,
    transactions,
  };
}
