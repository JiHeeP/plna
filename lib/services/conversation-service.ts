import { createClient } from "@/lib/firebase/server";

export async function listConversations(filters: { search?: string; month?: string }) {
  const supabase = await createClient();
  let query = supabase
    .from("conversations")
    .select("*")
    .order("date", { ascending: false });

  if (filters.month) {
    const startDate = new Date(`${filters.month}-01`);
    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + 1);

    const start = startDate.toISOString().split("T")[0];
    const end = endDate.toISOString().split("T")[0];

    query = query.gte("date", start).lt("date", end);
  }

  if (filters.search) {
    query = query.or(
      `partner.ilike.%${filters.search}%,summary.ilike.%${filters.search}%,went_well.ilike.%${filters.search}%,to_improve.ilike.%${filters.search}%`,
    );
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data ?? [];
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
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversations")
    .insert({
      date: input.date,
      partner: input.partner,
      context: input.context || "",
      summary: input.summary,
      went_well: input.went_well || "",
      to_improve: input.to_improve || "",
      is_imported: Boolean(input.is_imported),
      source_text: input.source_text || null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function listTopics() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversation_topics")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function createTopic(input: {
  topic: string;
  category?: string | null;
  content?: string | null;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversation_topics")
    .insert({
      topic: input.topic,
      category: input.category || null,
      content: input.content || null,
    })
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function updateTopicContent(id: string, content: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("conversation_topics")
    .update({ content })
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function deleteTopic(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("conversation_topics").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
