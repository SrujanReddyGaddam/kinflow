import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  deleteTaskAction,
  updateTaskStatusAction,
} from "@/lib/kinflow-service";
import {
  TASK_BUCKETS,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  TASK_RECURRENCES,
  TASK_STATUSES,
  TASK_URGENCIES,
  TIME_OF_DAY_SLOTS,
} from "@/lib/types";

const PatchTaskSchema = z.object({
  title: z.string().min(1).max(140).optional(),
  category: z.enum(TASK_CATEGORIES).optional(),
  estimatedMinutes: z.number().int().min(5).max(240).optional(),
  baseEffortPoints: z.number().int().min(5).max(50).optional(),
  isInvisibleLabor: z.boolean().optional(),
  urgency: z.enum(TASK_URGENCIES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueDate: z.string().nullable().optional(),
  timeOfDay: z.enum(TIME_OF_DAY_SLOTS).optional(),
  recurrence: z.enum(TASK_RECURRENCES).optional(),
  bucket: z.enum(TASK_BUCKETS).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  assignedToMemberId: z.string().nullable().optional(),
  rebalanceIfAuto: z.boolean().optional(),
  reopen: z.boolean().optional(),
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
        { error: "Invalid task update payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const dashboard = await updateTaskStatusAction({
      taskId: id,
      ...parsed.data,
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

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const dashboard = await deleteTaskAction(id);
    if (!dashboard) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }
    return NextResponse.json({ dashboard });
  } catch (error) {
    console.error("DELETE /api/tasks/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to delete task" },
      { status: 500 }
    );
  }
}
