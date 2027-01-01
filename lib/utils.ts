import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  formatWeekLabel,
  getISOWeekString,
  getWeekDatesFromStr,
  getWeekMonday,
  shiftWeek,
  toDateString,
} from "./domain/date";

export {
  formatWeekLabel,
  getISOWeekString,
  getWeekDatesFromStr,
  getWeekMonday,
  shiftWeek,
  toDateString,
};

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

function maxString(values: Array<string | null | undefined>) {
  return values.filter((value): value is string => Boolean(value)).sort().at(-1) ?? null;
}

function dateToWeek(date: string | null | undefined) {
  return date ? getISOWeekString(new Date(`${date}T00:00:00`)) : null;
}

export function resolveLatestDailyDashboardWeek({
  latestLogDate,
  latestJournalDate,
  latestTodoDate,
}: {
  latestLogDate?: string | null;
  latestJournalDate?: string | null;
  latestTodoDate?: string | null;
}) {
  return maxString([
    dateToWeek(latestLogDate),
    dateToWeek(latestJournalDate),
    dateToWeek(latestTodoDate),
  ]);
}

export function resolveLatestDashboardWeek({
  latestLogDate,
  latestJournalDate,
  latestTodoDate,
  latestGoalWeek,
  latestReflectionWeek,
  fallbackDate = new Date(),
}: {
  latestLogDate?: string | null;
  latestJournalDate?: string | null;
  latestTodoDate?: string | null;
  latestGoalWeek?: string | null;
  latestReflectionWeek?: string | null;
  fallbackDate?: Date;
}) {
  const latestDailyWeek = resolveLatestDailyDashboardWeek({
    latestLogDate,
    latestJournalDate,
    latestTodoDate,
  });

  if (latestDailyWeek) return latestDailyWeek;

  return maxString([latestGoalWeek, latestReflectionWeek]) ?? getISOWeekString(fallbackDate);
}
