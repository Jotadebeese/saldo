import { floorDiv } from "./math";
import type { CivilDate, CycleBounds, OccurrenceCadence, WeekSlice } from "./types";

const CIVIL_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface CivilParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month < 1 || month > 12) {
    throw new RangeError(`month must be 1..12, got ${month}`);
  }
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

export function formatCivilDate(year: number, month: number, day: number): CivilDate {
  const y = String(year).padStart(4, "0");
  const m = String(month).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseCivilDate(iso: CivilDate): CivilParts {
  const match = CIVIL_DATE_RE.exec(iso);
  if (!match) {
    throw new RangeError(`Invalid civil date (expected YYYY-MM-DD): ${iso}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new RangeError(`Nonexistent civil calendar date: ${iso}`);
  }
  return { year, month, day };
}

export function clampDay(year: number, month: number, day: number): CivilDate {
  if (day < 1 || day > 31) {
    throw new RangeError(`day must be 1..31, got ${day}`);
  }
  const clamped = Math.min(day, daysInMonth(year, month));
  return formatCivilDate(year, month, clamped);
}

/**
 * Howard Hinnant's proleptic Gregorian days-since-1970-01-01 algorithm.
 * Pure integer math: zero JS Date timezone drift across browsers/zones.
 */
export function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.trunc((y >= 0 ? y : y - 399) / 400);
  const yoe = y - era * 400; // [0, 399]
  const mAdj = month + (month > 2 ? -3 : 9); // [0, 11]
  const doy = Math.trunc((153 * mAdj + 2) / 5) + day - 1; // [0, 365]
  const doe = yoe * 365 + Math.trunc(yoe / 4) - Math.trunc(yoe / 100) + doy; // [0, 146096]
  return era * 146097 + doe - 719468;
}

export function civilFromDays(z: number): CivilParts {
  const shifted = z + 719468;
  const era = Math.trunc((shifted >= 0 ? shifted : shifted - 146096) / 146097);
  const doe = shifted - era * 146097; // [0, 146096]
  const yoe = Math.trunc(
    (doe - Math.trunc(doe / 1460) + Math.trunc(doe / 36524) - Math.trunc(doe / 146096)) / 365,
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.trunc(yoe / 4) - Math.trunc(yoe / 100));
  const mp = Math.trunc((5 * doy + 2) / 153);
  const day = doy - Math.trunc((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  const year = y + (month <= 2 ? 1 : 0);
  return { year, month, day };
}

export function toEpochDay(iso: CivilDate): number {
  const { year, month, day } = parseCivilDate(iso);
  return daysFromCivil(year, month, day);
}

export function fromEpochDay(epochDay: number): CivilDate {
  const { year, month, day } = civilFromDays(epochDay);
  return formatCivilDate(year, month, day);
}

export function addDays(iso: CivilDate, deltaDays: number): CivilDate {
  return fromEpochDay(toEpochDay(iso) + deltaDays);
}

export function diffDays(from: CivilDate, to: CivilDate): number {
  return toEpochDay(to) - toEpochDay(from);
}

/**
 * Day of week where 0 = Sunday, 1 = Monday .. 6 = Saturday.
 * 1970-01-01 (epochDay 0) was a Thursday (4).
 */
export function dayOfWeek(iso: CivilDate): number {
  const d = toEpochDay(iso);
  return (((d + 4) % 7) + 7) % 7;
}

function addCalendarMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const zeroIndexed = year * 12 + (month - 1) + delta;
  const nextYear = floorDiv(zeroIndexed, 12);
  const nextMonth = zeroIndexed - nextYear * 12 + 1;
  return { year: nextYear, month: nextMonth };
}

/**
 * Computes contiguous, gap-free monthly billing cycle bounds containing referenceDate.
 */
export function monthlyCycleBounds(referenceDate: CivilDate, anchorDay: number): CycleBounds {
  if (anchorDay < 1 || anchorDay > 31) {
    throw new RangeError(`anchorDay must be 1..31, got ${anchorDay}`);
  }
  const ref = parseCivilDate(referenceDate);
  const anchorThisMonth = clampDay(ref.year, ref.month, anchorDay);

  if (toEpochDay(referenceDate) >= toEpochDay(anchorThisMonth)) {
    const next = addCalendarMonth(ref.year, ref.month, 1);
    const nextAnchor = clampDay(next.year, next.month, anchorDay);
    return {
      start_date: anchorThisMonth,
      end_date: addDays(nextAnchor, -1),
    };
  }

  const prev = addCalendarMonth(ref.year, ref.month, -1);
  return {
    start_date: clampDay(prev.year, prev.month, anchorDay),
    end_date: addDays(anchorThisMonth, -1),
  };
}

/**
 * Expands scheduled monthly, biweekly (14d), or weekly (7d) occurrence dates
 * falling inside inclusive [cycleStart, cycleEnd].
 */
export function expandOccurrencesInCycle(
  cycleStart: CivilDate,
  cycleEnd: CivilDate,
  cadence: OccurrenceCadence,
  anchorDate: CivilDate | null,
  payDay: number | null,
): CivilDate[] {
  const startDay = toEpochDay(cycleStart);
  const endDay = toEpochDay(cycleEnd);
  if (endDay < startDay) {
    throw new RangeError(`cycleEnd (${cycleEnd}) before cycleStart (${cycleStart})`);
  }

  if (cadence === "weekly" || cadence === "biweekly") {
    if (!anchorDate) {
      throw new RangeError(`anchorDate is required for ${cadence} cadence`);
    }
    const step = cadence === "weekly" ? 7 : 14;
    const anchorEpoch = toEpochDay(anchorDate);
    let current: number;
    if (anchorEpoch >= startDay) {
      current = anchorEpoch;
    } else {
      const stepsBehind = floorDiv(startDay - anchorEpoch + step - 1, step);
      current = anchorEpoch + stepsBehind * step;
    }

    const dates: CivilDate[] = [];
    while (current <= endDay) {
      if (current >= startDay) {
        dates.push(fromEpochDay(current));
      }
      current += step;
    }
    return dates;
  }

  if (payDay === null || payDay < 1 || payDay > 31) {
    throw new RangeError(`payDay (1..31) is required for monthly cadence`);
  }

  const startParts = parseCivilDate(cycleStart);
  const endParts = parseCivilDate(cycleEnd);
  const dates: CivilDate[] = [];

  let cursorYear = startParts.year;
  let cursorMonth = startParts.month;
  while (cursorYear < endParts.year || (cursorYear === endParts.year && cursorMonth <= endParts.month)) {
    const candidate = clampDay(cursorYear, cursorMonth, payDay);
    const candidateDay = toEpochDay(candidate);
    if (candidateDay >= startDay && candidateDay <= endDay) {
      dates.push(candidate);
    }
    const next = addCalendarMonth(cursorYear, cursorMonth, 1);
    cursorYear = next.year;
    cursorMonth = next.month;
  }

  return dates;
}

/**
 * Partitions inclusive [cycleStart, cycleEnd] into contiguous week slices
 * aligned to weekStartDay (0=Sun..6=Sat), clamped cleanly to cycle bounds.
 */
export function partitionCycleWeeks(
  cycleStart: CivilDate,
  cycleEnd: CivilDate,
  weekStartDay: number,
): WeekSlice[] {
  if (weekStartDay < 0 || weekStartDay > 6) {
    throw new RangeError(`weekStartDay must be 0..6, got ${weekStartDay}`);
  }
  const startEpoch = toEpochDay(cycleStart);
  const endEpoch = toEpochDay(cycleEnd);
  if (endEpoch < startEpoch) {
    throw new RangeError(`cycleEnd (${cycleEnd}) before cycleStart (${cycleStart})`);
  }

  const weeks: WeekSlice[] = [];
  let cursor = startEpoch;
  let index = 1;

  while (cursor <= endEpoch) {
    const dow = (((cursor + 4) % 7) + 7) % 7;
    const offsetFromStart = (dow - weekStartDay + 7) % 7;
    const daysToWeekEnd = 6 - offsetFromStart;
    const sliceEnd = Math.min(cursor + daysToWeekEnd, endEpoch);
    weeks.push({
      index,
      start_date: fromEpochDay(cursor),
      end_date: fromEpochDay(sliceEnd),
      days: sliceEnd - cursor + 1,
    });
    cursor = sliceEnd + 1;
    index += 1;
  }

  return weeks;
}

export function findWeekWindow(weeks: readonly WeekSlice[], asOf: CivilDate): WeekSlice {
  const target = toEpochDay(asOf);
  for (const w of weeks) {
    if (target >= toEpochDay(w.start_date) && target <= toEpochDay(w.end_date)) {
      return w;
    }
  }
  throw new RangeError(`asOf (${asOf}) falls outside cycle bounds`);
}
