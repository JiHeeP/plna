import { NextRequest, NextResponse } from "next/server";

import { currentWeekInAppTimeZone } from "@/lib/domain/date";
import { parseGoalLinks, parseGoalUpdate } from "@/lib/goal-links";
import {
  GoalValidationError,
  createPeriodGoal,
  deletePeriodGoal,
  listPeriodGoals,
  updatePeriodGoal,
} from "@/lib/services/goal-service";

export async function GET(req: NextRequest) {
  try {
    const week = req.nextUrl.searchParams.get("week") || currentWeekInAppTimeZone();
    const goals = await listPeriodGoals("weekly", week);
    return NextResponse.json({ goals });
  } catch (e) {
    console.error("Weekly goals GET error:", e);
    return NextResponse.json({ goals: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { text, pillar, week } = body;

    if (!text?.trim() || !pillar) {
      return NextResponse.json({ error: "text와 pillar는 필수입니다" }, { status: 400 });
    }

    const links = parseGoalLinks(body);
    if (!links.ok) {
      return NextResponse.json({ error: links.error }, { status: 400 });
    }

    const goal = await createPeriodGoal("weekly", {
      period: week || currentWeekInAppTimeZone(),
      text,
      pillar,
      links: links.value,
    });
    return NextResponse.json({ goal });
  } catch (e) {
    if (e instanceof GoalValidationError) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    console.error("Weekly goals POST error:", e);
    return NextResponse.json({ error: "목표 생성 실패" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const parsed = parseGoalUpdate(await req.json().catch(() => null), { allowLinks: true });
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    await updatePeriodGoal("weekly", parsed.value.id, parsed.value.updates);
    return NextResponse.json({ success: true });
  } catch (e) {
    if (e instanceof GoalValidationError) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    console.error("Weekly goals PATCH error:", e);
    return NextResponse.json({ error: "목표 수정 실패" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "id는 필수입니다" }, { status: 400 });
    }
    await deletePeriodGoal("weekly", id);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Weekly goals DELETE error:", e);
    return NextResponse.json({ error: "목표 삭제 실패" }, { status: 500 });
  }
}
