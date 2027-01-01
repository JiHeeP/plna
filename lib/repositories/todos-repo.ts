import type { Firestore } from "firebase-admin/firestore";

import type { FirestoreDocRow } from "@/lib/firebase/normalize";

import { queryCollection } from "./firestore-collection";

export async function findTodosByDate(date: string, db?: Firestore): Promise<FirestoreDocRow[]> {
  return queryCollection("daily_todos", {
    filters: [{ field: "date", op: "==", value: date }],
    orders: [{ field: "sort_order" }, { field: "created_at" }],
    db,
  });
}

export async function findTodosByDateRange(
  from: string,
  to: string,
  db?: Firestore,
): Promise<FirestoreDocRow[]> {
  return queryCollection("daily_todos", {
    filters: [
      { field: "date", op: ">=", value: from },
      { field: "date", op: "<=", value: to },
    ],
    orders: [{ field: "date" }, { field: "sort_order" }],
    db,
  });
}
