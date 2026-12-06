import { NextRequest, NextResponse } from "next/server";
import { rebalanceHousehold } from "@/lib/kinflow-service";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const householdId =
      typeof body?.householdId === "string" ? body.householdId : null;
    const dashboard = await rebalanceHousehold(householdId);
    if (!dashboard) {
      return NextResponse.json(
        { error: "Household not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({ dashboard });
  } catch (error) {
    console.error("POST /api/rebalance error:", error);
    return NextResponse.json(
      { error: "Failed to rebalance tasks" },
      { status: 500 }
    );
  }
}
