import type { Firestore } from "firebase-admin/firestore";

import type { FirestoreDocRow } from "@/lib/firebase/normalize";
import { GOAL_LINK_FIELDS, type GoalLinkField, type GoalLinks } from "@/lib/goal-links";

import {
  batchUpdateDocs,
  countCollection,
  createDoc,
  deleteDocById,
  docExists,
  mergeDoc,
  queryCollection,
} from "./firestore-collection";

export type PeriodGoalTable = "weekly_goals" | "monthly_goals" | "quarterly_goals";

export async function findPeriodGoals(
  table: PeriodGoalTable,
  periodField: "week" | "month" | "quarter",
  period: string,
  db?: Firestore,
): Promise<FirestoreDocRow[]> {
  return queryCollection(table, {
    filters: [{ field: periodField, op: "==", value: period }],
    orders: [{ field: "sort_order" }, { field: "created_at" }],
    db,
  });
}

export async function countPeriodGoals(
  table: PeriodGoalTable,
  periodField: "week" | "month" | "quarter",
  period: string,
  db?: Firestore,
): Promise<number> {
  return countCollection(table, {
    filters: [{ field: periodField, op: "==", value: period }],
    db,
  });
}

export async function verifyGoalLinkIds(
  links: GoalLinks,
  db?: Firestore,
): Promise<string | null> {
  for (const field of Object.keys(GOAL_LINK_FIELDS) as GoalLinkField[]) {
    const id = links[field];
    if (typeof id !== "string" || !id) continue;
    const exists = await docExists(GOAL_LINK_FIELDS[field], id, db);
    if (!exists) {
      return `${field}가 가리키는 목표(${id})를 찾을 수 없습니다.`;
    }
  }
  return null;
}

export async function insertPeriodGoal(
  table: PeriodGoalTable,
  row: Record<string, unknown>,
  db?: Firestore,
): Promise<FirestoreDocRow> {
  const now = new Date().toISOString();
  return createDoc(
    table,
    {
      completed: false,
      sort_order: 0,
      created_at: now,
      updated_at: now,
      ...row,
    },
    { db },
  );
}

export async function updatePeriodGoalDoc(
  table: PeriodGoalTable,
  id: string,
  updates: Record<string, unknown>,
  db?: Firestore,
): Promise<void> {
  await mergeDoc(table, id, { ...updates, updated_at: new Date().toISOString() }, db);
}

export async function deletePeriodGoalDoc(
  table: PeriodGoalTable,
  id: string,
  db?: Firestore,
): Promise<void> {
  await deleteDocById(table, id, db);
}

export async function batchReorderPillarGoals(
  table: "quarterly_goals" | "sub_goals",
  items: Array<{ id: string; pillar: string; sort_order: number }>,
  db?: Firestore,
): Promise<void> {
  const now = new Date().toISOString();
  await batchUpdateDocs(
    table,
    items.map((item) => ({
      id: String(item.id),
      data: { pillar: item.pillar, sort_order: item.sort_order, updated_at: now },
    })),
    db,
  );
}

export async function findActiveSubGoals(db?: Firestore): Promise<FirestoreDocRow[]> {
  return queryCollection("sub_goals", {
    filters: [{ field: "is_active", op: "==", value: true }],
    orders: [{ field: "pillar" }, { field: "sort_order" }, { field: "created_at" }],
    db,
  });
}

export async function countActiveSubGoalsByPillar(
  pillar: string,
  db?: Firestore,
): Promise<number> {
  return countCollection("sub_goals", {
    filters: [
      { field: "pillar", op: "==", value: pillar },
      { field: "is_active", op: "==", value: true },
    ],
    db,
  });
}

export async function insertSubGoal(
  row: Record<string, unknown>,
  db?: Firestore,
): Promise<FirestoreDocRow> {
  const now = new Date().toISOString();
  return createDoc(
    "sub_goals",
    {
      positioning: null,
      annual_target: null,
      quarterly_target: null,
      monthly_target: null,
      achievement_rate: 0,
      retrospective: null,
      deadline: null,
      daily_practice: null,
      weekly_practice: null,
      monthly_practice: null,
      practice_time: null,
      sort_order: 0,
      is_active: true,
      created_at: now,
      updated_at: now,
      ...row,
    },
    { db },
  );
}

export async function updateSubGoalDoc(
  id: string,
  updates: Record<string, unknown>,
  db?: Firestore,
): Promise<void> {
  await mergeDoc("sub_goals", id, { ...updates, updated_at: new Date().toISOString() }, db);
}

export async function findNumericLogsByTargetIds(
  targetIds: string[],
  db?: Firestore,
): Promise<FirestoreDocRow[]> {
  if (targetIds.length === 0) return [];
  return queryCollection("numeric_logs", {
    filters: [{ field: "target_id", op: "in", value: targetIds }],
    orders: [{ field: "date" }],
    db,
  });
}

export async function insertNumericLog(
  input: { target_id: string; date: string; value: number },
  db?: Firestore,
): Promise<FirestoreDocRow> {
  return createDoc(
    "numeric_logs",
    {
      ...input,
      notes: null,
      created_at: new Date().toISOString(),
    },
    { db },
  );
}
