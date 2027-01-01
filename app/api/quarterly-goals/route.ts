import { NextRequest, NextResponse } from "next/server";

import { currentQuarterInAppTimeZone } from "@/lib/domain/date";
import { parseGoalUpdate } from "@/lib/goal-links";
import {
  createPeriodGoal,
  deletePeriodGoal,
  listPeriodGoals,
  updatePeriodGoal,
} from "@/lib/services/goal-service";

export async function GET(req: NextRequest) {
  try {
    const quarter = req.nextUrl.searchParams.get("quarter") || currentQuarterInAppTimeZone();
    const goals = await listPeriodGoals("quarterly", quarter);
    return NextResponse.json({ goals });
  } catch (e) {
    console.error("Quarterly goals GET error:", e);
    return NextResponse.json({ goals: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { text, pillar, quarter } = body;

    if (!text?.trim() || !pillar) {
      return NextResponse.json({ error: "text와 pillar는 필수입니다" }, { status: 400 });
    }

    const goal = await createPeriodGoal("quarterly", {
      period: quarter || currentQuarterInAppTimeZone(),
      text,
      pillar,
    });
    return NextResponse.json({ goal });
  } catch (e) {
    console.error("Quarterly goals POST error:", e);
    return NextResponse.json({ error: "목표 생성 실패" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const parsed = parseGoalUpdate(await req.json().catch(() => null));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    await updatePeriodGoal("quarterly", parsed.value.id, parsed.value.updates);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Quarterly goals PATCH error:", e);
    return NextResponse.json({ error: "목표 수정 실패" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "id는 필수입니다" }, { status: 400 });
    }
    await deletePeriodGoal("quarterly", id);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Quarterly goals DELETE error:", e);
    return NextResponse.json({ error: "목표 삭제 실패" }, { status: 500 });
  }
}
