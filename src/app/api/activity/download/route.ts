import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { recordActivity } from "@/lib/store";

export async function POST(req: NextRequest) {
  const username = await getAuthenticatedUser();
  if (!username) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const fileType = body?.fileType === "pdf" ? "pdf" : "image";
    const fileName =
      typeof body?.fileName === "string" ? body.fileName.trim() : undefined;
    const businessName =
      typeof body?.businessName === "string"
        ? body.businessName.trim()
        : undefined;
    const invoiceNumber =
      typeof body?.invoiceNumber === "string"
        ? body.invoiceNumber.trim()
        : undefined;
    const originalTotal =
      typeof body?.originalTotal === "number" &&
      Number.isFinite(body.originalTotal)
        ? body.originalTotal
        : undefined;
    const finalTotal =
      typeof body?.finalTotal === "number" && Number.isFinite(body.finalTotal)
        ? body.finalTotal
        : undefined;
    const currency =
      typeof body?.currency === "string" ? body.currency.trim() : undefined;

    await recordActivity(
      fileType === "pdf" ? "pdf_download" : "image_download",
      username,
      {
        fileName,
        businessName,
        invoiceNumber,
        originalTotal,
        finalTotal,
        currency,
      }
    );

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
