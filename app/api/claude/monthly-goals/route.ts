import { NextRequest, NextResponse } from "next/server";

import { authorizeClaude, isMonthString } from "@/lib/claude-api";
import { currentMonthInAppTimeZone } from "@/lib/domain/date";
import { listPeriodGoals } from "@/lib/services/goal-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/claude/monthly-goals?month=YYYY-MM — 월 목표 목록(기본: 이번 달). 읽기 전용.
 * 주간 목표를 월 목표에 연결할 때(monthly_goal_id) 쓸 id를 찾는 용도.
 */
export async function GET(request: NextRequest) {
  const auth = authorizeClaude(request);
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });

  const requested = request.nextUrl.searchParams.get("month");
  if (requested && !isMonthString(requested)) {
    return NextResponse.json({ error: "month는 YYYY-MM 형식이어야 합니다." }, { status: 400 });
  }
  const month = requested || currentMonthInAppTimeZone();

  try {
    const goals = await listPeriodGoals("monthly", month);
    return NextResponse.json({ month, goals });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
