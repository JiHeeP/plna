import { getISOWeekString } from "@/lib/domain/date";
import { createClient } from "@/lib/firebase/server";

type Row = Record<string, unknown>;

function weeksInRange(from: string, to: string) {
  const weeks = new Set<string>();
  const cursor = new Date(`${from}T00:00:00Z`);
  const end = new Date(`${to}T00:00:00Z`);
  while (cursor <= end) {
    weeks.add(getISOWeekString(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return weeks;
}

export async function getClaudeRecordsInRange(from: string, to: string) {
  const supabase = await createClient();
  const byDate = (table: string) =>
    supabase.from(table).select("*").gte("date", from).lte("date", to).order("date");

  const [habits, habitLogs, journals, diaries, conversations, reflections] = await Promise.all([
    supabase.from("daily_habits").select("*").order("sort_order"),
    byDate("habit_logs"),
    byDate("daily_journals"),
    byDate("daily_diaries"),
    byDate("conversations"),
    supabase.from("weekly_reflections").select("*"),
  ]);

  const failed = [habits, habitLogs, journals, diaries, conversations, reflections].find(
    (r) => r.error,
  );
  if (failed?.error) {
    throw new Error(failed.error.message);
  }

  const weeks = weeksInRange(from, to);
  return {
    from,
    to,
    habits: habits.data ?? [],
    habit_logs: ((habitLogs.data ?? []) as Row[]).filter((row) => row.completed === true),
    journals: journals.data ?? [],
    diaries: diaries.data ?? [],
    conversations: conversations.data ?? [],
    weekly_reflections: ((reflections.data ?? []) as Row[]).filter((row) =>
      weeks.has(String(row.week)),
    ),
  };
}
