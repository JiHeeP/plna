import { getFirestore } from "firebase-admin/firestore";

import {
  currentWeekInAppTimeZone,
  getWeekDatesFromStr,
  toDateString,
} from "@/lib/domain/date";
import { rowFromFirestoreDoc, type FirestoreDocRow } from "@/lib/firebase/normalize";
import { createQuotaAwareCache, isQuotaExceededError } from "@/lib/firebase/quota-cache";
import { getFirebaseAdminApp } from "@/lib/firebase/server";
import { normalizeTodoPillar } from "@/lib/todo-pillar";
import type { Pillar } from "@/lib/types";
import { resolveLatestDailyDashboardWeek, resolveLatestDashboardWeek } from "@/lib/utils";

export type DashboardWarning = { source: string; message: string };
export type DashboardCacheStatus = "hit" | "miss" | "quota-cooldown" | "quota-error";

export type DashboardDay = {
  date: string;
  habitRate: number;
  habitCompleted: number;
  habitTotal: number;
  todoCompleted: number;
  todoTotal: number;
  todos: Array<{ id: string; text: string; completed: boolean; pillar: Pillar | null }>;
  accomplishments: string;
  went_well: string;
  to_improve: string;
};

export type DashboardPayload = {
  week: string;
  dailyData: DashboardDay[];
  weeklyGoals: FirestoreDocRow[];
  reflection: FirestoreDocRow | null;
  warnings: DashboardWarning[];
};

const DASHBOARD_CACHE_TTL_MS = 30 * 1000;
const FIRESTORE_QUOTA_COOLDOWN_MS = 2 * 60 * 1000;

const dashboardCache = createQuotaAwareCache<DashboardPayload>({
  ttlMs: () => DASHBOARD_CACHE_TTL_MS,
  cooldownMs: FIRESTORE_QUOTA_COOLDOWN_MS,
});

export class DashboardQueryError extends Error {
  constructor(
    readonly source: string,
    readonly originalError: unknown,
  ) {
    super(originalError instanceof Error ? originalError.message : String(originalError));
  }
}

function latestDateValue(rows: FirestoreDocRow[]) {
  return (
    rows
      .map((row) => row.date)
      .filter((date): date is string => typeof date === "string")
      .sort()
      .at(-1) ?? null
  );
}

function compareValues(a: unknown, b: unknown) {
  if (a === b) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return String(a) < String(b) ? -1 : 1;
}

function compareBy(...fields: string[]) {
  return (left: FirestoreDocRow, right: FirestoreDocRow) => {
    for (const field of fields) {
      const compared = compareValues(left[field], right[field]);
      if (compared !== 0) return compared;
    }
    return 0;
  };
}

function rowTimestamp(row: FirestoreDocRow) {
  const value = row.updated_at ?? row.created_at ?? "";
  return typeof value === "string" ? value : String(value ?? "");
}

function latestRowsBy(rows: FirestoreDocRow[], keyFor: (row: FirestoreDocRow) => string | null) {
  const latest = new Map<string, FirestoreDocRow>();

  for (const row of rows) {
    const key = keyFor(row);
    if (!key) continue;

    const existing = latest.get(key);
    if (!existing || rowTimestamp(existing) <= rowTimestamp(row)) {
      latest.set(key, row);
    }
  }

  return [...latest.values()];
}

function emptyDashboardPayload(week: string, warnings: DashboardWarning[] = []): DashboardPayload {
  return {
    week,
    dailyData: getWeekDatesFromStr(week).map((date) => ({
      date: toDateString(date),
      habitRate: 0,
      habitCompleted: 0,
      habitTotal: 0,
      todoCompleted: 0,
      todoTotal: 0,
      todos: [],
      accomplishments: "",
      went_well: "",
      to_improve: "",
    })),
    weeklyGoals: [],
    reflection: null,
    warnings,
  };
}

async function querySource<T>(source: string, query: () => Promise<T>) {
  try {
    return await query();
  } catch (error) {
    throw new DashboardQueryError(source, error);
  }
}

function warningFromError(fallbackSource: string, error: unknown): DashboardWarning {
  if (error instanceof DashboardQueryError) {
    return { source: error.source, message: error.message };
  }
  return {
    source: fallbackSource,
    message: error instanceof Error ? error.message : String(error),
  };
}

function addWarning(warnings: DashboardWarning[], warning: DashboardWarning) {
  if (!warnings.some((entry) => entry.source === warning.source && entry.message === warning.message)) {
    warnings.push(warning);
  }
}

async function optionalQuery<T>(
  warnings: DashboardWarning[],
  source: string,
  fallback: T,
  query: () => Promise<T>,
) {
  try {
    return await query();
  } catch (error) {
    const warning = warningFromError(source, error);
    console.warn("Weekly dashboard partial query error:", warning.source, warning.message);
    addWarning(warnings, warning);
    return fallback;
  }
}

async function getLatestDate(db: FirebaseFirestore.Firestore, collectionName: string) {
  return querySource(collectionName, async () => {
    // date는 모두 'YYYY-MM-DD' 문자열(2026-11-17 전체 점검: 날짜형 0건)이라 한 번만 조회한다.
    const snapshot = await db
      .collection(collectionName)
      .where("date", ">=", "0000-00-00")
      .orderBy("date", "desc")
      .limit(1)
      .get();

    return latestDateValue(snapshot.docs.map((doc) => rowFromFirestoreDoc(doc)));
  });
}

async function getLatestWeek(db: FirebaseFirestore.Firestore, collectionName: string) {
  return querySource(collectionName, async () => {
    const snapshot = await db.collection(collectionName).orderBy("week", "desc").limit(1).get();
    return snapshot.docs[0] ? rowFromFirestoreDoc(snapshot.docs[0]).week : null;
  });
}

async function getRowsByDateRange(
  db: FirebaseFirestore.Firestore,
  collectionName: string,
  startDate: string,
  endDate: string,
) {
  return querySource(collectionName, async () => {
    const snapshot = await db
      .collection(collectionName)
      .where("date", ">=", startDate)
      .where("date", "<=", endDate)
      .get();

    return snapshot.docs.map((doc) => rowFromFirestoreDoc(doc));
  });
}

async function getWeeklyRows(db: FirebaseFirestore.Firestore, collectionName: string, week: string) {
  return querySource(collectionName, async () => {
    const snapshot = await db.collection(collectionName).where("week", "==", week).get();
    return snapshot.docs.map((doc) => rowFromFirestoreDoc(doc));
  });
}

async function getActiveHabits(db: FirebaseFirestore.Firestore) {
  return querySource("daily_habits", async () => {
    const snapshot = await db.collection("daily_habits").get();
    return snapshot.docs
      .map((doc) => rowFromFirestoreDoc(doc))
      .filter((habit) => habit.is_active === true)
      .sort(compareBy("sort_order", "created_at"));
  });
}

async function resolveDashboardWeek(
  db: FirebaseFirestore.Firestore,
  requestedWeek: string | null,
  warnings: DashboardWarning[],
) {
  if (requestedWeek) return requestedWeek;

  const [latestLogDate, latestJournalDate, latestTodoDate] = await Promise.all([
    optionalQuery(warnings, "habit_logs", null, () => getLatestDate(db, "habit_logs")),
    optionalQuery(warnings, "daily_journals", null, () => getLatestDate(db, "daily_journals")),
    optionalQuery(warnings, "daily_todos", null, () => getLatestDate(db, "daily_todos")),
  ]);

  const latestDailyWeek = resolveLatestDailyDashboardWeek({
    latestLogDate: typeof latestLogDate === "string" ? latestLogDate : null,
    latestJournalDate: typeof latestJournalDate === "string" ? latestJournalDate : null,
    latestTodoDate: typeof latestTodoDate === "string" ? latestTodoDate : null,
  });

  if (latestDailyWeek) return latestDailyWeek;

  const [latestGoalWeek, latestReflectionWeek] = await Promise.all([
    optionalQuery(warnings, "weekly_goals", null, () => getLatestWeek(db, "weekly_goals")),
    optionalQuery(warnings, "weekly_reflections", null, () => getLatestWeek(db, "weekly_reflections")),
  ]);

  return resolveLatestDashboardWeek({
    latestGoalWeek: typeof latestGoalWeek === "string" ? latestGoalWeek : null,
    latestReflectionWeek: typeof latestReflectionWeek === "string" ? latestReflectionWeek : null,
    fallbackDate: new Date(),
  });
}

export async function getWeeklyDashboardPayload(
  requestedWeek: string | null,
): Promise<{ payload: DashboardPayload; cacheStatus: DashboardCacheStatus }> {
  const fallbackWeek = requestedWeek || currentWeekInAppTimeZone();

  if (dashboardCache.isInCooldown()) {
    return {
      payload: emptyDashboardPayload(fallbackWeek, [
        {
          source: "firestore-quota",
          message: `Firestore quota retry cooldown active until ${new Date(dashboardCache.cooldownUntil()).toISOString()}`,
        },
      ]),
      cacheStatus: "quota-cooldown",
    };
  }

  const cacheKey = requestedWeek || "__latest__";
  const cachedPayload = dashboardCache.get(cacheKey);
  if (cachedPayload) {
    return { payload: cachedPayload, cacheStatus: "hit" };
  }

  const db = getFirestore(getFirebaseAdminApp());
  const warnings: DashboardWarning[] = [];
  const week = await optionalQuery(
    warnings,
    "weekly-dashboard-week",
    fallbackWeek,
    () => resolveDashboardWeek(db, requestedWeek, warnings),
  );

  const dates = getWeekDatesFromStr(week);
  const startDate = toDateString(dates[0]);
  const endDate = toDateString(dates[6]);

  const [habits, logs, journals, todos, weeklyGoals, reflections] = await Promise.all([
    optionalQuery(warnings, "daily_habits", [], () => getActiveHabits(db)),
    optionalQuery(warnings, "habit_logs", [], () => getRowsByDateRange(db, "habit_logs", startDate, endDate)),
    optionalQuery(warnings, "daily_journals", [], () =>
      getRowsByDateRange(db, "daily_journals", startDate, endDate),
    ),
    optionalQuery(warnings, "daily_todos", [], () => getRowsByDateRange(db, "daily_todos", startDate, endDate)),
    optionalQuery(warnings, "weekly_goals", [], () => getWeeklyRows(db, "weekly_goals", week)),
    optionalQuery(warnings, "weekly_reflections", [], () => getWeeklyRows(db, "weekly_reflections", week)),
  ]);

  const latestLogs = latestRowsBy(logs, (log) =>
    typeof log.habit_id === "string" && typeof log.date === "string"
      ? `${log.habit_id}:${log.date}`
      : null,
  );
  const journalsByDate = new Map(
    latestRowsBy(journals, (entry) => (typeof entry.date === "string" ? entry.date : null)).map(
      (entry) => [entry.date, entry],
    ),
  );
  const sortedTodos = todos.sort(compareBy("date", "sort_order", "created_at"));
  const sortedWeeklyGoals = weeklyGoals.sort(compareBy("sort_order", "created_at"));
  const reflection = reflections[0] ?? null;
  const totalHabitsPerDay = habits.length;

  const dailyData: DashboardDay[] = dates.map((d) => {
    const dateStr = toDateString(d);
    const dayLogs = latestLogs.filter((log) => log.date === dateStr && log.completed === true);
    const journal = journalsByDate.get(dateStr);
    const dayTodos = sortedTodos.filter((todo) => todo.date === dateStr);

    return {
      date: dateStr,
      habitRate:
        totalHabitsPerDay > 0 ? Math.round((dayLogs.length / totalHabitsPerDay) * 100) : 0,
      habitCompleted: dayLogs.length,
      habitTotal: totalHabitsPerDay,
      todoCompleted: dayTodos.filter((todo) => todo.completed === true).length,
      todoTotal: dayTodos.length,
      todos: dayTodos.map((todo) => ({
        id: String(todo.id),
        text: String(todo.text ?? ""),
        completed: todo.completed === true,
        pillar: normalizeTodoPillar(todo.pillar),
      })),
      accomplishments: String(journal?.accomplishments ?? ""),
      went_well: String(journal?.went_well ?? ""),
      to_improve: String(journal?.to_improve ?? ""),
    };
  });

  const payload: DashboardPayload = {
    week,
    dailyData,
    weeklyGoals: sortedWeeklyGoals,
    reflection,
    warnings,
  };

  if (warnings.some((warning) => isQuotaExceededError(warning.message))) {
    dashboardCache.markQuotaExceeded();
    return { payload, cacheStatus: "quota-error" };
  }

  dashboardCache.set(cacheKey, payload);
  return { payload, cacheStatus: "miss" };
}

export function resetWeeklyDashboardCacheForTests() {
  dashboardCache.clear();
}
