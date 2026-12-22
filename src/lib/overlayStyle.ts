import type {
  BoundingBox,
  ExtractedInvoice,
  OcrLine,
  OverlayPatch,
} from "@/types/invoice";

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function sampleColorsForBox(
  ctx: CanvasRenderingContext2D,
  box: BoundingBox,
  canvasWidth: number,
  canvasHeight: number
): { bgColor: string; textColor: string } {
  const x0 = Math.max(0, Math.floor(box.x0 - 4));
  const y0 = Math.max(0, Math.floor(box.y0 - 4));
  const x1 = Math.min(canvasWidth - 1, Math.ceil(box.x1 + 4));
  const y1 = Math.min(canvasHeight - 1, Math.ceil(box.y1 + 4));
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);

  const data = ctx.getImageData(x0, y0, w, h).data;

  let bgR = 0,
    bgG = 0,
    bgB = 0,
    bgCount = 0;
  for (let px = 0; px < w; px++) {
    for (const py of [0, h - 1]) {
      const idx = (py * w + px) * 4;
      bgR += data[idx];
      bgG += data[idx + 1];
      bgB += data[idx + 2];
      bgCount++;
    }
  }
  const avgBgR = bgCount ? bgR / bgCount : 255;
  const avgBgG = bgCount ? bgG / bgCount : 255;
  const avgBgB = bgCount ? bgB / bgCount : 255;

  let bestDist = -1;
  let textR = 17,
    textG = 24,
    textB = 39;

  for (let py = 2; py < h - 2; py++) {
    for (let px = 2; px < w - 2; px++) {
      const idx = (py * w + px) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const dist =
        Math.abs(r - avgBgR) + Math.abs(g - avgBgG) + Math.abs(b - avgBgB);
      if (dist > bestDist) {
        bestDist = dist;
        textR = r;
        textG = g;
        textB = b;
      }
    }
  }

  return {
    bgColor: rgbToHex(avgBgR, avgBgG, avgBgB),
    textColor: bestDist > 40 ? rgbToHex(textR, textG, textB) : "#111827",
  };
}

function normalizeToken(s: string): string {
  return s.replace(/[^0-9a-zA-Z.]/g, "").toLowerCase();
}

function isBoxUsed(box: BoundingBox, usedBoxes: BoundingBox[]): boolean {
  return usedBoxes.some(
    (u) =>
      Math.abs(u.x0 - box.x0) < 12 &&
      Math.abs(u.y0 - box.y0) < 12
  );
}

function findMatchingBox(
  lines: OcrLine[],
  amount: number,
  rawText: string,
  usedBoxes: BoundingBox[],
  options: {
    labelHint?: string;
    preferBottom?: boolean;
    minY?: number;
    targetY?: number;
    preferRightmost?: boolean;
  } = {}
): BoundingBox | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const formatted2 = amount.toFixed(2);
  const numericCandidates = [
    formatted2,
    rawText,
  ]
    .map(normalizeToken)
    .filter(Boolean);

  const hintWords = (options.labelHint || "")
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);

  const hintYCoords: number[] = [];
  if (hintWords.length > 0) {
    for (const line of lines) {
      const lineLower = line.text.toLowerCase();
      if (hintWords.some((hw) => lineLower.includes(hw))) {
        hintYCoords.push((line.bbox.y0 + line.bbox.y1) / 2);
      }
    }
  }

  const scored: Array<{ box: BoundingBox; score: number }> = [];

  for (const line of lines) {
    const lineLower = line.text.toLowerCase();
    const hasInlineHint =
      hintWords.length > 0 && hintWords.some((hw) => lineLower.includes(hw));

    for (const word of line.words) {
      if (isBoxUsed(word.bbox, usedBoxes)) continue;
      if (options.minY !== undefined && word.bbox.y0 < options.minY) continue;

      const normWord = normalizeToken(word.text);
      if (!normWord) continue;

      const strippedWord = normWord.replace(/^(aed|dhs|usd|eur|sar)/i, "");
      const matchesAmount = numericCandidates.some(
        (cand) => normWord === cand || strippedWord === cand
      );

      if (matchesAmount) {
        let score = 10;
        const wordY = (word.bbox.y0 + word.bbox.y1) / 2;
        if (hasInlineHint) {
          score += 25;
        } else if (hintYCoords.length > 0) {
          const nearHintY = hintYCoords.some((hy) => Math.abs(hy - wordY) <= 28);
          if (nearHintY) score += 20;
        }
        if (options.targetY !== undefined) {
          score -= Math.abs(wordY - options.targetY) / 10;
        }
        if (options.preferBottom) score += word.bbox.y0 / 500;
        if (options.preferRightmost) score += word.bbox.x0 / 500;
        scored.push({ box: word.bbox, score });
      }
    }
  }

  if (scored.length === 0) return null;
  scored.sort((a, b) => b.score - a.score);
  return scored[0].box;
}

function formatPatchValue(
  rawText: string,
  newAmount: number,
  currency: string
): string {
  const hasCurrency = /[A-Za-z]{2,4}/.test(rawText);
  if (hasCurrency && currency) {
    return `${currency} ${newAmount.toFixed(2)}`;
  }
  return newAmount.toFixed(2);
}

function makePatch(
  id: string,
  kind: OverlayPatch["kind"],
  label: string,
  originalText: string,
  newText: string,
  box: BoundingBox,
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D | null,
  fontWeight: "normal" | "bold",
  matched: boolean
): OverlayPatch {
  const colors = ctx
    ? sampleColorsForBox(ctx, box, canvas.width, canvas.height)
    : { bgColor: "#ffffff", textColor: "#111827" };

  const boxHeight = Math.max(12, box.y1 - box.y0);
  const padX = 2;
  const padY = 1;

  return {
    id,
    kind,
    label,
    originalText,
    newText,
    x: Math.max(0, Math.round(box.x0 - padX)),
    y: Math.max(0, Math.round(box.y0 - padY)),
    width: Math.round(box.x1 - box.x0 + padX * 2),
    height: Math.round(boxHeight + padY * 2),
    bgColor: colors.bgColor,
    textColor: colors.textColor,
    fontSize: Math.max(10, Math.round(boxHeight * 0.85)),
    fontFamily: "sans-serif",
    fontWeight,
    align: "right",
    matched,
  };
}

export function createPatchFromBox(
  box: BoundingBox,
  text: string,
  canvas: HTMLCanvasElement,
  align: OverlayPatch["align"] = "left"
): OverlayPatch {
  const ctx = canvas.getContext("2d");
  const patch = makePatch(
    `patch-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    "custom",
    text.length > 18 ? `${text.slice(0, 18)}…` : text || "Custom Text",
    text,
    text,
    box,
    canvas,
    ctx,
    "normal",
    true
  );
  patch.align = align;
  return patch;
}

/**
 * Generates overlay patches for every item's VAT and Amt columns,
 * summary tax lines (e.g. Total VAT Amount), final total, and payment line (e.g. EFT Cards).
 */
export function buildOverlayPatches(
  invoice: ExtractedInvoice,
  lines: OcrLine[],
  canvas: HTMLCanvasElement
): OverlayPatch[] {
  const ctx = canvas.getContext("2d");
  const patches: OverlayPatch[] = [];
  const usedBoxes: BoundingBox[] = [];

  let lastItemY = 0;

  // 1. Item-level VAT and Amt patches (top-to-bottom order)
  invoice.items.forEach((item, idx) => {
    const amtBox = findMatchingBox(
      lines,
      item.total,
      item.rawTotalText || item.total.toFixed(2),
      usedBoxes,
      {
        labelHint: item.name,
        minY: lastItemY,
        preferRightmost: true,
      }
    );

    if (amtBox) {
      usedBoxes.push(amtBox);
      lastItemY = Math.max(lastItemY, amtBox.y0 - 6);
      patches.push(
        makePatch(
          `patch-item-amt-${idx}`,
          "item-amt",
          `Item ${idx + 1} Amt (+${item.increaseAmount.toFixed(2)})`,
          item.rawTotalText || item.total.toFixed(2),
          formatPatchValue(
            item.rawTotalText,
            item.adjustedTotal,
            invoice.currency
          ),
          amtBox,
          canvas,
          ctx,
          "normal",
          true
        )
      );
    }

    const rowY = amtBox ? (amtBox.y0 + amtBox.y1) / 2 : undefined;
    const vatBox = findMatchingBox(
      lines,
      item.vatAmount,
      item.rawVatText || item.vatAmount.toFixed(2),
      usedBoxes,
      {
        labelHint: item.name,
        minY: lastItemY,
        targetY: rowY,
      }
    );

    if (vatBox) {
      usedBoxes.push(vatBox);
      patches.push(
        makePatch(
          `patch-item-vat-${idx}`,
          "item-vat",
          `Item ${idx + 1} VAT`,
          item.rawVatText || item.vatAmount.toFixed(2),
          formatPatchValue(
            item.rawVatText,
            item.adjustedVatAmount,
            invoice.currency
          ),
          vatBox,
          canvas,
          ctx,
          "normal",
          true
        )
      );
    }

    if (
      item.adjustedUnitPrice !== undefined &&
      item.adjustedUnitPrice !== item.unitPrice
    ) {
      const rateBox = findMatchingBox(
        lines,
        item.unitPrice,
        item.unitPrice.toFixed(2),
        usedBoxes,
        {
          labelHint: item.name,
          minY: lastItemY,
          targetY: rowY,
        }
      );

      if (rateBox) {
        usedBoxes.push(rateBox);
        patches.push(
          makePatch(
            `patch-item-rate-${idx}`,
            "item-rate",
            `Item ${idx + 1} Unit Price`,
            item.unitPrice.toFixed(2),
            formatPatchValue("", item.adjustedUnitPrice, invoice.currency),
            rateBox,
            canvas,
            ctx,
            "normal",
            true
          )
        );
      }
    }
  });

  // 1b. Subtotal / Total Net Amount patch
  if (
    invoice.subtotal > 0 &&
    invoice.adjustedSubtotal !== undefined &&
    invoice.adjustedSubtotal !== invoice.subtotal
  ) {
    const subtotalBox = findMatchingBox(
      lines,
      invoice.subtotal,
      invoice.subtotal.toFixed(2),
      usedBoxes,
      {
        labelHint: "total net amount subtotal before vat",
        preferBottom: true,
      }
    );

    if (subtotalBox) {
      usedBoxes.push(subtotalBox);
      patches.push(
        makePatch(
          "patch-subtotal",
          "subtotal",
          "Total Net Amount",
          invoice.subtotal.toFixed(2),
          formatPatchValue("", invoice.adjustedSubtotal, invoice.currency),
          subtotalBox,
          canvas,
          ctx,
          "normal",
          true
        )
      );
    }
  }

  // 2. Summary tax lines (e.g., Total VAT Amount: 25.73 -> 45.73)
  invoice.taxes.forEach((tax) => {
    const matchedBox = findMatchingBox(
      lines,
      tax.originalAmount,
      tax.rawAmountText,
      usedBoxes,
      {
        labelHint: tax.label,
        preferBottom: true,
      }
    );

    if (!matchedBox) return;
    usedBoxes.push(matchedBox);

    patches.push(
      makePatch(
        `patch-tax-${tax.id}`,
        "tax",
        `${tax.label} (+${invoice.currency} ${tax.increaseAmount.toFixed(2)})`,
        tax.rawAmountText || tax.originalAmount.toFixed(2),
        formatPatchValue(
          tax.rawAmountText,
          tax.adjustedAmount,
          invoice.currency
        ),
        matchedBox,
        canvas,
        ctx,
        "normal",
        true
      )
    );
  });

  // 3. Final Total (e.g., Total Amount (Incl. VAT): 540.22 -> 560.22)
  const totalBox = findMatchingBox(
    lines,
    invoice.originalTotal,
    invoice.originalTotalRawText,
    usedBoxes,
    {
      labelHint: "total amount incl vat grand net",
      preferBottom: true,
    }
  );

  if (totalBox) {
    usedBoxes.push(totalBox);
    patches.push(
      makePatch(
        "patch-final-total",
        "total",
        `Final Total (+${invoice.currency} ${invoice.totalIncrease.toFixed(2)})`,
        invoice.originalTotalRawText || invoice.originalTotal.toFixed(2),
        formatPatchValue(
          invoice.originalTotalRawText,
          invoice.finalTotal,
          invoice.currency
        ),
        totalBox,
        canvas,
        ctx,
        "bold",
        true
      )
    );
  }

  // 4. Payment line (e.g., EFT Cards: 540.22 -> 560.22)
  if (invoice.paymentAmount > 0) {
    const paymentBox = findMatchingBox(
      lines,
      invoice.paymentAmount,
      invoice.rawPaymentText || invoice.paymentAmount.toFixed(2),
      usedBoxes,
      {
        labelHint: invoice.paymentLabel || "eft cards cash card payment",
        preferBottom: true,
      }
    );

    if (paymentBox) {
      usedBoxes.push(paymentBox);
      const adjustedPay = Number(
        (invoice.paymentAmount + invoice.totalIncrease).toFixed(2)
      );
      patches.push(
        makePatch(
          "patch-payment-total",
          "payment",
          `${invoice.paymentLabel || "Payment"} (+${invoice.currency} ${invoice.totalIncrease.toFixed(2)})`,
          invoice.rawPaymentText || invoice.paymentAmount.toFixed(2),
          formatPatchValue(
            invoice.rawPaymentText,
            adjustedPay,
            invoice.currency
          ),
          paymentBox,
          canvas,
          ctx,
          "normal",
          true
        )
      );
    }
  }

  return patches;
}
