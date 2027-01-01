/**
 * Firestore 문서 입출력 직렬화/역직렬화 공용 유틸리티.
 *
 * `firestore-store.ts`, `repositories/*`, `weekly-dashboard`가 동일한
 * Timestamp → 문자열 변환과 undefined 제거 규칙을 공유한다.
 */

export type FirestoreDocRow = Record<string, unknown> & { id: string };

export function sanitizeForFirestore(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitizeForFirestore);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, entryValue]) => entryValue !== undefined)
        .map(([key, entryValue]) => [key, sanitizeForFirestore(entryValue)]),
    );
  }

  return value;
}

export function isDateLikeField(key: string | undefined): boolean {
  return key === "date" || key === "deadline" || Boolean(key?.endsWith("_date"));
}

export function toFirestoreDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

  if (value && typeof value === "object" && "toDate" in value) {
    const toDate = (value as { toDate?: unknown }).toDate;
    if (typeof toDate === "function") {
      const date = toDate.call(value);
      return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
    }
  }

  return null;
}

export function normalizeFromFirestore(value: unknown, key?: string): unknown {
  const date = toFirestoreDate(value);
  if (date) return isDateLikeField(key) ? date.toISOString().slice(0, 10) : date.toISOString();

  if (Array.isArray(value)) {
    return value.map((entry) => normalizeFromFirestore(entry));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([entryKey, entryValue]) => [
        entryKey,
        normalizeFromFirestore(entryValue, entryKey),
      ]),
    );
  }

  return value;
}

export function rowFromFirestoreDoc<T extends Record<string, unknown> = FirestoreDocRow>(snapshotDoc: {
  id: string;
  data: () => Record<string, unknown>;
}): T & { id: string } {
  return {
    id: snapshotDoc.id,
    ...(normalizeFromFirestore(snapshotDoc.data()) as Record<string, unknown>),
  } as T & { id: string };
}
