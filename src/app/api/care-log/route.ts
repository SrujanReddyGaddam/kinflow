import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { logCaregiverWorkAction } from "@/lib/kinflow-service";
import { TASK_CATEGORIES } from "@/lib/types";

const CareLogSchema = z.object({
  householdId: z.string().optional().nullable(),
  caregiverMemberId: z.string().min(1),
  title: z.string().min(2).max(140),
  category: z.enum(TASK_CATEGORIES),
  estimatedMinutes: z.number().int().min(5).max(180).default(25),
  isInvisibleLabor: z.boolean().default(false),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = CareLogSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid care log entry", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const dashboard = await logCaregiverWorkAction(parsed.data);
    if (!dashboard) {
      return NextResponse.json(
        { error: "Household not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ dashboard }, { status: 201 });
  } catch (error) {
    console.error("POST /api/care-log error:", error);
    return NextResponse.json(
      { error: "Failed to log caregiver work" },
      { status: 500 }
    );
  }
}
