import { NextRequest, NextResponse } from "next/server";
import { isSuperAdminAuthenticated } from "@/lib/auth";
import { createUser, deleteUser, setUserActive } from "@/lib/store";

export async function POST(req: NextRequest) {
  if (!(await isSuperAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const username = typeof body?.username === "string" ? body.username : "";
  const password = typeof body?.password === "string" ? body.password : "";

  const result = await createUser(username, password);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ user: result.user }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!(await isSuperAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const username = typeof body?.username === "string" ? body.username : "";
  const active = Boolean(body?.active);

  if (!(await setUserActive(username, active))) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  if (!(await isSuperAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const username = typeof body?.username === "string" ? body.username : "";

  if (!(await deleteUser(username))) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
