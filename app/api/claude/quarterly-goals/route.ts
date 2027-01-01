import { NextRequest, NextResponse } from "next/server";

import { authorizeClaude, isQuarterString, parseGoalPatch, readJson } from "@/lib/claude-api";
import { currentQuarterInAppTimeZone } from "@/lib/domain/date";
import { listPeriodGoals, updatePeriodGoal } from "@/lib/services/goal-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function deny(auth: { status: number; message: string }) {
  return NextResponse.json({ error: auth.message }, { status: auth.status });
}

/** GET /api/claude/quarterly-goals?quarter=YYYY-Qn — 분기 목표 목록(기본: 이번 분기). */
export async function GET(request: NextRequest) {
  const auth = authorizeClaude(request);
  if (!auth.ok) return deny(auth);

  const requested = request.nextUrl.searchParams.get("quarter");
  if (requested && !isQuarterString(requested)) {
    return NextResponse.json({ error: "quarter는 YYYY-Qn 형식이어야 합니다." }, { status: 400 });
  }
  const quarter = requested || currentQuarterInAppTimeZone();

  try {
    const goals = await listPeriodGoals("quarterly", quarter);
    return NextResponse.json({ quarter, goals });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}

/** PATCH /api/claude/quarterly-goals — 문구·완료 여부만 수정. body: { id, text?, completed? } */
export async function PATCH(request: NextRequest) {
  const auth = authorizeClaude(request);
  if (!auth.ok) return deny(auth);

  const parsed = parseGoalPatch(await readJson(request));
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { id, ...updates } = parsed.value;
  try {
    await updatePeriodGoal("quarterly", id, updates);
    return NextResponse.json({ success: true, id, updates });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
