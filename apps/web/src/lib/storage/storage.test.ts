import { describe, expect, it } from "vitest";
import { computeCycleSummary } from "@/lib/ledger-engine";
import { buildSampleLedger } from "@/lib/demo/sample-ledger";
import { buildLedgerCSV } from "@/lib/storage/db";
import {
  formatMoneyDisplay,
  formatRateE9,
  getDefaultRateE9,
  parseDecimalToMinor,
  parseRateStringToE9,
} from "@/lib/storage/fx-defaults";
import { materializeCycleForDate } from "@/lib/storage/materializer";
import { uuidv4, uuidv7 } from "@/lib/storage/uuidv7";

describe("Phase 1 storage helpers, materializer & demo ledger", () => {
  it("parses decimal strings into exact minor units without floats", () => {
    expect(parseDecimalToMinor("4250.50", "THB")).toBe(425050);
    expect(parseDecimalToMinor("4250", "THB")).toBe(425000);
    expect(parseDecimalToMinor("10000", "JPY")).toBe(10000);
    expect(parseDecimalToMinor("12.345", "KWD")).toBe(12345);
    expect(parseDecimalToMinor("abc", "THB")).toBeNull();
  });

  it("formats currency symbols and negative Unicode minus cleanly", () => {
    expect(formatMoneyDisplay(425000, "THB", { hideZeroDecimals: true })).toBe("฿4,250");
    expect(formatMoneyDisplay(-42050, "THB")).toBe("\u2212฿420.50");
    expect(formatMoneyDisplay(120000, "AUD", { showPositiveSign: true })).toBe("+A$1,200.00");
  });

  it("parses and formats fx_rate_e9 accurately", () => {
    expect(parseRateStringToE9("22.35")).toBe(22_350_000_000);
    expect(parseRateStringToE9("0.000238")).toBe(238_000);
    expect(formatRateE9(22_350_000_000, 2)).toBe("22.35");
    expect(getDefaultRateE9("THB", "THB")).toBe(1_000_000_000);
  });

  it("generates time-sortable UUIDv7 and valid UUIDv4 keys", () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_005_000);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(b > a).toBe(true);
    expect(uuidv4()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("builds a valid deterministic Demo Mode ledger and exports clean CSV", () => {
    const demo = buildSampleLedger("2026-12-18");
    expect(demo.cycles).toHaveLength(1);
    const cycle = demo.cycles[0]!;
    const summary = computeCycleSummary({
      cycle_start: cycle.start_date,
      cycle_end: cycle.end_date,
      as_of: "2026-12-18",
      week_start_day: demo.settings.week_start_day,
      base_currency: cycle.base_currency,
      savings_target_minor: cycle.savings_target_minor,
      income_instances: demo.income_instances,
      bill_instances: demo.bill_instances,
      transactions: demo.transactions,
    });
    expect(summary.total_income_minor).toBeGreaterThan(summary.total_vault_minor);
    expect(summary.week_remaining_minor).toBeGreaterThan(0);

    const csv = buildLedgerCSV({ ...demo, outbox_count: 0 });
    expect(csv.split("\n").length).toBeGreaterThan(6);
    expect(csv).toContain("Condo Rent");
    expect(csv).toContain("Factory Coffee");
  });

  it("materializes mid-cycle partial onboarding cleanly", () => {
    const demo = buildSampleLedger("2026-12-18");
    const bundle = materializeCycleForDate({
      userScope: demo.user_scope,
      settings: demo.settings,
      fxRatesE9: demo.fx_rates_e9,
      incomeSources: demo.income_sources,
      recurringBills: demo.recurring_bills,
      referenceDate: "2026-12-18",
      partialStartDate: "2026-12-18",
    });
    expect(bundle.cycle.start_date).toBe("2026-12-18");
    expect(bundle.cycle.end_date).toBe("2026-12-31");
  });
});
