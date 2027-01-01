/**
 * 날짜·주차·월·분기 및 타임존 규칙의 단일 원천 (순수 도메인 계층).
 *
 * Next.js / Firebase / 브라우저 API에 의존하지 않으며,
 * 서버와 클라이언트 모두 동일한 달력·KST 기준을 사용하도록 통일한다.
 */

export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const WEEK_PATTERN = /^\d{4}-W\d{2}$/;
export const MONTH_PATTERN = /^\d{4}-\d{2}$/;
export const QUARTER_PATTERN = /^\d{4}-Q[1-4]$/;
export const DEFAULT_TIME_ZONE = "Asia/Seoul";

export function resolveAppTimeZone(): string {
  if (typeof process !== "undefined" && process.env) {
    return (
      process.env.PLNA_WIDGET_TIMEZONE ||
      process.env.DIGEST_TIMEZONE ||
      DEFAULT_TIME_ZONE
    );
  }
  return DEFAULT_TIME_ZONE;
}

/** 주어진 타임존 기준의 'YYYY-MM-DD'. 서버가 UTC여도 한국 날짜를 얻기 위해 필요하다. */
export function dateStringInTimeZone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  }
}

/** 앱 기준 타임존(기본 Asia/Seoul)의 오늘 'YYYY-MM-DD'. */
export function todayInAppTimeZone(now = new Date()): string {
  return dateStringInTimeZone(now, resolveAppTimeZone());
}

/** Date를 로컬 달력 기준 'YYYY-MM-DD' 형태로 변환. */
export function toDateString(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 'YYYY-MM-DD'를 로컬 자정 Date로 파싱. 타임존 보정 없이 달력상의 날짜만 다룬다. */
export function parseDateString(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function isDateString(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function isWeekString(value: unknown): value is string {
  return typeof value === "string" && WEEK_PATTERN.test(value);
}

export function isMonthString(value: unknown): value is string {
  if (typeof value !== "string" || !MONTH_PATTERN.test(value)) return false;
  const month = Number(value.slice(5, 7));
  return month >= 1 && month <= 12;
}

export function isQuarterString(value: unknown): value is string {
  return typeof value === "string" && QUARTER_PATTERN.test(value);
}

/** 'YYYY-MM-DD'를 UTC 달력 기준으로 days만큼 이동한다. */
export function shiftDateString(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}

/** 'YYYY-MM-DD'에서 분기 문자열('YYYY-Qn')을 계산한다. */
export function quarterStringFromDate(date: string): string {
  const month = Number(date.slice(5, 7));
  return `${date.slice(0, 4)}-Q${Math.floor((month - 1) / 3) + 1}`;
}

/** ISO 주차 문자열 반환 ('YYYY-Www'). 주는 월요일 시작 (ISO 8601). */
export function getISOWeekString(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/** 해당 ISO 주차의 월요일 Date 반환. */
export function getWeekMonday(weekStr: string): Date {
  const [yearStr, weekPart] = weekStr.split("-W");
  const year = parseInt(yearStr, 10);
  const week = parseInt(weekPart, 10);
  const jan4 = new Date(year, 0, 4);
  const dayOfWeek = jan4.getDay() || 7;
  const monday = new Date(jan4);
  monday.setDate(jan4.getDate() - dayOfWeek + 1 + (week - 1) * 7);
  return monday;
}

/** 해당 ISO 주차의 월~일 7일 Date 배열 반환. */
export function getWeekDatesFromStr(weekStr: string): Date[] {
  const monday = getWeekMonday(weekStr);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });
}

/** ISO 주차를 delta만큼 이동. */
export function shiftWeek(weekStr: string, delta: number): string {
  const monday = getWeekMonday(weekStr);
  monday.setDate(monday.getDate() + delta * 7);
  return getISOWeekString(monday);
}

/** 주차를 '3/2 ~ 3/8' 형태로 표시. */
export function formatWeekLabel(weekStr: string): string {
  const dates = getWeekDatesFromStr(weekStr);
  const mon = dates[0];
  const sun = dates[6];
  return `${mon.getMonth() + 1}/${mon.getDate()} ~ ${sun.getMonth() + 1}/${sun.getDate()}`;
}

export function currentWeekInAppTimeZone(now = new Date()): string {
  return getISOWeekString(parseDateString(todayInAppTimeZone(now)));
}

export function currentMonthInAppTimeZone(now = new Date()): string {
  return todayInAppTimeZone(now).slice(0, 7);
}

export function currentQuarterInAppTimeZone(now = new Date()): string {
  return quarterStringFromDate(todayInAppTimeZone(now));
}
