import { NextRequest, NextResponse } from "next/server";
import { completeTaskAction } from "@/lib/kinflow-service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const memberId =
      typeof body?.memberId === "string" ? body.memberId : undefined;

    const dashboard = await completeTaskAction({ taskId: id, memberId });
    if (!dashboard) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    return NextResponse.json({ dashboard });
  } catch (error) {
    console.error("POST /api/tasks/[id]/complete error:", error);
    return NextResponse.json(
      { error: "Failed to complete task" },
      { status: 500 }
    );
  }
}
