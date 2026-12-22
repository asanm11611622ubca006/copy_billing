import { NextRequest, NextResponse } from "next/server";
import { isSuperAdminAuthenticated } from "@/lib/auth";
import { getUserDetailsLast30Days } from "@/lib/store";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ username: string }> }
) {
  if (!(await isSuperAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { username } = await context.params;
  const decoded = decodeURIComponent(username);
  const details = await getUserDetailsLast30Days(decoded);

  if (!details) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json(details);
}
