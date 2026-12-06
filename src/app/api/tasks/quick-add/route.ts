import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { quickAddTasksAction } from "@/lib/kinflow-service";

const QuickAddSchema = z.object({
  householdId: z.string().optional().nullable(),
  text: z.string().min(2).max(500),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = QuickAddSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a thought or task to add" },
        { status: 400 }
      );
    }

    const result = await quickAddTasksAction(parsed.data);
    if (!result) {
      return NextResponse.json(
        { error: "Household not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("POST /api/tasks/quick-add error:", error);
    return NextResponse.json(
      { error: "Failed to parse and add tasks" },
      { status: 500 }
    );
  }
}
