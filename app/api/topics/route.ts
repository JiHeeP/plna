import { NextRequest, NextResponse } from "next/server";

import {
  createTopic,
  deleteTopic,
  listTopics,
  updateTopicContent,
} from "@/lib/services/conversation-service";

// GET /api/topics
export async function GET() {
  try {
    const data = await listTopics();
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/topics
export async function POST(request: NextRequest) {
  const body = await request.json();
  const topic = body.topic?.trim();

  if (!topic) {
    return NextResponse.json({ error: "topic 필요" }, { status: 400 });
  }

  try {
    const data = await createTopic({
      topic,
      category: body.category || null,
      content: body.content || null,
    });
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// PATCH /api/topics
export async function PATCH(request: NextRequest) {
  const body = await request.json();
  const id = body.id;

  if (!id) {
    return NextResponse.json({ error: "id 필요" }, { status: 400 });
  }

  try {
    const data = await updateTopicContent(String(id), body.content ?? "");
    return NextResponse.json(data);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// DELETE /api/topics?id=xxx
export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "id 필요" }, { status: 400 });
  }

  try {
    await deleteTopic(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
