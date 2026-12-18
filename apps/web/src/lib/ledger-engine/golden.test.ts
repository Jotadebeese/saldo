import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SALDO_NAMESPACE_UUID,
  clampDay,
  computeCycleSummary,
  convertToBaseMinor,
  deterministicBillInstanceId,
  deterministicCycleId,
  deterministicIncomeInstanceId,
  expandOccurrencesInCycle,
  floorDiv,
  formatMinorUnits,
  monthlyCycleBounds,
  type CycleSummary,
  type CycleSummaryInput,
  type OccurrenceCadence,
} from "./index";

interface GoldenVectors {
  schema_version: number;
  saldo_namespace_uuid: string;
  floor_div_vectors: Array<{ name: string; a: number; b: number; expected: number }>;
  fx_conversion_vectors: Array<{
    name: string;
    amount_minor: number;
    from_currency: string;
    to_currency: string;
    fx_rate_e9: number;
    expected_base_minor: number;
  }>;
  date_clamping_vectors: Array<{
    name: string;
    year: number;
    month: number;
    day: number;
    expected: string;
  }>;
  cycle_bounds_vectors: Array<{
    name: string;
    reference_date: string;
    anchor_day: number;
    expected_start: string;
    expected_end: string;
  }>;
  occurrence_expansion_vectors: Array<{
    name: string;
    cycle_start: string;
    cycle_end: string;
    cadence: OccurrenceCadence;
    anchor_date: string | null;
    pay_day: number | null;
    expected_dates: string[];
  }>;
  deterministic_id_vectors: Array<
    | {
        name: string;
        kind: "cycle";
        user_scope: string;
        start_date: string;
        end_date: string;
        expected_uuid: string;
      }
    | {
        name: string;
        kind: "bill_instance";
        cycle_id: string;
        recurring_bill_id: string;
        occurrence_index: number;
        is_sinking_allocation: boolean;
        expected_uuid: string;
      }
    | {
        name: string;
        kind: "income_instance";
        cycle_id: string;
        income_source_id: string;
        occurrence_index: number;
        expected_uuid: string;
      }
  >;
  safe_to_spend_vectors: Array<{
    name: string;
    input: CycleSummaryInput;
    expected: CycleSummary;
  }>;
}

const vectorsPath = path.resolve(__dirname, "../../../../../spec/golden-vectors.json");
const vectors = JSON.parse(readFileSync(vectorsPath, "utf8")) as GoldenVectors;

describe("Golden Vectors Parity (TypeScript)", () => {
  it("matches Saldo deterministic UUIDv5 namespace", () => {
    expect(SALDO_NAMESPACE_UUID).toBe(vectors.saldo_namespace_uuid);
  });

  describe("floorDiv", () => {
    for (const v of vectors.floor_div_vectors) {
      it(v.name, () => {
        expect(floorDiv(v.a, v.b)).toBe(v.expected);
      });
    }
  });

  describe("convertToBaseMinor (fx_rate_e9 + BigInt + round_half_even)", () => {
    for (const v of vectors.fx_conversion_vectors) {
      it(v.name, () => {
        expect(
          convertToBaseMinor(v.amount_minor, v.from_currency, v.to_currency, v.fx_rate_e9),
        ).toBe(v.expected_base_minor);
      });
    }
  });

  describe("clampDay", () => {
    for (const v of vectors.date_clamping_vectors) {
      it(v.name, () => {
        expect(clampDay(v.year, v.month, v.day)).toBe(v.expected);
      });
    }
  });

  describe("monthlyCycleBounds", () => {
    for (const v of vectors.cycle_bounds_vectors) {
      it(v.name, () => {
        const bounds = monthlyCycleBounds(v.reference_date, v.anchor_day);
        expect(bounds.start_date).toBe(v.expected_start);
        expect(bounds.end_date).toBe(v.expected_end);
      });
    }
  });

  describe("expandOccurrencesInCycle", () => {
    for (const v of vectors.occurrence_expansion_vectors) {
      it(v.name, () => {
        const dates = expandOccurrencesInCycle(
          v.cycle_start,
          v.cycle_end,
          v.cadence,
          v.anchor_date,
          v.pay_day,
        );
        expect(dates).toEqual(v.expected_dates);
      });
    }
  });

  describe("deterministic UUIDv5 IDs", () => {
    for (const v of vectors.deterministic_id_vectors) {
      it(v.name, () => {
        if (v.kind === "cycle") {
          expect(deterministicCycleId(v.user_scope, v.start_date, v.end_date)).toBe(
            v.expected_uuid,
          );
        } else if (v.kind === "bill_instance") {
          expect(
            deterministicBillInstanceId(
              v.cycle_id,
              v.recurring_bill_id,
              v.occurrence_index,
              v.is_sinking_allocation,
            ),
          ).toBe(v.expected_uuid);
        } else {
          expect(
            deterministicIncomeInstanceId(v.cycle_id, v.income_source_id, v.occurrence_index),
          ).toBe(v.expected_uuid);
        }
      });
    }
  });

  describe("computeCycleSummary", () => {
    for (const v of vectors.safe_to_spend_vectors) {
      it(v.name, () => {
        expect(computeCycleSummary(v.input)).toEqual(v.expected);
      });
    }
  });

  describe("formatMinorUnits & runtime integer guards", () => {
    it("formats signed minor units with Unicode minus U+2212 and zero floats", () => {
      expect(formatMinorUnits(425050, "THB", { showCurrencyCode: true })).toBe("4,250.50 THB");
      expect(formatMinorUnits(-42000, "THB", { showCurrencyCode: true })).toBe("\u2212420.00 THB");
      expect(formatMinorUnits(10000, "JPY", { showPositiveSign: true })).toBe("+10,000");
      expect(formatMinorUnits(12345, "KWD")).toBe("12.345");
    });

    it("rejects non-integer floating-point money inputs", () => {
      expect(() => convertToBaseMinor(12.34, "THB", "THB", 1_000_000_000)).toThrow(RangeError);
    });
  });
});
