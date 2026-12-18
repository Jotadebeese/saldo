package ledger_test

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"testing"

	"github.com/jotadebeese/saldo/backend/internal/ledger"
)

type goldenVectors struct {
	SchemaVersion      int    `json:"schema_version"`
	SaldoNamespaceUUID string `json:"saldo_namespace_uuid"`
	FloorDivVectors    []struct {
		Name     string `json:"name"`
		A        int64  `json:"a"`
		B        int64  `json:"b"`
		Expected int64  `json:"expected"`
	} `json:"floor_div_vectors"`
	FXConversionVectors []struct {
		Name              string `json:"name"`
		AmountMinor       int64  `json:"amount_minor"`
		FromCurrency      string `json:"from_currency"`
		ToCurrency        string `json:"to_currency"`
		FXRateE9          int64  `json:"fx_rate_e9"`
		ExpectedBaseMinor int64  `json:"expected_base_minor"`
	} `json:"fx_conversion_vectors"`
	DateClampingVectors []struct {
		Name     string `json:"name"`
		Year     int    `json:"year"`
		Month    int    `json:"month"`
		Day      int    `json:"day"`
		Expected string `json:"expected"`
	} `json:"date_clamping_vectors"`
	CycleBoundsVectors []struct {
		Name          string `json:"name"`
		ReferenceDate string `json:"reference_date"`
		AnchorDay     int    `json:"anchor_day"`
		ExpectedStart string `json:"expected_start"`
		ExpectedEnd   string `json:"expected_end"`
	} `json:"cycle_bounds_vectors"`
	OccurrenceExpansionVectors []struct {
		Name          string                   `json:"name"`
		CycleStart    string                   `json:"cycle_start"`
		CycleEnd      string                   `json:"cycle_end"`
		Cadence       ledger.OccurrenceCadence `json:"cadence"`
		AnchorDate    *string                  `json:"anchor_date"`
		PayDay        *int                     `json:"pay_day"`
		ExpectedDates []string                 `json:"expected_dates"`
	} `json:"occurrence_expansion_vectors"`
	DeterministicIDVectors []struct {
		Name                string `json:"name"`
		Kind                string `json:"kind"`
		UserScope           string `json:"user_scope"`
		StartDate           string `json:"start_date"`
		EndDate             string `json:"end_date"`
		CycleID             string `json:"cycle_id"`
		RecurringBillID     string `json:"recurring_bill_id"`
		IncomeSourceID      string `json:"income_source_id"`
		OccurrenceIndex     int    `json:"occurrence_index"`
		IsSinkingAllocation bool   `json:"is_sinking_allocation"`
		ExpectedUUID        string `json:"expected_uuid"`
	} `json:"deterministic_id_vectors"`
	SafeToSpendVectors []struct {
		Name     string                   `json:"name"`
		Input    ledger.CycleSummaryInput `json:"input"`
		Expected ledger.CycleSummary      `json:"expected"`
	} `json:"safe_to_spend_vectors"`
}

func loadGoldenVectors(t *testing.T) goldenVectors {
	t.Helper()
	p := filepath.Join("..", "..", "..", "spec", "golden-vectors.json")
	raw, err := os.ReadFile(p)
	if err != nil {
		t.Fatalf("read golden vectors: %v", err)
	}
	var v goldenVectors
	if err := json.Unmarshal(raw, &v); err != nil {
		t.Fatalf("parse golden vectors: %v", err)
	}
	return v
}

func TestGoldenVectorsParity(t *testing.T) {
	v := loadGoldenVectors(t)

	if ledger.SaldoNamespaceUUID != v.SaldoNamespaceUUID {
		t.Fatalf("namespace mismatch: got %s want %s", ledger.SaldoNamespaceUUID, v.SaldoNamespaceUUID)
	}

	t.Run("floor_div", func(t *testing.T) {
		for _, tc := range v.FloorDivVectors {
			t.Run(tc.Name, func(t *testing.T) {
				got, err := ledger.FloorDiv(tc.A, tc.B)
				if err != nil {
					t.Fatalf("unexpected err: %v", err)
				}
				if got != tc.Expected {
					t.Fatalf("FloorDiv(%d, %d) = %d, want %d", tc.A, tc.B, got, tc.Expected)
				}
			})
		}
	})

	t.Run("fx_conversion", func(t *testing.T) {
		for _, tc := range v.FXConversionVectors {
			t.Run(tc.Name, func(t *testing.T) {
				got, err := ledger.ConvertToBaseMinor(tc.AmountMinor, tc.FromCurrency, tc.ToCurrency, tc.FXRateE9)
				if err != nil {
					t.Fatalf("unexpected err: %v", err)
				}
				if got != tc.ExpectedBaseMinor {
					t.Fatalf("got %d, want %d", got, tc.ExpectedBaseMinor)
				}
			})
		}
	})

	t.Run("date_clamping", func(t *testing.T) {
		for _, tc := range v.DateClampingVectors {
			t.Run(tc.Name, func(t *testing.T) {
				got, err := ledger.ClampDay(tc.Year, tc.Month, tc.Day)
				if err != nil {
					t.Fatalf("unexpected err: %v", err)
				}
				if got != tc.Expected {
					t.Fatalf("got %s, want %s", got, tc.Expected)
				}
			})
		}
	})

	t.Run("cycle_bounds", func(t *testing.T) {
		for _, tc := range v.CycleBoundsVectors {
			t.Run(tc.Name, func(t *testing.T) {
				got, err := ledger.MonthlyCycleBounds(tc.ReferenceDate, tc.AnchorDay)
				if err != nil {
					t.Fatalf("unexpected err: %v", err)
				}
				if got.StartDate != tc.ExpectedStart || got.EndDate != tc.ExpectedEnd {
					t.Fatalf("got [%s, %s], want [%s, %s]", got.StartDate, got.EndDate, tc.ExpectedStart, tc.ExpectedEnd)
				}
			})
		}
	})

	t.Run("occurrence_expansion", func(t *testing.T) {
		for _, tc := range v.OccurrenceExpansionVectors {
			t.Run(tc.Name, func(t *testing.T) {
				got, err := ledger.ExpandOccurrencesInCycle(
					tc.CycleStart,
					tc.CycleEnd,
					tc.Cadence,
					tc.AnchorDate,
					tc.PayDay,
				)
				if err != nil {
					t.Fatalf("unexpected err: %v", err)
				}
				if !reflect.DeepEqual(got, tc.ExpectedDates) {
					t.Fatalf("got %v, want %v", got, tc.ExpectedDates)
				}
			})
		}
	})

	t.Run("deterministic_ids", func(t *testing.T) {
		for _, tc := range v.DeterministicIDVectors {
			t.Run(tc.Name, func(t *testing.T) {
				var got string
				var err error
				switch tc.Kind {
				case "cycle":
					got, err = ledger.DeterministicCycleID(tc.UserScope, tc.StartDate, tc.EndDate)
				case "bill_instance":
					got, err = ledger.DeterministicBillInstanceID(
						tc.CycleID,
						tc.RecurringBillID,
						tc.OccurrenceIndex,
						tc.IsSinkingAllocation,
					)
				case "income_instance":
					got, err = ledger.DeterministicIncomeInstanceID(
						tc.CycleID,
						tc.IncomeSourceID,
						tc.OccurrenceIndex,
					)
				default:
					t.Fatalf("unknown id kind %q", tc.Kind)
				}
				if err != nil {
					t.Fatalf("unexpected err: %v", err)
				}
				if got != tc.ExpectedUUID {
					t.Fatalf("got %s, want %s", got, tc.ExpectedUUID)
				}
			})
		}
	})

	t.Run("safe_to_spend", func(t *testing.T) {
		for _, tc := range v.SafeToSpendVectors {
			t.Run(tc.Name, func(t *testing.T) {
				got, err := ledger.ComputeCycleSummary(tc.Input)
				if err != nil {
					t.Fatalf("unexpected err: %v", err)
				}
				if !reflect.DeepEqual(got, tc.Expected) {
					t.Fatalf("mismatch:\ngot:  %+v\nwant: %+v", got, tc.Expected)
				}
			})
		}
	})
}
