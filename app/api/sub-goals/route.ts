import { NextRequest, NextResponse } from "next/server";

import {
  createSubGoal,
  deactivateSubGoal,
  listSubGoals,
  updateSubGoal,
} from "@/lib/services/goal-service";

export async function GET() {
  try {
    const subGoals = await listSubGoals();
    return NextResponse.json({ subGoals });
  } catch (e) {
    console.error("Sub goals GET error:", e);
    return NextResponse.json({ subGoals: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { pillar, name, ...rest } = body;

    if (!pillar || !name?.trim()) {
      return NextResponse.json({ error: "pillar와 name은 필수입니다" }, { status: 400 });
    }

    const subGoal = await createSubGoal({ pillar, name, rest });
    return NextResponse.json({ subGoal });
  } catch (e) {
    console.error("Sub goals POST error:", e);
    return NextResponse.json({ error: "하위목표 생성 실패" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json({ error: "id는 필수입니다" }, { status: 400 });
    }

    await updateSubGoal(id, updates);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Sub goals PATCH error:", e);
    return NextResponse.json({ error: "하위목표 수정 실패" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "id는 필수입니다" }, { status: 400 });
    }

    await deactivateSubGoal(id);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Sub goals DELETE error:", e);
    return NextResponse.json({ error: "하위목표 삭제 실패" }, { status: 500 });
  }
}
