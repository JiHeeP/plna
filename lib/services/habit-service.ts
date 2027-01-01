import { writeHabitLog } from "@/lib/firebase/daily-record-writes";
import { recordDailyWriteAudit } from "@/lib/firebase/daily-write-audit";
import { createClient } from "@/lib/firebase/server";
import { displayHabitName } from "@/lib/habit-display";

export async function listActiveHabits() {
  const supabase = await createClient();
  const { data: habits, error } = await supabase
    .from("daily_habits")
    .select("*")
    .eq("is_active", true)
    .order("sort_order");

  if (error) {
    throw new Error(error.message);
  }

  return (habits ?? []).map((habit: Record<string, unknown>) => ({
    ...habit,
    id: String(habit.id),
    name: displayHabitName(String(habit.name ?? "")),
  }));
}

export async function listHabitsWithLogsForDate(date: string) {
  const supabase = await createClient();
  const [displayHabits, logsRes] = await Promise.all([
    listActiveHabits(),
    supabase
      .from("habit_logs")
      .select("*")
      .eq("date", date)
      .eq("completed", true),
  ]);

  if (logsRes.error) {
    throw new Error(logsRes.error.message);
  }

  const logs = (logsRes.data ?? []) as Array<Record<string, unknown>>;
  return displayHabits.map((habit) => ({
    ...habit,
    log: logs.find((log) => String(log.habit_id) === habit.id) || null,
  }));
}

export async function listHabitsWithLogsInRange(start: string | null, end: string | null) {
  const supabase = await createClient();
  let logsQuery = supabase
    .from("habit_logs")
    .select("*")
    .eq("completed", true);

  if (start) logsQuery = logsQuery.gte("date", start);
  if (end) logsQuery = logsQuery.lte("date", end);

  const [displayHabits, logsRes] = await Promise.all([
    listActiveHabits(),
    logsQuery,
  ]);

  if (logsRes.error) {
    throw new Error(logsRes.error.message);
  }

  return {
    habits: displayHabits,
    logs: logsRes.data ?? [],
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
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("daily_habits")
    .select("sort_order")
    .eq("is_active", true)
    .order("sort_order", { ascending: false })
    .limit(1);

  const nextOrder =
    existing && existing.length > 0 ? Number(existing[0].sort_order ?? 0) + 1 : 1;
  const nameEn = name.toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, "");

  const { data, error } = await supabase
    .from("daily_habits")
    .insert({
      name,
      name_en: nameEn || `habit_${Date.now()}`,
      category,
      sort_order: nextOrder,
      is_active: true,
    })
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

export async function reorderHabits(ids: string[]) {
  const supabase = await createClient();
  const { error } = await supabase.updateMany(
    "daily_habits",
    ids.map((id, index) => ({ id, data: { sort_order: index + 1 } })),
  );
  if (error) {
    throw new Error(error.message);
  }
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
  const supabase = await createClient();
  const { error } = await supabase
    .from("daily_habits")
    .update({ is_active: false })
    .eq("id", id);

  if (error) {
    throw new Error(error.message);
  }
}
