import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { updateMemberSkillsAction } from "@/lib/kinflow-service";

const SkillsSchema = z.object({
  householdId: z.string().optional().nullable(),
  skillPreferences: z.object({
    baby_care: z.number().int().min(1).max(5),
    kitchen: z.number().int().min(1).max(5),
    cleaning: z.number().int().min(1).max(5),
    errands: z.number().int().min(1).max(5),
    admin_mental_load: z.number().int().min(1).max(5),
  }),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = SkillsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid skill preferences" },
        { status: 400 }
      );
    }

    const dashboard = await updateMemberSkillsAction({
      memberId: id,
      householdId: parsed.data.householdId,
      skillPreferences: parsed.data.skillPreferences,
    });

    return NextResponse.json({ dashboard });
  } catch (error) {
    console.error("PATCH /api/members/[id]/skills error:", error);
    return NextResponse.json(
      { error: "Failed to update preferences" },
      { status: 500 }
    );
  }
}
