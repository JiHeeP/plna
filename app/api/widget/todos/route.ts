import { NextRequest, NextResponse } from "next/server";

import {
  listWidgetTodosForDate,
  updateTodoWithAudit,
} from "@/lib/services/todo-service";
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
 */
export async function GET(request: NextRequest) {
  const auth = authorizeWidgetRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const date = resolveWidgetDate(request.nextUrl.searchParams.get("date"));

  try {
    const todos = await listWidgetTodosForDate(date);
    const response = NextResponse.json({ date, todos });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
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
    await updateTodoWithAudit({
      id: id.trim(),
      date,
      completed: nextCompleted,
      source: "android-widget",
    });
    return NextResponse.json({ success: true, id: id.trim(), date, completed: nextCompleted });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
