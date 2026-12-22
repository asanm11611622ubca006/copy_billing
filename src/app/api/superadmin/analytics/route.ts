import { NextResponse } from "next/server";
import { isSuperAdminAuthenticated } from "@/lib/auth";
import { getAdminAnalytics } from "@/lib/store";

export async function GET() {
  if (!(await isSuperAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const data = await getAdminAnalytics();
  return NextResponse.json(data);
}
