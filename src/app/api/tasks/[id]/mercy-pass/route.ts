import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { mercyPassTaskAction } from "@/lib/kinflow-service";

const MercyPassSchema = z.object({
  memberId: z.string().min(1),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = MercyPassSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "memberId is required" },
        { status: 400 }
      );
    }

    const dashboard = await mercyPassTaskAction({
      taskId: id,
      memberId: parsed.data.memberId,
    });
    if (!dashboard) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    return NextResponse.json({ dashboard });
  } catch (error) {
    console.error("POST /api/tasks/[id]/mercy-pass error:", error);
    return NextResponse.json(
      { error: "Failed to pass task gently" },
      { status: 500 }
    );
  }
}
