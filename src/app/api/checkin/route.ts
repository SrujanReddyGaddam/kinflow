import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { submitDailyCheckIn } from "@/lib/kinflow-service";
import { MOOD_STATES } from "@/lib/types";

const CheckInSchema = z.object({
  householdId: z.string().optional().nullable(),
  memberId: z.string().min(1),
  energyLevel: z.number().min(1).max(100),
  mood: z.enum(MOOD_STATES),
  availableMinutes: z.number().min(0).max(480),
  notes: z.string().max(240).optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = CheckInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid check-in payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const dashboard = await submitDailyCheckIn(parsed.data);
    return NextResponse.json({ dashboard });
  } catch (error) {
    console.error("POST /api/checkin error:", error);
    return NextResponse.json(
      { error: "Failed to save check-in" },
      { status: 500 }
    );
  }
}
