import { getFirestore, type Firestore, type WhereFilterOp } from "firebase-admin/firestore";

import {
  rowFromFirestoreDoc,
  sanitizeForFirestore,
  type FirestoreDocRow,
} from "@/lib/firebase/normalize";
import { getFirebaseAdminApp } from "@/lib/firebase/server";

export type RepoFilter = {
  field: string;
  op: WhereFilterOp;
  value: unknown;
};

export type RepoOrder = {
  field: string;
  direction?: "asc" | "desc";
};

export function getAdminDb(db?: Firestore): Firestore {
  return db ?? getFirestore(getFirebaseAdminApp());
}

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

export function sortRows<T extends Record<string, unknown>>(
  rows: T[],
  orders: RepoOrder[],
): T[] {
  if (orders.length === 0) return rows;
  return [...rows].sort((left, right) => {
    for (const order of orders) {
      const diff = compareValues(left[order.field], right[order.field]);
      if (diff !== 0) return order.direction === "desc" ? -diff : diff;
    }
    return 0;
  });
}

export async function queryCollection<T extends FirestoreDocRow = FirestoreDocRow>(
  collectionName: string,
  options: {
    filters?: RepoFilter[];
    orders?: RepoOrder[];
    limit?: number;
    db?: Firestore;
  } = {},
): Promise<T[]> {
  const db = getAdminDb(options.db);
  let query: FirebaseFirestore.Query = db.collection(collectionName);

  for (const filter of options.filters ?? []) {
    query = query.where(filter.field, filter.op, filter.value);
  }

  const snapshot = await query.get();
  let rows = snapshot.docs.map((doc) => rowFromFirestoreDoc<T>(doc));

  if (options.orders && options.orders.length > 0) {
    rows = sortRows(rows, options.orders);
  }

  if (options.limit != null) {
    rows = rows.slice(0, options.limit);
  }

  return rows;
}

export async function countCollection(
  collectionName: string,
  options: { filters?: RepoFilter[]; db?: Firestore } = {},
): Promise<number> {
  const db = getAdminDb(options.db);
  let query: FirebaseFirestore.Query = db.collection(collectionName);

  for (const filter of options.filters ?? []) {
    query = query.where(filter.field, filter.op, filter.value);
  }

  const snapshot = await query.count().get();
  return snapshot.data().count;
}

export async function docExists(
  collectionName: string,
  id: string,
  db?: Firestore,
): Promise<boolean> {
  const adminDb = getAdminDb(db);
  const direct = await adminDb.collection(collectionName).doc(id).get();
  if (direct.exists) return true;
  // 레거시 문서 중 doc.id와 필드 id가 다를 경우를 위한 폴백
  const byField = await adminDb.collection(collectionName).where("id", "==", id).limit(1).get();
  return !byField.empty;
}

export async function getDocById<T extends FirestoreDocRow = FirestoreDocRow>(
  collectionName: string,
  id: string,
  db?: Firestore,
): Promise<T | null> {
  const adminDb = getAdminDb(db);
  const snapshot = await adminDb.collection(collectionName).doc(id).get();
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  if (!data) return null;
  return rowFromFirestoreDoc<T>({ id: snapshot.id, data: () => data });
}

export async function createDoc<T extends FirestoreDocRow = FirestoreDocRow>(
  collectionName: string,
  data: Record<string, unknown>,
  options: { id?: string; db?: Firestore } = {},
): Promise<T> {
  const db = getAdminDb(options.db);
  const collectionRef = db.collection(collectionName);
  const explicitId = options.id ?? (data.id != null ? String(data.id) : undefined);
  const docRef = explicitId ? collectionRef.doc(explicitId) : collectionRef.doc();
  const id = explicitId || docRef.id;
  const row = { ...data, id };
  await docRef.set(sanitizeForFirestore(row) as Record<string, unknown>);
  return row as T;
}

export async function mergeDoc(
  collectionName: string,
  id: string,
  data: Record<string, unknown>,
  db?: Firestore,
): Promise<void> {
  const adminDb = getAdminDb(db);
  await adminDb
    .collection(collectionName)
    .doc(id)
    .set(sanitizeForFirestore({ ...data, id }) as Record<string, unknown>, { merge: true });
}

export async function deleteDocById(
  collectionName: string,
  id: string,
  db?: Firestore,
): Promise<void> {
  const adminDb = getAdminDb(db);
  await adminDb.collection(collectionName).doc(id).delete();
}

export async function batchUpdateDocs(
  collectionName: string,
  items: Array<{ id: string; data: Record<string, unknown> }>,
  db?: Firestore,
): Promise<void> {
  const adminDb = getAdminDb(db);
  for (let start = 0; start < items.length; start += 500) {
    const batch = adminDb.batch();
    for (const item of items.slice(start, start + 500)) {
      batch.update(
        adminDb.collection(collectionName).doc(item.id),
        sanitizeForFirestore(item.data) as Record<string, unknown>,
      );
    }
    await batch.commit();
  }
}
