import { getISOWeekString } from "@/lib/domain/date";
import { findConversations } from "@/lib/repositories/conversations-repo";
import {
  findHabitLogsByDateRange,
  findHabits,
} from "@/lib/repositories/habits-repo";
import {
  findAllWeeklyReflections,
  findDiariesByDateRange,
  findJournalsByDateRange,
} from "@/lib/repositories/journal-repo";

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
  const [habits, habitLogs, journals, diaries, conversations, reflections] = await Promise.all([
    findHabits({ activeOnly: false }),
    findHabitLogsByDateRange({ start: from, end: to, completedOnly: true }),
    findJournalsByDateRange(from, to),
    findDiariesByDateRange(from, to),
    findConversations({ from, to }),
    findAllWeeklyReflections(),
  ]);

  const weeks = weeksInRange(from, to);
  return {
    from,
    to,
    habits,
    habit_logs: habitLogs,
    journals,
    diaries,
    conversations,
    weekly_reflections: reflections.filter((row) => weeks.has(String(row.week))),
  };
}
