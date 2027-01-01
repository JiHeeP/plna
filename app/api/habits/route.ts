import { NextRequest, NextResponse } from "next/server";

import { todayInAppTimeZone } from "@/lib/domain/date";
import {
  createHabit,
  deactivateHabit,
  listHabitsWithLogsForDate,
  listHabitsWithLogsInRange,
  reorderHabits,
  toggleHabitLogWithAudit,
} from "@/lib/services/habit-service";

export async function GET(request: NextRequest) {
  const date = request.nextUrl.searchParams.get("date") || todayInAppTimeZone();
  const start = request.nextUrl.searchParams.get("start");
  const end = request.nextUrl.searchParams.get("end");

  try {
    if (start || end) {
      const result = await listHabitsWithLogsInRange(start, end);
      return NextResponse.json(result);
    }

    const merged = await listHabitsWithLogsForDate(date);
    return NextResponse.json(merged);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const name = String(body.name ?? "").trim();
  const category = String(body.category ?? "").trim();

  if (!name || !category) {
    return NextResponse.json({ error: "name and category are required" }, { status: 400 });
  }

  try {
    const data = await createHabit(name, category);
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const body = await request.json();

  if (Array.isArray(body.order)) {
    const ids = body.order.map((id: unknown) => String(id)).filter(Boolean);
    if (ids.length === 0 || new Set(ids).size !== ids.length) {
      return NextResponse.json(
        { error: "order must be a non-empty list of unique ids" },
        { status: 400 },
      );
    }
    try {
      await reorderHabits(ids);
      return NextResponse.json({ success: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  const { habit_id, date, completed } = body;

  if (!habit_id || !date) {
    return NextResponse.json({ error: "habit_id and date are required" }, { status: 400 });
  }

  try {
    await toggleHabitLogWithAudit({
      habitId: String(habit_id),
      date: String(date),
      completed: completed === true,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  try {
    await deactivateHabit(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
