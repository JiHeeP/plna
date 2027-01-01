import { NextRequest, NextResponse } from "next/server";

import { todayInAppTimeZone } from "@/lib/domain/date";
import { NUMERIC_GOAL_IDS, NUMERIC_GOALS } from "@/lib/numeric-goals";
import { createNumericLog, getGoalsOverview } from "@/lib/services/goal-service";

export async function GET() {
  try {
    const overview = await getGoalsOverview();
    return NextResponse.json(overview);
  } catch (e) {
    console.error("Goals API error:", e);
    return NextResponse.json({
      targets: NUMERIC_GOALS,
      logs: [],
      topicCount: 0,
      subGoals: [],
    });
  }
}

export async function POST(request: NextRequest) {
  const body = await request.json();

  if (body.type !== "numeric_log") {
    return NextResponse.json({ error: "unsupported goal mutation" }, { status: 400 });
  }

  const value = Number(body.value);
  if (!body.target_id || !Number.isFinite(value)) {
    return NextResponse.json({ error: "target_id and value are required" }, { status: 400 });
  }
  if (!NUMERIC_GOAL_IDS.has(String(body.target_id))) {
    return NextResponse.json({ error: "unknown numeric goal" }, { status: 400 });
  }

  try {
    const data = await createNumericLog({
      targetId: String(body.target_id),
      date: body.date || todayInAppTimeZone(),
      value,
    });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
