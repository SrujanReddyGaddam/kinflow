import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { updateTaskStatusAction } from "@/lib/kinflow-service";
import { TASK_STATUSES } from "@/lib/types";

const PatchTaskSchema = z.object({
  status: z.enum(TASK_STATUSES),
  assignedToMemberId: z.string().nullable().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = PatchTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid task update payload" },
        { status: 400 }
      );
    }

    const dashboard = await updateTaskStatusAction({
      taskId: id,
      status: parsed.data.status,
      assignedToMemberId: parsed.data.assignedToMemberId,
    });

    if (!dashboard) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    return NextResponse.json({ dashboard });
  } catch (error) {
    console.error("PATCH /api/tasks/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to update task" },
      { status: 500 }
    );
  }
}
