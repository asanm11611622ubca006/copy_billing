import type {
  ExtractedInvoice,
  InvoiceLineItem,
  TaxLine,
} from "@/types/invoice";

export const EXTRA_AMOUNT_AED = 20;

function toCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

function fromCents(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

/**
 * Distributes an exact gross extra amount (extraCents) proportionally across
 * all invoice items by each item's original line total (largest-remainder
 * integer-cent allocation), then recalculates each item's VAT using its
 * original VAT rate and updates its Unit Price and final line Amount.
 */
export function distributeIncreaseAcrossItems(
  items: InvoiceLineItem[],
  extraCents: number
): InvoiceLineItem[] {
  if (!items || items.length === 0) return [];

  const totalsCents = items.map((it) => Math.max(0, toCents(it.total)));
  const sumTotalsCents = totalsCents.reduce((s, c) => s + c, 0);

  const exactShares = totalsCents.map((t) =>
    sumTotalsCents > 0
      ? (extraCents * t) / sumTotalsCents
      : extraCents / items.length
  );

  const floored = exactShares.map((s) => Math.floor(s));
  const remainder = extraCents - floored.reduce((s, c) => s + c, 0);

  const ranked = exactShares
    .map((s, idx) => ({ idx, frac: s - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i++) {
    floored[ranked[i % ranked.length].idx] += 1;
  }

  return items.map((item, idx) => {
    const incCents = floored[idx];
    const origTotalCents = toCents(item.total);
    const origVatCents = toCents(item.vatAmount);

    // Preserve item's original effective VAT rate (vat / grossTotal)
    const vatRatio =
      origTotalCents > 0 && origVatCents > 0
        ? origVatCents / origTotalCents
        : 0;

    const deltaVatCents = Math.round(incCents * vatRatio);
    const deltaNetCents = incCents - deltaVatCents;

    const qty = Number(item.quantity) || 0;
    const origUnitCents = toCents(item.unitPrice);
    const adjustedUnitCents =
      qty > 0 ? origUnitCents + Math.round(deltaNetCents / qty) : origUnitCents;

    return {
      ...item,
      increaseAmount: fromCents(incCents),
      adjustedUnitPrice: fromCents(adjustedUnitCents),
      adjustedVatAmount: fromCents(origVatCents + deltaVatCents),
      adjustedTotal: fromCents(origTotalCents + incCents),
    };
  });
}

/**
 * Distributes a target total VAT amount across existing summary tax lines
 * proportionally to their original amounts (never adding extraAmount directly to VAT).
 */
export function distributeRecalculatedVatAcrossTaxes(
  taxes: Array<
    Omit<TaxLine, "increaseAmount" | "adjustedAmount"> &
      Partial<Pick<TaxLine, "increaseAmount" | "adjustedAmount">>
  >,
  targetVatCents: number
): TaxLine[] {
  if (!taxes || taxes.length === 0) return [];

  const origCentsList = taxes.map((t) => Math.max(0, toCents(t.originalAmount)));
  const totalOrigCents = origCentsList.reduce((s, c) => s + c, 0);

  const exactTargets = origCentsList.map((orig) =>
    totalOrigCents > 0
      ? (targetVatCents * orig) / totalOrigCents
      : targetVatCents / taxes.length
  );

  const floored = exactTargets.map((v) => Math.floor(v));
  const remainder = targetVatCents - floored.reduce((s, c) => s + c, 0);

  const ranked = exactTargets
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder; i++) {
    floored[ranked[i % ranked.length].idx] += 1;
  }

  return taxes.map((tax, idx) => {
    const origCents = toCents(tax.originalAmount);
    const adjCents = floored[idx];
    return {
      id: tax.id || `tax-${idx + 1}`,
      label: tax.label || `Tax ${idx + 1}`,
      rate: tax.rate || "",
      originalAmount: fromCents(origCents),
      increaseAmount: fromCents(adjCents - origCents),
      adjustedAmount: fromCents(adjCents),
      rawAmountText: tax.rawAmountText || "",
    };
  });
}

/**
 * Recomputes proportional item-level Unit Price, VAT & Amount increases,
 * sets summary VAT to the sum of recalculated item VATs, and sets
 * finalTotal = originalTotal + extraAmount.
 */
export function recalculateInvoiceTotals(
  invoice: ExtractedInvoice,
  extraAmount: number = EXTRA_AMOUNT_AED
): ExtractedInvoice {
  const extraCents = toCents(extraAmount);
  const distributedItems = distributeIncreaseAcrossItems(
    invoice.items,
    extraCents
  );

  // Recalculated VAT is the sum of updated VAT amounts from all individual items
  const itemsVatCents = distributedItems.reduce(
    (sum, it) => sum + toCents(it.adjustedVatAmount),
    0
  );
  const origTaxesVatCents = invoice.taxes.reduce(
    (sum, t) => sum + toCents(t.originalAmount),
    0
  );
  const targetVatCents =
    distributedItems.length > 0 ? itemsVatCents : origTaxesVatCents;

  const distributedTaxes = distributeRecalculatedVatAcrossTaxes(
    invoice.taxes,
    targetVatCents
  );

  const origTotalCents = toCents(invoice.originalTotal);
  const finalTotalCents = origTotalCents + extraCents;

  const origSubtotalCents = toCents(invoice.subtotal);
  const vatDeltaCents = targetVatCents - origTaxesVatCents;
  const adjustedSubtotalCents =
    origSubtotalCents > 0
      ? origSubtotalCents + (extraCents - vatDeltaCents)
      : finalTotalCents - targetVatCents;

  const paymentCents = toCents(invoice.paymentAmount);
  const adjustedPayment =
    paymentCents > 0 ? fromCents(paymentCents + extraCents) : 0;

  return {
    ...invoice,
    items: distributedItems,
    taxes: distributedTaxes,
    adjustedSubtotal: fromCents(adjustedSubtotalCents),
    recalculatedVatTotal: fromCents(targetVatCents),
    originalTotal: fromCents(origTotalCents),
    totalIncrease: fromCents(extraCents),
    finalTotal: fromCents(finalTotalCents),
    paymentAmount: adjustedPayment > 0 ? invoice.paymentAmount : 0,
  };
}

export function formatMoney(amount: number, currency: string = "AED"): string {
  const formatted = Number.isFinite(amount) ? amount.toFixed(2) : "0.00";
  return currency ? `${currency} ${formatted}` : formatted;
}
