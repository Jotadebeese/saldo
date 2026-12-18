package ledger

import (
	"fmt"
	"strconv"
)

type CivilDate struct {
	Year  int
	Month int // 1..12
	Day   int // 1..31
}

func IsLeapYear(year int) bool {
	return (year%4 == 0 && year%100 != 0) || year%400 == 0
}

func DaysInMonth(year, month int) (int, error) {
	if month < 1 || month > 12 {
		return 0, fmt.Errorf("month must be 1..12, got %d", month)
	}
	switch month {
	case 2:
		if IsLeapYear(year) {
			return 29, nil
		}
		return 28, nil
	case 4, 6, 9, 11:
		return 30, nil
	default:
		return 31, nil
	}
}

func FormatCivilDate(year, month, day int) string {
	return fmt.Sprintf("%04d-%02d-%02d", year, month, day)
}

func ParseCivilDate(iso string) (CivilDate, error) {
	if len(iso) != 10 || iso[4] != '-' || iso[7] != '-' {
		return CivilDate{}, fmt.Errorf("invalid civil date %q (expected YYYY-MM-DD)", iso)
	}
	year, err := strconv.Atoi(iso[0:4])
	if err != nil {
		return CivilDate{}, fmt.Errorf("invalid year in %q", iso)
	}
	month, err := strconv.Atoi(iso[5:7])
	if err != nil {
		return CivilDate{}, fmt.Errorf("invalid month in %q", iso)
	}
	day, err := strconv.Atoi(iso[8:10])
	if err != nil {
		return CivilDate{}, fmt.Errorf("invalid day in %q", iso)
	}
	maxDay, err := DaysInMonth(year, month)
	if err != nil || day < 1 || day > maxDay {
		return CivilDate{}, fmt.Errorf("nonexistent civil calendar date %q", iso)
	}
	return CivilDate{Year: year, Month: month, Day: day}, nil
}

func ClampDay(year, month, day int) (string, error) {
	if day < 1 || day > 31 {
		return "", fmt.Errorf("day must be 1..31, got %d", day)
	}
	maxDay, err := DaysInMonth(year, month)
	if err != nil {
		return "", err
	}
	if day > maxDay {
		day = maxDay
	}
	return FormatCivilDate(year, month, day), nil
}

// DaysFromCivil implements Howard Hinnant's proleptic Gregorian days-since-1970-01-01.
func DaysFromCivil(year, month, day int) int64 {
	y := int64(year)
	m := int64(month)
	d := int64(day)
	if m <= 2 {
		y--
	}
	var era int64
	if y >= 0 {
		era = y / 400
	} else {
		era = (y - 399) / 400
	}
	yoe := y - era*400
	var mAdj int64
	if m > 2 {
		mAdj = m - 3
	} else {
		mAdj = m + 9
	}
	doy := (153*mAdj+2)/5 + d - 1
	doe := yoe*365 + yoe/4 - yoe/100 + doy
	return era*146097 + doe - 719468
}

func CivilFromDays(z int64) CivilDate {
	shifted := z + 719468
	var era int64
	if shifted >= 0 {
		era = shifted / 146097
	} else {
		era = (shifted - 146096) / 146097
	}
	doe := shifted - era*146097
	yoe := (doe - doe/1460 + doe/36524 - doe/146096) / 365
	y := yoe + era*400
	doy := doe - (365*yoe + yoe/4 - yoe/100)
	mp := (5*doy + 2) / 153
	d := doy - (153*mp+2)/5 + 1
	var m int64
	if mp < 10 {
		m = mp + 3
	} else {
		m = mp - 9
	}
	if m <= 2 {
		y++
	}
	return CivilDate{Year: int(y), Month: int(m), Day: int(d)}
}

func ToEpochDay(iso string) (int64, error) {
	parts, err := ParseCivilDate(iso)
	if err != nil {
		return 0, err
	}
	return DaysFromCivil(parts.Year, parts.Month, parts.Day), nil
}

func FromEpochDay(epochDay int64) string {
	parts := CivilFromDays(epochDay)
	return FormatCivilDate(parts.Year, parts.Month, parts.Day)
}

func AddDays(iso string, deltaDays int64) (string, error) {
	e, err := ToEpochDay(iso)
	if err != nil {
		return "", err
	}
	return FromEpochDay(e + deltaDays), nil
}

func DiffDays(from, to string) (int64, error) {
	a, err := ToEpochDay(from)
	if err != nil {
		return 0, err
	}
	b, err := ToEpochDay(to)
	if err != nil {
		return 0, err
	}
	return b - a, nil
}

// DayOfWeek returns 0 = Sunday, 1 = Monday .. 6 = Saturday.
func DayOfWeek(iso string) (int, error) {
	d, err := ToEpochDay(iso)
	if err != nil {
		return 0, err
	}
	return int((((d + 4) % 7) + 7) % 7), nil
}

func addCalendarMonth(year, month, delta int) (int, int) {
	zeroIndexed := int64(year)*12 + int64(month-1) + int64(delta)
	nextYear, _ := FloorDiv(zeroIndexed, 12)
	nextMonth := zeroIndexed - nextYear*12 + 1
	return int(nextYear), int(nextMonth)
}

func MonthlyCycleBounds(referenceDate string, anchorDay int) (CycleBounds, error) {
	if anchorDay < 1 || anchorDay > 31 {
		return CycleBounds{}, fmt.Errorf("anchorDay must be 1..31, got %d", anchorDay)
	}
	ref, err := ParseCivilDate(referenceDate)
	if err != nil {
		return CycleBounds{}, err
	}
	anchorThisMonth, err := ClampDay(ref.Year, ref.Month, anchorDay)
	if err != nil {
		return CycleBounds{}, err
	}
	refEpoch := DaysFromCivil(ref.Year, ref.Month, ref.Day)
	anchorEpoch, _ := ToEpochDay(anchorThisMonth)

	if refEpoch >= anchorEpoch {
		ny, nm := addCalendarMonth(ref.Year, ref.Month, 1)
		nextAnchor, err := ClampDay(ny, nm, anchorDay)
		if err != nil {
			return CycleBounds{}, err
		}
		end, err := AddDays(nextAnchor, -1)
		if err != nil {
			return CycleBounds{}, err
		}
		return CycleBounds{StartDate: anchorThisMonth, EndDate: end}, nil
	}

	py, pm := addCalendarMonth(ref.Year, ref.Month, -1)
	start, err := ClampDay(py, pm, anchorDay)
	if err != nil {
		return CycleBounds{}, err
	}
	end, err := AddDays(anchorThisMonth, -1)
	if err != nil {
		return CycleBounds{}, err
	}
	return CycleBounds{StartDate: start, EndDate: end}, nil
}

func ExpandOccurrencesInCycle(
	cycleStart, cycleEnd string,
	cadence OccurrenceCadence,
	anchorDate *string,
	payDay *int,
) ([]string, error) {
	startDay, err := ToEpochDay(cycleStart)
	if err != nil {
		return nil, err
	}
	endDay, err := ToEpochDay(cycleEnd)
	if err != nil {
		return nil, err
	}
	if endDay < startDay {
		return nil, fmt.Errorf("cycleEnd (%s) before cycleStart (%s)", cycleEnd, cycleStart)
	}

	if cadence == CadenceWeekly || cadence == CadenceBiweekly {
		if anchorDate == nil || *anchorDate == "" {
			return nil, fmt.Errorf("anchorDate is required for %s cadence", cadence)
		}
		step := int64(14)
		if cadence == CadenceWeekly {
			step = 7
		}
		anchorEpoch, err := ToEpochDay(*anchorDate)
		if err != nil {
			return nil, err
		}
		var current int64
		if anchorEpoch >= startDay {
			current = anchorEpoch
		} else {
			stepsBehind, err := FloorDiv(startDay-anchorEpoch+step-1, step)
			if err != nil {
				return nil, err
			}
			current = anchorEpoch + stepsBehind*step
		}
		dates := []string{}
		for current <= endDay {
			if current >= startDay {
				dates = append(dates, FromEpochDay(current))
			}
			current += step
		}
		return dates, nil
	}

	if payDay == nil || *payDay < 1 || *payDay > 31 {
		return nil, fmt.Errorf("payDay (1..31) is required for monthly cadence")
	}

	startParts, _ := ParseCivilDate(cycleStart)
	endParts, _ := ParseCivilDate(cycleEnd)
	dates := []string{}

	cy, cm := startParts.Year, startParts.Month
	for cy < endParts.Year || (cy == endParts.Year && cm <= endParts.Month) {
		cand, err := ClampDay(cy, cm, *payDay)
		if err != nil {
			return nil, err
		}
		candDay, _ := ToEpochDay(cand)
		if candDay >= startDay && candDay <= endDay {
			dates = append(dates, cand)
		}
		cy, cm = addCalendarMonth(cy, cm, 1)
	}
	return dates, nil
}

func PartitionCycleWeeks(cycleStart, cycleEnd string, weekStartDay int) ([]WeekSlice, error) {
	if weekStartDay < 0 || weekStartDay > 6 {
		return nil, fmt.Errorf("weekStartDay must be 0..6, got %d", weekStartDay)
	}
	startEpoch, err := ToEpochDay(cycleStart)
	if err != nil {
		return nil, err
	}
	endEpoch, err := ToEpochDay(cycleEnd)
	if err != nil {
		return nil, err
	}
	if endEpoch < startEpoch {
		return nil, fmt.Errorf("cycleEnd (%s) before cycleStart (%s)", cycleEnd, cycleStart)
	}

	weeks := []WeekSlice{}
	cursor := startEpoch
	idx := 1

	for cursor <= endEpoch {
		dow := int((((cursor + 4) % 7) + 7) % 7)
		offsetFromStart := (dow - weekStartDay + 7) % 7
		daysToWeekEnd := int64(6 - offsetFromStart)
		sliceEnd := cursor + daysToWeekEnd
		if sliceEnd > endEpoch {
			sliceEnd = endEpoch
		}
		weeks = append(weeks, WeekSlice{
			Index:     idx,
			StartDate: FromEpochDay(cursor),
			EndDate:   FromEpochDay(sliceEnd),
			Days:      int(sliceEnd - cursor + 1),
		})
		cursor = sliceEnd + 1
		idx++
	}
	return weeks, nil
}

func FindWeekWindow(weeks []WeekSlice, asOf string) (WeekSlice, error) {
	target, err := ToEpochDay(asOf)
	if err != nil {
		return WeekSlice{}, err
	}
	for _, w := range weeks {
		ws, _ := ToEpochDay(w.StartDate)
		we, _ := ToEpochDay(w.EndDate)
		if target >= ws && target <= we {
			return w, nil
		}
	}
	return WeekSlice{}, fmt.Errorf("asOf (%s) falls outside cycle bounds", asOf)
}
