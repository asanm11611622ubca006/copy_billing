import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { ExtractedInvoice } from "@/types/invoice";

/**
 * Exports an edited ExtractedInvoice as a clean, crisp vector-text PDF
 * using pdf-lib (ideal for photographed/scanned image bills).
 */
export async function downloadCleanBillAsPdf(
  invoice: ExtractedInvoice,
  filename: string = "edited-bill.pdf"
) {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4 width
  const pageHeight = 841.89; // A4 height
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;

  let page = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
  };

  const drawText = (
    text: string,
    x: number,
    yPos: number,
    size = 10,
    isBold = false,
    color = rgb(0.1, 0.12, 0.18),
    align: "left" | "right" = "left"
  ) => {
    const f = isBold ? bold : font;
    const safe = (text || "").replace(/[^\x20-\x7E]/g, " ").trim();
    if (!safe) return;
    const w = f.widthOfTextAtSize(safe, size);
    const drawX = align === "right" ? x - w : x;
    page.drawText(safe, { x: drawX, y: yPos, size, font: f, color });
  };

  const drawLine = (yPos: number) => {
    page.drawLine({
      start: { x: margin, y: yPos },
      end: { x: pageWidth - margin, y: yPos },
      thickness: 0.7,
      color: rgb(0.82, 0.85, 0.9),
    });
  };

  // Header
  drawText(invoice.business.name || "TAX INVOICE", margin, y, 16, true);
  y -= 18;

  const subLines = [
    invoice.business.address,
    [invoice.business.phone, invoice.business.email].filter(Boolean).join(" | "),
    invoice.business.taxId ? `TRN: ${invoice.business.taxId}` : "",
    invoice.business.website,
  ].filter(Boolean);

  for (const line of subLines) {
    drawText(line, margin, y, 9, false, rgb(0.35, 0.4, 0.48));
    y -= 13;
  }

  y -= 4;
  drawLine(y);
  y -= 16;

  // Invoice metadata
  drawText(
    `Bill / Invoice #: ${invoice.invoiceNumber || "-"}`,
    margin,
    y,
    10,
    true
  );
  drawText(
    `Date: ${invoice.invoiceDate || "-"}`,
    pageWidth - margin,
    y,
    10,
    false,
    rgb(0.25, 0.3, 0.38),
    "right"
  );
  y -= 18;

  // Table header
  page.drawRectangle({
    x: margin,
    y: y - 4,
    width: contentWidth,
    height: 18,
    color: rgb(0.94, 0.96, 0.98),
  });

  const colItem = margin + 4;
  const colQty = margin + contentWidth * 0.48;
  const colRate = margin + contentWidth * 0.6;
  const colDisc = margin + contentWidth * 0.72;
  const colVat = margin + contentWidth * 0.84;
  const colAmt = pageWidth - margin - 4;

  drawText("Description", colItem, y + 1, 9, true);
  drawText("Qty", colQty, y + 1, 9, true, rgb(0.1, 0.12, 0.18), "right");
  drawText("Rate", colRate, y + 1, 9, true, rgb(0.1, 0.12, 0.18), "right");
  drawText("Disc", colDisc, y + 1, 9, true, rgb(0.1, 0.12, 0.18), "right");
  drawText("VAT", colVat, y + 1, 9, true, rgb(0.1, 0.12, 0.18), "right");
  drawText("Amount", colAmt, y + 1, 9, true, rgb(0.1, 0.12, 0.18), "right");
  y -= 20;

  // Items
  for (const item of invoice.items) {
    ensureSpace(26);
    const label = [item.name, item.description].filter(Boolean).join(" - ");
    drawText(label.slice(0, 44), colItem, y, 9, false);
    drawText(String(item.quantity), colQty, y, 9, false, rgb(0.1, 0.12, 0.18), "right");
    drawText(item.unitPrice.toFixed(2), colRate, y, 9, false, rgb(0.1, 0.12, 0.18), "right");
    drawText(item.discount.toFixed(2), colDisc, y, 9, false, rgb(0.1, 0.12, 0.18), "right");
    drawText(
      (item.adjustedVatAmount || item.vatAmount).toFixed(2),
      colVat,
      y,
      9,
      false,
      rgb(0.1, 0.12, 0.18),
      "right"
    );
    drawText(
      (item.adjustedTotal || item.total).toFixed(2),
      colAmt,
      y,
      9,
      true,
      rgb(0.1, 0.12, 0.18),
      "right"
    );
    y -= 15;
  }

  y -= 6;
  ensureSpace(90);
  drawLine(y);
  y -= 16;

  const currency = invoice.currency || "AED";
  const summaryRows: Array<[string, string, boolean]> = [
    ["Subtotal", `${currency} ${invoice.subtotal.toFixed(2)}`, false],
    ["Total Discount", `${currency} ${invoice.discountTotal.toFixed(2)}`, false],
    ...invoice.taxes.map(
      (t): [string, string, boolean] => [
        t.label || "VAT",
        `${currency} ${(t.adjustedAmount || t.originalAmount).toFixed(2)}`,
        false,
      ]
    ),
    ["Total Amount", `${currency} ${invoice.finalTotal.toFixed(2)}`, true],
  ];

  if (invoice.paymentAmount > 0) {
    summaryRows.push([
      invoice.paymentLabel || "Payment",
      `${currency} ${invoice.paymentAmount.toFixed(2)}`,
      false,
    ]);
  }

  for (const [label, val, isBold] of summaryRows) {
    ensureSpace(18);
    drawText(label, margin + contentWidth * 0.55, y, isBold ? 11 : 9.5, isBold);
    drawText(val, colAmt, y, isBold ? 11 : 9.5, isBold, rgb(0.05, 0.08, 0.15), "right");
    y -= isBold ? 18 : 14;
  }

  if (invoice.websiteLinks.length > 0 || invoice.otherText.length > 0) {
    y -= 10;
    ensureSpace(30);
    drawLine(y);
    y -= 14;
    for (const txt of [...invoice.websiteLinks, ...invoice.otherText].slice(0, 5)) {
      drawText(txt.slice(0, 90), margin, y, 8.5, false, rgb(0.45, 0.5, 0.58));
      y -= 12;
    }
  }

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Exports an edited ExtractedInvoice as a clean high-DPI PNG image.
 */
export async function downloadCleanBillAsPng(
  invoice: ExtractedInvoice,
  filename: string = "edited-bill.png"
) {
  const width = 900;
  const rowH = 28;
  const height = Math.max(700, 360 + invoice.items.length * rowH + invoice.taxes.length * 26);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  let y = 52;
  const margin = 48;

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(invoice.business.name || "TAX INVOICE", margin, y);
  y += 24;

  ctx.fillStyle = "#475569";
  ctx.font = "14px sans-serif";
  for (const line of [
    invoice.business.address,
    [invoice.business.phone, invoice.business.email].filter(Boolean).join(" | "),
    invoice.business.taxId ? `TRN: ${invoice.business.taxId}` : "",
  ].filter(Boolean)) {
    ctx.fillText(line, margin, y);
    y += 20;
  }

  y += 10;
  ctx.strokeStyle = "#cbd5e1";
  ctx.beginPath();
  ctx.moveTo(margin, y);
  ctx.lineTo(width - margin, y);
  ctx.stroke();
  y += 26;

  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText(`Invoice #: ${invoice.invoiceNumber || "-"}`, margin, y);
  ctx.textAlign = "right";
  ctx.fillText(`Date: ${invoice.invoiceDate || "-"}`, width - margin, y);
  ctx.textAlign = "left";
  y += 26;

  // Table header
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(margin, y - 18, width - margin * 2, 28);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 14px sans-serif";
  ctx.fillText("Description", margin + 8, y);
  ctx.textAlign = "right";
  ctx.fillText("Qty", 480, y);
  ctx.fillText("Rate", 575, y);
  ctx.fillText("Disc", 665, y);
  ctx.fillText("VAT", 755, y);
  ctx.fillText("Amount", width - margin - 8, y);
  ctx.textAlign = "left";
  y += 28;

  ctx.font = "14px sans-serif";
  for (const item of invoice.items) {
    ctx.fillStyle = "#0f172a";
    ctx.fillText((item.name || "").slice(0, 38), margin + 8, y);
    ctx.textAlign = "right";
    ctx.fillText(String(item.quantity), 480, y);
    ctx.fillText(item.unitPrice.toFixed(2), 575, y);
    ctx.fillText(item.discount.toFixed(2), 665, y);
    ctx.fillText((item.adjustedVatAmount || item.vatAmount).toFixed(2), 755, y);
    ctx.fillText((item.adjustedTotal || item.total).toFixed(2), width - margin - 8, y);
    ctx.textAlign = "left";
    y += rowH;
  }

  y += 8;
  ctx.strokeStyle = "#cbd5e1";
  ctx.beginPath();
  ctx.moveTo(margin, y);
  ctx.lineTo(width - margin, y);
  ctx.stroke();
  y += 28;

  const currency = invoice.currency || "AED";
  const totals: Array<[string, string, boolean]> = [
    ["Subtotal", `${currency} ${invoice.subtotal.toFixed(2)}`, false],
    ["Discount", `${currency} ${invoice.discountTotal.toFixed(2)}`, false],
    ...invoice.taxes.map(
      (t): [string, string, boolean] => [
        t.label || "VAT",
        `${currency} ${(t.adjustedAmount || t.originalAmount).toFixed(2)}`,
        false,
      ]
    ),
    ["Total Amount", `${currency} ${invoice.finalTotal.toFixed(2)}`, true],
  ];

  for (const [label, val, isBold] of totals) {
    ctx.font = isBold ? "bold 18px sans-serif" : "15px sans-serif";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(label, 500, y);
    ctx.textAlign = "right";
    ctx.fillText(val, width - margin - 8, y);
    ctx.textAlign = "left";
    y += isBold ? 30 : 24;
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!blob) throw new Error("Failed to export PNG.");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
