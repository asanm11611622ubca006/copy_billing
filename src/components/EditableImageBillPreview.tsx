"use client";

import React from "react";
import type { ExtractedInvoice, InvoiceLineItem } from "@/types/invoice";
import { Plus, Trash2, Calculator } from "lucide-react";

interface Props {
  invoice: ExtractedInvoice;
  onChangeInvoice: (updated: ExtractedInvoice) => void;
  onDistributeExtra20: () => void;
}

function round2(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(2));
}

export function EditableImageBillPreview({
  invoice,
  onChangeInvoice,
  onDistributeExtra20,
}: Props) {
  function recalcFromItems(items: InvoiceLineItem[], taxes = invoice.taxes) {
    const subtotal = round2(
      items.reduce(
        (sum, it) => sum + Math.max(0, it.quantity * it.unitPrice - it.discount),
        0
      )
    );
    const discountTotal = round2(
      items.reduce((sum, it) => sum + (it.discount || 0), 0)
    );
    const itemVatSum = round2(
      items.reduce((sum, it) => sum + (it.adjustedVatAmount || it.vatAmount || 0), 0)
    );
    const itemsGrand = round2(
      items.reduce((sum, it) => sum + (it.adjustedTotal || it.total || 0), 0)
    );

    const updatedTaxes =
      taxes.length > 0
        ? taxes.map((t, i) =>
            i === 0 && itemVatSum > 0
              ? { ...t, adjustedAmount: itemVatSum, originalAmount: itemVatSum }
              : t
          )
        : [
            {
              id: "tax-1",
              label: "Total VAT Amount",
              rate: "",
              originalAmount: itemVatSum,
              increaseAmount: 0,
              adjustedAmount: itemVatSum,
              rawAmountText: itemVatSum.toFixed(2),
            },
          ];

    const finalTotal = itemsGrand > 0 ? itemsGrand : round2(subtotal + itemVatSum);

    onChangeInvoice({
      ...invoice,
      items,
      subtotal,
      discountTotal,
      taxes: updatedTaxes,
      originalTotal: finalTotal,
      finalTotal,
    });
  }

  function updateItem(
    idx: number,
    field: keyof InvoiceLineItem,
    value: string | number
  ) {
    const updated = invoice.items.map((item, i) => {
      if (i !== idx) return item;
      const next = { ...item, [field]: value };

      if (
        field === "quantity" ||
        field === "unitPrice" ||
        field === "discount" ||
        field === "vatAmount"
      ) {
        const net = Math.max(
          0,
          Number(next.quantity) * Number(next.unitPrice) - Number(next.discount)
        );
        const vat = Number(next.vatAmount) || 0;
        const amt = round2(net + vat);
        next.adjustedVatAmount = vat;
        next.total = amt;
        next.adjustedTotal = amt;
      } else if (field === "adjustedVatAmount") {
        const vat = Number(value) || 0;
        next.vatAmount = vat;
        const net = Math.max(
          0,
          Number(next.quantity) * Number(next.unitPrice) - Number(next.discount)
        );
        const amt = round2(net + vat);
        next.total = amt;
        next.adjustedTotal = amt;
      } else if (field === "adjustedTotal") {
        const amt = Number(value) || 0;
        next.total = amt;
      }
      return next;
    });

    recalcFromItems(updated);
  }

  function addItem() {
    const newItem: InvoiceLineItem = {
      name: "New Item",
      description: "",
      quantity: 1,
      unitPrice: 0,
      discount: 0,
      vatAmount: 0,
      rawVatText: "0.00",
      total: 0,
      rawTotalText: "0.00",
      increaseAmount: 0,
      adjustedVatAmount: 0,
      adjustedTotal: 0,
    };
    recalcFromItems([...invoice.items, newItem]);
  }

  function removeItem(idx: number) {
    recalcFromItems(invoice.items.filter((_, i) => i !== idx));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-800">
            Editable Billing Document (Image Mode)
          </h2>
          <p className="text-xs text-slate-500">
            Click any field or number below to edit directly — totals update
            automatically.
          </p>
        </div>

        <button
          type="button"
          onClick={onDistributeExtra20}
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
        >
          <Calculator className="h-3.5 w-3.5" />
          Distribute +AED 20.00 Across Items
        </button>
      </div>

      {/* Clean Invoice Sheet */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        {/* Business Header */}
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 pb-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <input
              type="text"
              value={invoice.business.name}
              placeholder="Business Name"
              onChange={(e) =>
                onChangeInvoice({
                  ...invoice,
                  business: { ...invoice.business, name: e.target.value },
                })
              }
              className="w-full rounded border border-transparent px-1.5 py-0.5 text-base font-bold text-slate-900 hover:border-slate-200 focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="text"
              value={invoice.business.address}
              placeholder="Address"
              onChange={(e) =>
                onChangeInvoice({
                  ...invoice,
                  business: { ...invoice.business, address: e.target.value },
                })
              }
              className="w-full rounded border border-transparent px-1.5 py-0.5 text-xs text-slate-600 hover:border-slate-200 focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={invoice.business.phone}
                placeholder="Phone"
                onChange={(e) =>
                  onChangeInvoice({
                    ...invoice,
                    business: { ...invoice.business, phone: e.target.value },
                  })
                }
                className="w-1/2 rounded border border-transparent px-1.5 py-0.5 text-xs text-slate-600 hover:border-slate-200 focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={invoice.business.taxId}
                placeholder="TRN / Tax ID"
                onChange={(e) =>
                  onChangeInvoice({
                    ...invoice,
                    business: { ...invoice.business, taxId: e.target.value },
                  })
                }
                className="w-1/2 rounded border border-transparent px-1.5 py-0.5 font-mono text-xs text-slate-600 hover:border-slate-200 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5 sm:text-right">
            <div className="flex items-center gap-2 sm:justify-end">
              <span className="text-xs text-slate-400">Invoice #</span>
              <input
                type="text"
                value={invoice.invoiceNumber}
                onChange={(e) =>
                  onChangeInvoice({ ...invoice, invoiceNumber: e.target.value })
                }
                className="w-36 rounded border border-slate-200 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800 sm:text-right"
              />
            </div>
            <div className="flex items-center gap-2 sm:justify-end">
              <span className="text-xs text-slate-400">Date</span>
              <input
                type="text"
                value={invoice.invoiceDate}
                onChange={(e) =>
                  onChangeInvoice({ ...invoice, invoiceDate: e.target.value })
                }
                className="w-36 rounded border border-slate-200 px-2 py-0.5 text-xs text-slate-700 sm:text-right"
              />
            </div>
            <div className="flex items-center gap-2 sm:justify-end">
              <span className="text-xs text-slate-400">Currency</span>
              <input
                type="text"
                value={invoice.currency}
                onChange={(e) =>
                  onChangeInvoice({ ...invoice, currency: e.target.value })
                }
                className="w-20 rounded border border-slate-200 px-2 py-0.5 font-mono text-xs text-slate-700 sm:text-right"
              />
            </div>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-2 py-2 text-left font-semibold">Item</th>
                <th className="w-16 px-1.5 py-2 text-right font-semibold">Qty</th>
                <th className="w-20 px-1.5 py-2 text-right font-semibold">Rate</th>
                <th className="w-20 px-1.5 py-2 text-right font-semibold">Disc</th>
                <th className="w-20 px-1.5 py-2 text-right font-semibold">VAT</th>
                <th className="w-24 px-1.5 py-2 text-right font-semibold">Amount</th>
                <th className="w-8 px-1 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoice.items.map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  <td className="px-1 py-1.5">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => updateItem(idx, "name", e.target.value)}
                      className="w-full rounded border border-transparent px-1.5 py-1 font-medium text-slate-800 hover:border-slate-200 focus:border-indigo-500 focus:outline-none"
                    />
                  </td>
                  <td className="px-1 py-1.5">
                    <input
                      type="number"
                      step="1"
                      value={item.quantity}
                      onChange={(e) =>
                        updateItem(idx, "quantity", parseFloat(e.target.value) || 0)
                      }
                      className="w-full rounded border border-slate-200 px-1.5 py-1 text-right font-mono"
                    />
                  </td>
                  <td className="px-1 py-1.5">
                    <input
                      type="number"
                      step="0.01"
                      value={item.unitPrice}
                      onChange={(e) =>
                        updateItem(idx, "unitPrice", parseFloat(e.target.value) || 0)
                      }
                      className="w-full rounded border border-slate-200 px-1.5 py-1 text-right font-mono"
                    />
                  </td>
                  <td className="px-1 py-1.5">
                    <input
                      type="number"
                      step="0.01"
                      value={item.discount}
                      onChange={(e) =>
                        updateItem(idx, "discount", parseFloat(e.target.value) || 0)
                      }
                      className="w-full rounded border border-slate-200 px-1.5 py-1 text-right font-mono"
                    />
                  </td>
                  <td className="px-1 py-1.5">
                    <input
                      type="number"
                      step="0.01"
                      value={item.adjustedVatAmount || item.vatAmount}
                      onChange={(e) =>
                        updateItem(
                          idx,
                          "adjustedVatAmount",
                          parseFloat(e.target.value) || 0
                        )
                      }
                      className="w-full rounded border border-slate-200 px-1.5 py-1 text-right font-mono text-emerald-700"
                    />
                  </td>
                  <td className="px-1 py-1.5">
                    <input
                      type="number"
                      step="0.01"
                      value={item.adjustedTotal || item.total}
                      onChange={(e) =>
                        updateItem(
                          idx,
                          "adjustedTotal",
                          parseFloat(e.target.value) || 0
                        )
                      }
                      className="w-full rounded border border-slate-200 px-1.5 py-1 text-right font-mono font-semibold text-slate-900"
                    />
                  </td>
                  <td className="px-1 py-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      title="Delete row"
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <button
            type="button"
            onClick={addItem}
            className="mt-2 inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Line Item
          </button>
        </div>

        {/* Totals Footer */}
        <div className="mt-5 flex justify-end border-t border-slate-200 pt-4">
          <div className="w-full max-w-xs space-y-2 text-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span>Subtotal</span>
              <input
                type="number"
                step="0.01"
                value={invoice.subtotal}
                onChange={(e) =>
                  onChangeInvoice({
                    ...invoice,
                    subtotal: parseFloat(e.target.value) || 0,
                  })
                }
                className="w-28 rounded border border-slate-200 px-2 py-1 text-right font-mono"
              />
            </div>

            {invoice.taxes.map((tax, tIdx) => (
              <div
                key={tax.id}
                className="flex items-center justify-between text-slate-600"
              >
                <input
                  type="text"
                  value={tax.label}
                  onChange={(e) => {
                    const nextTaxes = invoice.taxes.map((t, i) =>
                      i === tIdx ? { ...t, label: e.target.value } : t
                    );
                    onChangeInvoice({ ...invoice, taxes: nextTaxes });
                  }}
                  className="w-36 rounded border border-transparent px-1 py-0.5 hover:border-slate-200"
                />
                <input
                  type="number"
                  step="0.01"
                  value={tax.adjustedAmount || tax.originalAmount}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0;
                    const nextTaxes = invoice.taxes.map((t, i) =>
                      i === tIdx
                        ? { ...t, adjustedAmount: val, originalAmount: val }
                        : t
                    );
                    onChangeInvoice({ ...invoice, taxes: nextTaxes });
                  }}
                  className="w-28 rounded border border-slate-200 px-2 py-1 text-right font-mono"
                />
              </div>
            ))}

            <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
              <span>Final Total ({invoice.currency})</span>
              <input
                type="number"
                step="0.01"
                value={invoice.finalTotal}
                onChange={(e) =>
                  onChangeInvoice({
                    ...invoice,
                    finalTotal: parseFloat(e.target.value) || 0,
                  })
                }
                className="w-28 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-right font-mono text-emerald-800"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
