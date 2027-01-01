import { NextRequest, NextResponse } from "next/server";

import { reorderPillarGoals } from "@/lib/services/goal-service";

export async function PATCH(req: NextRequest) {
  try {
    const { items } = await req.json();

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "items 배열이 필요합니다" }, { status: 400 });
    }

    await reorderPillarGoals("quarterly_goals", items);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Quarterly goals reorder error:", e);
    return NextResponse.json({ error: "재정렬 실패" }, { status: 500 });
  }
}
