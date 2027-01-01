import type { Firestore } from "firebase-admin/firestore";

import { dailyDiaryDocId, dailyJournalDocId } from "@/lib/firebase/daily-record-writes";
import type { FirestoreDocRow } from "@/lib/firebase/normalize";

import {
  createDoc,
  getDocById,
  mergeDoc,
  queryCollection,
} from "./firestore-collection";

export async function findJournalByDate(
  date: string,
  db?: Firestore,
): Promise<FirestoreDocRow | null> {
  const direct = await getDocById("daily_journals", dailyJournalDocId(date), db);
  if (direct) return direct;
  const rows = await queryCollection("daily_journals", {
    filters: [{ field: "date", op: "==", value: date }],
    limit: 1,
    db,
  });
  return rows[0] ?? null;
}

export async function findJournalsByDateRange(
  from: string,
  to: string,
  db?: Firestore,
): Promise<FirestoreDocRow[]> {
  return queryCollection("daily_journals", {
    filters: [
      { field: "date", op: ">=", value: from },
      { field: "date", op: "<=", value: to },
    ],
    orders: [{ field: "date" }],
    db,
  });
}

export async function findDiaryByDate(
  date: string,
  db?: Firestore,
): Promise<FirestoreDocRow | null> {
  const direct = await getDocById("daily_diaries", dailyDiaryDocId(date), db);
  if (direct) return direct;
  const rows = await queryCollection("daily_diaries", {
    filters: [{ field: "date", op: "==", value: date }],
    limit: 1,
    db,
  });
  return rows[0] ?? null;
}

export async function findDiariesByDateRange(
  from: string,
  to: string,
  db?: Firestore,
): Promise<FirestoreDocRow[]> {
  return queryCollection("daily_diaries", {
    filters: [
      { field: "date", op: ">=", value: from },
      { field: "date", op: "<=", value: to },
    ],
    orders: [{ field: "date" }],
    db,
  });
}

export async function findWeeklyReflectionByWeek(
  week: string,
  db?: Firestore,
): Promise<FirestoreDocRow | null> {
  const rows = await queryCollection("weekly_reflections", {
    filters: [{ field: "week", op: "==", value: week }],
    limit: 1,
    db,
  });
  return rows[0] ?? null;
}

export async function findAllWeeklyReflections(db?: Firestore): Promise<FirestoreDocRow[]> {
  return queryCollection("weekly_reflections", { db });
}

export async function saveWeeklyReflection(
  input: { week: string; went_well: string; to_improve: string },
  db?: Firestore,
): Promise<FirestoreDocRow> {
  const now = new Date().toISOString();
  const existing = await findWeeklyReflectionByWeek(input.week, db);
  if (existing) {
    const updated = {
      ...existing,
      week: input.week,
      went_well: input.went_well,
      to_improve: input.to_improve,
      updated_at: now,
    };
    await mergeDoc(
      "weekly_reflections",
      existing.id,
      {
        week: input.week,
        went_well: input.went_well,
        to_improve: input.to_improve,
        updated_at: now,
      },
      db,
    );
    return updated;
  }

  return createDoc(
    "weekly_reflections",
    {
      week: input.week,
      went_well: input.went_well,
      to_improve: input.to_improve,
      created_at: now,
      updated_at: now,
    },
    { db },
  );
}
