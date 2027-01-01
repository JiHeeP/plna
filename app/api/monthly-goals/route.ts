import { NextRequest, NextResponse } from "next/server";

import { currentMonthInAppTimeZone } from "@/lib/domain/date";
import { parseGoalUpdate } from "@/lib/goal-links";
import {
  createPeriodGoal,
  deletePeriodGoal,
  listPeriodGoals,
  updatePeriodGoal,
} from "@/lib/services/goal-service";

export async function GET(req: NextRequest) {
  try {
    const month = req.nextUrl.searchParams.get("month") || currentMonthInAppTimeZone();
    const goals = await listPeriodGoals("monthly", month);
    return NextResponse.json({ goals });
  } catch (e) {
    console.error("Monthly goals GET error:", e);
    return NextResponse.json({ goals: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { text, pillar, month } = body;

    if (!text?.trim() || !pillar) {
      return NextResponse.json({ error: "text와 pillar는 필수입니다" }, { status: 400 });
    }

    const goal = await createPeriodGoal("monthly", {
      period: month || currentMonthInAppTimeZone(),
      text,
      pillar,
    });
    return NextResponse.json({ goal });
  } catch (e) {
    console.error("Monthly goals POST error:", e);
    return NextResponse.json({ error: "목표 생성 실패" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const parsed = parseGoalUpdate(await req.json().catch(() => null));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    await updatePeriodGoal("monthly", parsed.value.id, parsed.value.updates);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Monthly goals PATCH error:", e);
    return NextResponse.json({ error: "목표 수정 실패" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "id는 필수입니다" }, { status: 400 });
    }
    await deletePeriodGoal("monthly", id);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Monthly goals DELETE error:", e);
    return NextResponse.json({ error: "목표 삭제 실패" }, { status: 500 });
  }
}
