import { NextRequest, NextResponse } from "next/server";

import {
  DashboardQueryError,
  getWeeklyDashboardPayload,
} from "@/lib/services/weekly-dashboard-service";

export async function GET(req: NextRequest) {
  try {
    const requestedWeek = req.nextUrl.searchParams.get("week");
    const { payload, cacheStatus } = await getWeeklyDashboardPayload(requestedWeek);
    const response = NextResponse.json(payload);
    response.headers.set("x-plna-dashboard-cache", cacheStatus);
    return response;
  } catch (error) {
    if (error instanceof DashboardQueryError) {
      console.error("Weekly dashboard query error:", error.source, error.originalError);
      return NextResponse.json(
        { error: error.message, source: error.source },
        { status: 500 },
      );
    }

    console.error("Weekly dashboard GET error:", error);
    return NextResponse.json(
      {
        error: "Weekly dashboard data load failed",
        week: req.nextUrl.searchParams.get("week") || "",
        dailyData: [],
        weeklyGoals: [],
        reflection: null,
      },
      { status: 500 },
    );
  }
}
