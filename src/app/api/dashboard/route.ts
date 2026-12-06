import { NextRequest, NextResponse } from "next/server";
import { getDashboardPayload } from "@/lib/kinflow-service";

export async function GET(request: NextRequest) {
  try {
    const householdId = request.nextUrl.searchParams.get("householdId");
    const payload = await getDashboardPayload(householdId);

    if (!payload) {
      return NextResponse.json(
        { needsOnboarding: true, dashboard: null },
        { status: 200 }
      );
    }

    return NextResponse.json({ needsOnboarding: false, dashboard: payload });
  } catch (error) {
    console.error("GET /api/dashboard error:", error);
    return NextResponse.json(
      { error: "Failed to load household dashboard" },
      { status: 500 }
    );
  }
}
