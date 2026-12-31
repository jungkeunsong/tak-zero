export type RankingPeriod = 'daily' | 'weekly';

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const VALID_CYCLE_HOURS = new Set([1, 2, 3, 4, 6, 8, 12, 24]);

export const DEFAULT_TIME_ATTACK_HOURS = 3;

export function normalizeTimeAttackHours(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (Number.isInteger(num) && VALID_CYCLE_HOURS.has(num)) {
    return num;
  }
  return DEFAULT_TIME_ATTACK_HOURS;
}

export interface PeriodInfo {
  period: RankingPeriod;
  periodKey: string;
  previousPeriodKey: string;
  label: string;
  previousLabel: string;
  startsAt: string;
  nextResetAt: string;
  cycleHours?: number;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toKstShiftedDate(nowMs: number): Date {
  return new Date(nowMs + KST_OFFSET_MS);
}

function kstMidnightToUtcMs(year: number, monthIndex: number, day: number): number {
  return Date.UTC(year, monthIndex, day, 0, 0, 0, 0) - KST_OFFSET_MS;
}

function getIsoWeekParts(shifted: Date): { isoYear: number; isoWeek: number; mondayUtcMs: number } {
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();
  const dow = (shifted.getUTCDay() + 6) % 7;

  const mondayDate = new Date(Date.UTC(year, month, day - dow));
  const thursdayDate = new Date(Date.UTC(year, month, day - dow + 3));

  const isoYear = thursdayDate.getUTCFullYear();
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4Dow = (jan4.getUTCDay() + 6) % 7;
  const week1Monday = new Date(Date.UTC(isoYear, 0, 4 - jan4Dow));

  const isoWeek = 1 + Math.round((mondayDate.getTime() - week1Monday.getTime()) / (7 * DAY_MS));
  const mondayUtcMs = mondayDate.getTime() - KST_OFFSET_MS;

  return { isoYear, isoWeek, mondayUtcMs };
}

export function getDailyPeriodInfo(
  nowMs: number = Date.now(),
  cycleHoursInput: number = DEFAULT_TIME_ATTACK_HOURS,
): PeriodInfo {
  const cycleHours = normalizeTimeAttackHours(cycleHoursInput);
  const shifted = toKstShiftedDate(nowMs);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();

  if (cycleHours === 24) {
    const startsAtMs = kstMidnightToUtcMs(year, month, day);
    const nextResetAtMs = startsAtMs + DAY_MS;
    const prevShifted = toKstShiftedDate(startsAtMs - DAY_MS);

    const periodKey = `${year}-${pad2(month + 1)}-${pad2(day)}`;
    const previousPeriodKey = `${prevShifted.getUTCFullYear()}-${pad2(prevShifted.getUTCMonth() + 1)}-${pad2(prevShifted.getUTCDate())}`;

    return {
      period: 'daily',
      periodKey,
      previousPeriodKey,
      label: `${month + 1}월 ${day}일 · 오늘의 종목`,
      previousLabel: `${prevShifted.getUTCMonth() + 1}월 ${prevShifted.getUTCDate()}일 · 어제 종목`,
      startsAt: new Date(startsAtMs).toISOString(),
      nextResetAt: new Date(nextResetAtMs).toISOString(),
      cycleHours: 24,
    };
  }

  const slotHour = Math.floor(shifted.getUTCHours() / cycleHours) * cycleHours;
  const nextSlotHour = slotHour + cycleHours;
  const startsAtMs = kstMidnightToUtcMs(year, month, day) + slotHour * HOUR_MS;
  const nextResetAtMs = startsAtMs + cycleHours * HOUR_MS;

  const prevShifted = toKstShiftedDate(startsAtMs - cycleHours * HOUR_MS);
  const prevYear = prevShifted.getUTCFullYear();
  const prevMonth = prevShifted.getUTCMonth();
  const prevDay = prevShifted.getUTCDate();
  const prevSlotHour = Math.floor(prevShifted.getUTCHours() / cycleHours) * cycleHours;
  const prevNextSlotHour = prevSlotHour + cycleHours;

  const periodKey = `${year}-${pad2(month + 1)}-${pad2(day)}-H${pad2(slotHour)}`;
  const previousPeriodKey = `${prevYear}-${pad2(prevMonth + 1)}-${pad2(prevDay)}-H${pad2(prevSlotHour)}`;

  return {
    period: 'daily',
    periodKey,
    previousPeriodKey,
    label: `${month + 1}/${day} ${pad2(slotHour)}:00~${pad2(nextSlotHour)}:00 라운드`,
    previousLabel: `${prevMonth + 1}/${prevDay} ${pad2(prevSlotHour)}:00~${pad2(prevNextSlotHour)}:00 라운드`,
    startsAt: new Date(startsAtMs).toISOString(),
    nextResetAt: new Date(nextResetAtMs).toISOString(),
    cycleHours,
  };
}

export function getWeeklyPeriodInfo(nowMs: number = Date.now()): PeriodInfo {
  const shifted = toKstShiftedDate(nowMs);
  const { isoYear, isoWeek, mondayUtcMs } = getIsoWeekParts(shifted);
  const nextResetAtMs = mondayUtcMs + 7 * DAY_MS;

  const prevParts = getIsoWeekParts(toKstShiftedDate(mondayUtcMs - DAY_MS));
  const periodKey = `${isoYear}-W${pad2(isoWeek)}`;
  const previousPeriodKey = `${prevParts.isoYear}-W${pad2(prevParts.isoWeek)}`;

  const mondayShifted = toKstShiftedDate(mondayUtcMs);
  const sundayShifted = toKstShiftedDate(nextResetAtMs - DAY_MS);
  const label = `${isoYear}년 ${isoWeek}주차 (${mondayShifted.getUTCMonth() + 1}/${mondayShifted.getUTCDate()}~${sundayShifted.getUTCMonth() + 1}/${sundayShifted.getUTCDate()})`;

  const prevMon = toKstShiftedDate(prevParts.mondayUtcMs);
  const prevSun = toKstShiftedDate(prevParts.mondayUtcMs + 6 * DAY_MS);
  const previousLabel = `${prevParts.isoYear}년 ${prevParts.isoWeek}주차 (${prevMon.getUTCMonth() + 1}/${prevMon.getUTCDate()}~${prevSun.getUTCMonth() + 1}/${prevSun.getUTCDate()})`;

  return {
    period: 'weekly',
    periodKey,
    previousPeriodKey,
    label,
    previousLabel,
    startsAt: new Date(mondayUtcMs).toISOString(),
    nextResetAt: new Date(nextResetAtMs).toISOString(),
  };
}
