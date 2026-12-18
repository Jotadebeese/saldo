package ledger

type IncomeStatus string

const (
	IncomeExpected IncomeStatus = "expected"
	IncomeReceived IncomeStatus = "received"
	IncomeSkipped  IncomeStatus = "skipped"
)

type BillStatus string

const (
	BillPending BillStatus = "pending"
	BillPaid    BillStatus = "paid"
	BillSkipped BillStatus = "skipped"
)

type TransactionType string

const (
	TxExpense TransactionType = "expense"
	TxIncome  TransactionType = "income"
)

type OccurrenceCadence string

const (
	CadenceMonthly  OccurrenceCadence = "monthly"
	CadenceBiweekly OccurrenceCadence = "biweekly"
	CadenceWeekly   OccurrenceCadence = "weekly"
)

type IncomeInstanceInput struct {
	ExpectedBaseMinor int64        `json:"expected_base_minor"`
	ActualBaseMinor   *int64       `json:"actual_base_minor"`
	Status            IncomeStatus `json:"status"`
}

type BillInstanceInput struct {
	ExpectedBaseMinor          int64      `json:"expected_base_minor"`
	ActualBaseMinor            *int64     `json:"actual_base_minor"`
	SinkingReserveAppliedMinor int64      `json:"sinking_reserve_applied_minor"`
	IsSinkingAllocation        bool       `json:"is_sinking_allocation"`
	Status                     BillStatus `json:"status"`
}

type TransactionInput struct {
	Type            TransactionType `json:"type"`
	OccurredOn      string          `json:"occurred_on"`
	BaseAmountMinor int64           `json:"base_amount_minor"`
}

type CycleSummaryInput struct {
	CycleStart         string                `json:"cycle_start"`
	CycleEnd           string                `json:"cycle_end"`
	AsOf               string                `json:"as_of"`
	WeekStartDay       int                   `json:"week_start_day"`
	BaseCurrency       string                `json:"base_currency"`
	SavingsTargetMinor int64                 `json:"savings_target_minor"`
	IncomeInstances    []IncomeInstanceInput `json:"income_instances"`
	BillInstances      []BillInstanceInput   `json:"bill_instances"`
	Transactions       []TransactionInput    `json:"transactions"`
}

type CycleSummary struct {
	CycleStart              string `json:"cycle_start"`
	CycleEnd                string `json:"cycle_end"`
	AsOf                    string `json:"as_of"`
	BaseCurrency            string `json:"base_currency"`
	TotalIncomeMinor        int64  `json:"total_income_minor"`
	ConfirmedIncomeMinor    int64  `json:"confirmed_income_minor"`
	ExpectedIncomeMinor     int64  `json:"expected_income_minor"`
	TotalVaultMinor         int64  `json:"total_vault_minor"`
	PaidVaultMinor          int64  `json:"paid_vault_minor"`
	PendingVaultMinor       int64  `json:"pending_vault_minor"`
	SavingsTargetMinor      int64  `json:"savings_target_minor"`
	TotalDiscretionaryMinor int64  `json:"total_discretionary_minor"`
	PriorWeeksSpendMinor    int64  `json:"prior_weeks_spend_minor"`
	ThisWeekSpendMinor      int64  `json:"this_week_spend_minor"`
	CycleFreePoolMinor      int64  `json:"cycle_free_pool_minor"`
	CycleFreeRemainingMinor int64  `json:"cycle_free_remaining_minor"`
	WeekStartPoolMinor      int64  `json:"week_start_pool_minor"`
	WeekAllowanceMinor      int64  `json:"week_allowance_minor"`
	WeekRemainingMinor      int64  `json:"week_remaining_minor"`
	DailyPaceMinor          int64  `json:"daily_pace_minor"`
	IsWeekOverCap           bool   `json:"is_week_over_cap"`
	IsCycleDeficit          bool   `json:"is_cycle_deficit"`
	WeekIndex               int    `json:"week_index"`
	TotalWeeks              int    `json:"total_weeks"`
	WeekStart               string `json:"week_start"`
	WeekEnd                 string `json:"week_end"`
	WeekDaysTotal           int    `json:"week_days_total"`
	WeekDaysRemaining       int    `json:"week_days_remaining"`
	CycleDaysTotal          int    `json:"cycle_days_total"`
	CycleDaysRemaining      int    `json:"cycle_days_remaining"`
}

type WeekSlice struct {
	Index     int
	StartDate string
	EndDate   string
	Days      int
}

type CycleBounds struct {
	StartDate string
	EndDate   string
}
