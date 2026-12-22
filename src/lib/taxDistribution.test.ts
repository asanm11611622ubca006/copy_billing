import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  distributeIncreaseAcrossItems,
  distributeRecalculatedVatAcrossTaxes,
  recalculateInvoiceTotals,
} from "./taxDistribution.ts";
import type { ExtractedInvoice, InvoiceLineItem } from "../types/invoice.ts";

describe("distributeIncreaseAcrossItems", () => {
  it("distributes extra amount proportionally across items and recalculates Unit Price, VAT, and Amount", () => {
    const items: InvoiceLineItem[] = [
      {
        name: "Item A",
        description: "",
        quantity: 2,
        unitPrice: 170,
        discount: 0,
        vatAmount: 17.0,
        rawVatText: "17.00",
        total: 357.0,
        rawTotalText: "357.00",
        increaseAmount: 0,
        adjustedVatAmount: 17.0,
        adjustedTotal: 357.0,
      },
      {
        name: "Item B",
        description: "",
        quantity: 1,
        unitPrice: 174.49,
        discount: 0,
        vatAmount: 8.73,
        rawVatText: "8.73",
        total: 183.22,
        rawTotalText: "183.22",
        increaseAmount: 0,
        adjustedVatAmount: 8.73,
        adjustedTotal: 183.22,
      },
    ];

    const result = distributeIncreaseAcrossItems(items, 2000);
    const totalIncreaseCents = result.reduce(
      (sum, it) => sum + Math.round(it.increaseAmount * 100),
      0
    );
    assert.equal(totalIncreaseCents, 2000);

    // Proportional: Item A (~66% of 540.22) gets more than Item B (~34%)
    assert.ok(result[0].increaseAmount > result[1].increaseAmount);
    assert.ok((result[0].adjustedUnitPrice ?? 0) > 170);
    // VAT increases proportionally by ~5% of the net increase, NOT by +20.00
    assert.ok(result[0].adjustedVatAmount > 17.0 && result[0].adjustedVatAmount < 18.0);
    assert.ok(result[1].adjustedVatAmount > 8.73 && result[1].adjustedVatAmount < 9.5);
  });
});

describe("recalculateInvoiceTotals", () => {
  it("recalculates VAT from items (never adding extraAmount directly to VAT) and satisfies Original + Extra = Final", () => {
    const invoice: ExtractedInvoice = {
      business: { name: "Test", address: "", phone: "", email: "", taxId: "", website: "" },
      invoiceNumber: "1",
      invoiceDate: "2026-12-21",
      currency: "AED",
      items: [
        {
          name: "Item A",
          description: "",
          quantity: 2,
          unitPrice: 170,
          discount: 0,
          vatAmount: 17.0,
          rawVatText: "17.00",
          total: 357.0,
          rawTotalText: "357.00",
          increaseAmount: 0,
          adjustedVatAmount: 17.0,
          adjustedTotal: 357.0,
        },
        {
          name: "Item B",
          description: "",
          quantity: 1,
          unitPrice: 174.49,
          discount: 0,
          vatAmount: 8.73,
          rawVatText: "8.73",
          total: 183.22,
          rawTotalText: "183.22",
          increaseAmount: 0,
          adjustedVatAmount: 8.73,
          adjustedTotal: 183.22,
        },
      ],
      subtotal: 514.49,
      discountTotal: 0,
      taxes: [
        {
          id: "t1",
          label: "Total VAT Amount",
          rate: "5%",
          originalAmount: 25.73,
          increaseAmount: 0,
          adjustedAmount: 25.73,
          rawAmountText: "25.73",
        },
      ],
      originalTotal: 540.22,
      totalIncrease: 0,
      finalTotal: 540.22,
      originalTotalRawText: "540.22",
      paymentLabel: "EFT Cards",
      paymentAmount: 540.22,
      rawPaymentText: "540.22",
      websiteLinks: [],
      otherText: [],
    };

    for (const extra of [10, 20, 35, 50, 100, 250]) {
      const updated = recalculateInvoiceTotals(invoice, extra);
      assert.equal(updated.totalIncrease, extra);
      assert.equal(updated.finalTotal, Number((540.22 + extra).toFixed(2)));

      const sumItemVat = Number(
        updated.items
          .reduce((s, it) => s + it.adjustedVatAmount, 0)
          .toFixed(2)
      );
      assert.equal(updated.recalculatedVatTotal, sumItemVat);
      assert.equal(updated.taxes[0].adjustedAmount, sumItemVat);
      // Confirm VAT was NOT computed as originalVat + extra
      assert.ok(updated.taxes[0].adjustedAmount < 25.73 + extra);
    }
  });

  it("distributes recalculated VAT across multiple tax lines", () => {
    const taxes = distributeRecalculatedVatAcrossTaxes(
      [
        { id: "1", label: "VAT", rate: "5%", originalAmount: 20, rawAmountText: "20.00" },
        { id: "2", label: "Fee", rate: "", originalAmount: 5, rawAmountText: "5.00" },
      ],
      2600
    );
    assert.equal(taxes[0].adjustedAmount + taxes[1].adjustedAmount, 26);
  });
});
