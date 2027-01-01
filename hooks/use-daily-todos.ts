"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  createTodoRequest,
  deleteTodoRequest,
  fetchTodosByDate,
  patchTodoRequest,
} from "@/lib/client/daily-api";
import { LOCAL_DAILY_BACKUP_CHANGED_EVENT } from "@/lib/local-daily-backup";
import {
  emptyByCategory,
  normalizeTodoCategory,
  type TodoCategory,
} from "@/lib/todo-category";
import { TODO_PILLARS, normalizeTodoPillar } from "@/lib/todo-pillar";
import type { DailyTodo, Pillar } from "@/lib/types";
import { toDateString } from "@/lib/utils";

import { useSyncedResource } from "./use-synced-resource";

function normalizeTodos(items: DailyTodo[]) {
  return items.map((todo) => ({
    ...todo,
    category: normalizeTodoCategory(todo.category),
    pillar: normalizeTodoPillar(todo.pillar),
  }));
}

/** 필러 없음 → 일 → 나다운 나 → 자산 → 필러 없음 순서로 돌린다. */
export function nextTodoPillar(current: Pillar | null | undefined): Pillar | null {
  if (!current) return TODO_PILLARS[0];
  const index = TODO_PILLARS.indexOf(current);
  return index >= 0 && index < TODO_PILLARS.length - 1 ? TODO_PILLARS[index + 1] : null;
}

export function useDailyTodos(options: {
  date?: string;
  paused?: boolean;
  onTodosChange?: (todos: DailyTodo[]) => void;
}) {
  const { date, paused = false, onTodosChange } = options;
  const [todos, setTodos] = useState<DailyTodo[]>([]);
  const [loading, setLoading] = useState(true);
  const [useLocal, setUseLocal] = useState(false);

  const targetDate = useMemo(() => date ?? toDateString(new Date()), [date]);

  useEffect(() => {
    onTodosChange?.(todos);
  }, [todos, onTodosChange]);

  const readLocalTodos = useCallback(() => {
    const saved = localStorage.getItem(`todos_${targetDate}`);
    if (saved === null) return null;
    try {
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? normalizeTodos(parsed as DailyTodo[]) : null;
    } catch {
      return null;
    }
  }, [targetDate]);

  const saveLocal = useCallback(
    (updated: DailyTodo[], notify = true) => {
      localStorage.setItem(`todos_${targetDate}`, JSON.stringify(updated));
      if (notify) {
        window.dispatchEvent(new CustomEvent(LOCAL_DAILY_BACKUP_CHANGED_EVENT));
      }
    },
    [targetDate],
  );

  const loadTodos = useCallback(async () => {
    try {
      const data = normalizeTodos(await fetchTodosByDate(targetDate));
      setTodos(data);
      saveLocal(data, false);
      setUseLocal(false);
    } catch {
      setUseLocal(true);
      setTodos(readLocalTodos() ?? []);
    } finally {
      setLoading(false);
    }
  }, [readLocalTodos, saveLocal, targetDate]);

  useEffect(() => {
    loadTodos();
  }, [loadTodos]);

  useSyncedResource(loadTodos, { paused });

  const grouped = useMemo(() => {
    const byCategory = emptyByCategory<DailyTodo[]>(() => []);
    todos.forEach((todo) => {
      byCategory[normalizeTodoCategory(todo.category)].push(todo);
    });
    return byCategory;
  }, [todos]);

  const switchToLocal = useCallback(
    (updated: DailyTodo[]) => {
      setUseLocal(true);
      saveLocal(updated);
    },
    [saveLocal],
  );

  const persistOrder = useCallback(
    async (all: DailyTodo[], reordered: DailyTodo[]) => {
      if (useLocal) return;
      saveLocal(all, false);
      try {
        await Promise.all(
          reordered.map((t) =>
            patchTodoRequest({ id: t.id, date: targetDate, sort_order: t.sort_order }),
          ),
        );
        saveLocal(all);
      } catch {
        switchToLocal(all);
      }
    },
    [saveLocal, switchToLocal, targetDate, useLocal],
  );

  const addTodo = useCallback(
    async (category: TodoCategory, rawText: string, pillar: Pillar | null) => {
      const text = rawText.trim();
      if (!text) return false;

      const sortOrder = grouped[category].length;
      const localTodo: DailyTodo = {
        id: `local_${Date.now()}`,
        date: targetDate,
        text,
        completed: false,
        category,
        pillar,
        sort_order: sortOrder,
        created_at: new Date().toISOString(),
      };
      const updated = [...todos, localTodo];
      setTodos(updated);

      if (useLocal) {
        saveLocal(updated);
        return true;
      }

      saveLocal(updated, false);
      try {
        const data = normalizeTodos([
          await createTodoRequest({
            id: localTodo.id,
            date: targetDate,
            text,
            category,
            pillar,
            sort_order: sortOrder,
          }),
        ])[0];
        const saved = updated.map((todo) => (todo.id === localTodo.id ? data : todo));
        setTodos(saved);
        saveLocal(saved);
      } catch {
        switchToLocal(updated);
      }
      return true;
    },
    [grouped, saveLocal, switchToLocal, targetDate, todos, useLocal],
  );

  const toggleTodo = useCallback(
    async (id: string) => {
      const todo = todos.find((t) => t.id === id);
      if (!todo) return;

      const updated = todos.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t));
      setTodos(updated);
      saveLocal(updated, false);

      if (useLocal) {
        saveLocal(updated);
        return;
      }

      try {
        await patchTodoRequest({ id, date: targetDate, completed: !todo.completed });
        saveLocal(updated);
      } catch {
        switchToLocal(updated);
      }
    },
    [saveLocal, switchToLocal, targetDate, todos, useLocal],
  );

  const cyclePillar = useCallback(
    async (todo: DailyTodo) => {
      const pillar = nextTodoPillar(todo.pillar);
      const updated = todos.map((t) => (t.id === todo.id ? { ...t, pillar } : t));
      setTodos(updated);
      saveLocal(updated, false);

      if (useLocal) {
        saveLocal(updated);
        return;
      }

      try {
        await patchTodoRequest({ id: todo.id, date: targetDate, pillar });
        saveLocal(updated);
      } catch {
        switchToLocal(updated);
      }
    },
    [saveLocal, switchToLocal, targetDate, todos, useLocal],
  );

  const updateTodoText = useCallback(
    async (id: string, rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      const updated = todos.map((t) => (t.id === id ? { ...t, text } : t));
      setTodos(updated);
      saveLocal(updated, false);

      if (useLocal) {
        saveLocal(updated);
        return;
      }

      try {
        await patchTodoRequest({ id, date: targetDate, text });
        saveLocal(updated);
      } catch {
        switchToLocal(updated);
      }
    },
    [saveLocal, switchToLocal, targetDate, todos, useLocal],
  );

  const deleteTodo = useCallback(
    async (todo: DailyTodo) => {
      const category = normalizeTodoCategory(todo.category);
      const remainingInCategory = grouped[category]
        .filter((t) => t.id !== todo.id)
        .map((t, i) => ({ ...t, sort_order: i }));
      const updated = todos
        .filter((t) => t.id !== todo.id)
        .map((t) => remainingInCategory.find((r) => r.id === t.id) ?? t);
      setTodos(updated);
      saveLocal(updated, false);

      if (useLocal) {
        saveLocal(updated);
        return;
      }

      try {
        await deleteTodoRequest(todo.id, targetDate);
        await persistOrder(updated, remainingInCategory);
      } catch {
        switchToLocal(updated);
      }
    },
    [grouped, persistOrder, saveLocal, switchToLocal, targetDate, todos, useLocal],
  );

  const reorderCategory = useCallback(
    async (_category: TodoCategory, ordered: DailyTodo[]) => {
      const reordered = ordered.map((t, i) => ({ ...t, sort_order: i }));
      const updated = todos.map((t) => reordered.find((r) => r.id === t.id) ?? t);
      setTodos(updated);
      if (useLocal) saveLocal(updated);
      else await persistOrder(updated, reordered);
    },
    [persistOrder, saveLocal, todos, useLocal],
  );

  const completedCount = useMemo(() => todos.filter((t) => t.completed).length, [todos]);

  return {
    todos,
    grouped,
    loading,
    completedCount,
    addTodo,
    toggleTodo,
    cyclePillar,
    updateTodoText,
    deleteTodo,
    reorderCategory,
  };
}
