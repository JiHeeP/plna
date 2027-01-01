import { NextRequest, NextResponse } from "next/server";

import { todayInAppTimeZone } from "@/lib/domain/date";
import {
  getJournalForDate,
  upsertJournalWithAudit,
} from "@/lib/services/journal-service";

// GET /api/journal?date=2026-02-26
export async function GET(request: NextRequest) {
  const date = request.nextUrl.searchParams.get("date") || todayInAppTimeZone();

  try {
    const data = await getJournalForDate(date);
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/journal - 저장 (upsert)
export async function POST(request: NextRequest) {
  const body = await request.json();
  const { date, accomplishments, to_improve, went_well } = body;
  const targetDate = date || todayInAppTimeZone();

  try {
    const data = await upsertJournalWithAudit({
      date: targetDate,
      accomplishments,
      to_improve,
      went_well,
    });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
