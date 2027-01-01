import { todayInAppTimeZone } from "@/lib/domain/date";
import {
  deleteDailyTodo,
  patchDailyTodo,
  rolloverIncompleteTodos,
  writeDailyTodo,
} from "@/lib/firebase/daily-record-writes";
import { recordDailyWriteAudit } from "@/lib/firebase/daily-write-audit";
import { createClient } from "@/lib/firebase/server";
import {
  TODO_CATEGORIES,
  TODO_CATEGORY_ICONS,
  TODO_CATEGORY_LABELS,
  normalizeTodoCategory,
  type TodoCategory,
} from "@/lib/todo-category";
import { normalizeTodoPillar } from "@/lib/todo-pillar";
import type { DailyTodo, Pillar } from "@/lib/types";

export interface NormalizedTodoRow extends Record<string, unknown> {
  id: string;
  date: string;
  text: string;
  completed: boolean;
  category: TodoCategory;
  pillar: Pillar | null;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

function normalizeRow(row: Record<string, unknown>): NormalizedTodoRow {
  return {
    ...row,
    id: String(row.id),
    date: String(row.date ?? ""),
    text: String(row.text ?? ""),
    completed: row.completed === true,
    category: normalizeTodoCategory(row.category),
    pillar: normalizeTodoPillar(row.pillar),
    sort_order: Number(row.sort_order ?? 0),
  };
}

/**
 * 오늘 날짜를 조회할 때 어제까지의 미완료 할 일을 오늘로 이월한다.
 * 과거 날짜 조회 시에는 기존 기록을 보존하기 위해 건드리지 않는다.
 */
export async function rolloverIfToday(date: string, source?: string): Promise<void> {
  const today = todayInAppTimeZone();
  if (date !== today) return;

  try {
    const moved = await rolloverIncompleteTodos({ today: date });
    if (moved.length > 0) {
      await recordDailyWriteAudit({
        target: "todo",
        action: "rollover",
        status: "success",
        date,
        metadata: {
          moved_count: moved.length,
          ...(source ? { source } : {}),
        },
      });
    }
  } catch (error) {
    // 이월이 실패해도 오늘 목록 조회는 계속한다.
    try {
      await recordDailyWriteAudit({
        target: "todo",
        action: "rollover",
        status: "error",
        date,
        errorMessage: error instanceof Error ? error.message : String(error),
        metadata: source ? { source } : undefined,
      });
    } catch {
      // 감사 기록 실패는 무시
    }
  }
}

export async function listTodosForDate(
  date: string,
  options: { rollover?: boolean; source?: string } = {},
): Promise<NormalizedTodoRow[]> {
  if (options.rollover !== false) {
    await rolloverIfToday(date, options.source);
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_todos")
    .select("*")
    .eq("date", date)
    .order("sort_order")
    .order("created_at");

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(normalizeRow);
}

export async function listTodosInRange(from: string, to: string): Promise<NormalizedTodoRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_todos")
    .select("*")
    .gte("date", from)
    .lte("date", to)
    .order("date")
    .order("sort_order");

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as Record<string, unknown>[]).map(normalizeRow);
}

/** 위젯용: 앱 화면처럼 카테고리 순서대로 묶고, 묶음 안에서는 저장된 순서를 지킨다. */
export async function listWidgetTodosForDate(date: string) {
  const items = await listTodosForDate(date, { rollover: true, source: "android-widget" });
  const categoryOrder = new Map(TODO_CATEGORIES.map((category, index) => [category, index]));

  return items
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const byCategory =
        (categoryOrder.get(a.row.category) ?? 99) - (categoryOrder.get(b.row.category) ?? 99);
      return byCategory !== 0 ? byCategory : a.index - b.index;
    })
    .map(({ row }) => ({
      id: row.id,
      text: row.text,
      completed: row.completed,
      category: row.category,
      category_label: TODO_CATEGORY_LABELS[row.category],
      category_icon: TODO_CATEGORY_ICONS[row.category],
    }));
}

export interface CreateTodoParams {
  id?: string;
  date: string;
  text: string;
  category?: string | null;
  pillar?: Pillar | string | null;
  sort_order?: number;
  source?: string;
}

export async function createTodoWithAudit(params: CreateTodoParams): Promise<DailyTodo> {
  const category = normalizeTodoCategory(params.category);
  const pillar = normalizeTodoPillar(params.pillar);
  const sortOrder = Number.isFinite(params.sort_order) ? Number(params.sort_order) : 0;

  try {
    const data = await writeDailyTodo({
      id: params.id,
      date: params.date,
      text: params.text,
      category,
      pillar,
      sort_order: sortOrder,
    });

    await recordDailyWriteAudit({
      target: "todo",
      action: "create",
      status: "success",
      date: params.date,
      recordId: String(data.id),
      metadata: {
        has_text: true,
        category,
        pillar,
        sort_order: sortOrder,
        ...(params.source ? { source: params.source } : {}),
      },
    }).catch(() => undefined);

    return data as unknown as DailyTodo;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await recordDailyWriteAudit({
      target: "todo",
      action: "create",
      status: "error",
      date: params.date,
      recordId: params.id,
      errorMessage: message,
      metadata: {
        has_text: true,
        sort_order: sortOrder,
        ...(params.source ? { source: params.source } : {}),
      },
    }).catch(() => undefined);
    throw error;
  }
}

export interface UpdateTodoParams {
  id: string;
  date?: string | null;
  completed?: boolean;
  text?: string;
  category?: string;
  pillar?: Pillar | null;
  sort_order?: number;
  source?: string;
}

export async function updateTodoWithAudit(params: UpdateTodoParams) {
  const { id, date, source, ...fields } = params;
  const auditDate = date ?? null;

  try {
    const patch = await patchDailyTodo({
      id,
      date: auditDate,
      ...fields,
    });

    await recordDailyWriteAudit({
      target: "todo",
      action: "update",
      status: "success",
      date: auditDate,
      recordId: id,
      metadata: {
        updates_completed: "completed" in fields && fields.completed !== undefined,
        updates_text: "text" in fields && fields.text !== undefined,
        updates_category: "category" in fields && fields.category !== undefined,
        updates_pillar: "pillar" in fields && fields.pillar !== undefined,
        updates_sort_order: "sort_order" in fields && fields.sort_order !== undefined,
        ...(source ? { source } : {}),
      },
    }).catch(() => undefined);

    return patch;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await recordDailyWriteAudit({
      target: "todo",
      action: "update",
      status: "error",
      date: auditDate,
      recordId: id,
      errorMessage: message,
      metadata: {
        updates_completed: "completed" in fields && fields.completed !== undefined,
        updates_text: "text" in fields && fields.text !== undefined,
        updates_sort_order: "sort_order" in fields && fields.sort_order !== undefined,
        ...(source ? { source } : {}),
      },
    }).catch(() => undefined);
    throw error;
  }
}

export async function deleteTodoWithAudit(id: string, auditDate: string | null) {
  try {
    await deleteDailyTodo(id);
    await recordDailyWriteAudit({
      target: "todo",
      action: "delete",
      status: "success",
      date: auditDate,
      recordId: id,
    }).catch(() => undefined);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await recordDailyWriteAudit({
      target: "todo",
      action: "delete",
      status: "error",
      date: auditDate,
      recordId: id,
      errorMessage: message,
    }).catch(() => undefined);
    throw error;
  }
}
