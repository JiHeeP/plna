import { NextRequest, NextResponse } from "next/server";

import {
  authorizeClaude,
  isWeekString,
  parseWeeklyGoalCreate,
  parseWeeklyGoalPatch,
  readJson,
} from "@/lib/claude-api";
import { currentWeekInAppTimeZone } from "@/lib/domain/date";
import {
  GoalValidationError,
  createPeriodGoal,
  listPeriodGoals,
  updatePeriodGoal,
} from "@/lib/services/goal-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function deny(auth: { status: number; message: string }) {
  return NextResponse.json({ error: auth.message }, { status: auth.status });
}

/** GET /api/claude/weekly-goals?week=YYYY-Www — 주간 목표 목록(기본: 이번 주). */
export async function GET(request: NextRequest) {
  const auth = authorizeClaude(request);
  if (!auth.ok) return deny(auth);

  const requested = request.nextUrl.searchParams.get("week");
  if (requested && !isWeekString(requested)) {
    return NextResponse.json({ error: "week는 YYYY-Www 형식이어야 합니다." }, { status: 400 });
  }
  const week = requested || currentWeekInAppTimeZone();

  try {
    const goals = await listPeriodGoals("weekly", week);
    return NextResponse.json({ week, goals });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

/** POST /api/claude/weekly-goals — 주간 목표 추가. body: { week, text, pillar, monthly_goal_id?, quarterly_goal_id? } */
export async function POST(request: NextRequest) {
  const auth = authorizeClaude(request);
  if (!auth.ok) return deny(auth);

  const parsed = parseWeeklyGoalCreate(await readJson(request));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const goal = await createPeriodGoal("weekly", {
      period: parsed.value.week,
      text: parsed.value.text,
      pillar: parsed.value.pillar,
      links: {
        monthly_goal_id: parsed.value.monthly_goal_id,
        quarterly_goal_id: parsed.value.quarterly_goal_id,
      },
    });
    return NextResponse.json({ goal });
  } catch (error) {
    if (error instanceof GoalValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

/** PATCH /api/claude/weekly-goals — 문구·완료 여부·상위 목표 연결 수정. body: { id, text?, completed?, monthly_goal_id?, quarterly_goal_id? } */
export async function PATCH(request: NextRequest) {
  const auth = authorizeClaude(request);
  if (!auth.ok) return deny(auth);

  const parsed = parseWeeklyGoalPatch(await readJson(request));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { id, ...updates } = parsed.value;
  try {
    await updatePeriodGoal("weekly", id, updates);
    return NextResponse.json({ success: true, id, updates });
  } catch (error) {
    if (error instanceof GoalValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
