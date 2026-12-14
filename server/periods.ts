export type RankingPeriod = 'daily' | 'weekly';

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface PeriodInfo {
  period: RankingPeriod;
  periodKey: string;
  previousPeriodKey: string;
  label: string;
  previousLabel: string;
  startsAt: string;
  nextResetAt: string;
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

export function getDailyPeriodInfo(nowMs: number = Date.now()): PeriodInfo {
  const shifted = toKstShiftedDate(nowMs);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth();
  const day = shifted.getUTCDate();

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
