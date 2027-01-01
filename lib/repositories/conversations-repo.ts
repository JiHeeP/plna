import type { Firestore } from "firebase-admin/firestore";

import type { FirestoreDocRow } from "@/lib/firebase/normalize";

import {
  countCollection,
  createDoc,
  deleteDocById,
  getDocById,
  mergeDoc,
  queryCollection,
  type RepoFilter,
} from "./firestore-collection";

export async function findConversations(
  options: { month?: string; search?: string; from?: string; to?: string; db?: Firestore } = {},
): Promise<FirestoreDocRow[]> {
  const filters: RepoFilter[] = [];

  if (options.month) {
    const startDate = new Date(`${options.month}-01`);
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + 1);
    filters.push({ field: "date", op: ">=", value: startDate.toISOString().split("T")[0] });
    filters.push({ field: "date", op: "<", value: endDate.toISOString().split("T")[0] });
  } else {
    if (options.from) filters.push({ field: "date", op: ">=", value: options.from });
    if (options.to) filters.push({ field: "date", op: "<=", value: options.to });
  }

  let rows = await queryCollection("conversations", {
    filters,
    orders: [{ field: "date", direction: options.from || options.to ? "asc" : "desc" }],
    db: options.db,
  });

  if (options.search) {
    const needle = options.search.toLowerCase();
    rows = rows.filter((row) =>
      ["partner", "summary", "went_well", "to_improve"].some((field) =>
        String(row[field] ?? "").toLowerCase().includes(needle),
      ),
    );
  }

  return rows;
}

export async function insertConversation(
  input: {
    date: string;
    partner: string;
    context: string;
    summary: string;
    went_well: string;
    to_improve: string;
    is_imported: boolean;
    source_text: string | null;
  },
  db?: Firestore,
): Promise<FirestoreDocRow> {
  return createDoc(
    "conversations",
    {
      ...input,
      created_at: new Date().toISOString(),
    },
    { db },
  );
}

export async function findTopics(db?: Firestore): Promise<FirestoreDocRow[]> {
  return queryCollection("conversation_topics", {
    orders: [{ field: "created_at", direction: "desc" }],
    db,
  });
}

export async function countTopics(db?: Firestore): Promise<number> {
  return countCollection("conversation_topics", { db });
}

export async function insertTopic(
  input: { topic: string; category: string | null; content: string | null },
  db?: Firestore,
): Promise<FirestoreDocRow> {
  return createDoc(
    "conversation_topics",
    {
      ...input,
      used_count: 0,
      source_conversation_id: null,
      created_at: new Date().toISOString(),
    },
    { db },
  );
}

export async function updateTopicDoc(
  id: string,
  content: string,
  db?: Firestore,
): Promise<FirestoreDocRow | null> {
  await mergeDoc("conversation_topics", id, { content }, db);
  return getDocById("conversation_topics", id, db);
}

export async function deleteTopicDoc(id: string, db?: Firestore): Promise<void> {
  await deleteDocById("conversation_topics", id, db);
}
