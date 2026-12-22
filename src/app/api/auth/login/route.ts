import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { authenticateStoredUser, recordActivity } from "@/lib/store";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username =
      typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!(await authenticateStoredUser(username, password))) {
      return NextResponse.json(
        { error: "Invalid Login ID or Password" },
        { status: 401 }
      );
    }

    await recordActivity("login", username);

    const token = createSessionToken(username);
    const res = NextResponse.json({ ok: true });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === "production",
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: "Invalid Login ID or Password" },
      { status: 400 }
    );
  }
}
