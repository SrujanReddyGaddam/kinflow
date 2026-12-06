import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sendGratitudeAction } from "@/lib/kinflow-service";

const GratitudeSchema = z.object({
  householdId: z.string().optional().nullable(),
  fromMemberId: z.string().min(1),
  toMemberId: z.string().min(1),
  message: z.string().min(1).max(280),
  taskId: z.string().optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = GratitudeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid gratitude message" },
        { status: 400 }
      );
    }

    const dashboard = await sendGratitudeAction(parsed.data);
    return NextResponse.json({ dashboard }, { status: 201 });
  } catch (error) {
    console.error("POST /api/gratitude error:", error);
    return NextResponse.json(
      { error: "Failed to send gratitude" },
      { status: 500 }
    );
  }
}
