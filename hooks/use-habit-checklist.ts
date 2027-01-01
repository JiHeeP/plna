"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  createHabitRequest,
  deleteHabitRequest,
  fetchHabitsByDate,
  reorderHabitsRequest,
  toggleHabitLogRequest,
} from "@/lib/client/daily-api";
import { DEFAULT_HABITS } from "@/lib/constants";
import { LOCAL_DAILY_BACKUP_CHANGED_EVENT } from "@/lib/local-daily-backup";
import type { DailyHabit, HabitLog } from "@/lib/types";
import { toDateString } from "@/lib/utils";

import { useSyncedResource } from "./use-synced-resource";

export function useHabitChecklist(options: { date?: string; paused?: boolean }) {
  const { date, paused = false } = options;
  const [habits, setHabits] = useState<DailyHabit[]>([]);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [useLocal, setUseLocal] = useState(false);

  const targetDate = useMemo(() => date ?? toDateString(new Date()), [date]);

  const readLocalHabitChecks = useCallback(() => {
    const saved = localStorage.getItem(`habits_${targetDate}`);
    if (saved === null) return null;

    try {
      const parsed = JSON.parse(saved);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, boolean>)
        : {};
    } catch {
      return {};
    }
  }, [targetDate]);

  const loadData = useCallback(async () => {
    try {
      const habitsData = await fetchHabitsByDate(targetDate);
      setHabits(habitsData);
      setLogs(
        habitsData
          .map((habit) => habit.log)
          .filter((log): log is HabitLog => Boolean(log?.completed)),
      );
      const checkedMap: Record<string, boolean> = {};
      habitsData.forEach((habit) => {
        if (habit.log?.completed) checkedMap[habit.name_en] = true;
      });
      localStorage.setItem(`habits_${targetDate}`, JSON.stringify(checkedMap));
      setUseLocal(false);
    } catch {
      setUseLocal(true);
      const localHabits: DailyHabit[] = DEFAULT_HABITS.map((h, i) => ({
        id: `local_${i}`,
        name: h.name,
        name_en: h.name_en,
        category: h.category,
        sort_order: h.sort_order,
        is_active: true,
        created_at: "",
      }));
      setHabits(localHabits);

      const checked = readLocalHabitChecks();
      if (checked !== null) {
        const restored: HabitLog[] = localHabits
          .filter((habit) => checked[habit.name_en])
          .map((habit) => ({
            id: `log_${habit.id}_${targetDate}`,
            habit_id: habit.id,
            date: targetDate,
            completed: true,
            value: null,
            created_at: "",
          }));
        setLogs(restored);
      } else {
        setLogs([]);
      }
    } finally {
      setLoading(false);
    }
  }, [readLocalHabitChecks, targetDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useSyncedResource(loadData, { paused });

  const isCompleted = useCallback(
    (habitId: string) => logs.some((l) => l.habit_id === habitId && l.date === targetDate),
    [logs, targetDate],
  );

  const saveLocalHabitCheck = useCallback(
    (habitNameEn: string, completed: boolean, notify = true) => {
      const saved = localStorage.getItem(`habits_${targetDate}`);
      let localChecked: Record<string, boolean> = {};
      if (saved) {
        try {
          localChecked = JSON.parse(saved);
        } catch {
          localChecked = {};
        }
      }
      if (completed) {
        localChecked[habitNameEn] = true;
      } else {
        delete localChecked[habitNameEn];
      }
      localStorage.setItem(`habits_${targetDate}`, JSON.stringify(localChecked));
      if (notify) {
        window.dispatchEvent(new CustomEvent(LOCAL_DAILY_BACKUP_CHANGED_EVENT));
      }
    },
    [targetDate],
  );

  const toggleHabit = useCallback(
    async (habit: DailyHabit) => {
      const completed = isCompleted(habit.id);
      const newCompleted = !completed;

      if (newCompleted) {
        setLogs((prev) => [
          ...prev,
          {
            id: `temp_${habit.id}_${targetDate}`,
            habit_id: habit.id,
            date: targetDate,
            completed: true,
            value: null,
            created_at: "",
          },
        ]);
      } else {
        setLogs((prev) =>
          prev.filter((l) => !(l.habit_id === habit.id && l.date === targetDate)),
        );
      }
      saveLocalHabitCheck(habit.name_en, newCompleted, false);

      if (useLocal) {
        saveLocalHabitCheck(habit.name_en, newCompleted);
        return;
      }

      try {
        await toggleHabitLogRequest({
          habit_id: habit.id,
          date: targetDate,
          completed: newCompleted,
        });
        saveLocalHabitCheck(habit.name_en, newCompleted);
      } catch {
        setUseLocal(true);
        saveLocalHabitCheck(habit.name_en, newCompleted);
      }
    },
    [isCompleted, saveLocalHabitCheck, targetDate, useLocal],
  );

  const addHabit = useCallback(async (name: string, category: string) => {
    const trimmed = name.trim();
    if (!trimmed) return false;
    try {
      const data = await createHabitRequest({ name: trimmed, category });
      setHabits((prev) => [...prev, data]);
      return true;
    } catch {
      return false;
    }
  }, []);

  const removeHabit = useCallback(async (habit: DailyHabit) => {
    try {
      await deleteHabitRequest(habit.id);
      setHabits((prev) => prev.filter((h) => h.id !== habit.id));
      setLogs((prev) => prev.filter((l) => l.habit_id !== habit.id));
    } catch {
      // keep existing state on error
    }
  }, []);

  const reorderHabits = useCallback(
    async (ordered: DailyHabit[]) => {
      const previous = habits;
      setHabits(ordered);
      try {
        await reorderHabitsRequest(ordered.map((h) => h.id));
      } catch {
        setHabits(previous);
      }
    },
    [habits],
  );

  const completedCount = useMemo(
    () => habits.filter((h) => isCompleted(h.id)).length,
    [habits, isCompleted],
  );
  const totalCount = habits.length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    habits,
    loading,
    useLocal,
    isCompleted,
    completedCount,
    totalCount,
    pct,
    toggleHabit,
    addHabit,
    removeHabit,
    reorderHabits,
  };
}
