import { NextRequest, NextResponse } from "next/server";
import {
  createSuperAdminToken,
  SUPERADMIN_COOKIE_NAME,
  verifySuperAdminCredentials,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username =
      typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!verifySuperAdminCredentials(username, password)) {
      return NextResponse.json(
        { error: "Invalid Super Admin ID or Password" },
        { status: 401 }
      );
    }

    const token = createSuperAdminToken(username);
    const res = NextResponse.json({ ok: true });

    res.cookies.set(SUPERADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      secure: process.env.NODE_ENV === "production",
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: "Invalid Super Admin ID or Password" },
      { status: 400 }
    );
  }
}
