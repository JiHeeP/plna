import { NextRequest, NextResponse } from "next/server";

import {
  listWidgetHabitsForDate,
  toggleHabitLogWithAudit,
} from "@/lib/services/habit-service";
import {
  authorizeWidgetRequest,
  authorizeWidgetWrite,
  resolveWidgetDate,
} from "@/lib/widget-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 홈 화면 위젯이 체크박스를 그리고 누를 수 있게 하는 경로.
 * - `GET` : 읽기 토큰(`PLNA_WIDGET_TOKEN`)
 * - `POST`: 쓰기 토큰(`PLNA_WIDGET_WRITE_TOKEN`)
 */
export async function GET(request: NextRequest) {
  const auth = authorizeWidgetRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const date = resolveWidgetDate(request.nextUrl.searchParams.get("date"));

  try {
    const items = await listWidgetHabitsForDate(date);
    const response = NextResponse.json({ date, habits: items });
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

  const { habit_id: habitId, completed } = (body ?? {}) as {
    habit_id?: unknown;
    completed?: unknown;
  };
  const date = resolveWidgetDate(
    typeof (body as { date?: unknown })?.date === "string"
      ? String((body as { date?: unknown }).date)
      : null,
  );

  if (!habitId) {
    return NextResponse.json({ error: "habit_id 가 필요합니다." }, { status: 400 });
  }

  const nextCompleted = completed === true;

  try {
    await toggleHabitLogWithAudit({
      habitId: String(habitId),
      date,
      completed: nextCompleted,
      source: "android-widget",
    });
    return NextResponse.json({
      success: true,
      habit_id: String(habitId),
      date,
      completed: nextCompleted,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
