import { NextRequest, NextResponse } from "next/server";

import {
  createConversation,
  listConversations,
} from "@/lib/services/conversation-service";

// GET /api/conversations?search=키워드&month=2026-02
export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams.get("search") || "";
  const month = request.nextUrl.searchParams.get("month") || "";

  try {
    const data = await listConversations({ search, month });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/conversations
export async function POST(request: NextRequest) {
  const body = await request.json();
  const sourceText = (body.source_text || body.sourceText || "").trim();

  try {
    const data = await createConversation({
      date: body.date,
      partner: body.partner,
      context: body.context,
      summary: body.summary,
      went_well: body.went_well,
      to_improve: body.to_improve,
      is_imported: body.is_imported,
      source_text: sourceText || null,
    });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
