import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSimpleTaskAction } from "@/lib/kinflow-service";
import {
  TASK_BUCKETS,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  TASK_RECURRENCES,
  TASK_URGENCIES,
  TIME_OF_DAY_SLOTS,
} from "@/lib/types";

const CreateTaskSchema = z.object({
  householdId: z.string().optional().nullable(),
  title: z.string().min(1).max(140),
  category: z.enum(TASK_CATEGORIES).default("kitchen"),
  estimatedMinutes: z.number().int().min(5).max(240).default(15),
  baseEffortPoints: z.number().int().min(5).max(50).optional(),
  isInvisibleLabor: z.boolean().default(false),
  urgency: z.enum(TASK_URGENCIES).default("today"),
  priority: z.enum(TASK_PRIORITIES).default("normal"),
  dueDate: z.string().nullable().optional(),
  timeOfDay: z.enum(TIME_OF_DAY_SLOTS).default("anytime"),
  recurrence: z.enum(TASK_RECURRENCES).default("none"),
  bucket: z.enum(TASK_BUCKETS).default("routine"),
  assignedToMemberId: z.string().nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = CreateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid task details", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const dashboard = await createSimpleTaskAction(parsed.data);
    if (!dashboard) {
      return NextResponse.json(
        { error: "Household not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ dashboard }, { status: 201 });
  } catch (error) {
    console.error("POST /api/tasks error:", error);
    return NextResponse.json(
      { error: "Failed to create task" },
      { status: 500 }
    );
  }
}
