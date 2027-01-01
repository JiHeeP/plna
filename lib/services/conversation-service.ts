import {
  deleteTopicDoc,
  findConversations,
  findTopics,
  insertConversation,
  insertTopic,
  updateTopicDoc,
} from "@/lib/repositories/conversations-repo";

export async function listConversations(filters: { search?: string; month?: string }) {
  return findConversations({
    search: filters.search || undefined,
    month: filters.month || undefined,
  });
}

export async function createConversation(input: {
  date: string;
  partner: string;
  context?: string;
  summary: string;
  went_well?: string;
  to_improve?: string;
  is_imported?: boolean;
  source_text?: string | null;
}) {
  return insertConversation({
    date: input.date,
    partner: input.partner,
    context: input.context || "",
    summary: input.summary,
    went_well: input.went_well || "",
    to_improve: input.to_improve || "",
    is_imported: Boolean(input.is_imported),
    source_text: input.source_text || null,
  });
}

export async function listTopics() {
  return findTopics();
}

export async function createTopic(input: {
  topic: string;
  category?: string | null;
  content?: string | null;
}) {
  return insertTopic({
    topic: input.topic,
    category: input.category || null,
    content: input.content || null,
  });
}

export async function updateTopicContent(id: string, content: string) {
  return updateTopicDoc(id, content);
}

export async function deleteTopic(id: string) {
  await deleteTopicDoc(id);
}
