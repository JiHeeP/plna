import { NextRequest, NextResponse } from "next/server";

import { authorizeClaude, parseDateRange } from "@/lib/claude-api";
import { getClaudeRecordsInRange } from "@/lib/services/claude-records-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/claude/records?from=YYYY-MM-DD&to=YYYY-MM-DD — 읽기 전용(최대 31일).
 * 습관 목록 + 완료 기록, 저널, 일기, 대화 기록, 주간 회고를 한 번에 돌려준다.
 */
export async function GET(request: NextRequest) {
  const auth = authorizeClaude(request);
  if (!auth.ok) return NextResponse.json({ error: auth.message }, { status: auth.status });

  const range = parseDateRange(
    request.nextUrl.searchParams.get("from"),
    request.nextUrl.searchParams.get("to"),
  );
  if (!range.ok) return NextResponse.json({ error: range.error }, { status: 400 });

  try {
    const payload = await getClaudeRecordsInRange(range.value.from, range.value.to);
    return NextResponse.json(payload);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 },
    );
  }
}
