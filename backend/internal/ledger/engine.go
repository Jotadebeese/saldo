package ledger

import (
	"fmt"
	"math/big"
	"strings"
)

// ComputeCycleSummary computes deterministic Safe-to-Spend metrics matching
// apps/web/src/lib/ledger-engine/engine.ts and spec/golden-vectors.json.
func ComputeCycleSummary(in CycleSummaryInput) (CycleSummary, error) {
	cycleStartEpoch, err := ToEpochDay(in.CycleStart)
	if err != nil {
		return CycleSummary{}, err
	}
	cycleEndEpoch, err := ToEpochDay(in.CycleEnd)
	if err != nil {
		return CycleSummary{}, err
	}
	asOfEpoch, err := ToEpochDay(in.AsOf)
	if err != nil {
		return CycleSummary{}, err
	}
	if cycleEndEpoch < cycleStartEpoch {
		return CycleSummary{}, fmt.Errorf("cycle_end (%s) before cycle_start (%s)", in.CycleEnd, in.CycleStart)
	}
	if asOfEpoch < cycleStartEpoch || asOfEpoch > cycleEndEpoch {
		return CycleSummary{}, fmt.Errorf("as_of (%s) must fall within [%s, %s]", in.AsOf, in.CycleStart, in.CycleEnd)
	}
	if in.SavingsTargetMinor < 0 {
		return CycleSummary{}, fmt.Errorf("savings_target_minor must be >= 0, got %d", in.SavingsTargetMinor)
	}

	weeks, err := PartitionCycleWeeks(in.CycleStart, in.CycleEnd, in.WeekStartDay)
	if err != nil {
		return CycleSummary{}, err
	}
	activeWeek, err := FindWeekWindow(weeks, in.AsOf)
	if err != nil {
		return CycleSummary{}, err
	}
	weekStartEpoch, _ := ToEpochDay(activeWeek.StartDate)
	weekEndEpoch, _ := ToEpochDay(activeWeek.EndDate)

	// 1. Total Cycle Income (I)
	var confirmedIncome int64
	var expectedIncome int64

	for _, inc := range in.IncomeInstances {
		if inc.Status == IncomeSkipped {
			continue
		}
		if inc.Status == IncomeReceived {
			actual := inc.ExpectedBaseMinor
			if inc.ActualBaseMinor != nil {
				actual = *inc.ActualBaseMinor
			}
			confirmedIncome += actual
		} else {
			expectedIncome += inc.ExpectedBaseMinor
		}
	}

	// Ad-hoc income transactions + discretionary expenses
	var totalDiscretionary int64
	var priorWeeksSpend int64
	var thisWeekSpend int64

	for _, tx := range in.Transactions {
		txEpoch, err := ToEpochDay(tx.OccurredOn)
		if err != nil {
			return CycleSummary{}, err
		}
		if txEpoch < cycleStartEpoch || txEpoch > cycleEndEpoch {
			continue
		}
		if tx.Type == TxIncome {
			confirmedIncome += tx.BaseAmountMinor
		} else {
			totalDiscretionary += tx.BaseAmountMinor
			if txEpoch < weekStartEpoch {
				priorWeeksSpend += tx.BaseAmountMinor
			} else if txEpoch <= weekEndEpoch {
				thisWeekSpend += tx.BaseAmountMinor
			}
		}
	}

	totalIncome := confirmedIncome + expectedIncome

	// 2. Total Vault Obligations (V)
	var paidVault int64
	var pendingVault int64

	for _, bill := range in.BillInstances {
		if bill.Status == BillSkipped {
			continue
		}
		billCost := bill.ExpectedBaseMinor
		if bill.Status == BillPaid && bill.ActualBaseMinor != nil {
			billCost = *bill.ActualBaseMinor
		}
		netImpact := billCost
		if !bill.IsSinkingAllocation {
			netImpact = billCost - bill.SinkingReserveAppliedMinor
		}
		if bill.Status == BillPaid {
			paidVault += netImpact
		} else {
			pendingVault += netImpact
		}
	}

	totalVault := paidVault + pendingVault + in.SavingsTargetMinor

	// 3-6. Free Pool, Weekly Safe-to-Spend (A_week), Remaining (R_week), Daily Pace (P_daily)
	cycleFreePool := totalIncome - totalVault
	cycleFreeRemaining := cycleFreePool - totalDiscretionary
	weekStartPool := cycleFreePool - priorWeeksSpend

	cycleDaysTotal := int(cycleEndEpoch - cycleStartEpoch + 1)
	cycleDaysRemaining := int(cycleEndEpoch - asOfEpoch + 1)
	weekDaysTotal := activeWeek.Days
	weekDaysRemaining := int(weekEndEpoch - asOfEpoch + 1)
	daysFromWeekStart := cycleEndEpoch - weekStartEpoch + 1

	var weekAllowance int64
	if weekStartPool >= 0 {
		num := new(big.Int).Mul(big.NewInt(weekStartPool), big.NewInt(int64(weekDaysTotal)))
		q, err := FloorDivBig(num, big.NewInt(daysFromWeekStart))
		if err != nil {
			return CycleSummary{}, err
		}
		if !q.IsInt64() {
			return CycleSummary{}, fmt.Errorf("week_allowance_minor overflows int64")
		}
		weekAllowance = q.Int64()
	}

	weekRemaining := weekAllowance - thisWeekSpend
	var dailyPace int64
	if weekRemaining > 0 {
		p, err := FloorDiv(weekRemaining, int64(weekDaysRemaining))
		if err != nil {
			return CycleSummary{}, err
		}
		dailyPace = p
	}

	return CycleSummary{
		CycleStart:              in.CycleStart,
		CycleEnd:                in.CycleEnd,
		AsOf:                    in.AsOf,
		BaseCurrency:            strings.ToUpper(in.BaseCurrency),
		TotalIncomeMinor:        totalIncome,
		ConfirmedIncomeMinor:    confirmedIncome,
		ExpectedIncomeMinor:     expectedIncome,
		TotalVaultMinor:         totalVault,
		PaidVaultMinor:          paidVault,
		PendingVaultMinor:       pendingVault,
		SavingsTargetMinor:      in.SavingsTargetMinor,
		TotalDiscretionaryMinor: totalDiscretionary,
		PriorWeeksSpendMinor:    priorWeeksSpend,
		ThisWeekSpendMinor:      thisWeekSpend,
		CycleFreePoolMinor:      cycleFreePool,
		CycleFreeRemainingMinor: cycleFreeRemaining,
		WeekStartPoolMinor:      weekStartPool,
		WeekAllowanceMinor:      weekAllowance,
		WeekRemainingMinor:      weekRemaining,
		DailyPaceMinor:          dailyPace,
		IsWeekOverCap:           weekRemaining < 0,
		IsCycleDeficit:          cycleFreeRemaining < 0,
		WeekIndex:               activeWeek.Index,
		TotalWeeks:              len(weeks),
		WeekStart:               activeWeek.StartDate,
		WeekEnd:                 activeWeek.EndDate,
		WeekDaysTotal:           weekDaysTotal,
		WeekDaysRemaining:       weekDaysRemaining,
		CycleDaysTotal:          cycleDaysTotal,
		CycleDaysRemaining:      cycleDaysRemaining,
	}, nil
}
