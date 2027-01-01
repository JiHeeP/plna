import { NextRequest, NextResponse } from "next/server";

import { currentWeekInAppTimeZone } from "@/lib/domain/date";
import {
  getWeeklyReflection,
  upsertWeeklyReflection,
} from "@/lib/services/journal-service";

export async function GET(req: NextRequest) {
  try {
    const week = req.nextUrl.searchParams.get("week") || currentWeekInAppTimeZone();
    const data = await getWeeklyReflection(week);
    return NextResponse.json(data);
  } catch (e) {
    console.error("Weekly reflections GET error:", e);
    return NextResponse.json(null);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { week, went_well, to_improve } = body;
    const data = await upsertWeeklyReflection({
      week: week || currentWeekInAppTimeZone(),
      went_well,
      to_improve,
    });
    return NextResponse.json(data);
  } catch (e) {
    console.error("Weekly reflections POST error:", e);
    return NextResponse.json({ error: "회고 저장 실패" }, { status: 500 });
  }
}
