import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createOnboardingHousehold } from "@/lib/kinflow-service";

const SkillsSchema = z.object({
  baby_care: z.number().int().min(1).max(5),
  kitchen: z.number().int().min(1).max(5),
  cleaning: z.number().int().min(1).max(5),
  errands: z.number().int().min(1).max(5),
  admin_mental_load: z.number().int().min(1).max(5),
});

const OnboardingSchema = z.object({
  name: z.string().min(1).max(80),
  templateId: z.enum(["newborn", "working_couple", "multigenerational"]),
  members: z
    .array(
      z.object({
        name: z.string().min(1).max(50),
        role: z.string().min(1).max(40),
        avatarColor: z.string().optional(),
        skillPreferences: SkillsSchema,
      })
    )
    .min(1)
    .max(6),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = OnboardingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid onboarding setup", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const dashboard = await createOnboardingHousehold(parsed.data);
    return NextResponse.json({ dashboard }, { status: 201 });
  } catch (error) {
    console.error("POST /api/onboarding error:", error);
    return NextResponse.json(
      { error: "Failed to create household" },
      { status: 500 }
    );
  }
}
