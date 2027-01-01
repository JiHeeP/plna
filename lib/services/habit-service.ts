import { writeHabitLog } from "@/lib/firebase/daily-record-writes";
import { recordDailyWriteAudit } from "@/lib/firebase/daily-write-audit";
import { displayHabitName } from "@/lib/habit-display";
import {
  findCompletedHabitLogsByDate,
  findHabitLogsByDateRange,
  findHabits,
  insertHabit,
  softDeleteHabit,
  updateHabitOrder,
} from "@/lib/repositories/habits-repo";

export async function listActiveHabits() {
  const habits = await findHabits({ activeOnly: true });
  return habits.map((habit) => ({
    ...habit,
    id: String(habit.id),
    name: displayHabitName(String(habit.name ?? "")),
  }));
}

export async function listHabitsWithLogsForDate(date: string) {
  const [displayHabits, logs] = await Promise.all([
    listActiveHabits(),
    findCompletedHabitLogsByDate(date),
  ]);

  return displayHabits.map((habit) => ({
    ...habit,
    log: logs.find((log) => String(log.habit_id) === habit.id) || null,
  }));
}

export async function listHabitsWithLogsInRange(start: string | null, end: string | null) {
  const [displayHabits, logs] = await Promise.all([
    listActiveHabits(),
    findHabitLogsByDateRange({ start, end, completedOnly: true }),
  ]);

  return {
    habits: displayHabits,
    logs,
  };
}

export async function listWidgetHabitsForDate(date: string) {
  const merged = await listHabitsWithLogsForDate(date);
  return merged.map((habit) => ({
    id: habit.id,
    name: habit.name,
    completed: Boolean(habit.log),
  }));
}

export async function createHabit(name: string, category: string) {
  const existing = await findHabits({ activeOnly: true });
  const maxOrder = existing.reduce((max, row) => Math.max(max, Number(row.sort_order ?? 0)), 0);
  const nameEn = name.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");

  return insertHabit({
    name,
    name_en: nameEn || `habit_${Date.now()}`,
    category,
    sort_order: maxOrder + 1,
  });
}

export async function reorderHabits(ids: string[]) {
  await updateHabitOrder(ids);
}

export async function toggleHabitLogWithAudit(params: {
  habitId: string;
  date: string;
  completed: boolean;
  source?: string;
}) {
  const { habitId, date, completed, source } = params;

  try {
    await writeHabitLog({
      habit_id: habitId,
      date,
      completed,
    });

    await recordDailyWriteAudit({
      target: "habit_log",
      action: completed ? "upsert" : "delete",
      status: "success",
      date,
      recordId: habitId,
      metadata: {
        completed,
        ...(source ? { source } : {}),
      },
    }).catch(() => undefined);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await recordDailyWriteAudit({
      target: "habit_log",
      action: completed ? "upsert" : "delete",
      status: "error",
      date,
      recordId: habitId,
      errorMessage: message,
      metadata: {
        completed,
        ...(source ? { source } : {}),
      },
    }).catch(() => undefined);
    throw error;
  }
}

export async function deactivateHabit(id: string) {
  await softDeleteHabit(id);
}
