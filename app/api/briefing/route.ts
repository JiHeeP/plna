import { NextRequest, NextResponse } from "next/server";

import {
  authorizeBriefingRequest,
  buildMorningBriefingPayload,
} from "@/lib/services/briefing-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/briefing — 아침 브리핑용 데이터 묶음.
 * 어제 습관·일기·저널, 오늘 할 일, 최근 7일 추세, 이번 주/월/분기 목표,
 * 수치 목표·서브 목표(비전)를 한 번에 반환한다. 해석·코멘트는 호출자(Claude)가 담당.
 */
export async function GET(request: NextRequest) {
  const auth = authorizeBriefingRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.message }, { status: auth.status });
  }

  const requestedDate = request.nextUrl.searchParams.get("date");
  const payload = await buildMorningBriefingPayload(requestedDate);
  const response = NextResponse.json(payload);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
