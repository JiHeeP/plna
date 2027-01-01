import { NextRequest, NextResponse } from "next/server";

import { DATE_PATTERN, todayInAppTimeZone } from "@/lib/domain/date";
import { getDiaryForDate, upsertDiary } from "@/lib/services/journal-service";

function normalizeDate(value: string | null) {
  const date = value || todayInAppTimeZone();
  if (!DATE_PATTERN.test(date)) {
    throw new Error("date must use YYYY-MM-DD.");
  }
  return date;
}

export async function GET(request: NextRequest) {
  try {
    const targetDate = normalizeDate(request.nextUrl.searchParams.get("date"));
    const data = await getDiaryForDate(targetDate);
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const targetDate = normalizeDate(typeof body.date === "string" ? body.date : null);
    const data = await upsertDiary(
      targetDate,
      typeof body.content === "string" ? body.content : "",
    );
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
