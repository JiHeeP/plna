import type { Firestore } from "firebase-admin/firestore";

import type { FirestoreDocRow } from "@/lib/firebase/normalize";

import {
  batchUpdateDocs,
  createDoc,
  mergeDoc,
  queryCollection,
  type RepoFilter,
} from "./firestore-collection";

export async function findHabits(
  options: { activeOnly?: boolean; db?: Firestore } = {},
): Promise<FirestoreDocRow[]> {
  const filters: RepoFilter[] = options.activeOnly
    ? [{ field: "is_active", op: "==", value: true }]
    : [];
  return queryCollection("daily_habits", {
    filters,
    orders: [{ field: "sort_order" }],
    db: options.db,
  });
}

export async function findCompletedHabitLogsByDate(
  date: string,
  db?: Firestore,
): Promise<FirestoreDocRow[]> {
  return queryCollection("habit_logs", {
    filters: [
      { field: "date", op: "==", value: date },
      { field: "completed", op: "==", value: true },
    ],
    db,
  });
}

export async function findHabitLogsByDateRange(
  options: { start?: string | null; end?: string | null; completedOnly?: boolean; db?: Firestore },
): Promise<FirestoreDocRow[]> {
  const filters: RepoFilter[] = [];
  const hasDateRange = Boolean(options.start || options.end);
  if (options.completedOnly && !hasDateRange) {
    filters.push({ field: "completed", op: "==", value: true });
  }
  if (options.start) {
    filters.push({ field: "date", op: ">=", value: options.start });
  }
  if (options.end) {
    filters.push({ field: "date", op: "<=", value: options.end });
  }
  const rows = await queryCollection("habit_logs", {
    filters,
    orders: [{ field: "date" }],
    db: options.db,
  });
  return options.completedOnly && hasDateRange
    ? rows.filter((row) => row.completed === true)
    : rows;
}

export async function insertHabit(
  input: { name: string; name_en: string; category: string; sort_order: number },
  db?: Firestore,
): Promise<FirestoreDocRow> {
  return createDoc(
    "daily_habits",
    {
      ...input,
      is_active: true,
      created_at: new Date().toISOString(),
    },
    { db },
  );
}

export async function updateHabitOrder(ids: string[], db?: Firestore): Promise<void> {
  await batchUpdateDocs(
    "daily_habits",
    ids.map((id, index) => ({ id, data: { sort_order: index + 1 } })),
    db,
  );
}

export async function softDeleteHabit(id: string, db?: Firestore): Promise<void> {
  await mergeDoc("daily_habits", id, { is_active: false }, db);
}
