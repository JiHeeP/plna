import { NextRequest, NextResponse } from "next/server";

import { todayInAppTimeZone } from "@/lib/domain/date";
import {
  createTodoWithAudit,
  deleteTodoWithAudit,
  listTodosForDate,
  updateTodoWithAudit,
} from "@/lib/services/todo-service";
import { TODO_CATEGORIES, isTodoCategory } from "@/lib/todo-category";
import { TODO_PILLARS, isTodoPillar } from "@/lib/todo-pillar";
import type { Pillar } from "@/lib/types";

export async function GET(request: NextRequest) {
  const date = request.nextUrl.searchParams.get("date") || todayInAppTimeZone();

  try {
    const rows = await listTodosForDate(date, { rollover: true });
    return NextResponse.json(rows);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const text = String(body.text ?? "").trim();
  const sortOrder = Number(body.sort_order);
  const targetDate = typeof body.date === "string" ? body.date : todayInAppTimeZone();
  const id =
    typeof body.id === "string" && body.id.trim() && !body.id.includes("/")
      ? body.id.trim()
      : undefined;

  if (!text) {
    return NextResponse.json({ error: "text is required" }, { status: 400 });
  }

  try {
    const data = await createTodoWithAudit({
      id,
      date: targetDate,
      text,
      category: body.category,
      pillar: body.pillar,
      sort_order: Number.isFinite(sortOrder) ? sortOrder : 0,
    });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const body = await request.json();
  const { id } = body;
  const auditDate = typeof body.date === "string" ? body.date : null;

  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  const patch: {
    completed?: boolean;
    text?: string;
    category?: string;
    pillar?: Pillar | null;
    sort_order?: number;
  } = {};

  if ("completed" in body) {
    patch.completed = Boolean(body.completed);
  }

  if ("text" in body) {
    const text = String(body.text ?? "").trim();
    if (!text) {
      return NextResponse.json({ error: "text is required" }, { status: 400 });
    }
    patch.text = text;
  }

  if ("category" in body) {
    if (!isTodoCategory(body.category)) {
      return NextResponse.json(
        { error: `category must be one of: ${TODO_CATEGORIES.join(", ")}` },
        { status: 400 },
      );
    }
    patch.category = body.category;
  }

  if ("pillar" in body) {
    if (body.pillar !== null && !isTodoPillar(body.pillar)) {
      return NextResponse.json(
        { error: `pillar must be one of: ${TODO_PILLARS.join(", ")} or null` },
        { status: 400 },
      );
    }
    patch.pillar = body.pillar;
  }

  if ("sort_order" in body) {
    const sortOrder = Number(body.sort_order);
    if (Number.isFinite(sortOrder)) {
      patch.sort_order = sortOrder;
    }
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: "no update fields provided" }, { status: 400 });
  }

  try {
    await updateTodoWithAudit({
      id: String(id),
      date: auditDate,
      ...patch,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");
  const auditDate = request.nextUrl.searchParams.get("date");

  if (!id) {
    return NextResponse.json({ error: "id is required" }, { status: 400 });
  }

  try {
    await deleteTodoWithAudit(id, auditDate);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
