import { NextRequest, NextResponse } from "next/server";

import { createClient } from "@/lib/firebase/server";
import { patchDailyTodo, rolloverIncompleteTodos } from "@/lib/firebase/daily-record-writes";
import { recordDailyWriteAudit } from "@/lib/firebase/daily-write-audit";
import {
  TODO_CATEGORIES,
  TODO_CATEGORY_ICONS,
  TODO_CATEGORY_LABELS,
  normalizeTodoCategory,
} from "@/lib/todo-category";
import { dateStringInTimeZone, resolveWidgetTimeZone } from "@/lib/widget";
import {
  authorizeWidgetRequest,
  authorizeWidgetWrite,
  resolveWidgetDate,
} from "@/lib/widget-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 홈 화면 "오늘의 할 일" 위젯용 경로. `/api/widget/habits` 와 같은 토큰 방식이다.
 * - `GET` : 읽기 토큰(`PLNA_WIDGET_TOKEN`) — 오늘 할 일 목록
 * - `POST`: 쓰기 토큰(`PLNA_WIDGET_WRITE_TOKEN`) — 완료 체크 변경
 *
 * 앱 화면(`/api/todos`)과 똑같이, 오늘 목록을 열 때 어제까지의 미완료 할 일을 오늘로 이월한다.
 * 그래야 앱을 열기 전에도 위젯에 이월된 할 일이 보인다.
 */
export async function GET(request: NextRequest) {
  const auth = authorizeWidgetRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const date = resolveWidgetDate(request.nextUrl.searchParams.get("date"));
  const today = dateStringInTimeZone(new Date(), resolveWidgetTimeZone());

  if (date === today) {
    try {
      const moved = await rolloverIncompleteTodos({ today: date });
      if (moved.length > 0) {
        await recordDailyWriteAudit({
          target: "todo",
          action: "rollover",
          status: "success",
          date,
          metadata: { moved_count: moved.length, source: "android-widget" },
        });
      }
    } catch {
      // 이월이 실패해도 목록 조회는 계속한다.
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_todos")
    .select("*")
    .eq("date", date)
    .order("sort_order")
    .order("created_at");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // 앱 화면처럼 카테고리 순서대로 묶고, 묶음 안에서는 저장된 순서를 지킨다.
  const categoryOrder = new Map(TODO_CATEGORIES.map((category, index) => [category, index]));
  const rows = (data ?? [])
    .map((row, index) => ({ row, index, category: normalizeTodoCategory(row.category) }))
    .sort((a, b) => {
      const byCategory =
        (categoryOrder.get(a.category) ?? 99) - (categoryOrder.get(b.category) ?? 99);
      return byCategory !== 0 ? byCategory : a.index - b.index;
    });

  const todos = rows.map(({ row, category }) => ({
    id: String(row.id),
    text: String(row.text ?? ""),
    completed: row.completed === true,
    category,
    category_label: TODO_CATEGORY_LABELS[category],
    category_icon: TODO_CATEGORY_ICONS[category],
  }));

  const response = NextResponse.json({ date, todos });
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function POST(request: NextRequest) {
  const auth = authorizeWidgetWrite(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON 본문이 필요합니다." }, { status: 400 });
  }

  const { id, completed } = (body ?? {}) as { id?: unknown; completed?: unknown };
  const rawDate = (body as { date?: unknown })?.date;
  const date = resolveWidgetDate(typeof rawDate === "string" ? rawDate : null);

  if (typeof id !== "string" || !id.trim()) {
    return NextResponse.json({ error: "id 가 필요합니다." }, { status: 400 });
  }

  const nextCompleted = completed === true;

  try {
    await patchDailyTodo({ id: id.trim(), date, completed: nextCompleted });
    await recordDailyWriteAudit({
      target: "todo",
      action: "update",
      status: "success",
      date,
      recordId: id.trim(),
      metadata: { updates_completed: true, completed: nextCompleted, source: "android-widget" },
    });
    return NextResponse.json({ success: true, id: id.trim(), date, completed: nextCompleted });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await recordDailyWriteAudit({
      target: "todo",
      action: "update",
      status: "error",
      date,
      recordId: id.trim(),
      errorMessage: message,
      metadata: { updates_completed: true, completed: nextCompleted, source: "android-widget" },
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
