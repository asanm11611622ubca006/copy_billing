"use client";

import React from "react";
import type { ExtractedInvoice } from "@/types/invoice";
import { formatMoney } from "@/lib/taxDistribution";
import { Building2, Globe, Receipt, Percent, FileText } from "lucide-react";

interface Props {
  itemsTable?: React.ReactNode;
  invoice: ExtractedInvoice;
  onUpdateTaxAmount: (taxId: string, newOriginalAmount: number) => void;
  onUpdateOriginalTotal: (newOriginalTotal: number) => void;
}

export function ExtractedDetailsPanel({
  itemsTable,
  invoice,
  onUpdateTaxAmount,
  onUpdateOriginalTotal,
}: Props) {
  const originalVatTotal = invoice.taxes.reduce(
    (sum, t) => sum + t.originalAmount,
    0
  );
  const recalculatedVatTotal =
    invoice.recalculatedVatTotal ??
    invoice.taxes.reduce((sum, t) => sum + t.adjustedAmount, 0);

  return (
    <div className="space-y-5 text-sm">
      {/* Totals Summary Banner */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
        <div className="flex items-center justify-between text-slate-700">
          <span>Original Bill Total</span>
          <span className="font-mono font-medium">
            {formatMoney(invoice.originalTotal, invoice.currency)}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between text-emerald-700">
          <span>Extra Amount</span>
          <span className="font-mono font-semibold">
            + {formatMoney(invoice.totalIncrease, invoice.currency)}
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between border-t border-emerald-200 pt-2 text-base font-bold text-slate-900">
          <span>Final Adjusted Total</span>
          <span className="font-mono text-emerald-700">
            {formatMoney(invoice.finalTotal, invoice.currency)}
          </span>
        </div>
      </div>

      {itemsTable}

      {/* Tax Distribution Section (Original VAT vs Recalculated VAT from Items) */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-semibold text-slate-800">
            <Percent className="h-4 w-4 text-indigo-600" />
            Tax Distribution
          </h3>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
            Recalculated from items
          </span>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs">
          <div>
            <div className="text-slate-500">Original VAT Amount</div>
            <div className="mt-0.5 font-mono font-semibold text-slate-800">
              {formatMoney(originalVatTotal, invoice.currency)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-slate-500">Recalculated VAT Amount</div>
            <div className="mt-0.5 font-mono font-semibold text-emerald-700">
              {formatMoney(recalculatedVatTotal, invoice.currency)}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          {invoice.taxes.map((tax) => (
            <div
              key={tax.id}
              className="grid grid-cols-12 items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5"
            >
              <div className="col-span-5">
                <div className="font-medium text-slate-800">{tax.label}</div>
                {tax.rate && (
                  <div className="text-xs text-slate-500">Rate: {tax.rate}</div>
                )}
              </div>
              <div className="col-span-4">
                <label className="block text-[10px] uppercase text-slate-400">
                  Original
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={tax.originalAmount}
                  onChange={(e) =>
                    onUpdateTaxAmount(tax.id, parseFloat(e.target.value) || 0)
                  }
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-800"
                />
              </div>
              <div className="col-span-3 text-right">
                <div className="text-[10px] uppercase text-slate-400">
                  Recalculated
                </div>
                <div className="font-mono text-xs font-semibold text-emerald-700">
                  {tax.adjustedAmount.toFixed(2)}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
          <label className="text-xs font-medium text-slate-600">
            Edit Original Total ({invoice.currency})
          </label>
          <input
            type="number"
            step="0.01"
            value={invoice.originalTotal}
            onChange={(e) =>
              onUpdateOriginalTotal(parseFloat(e.target.value) || 0)
            }
            className="w-32 rounded border border-slate-200 bg-white px-2.5 py-1 text-right font-mono text-xs font-semibold text-slate-800"
          />
        </div>
      </div>

      {/* Business Details */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="mb-2.5 flex items-center gap-2 font-semibold text-slate-800">
          <Building2 className="h-4 w-4 text-slate-600" />
          Business & Invoice Details
        </h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
          <div>
            <dt className="text-slate-400">Business Name</dt>
            <dd className="font-medium text-slate-800">
              {invoice.business.name || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">TRN / Tax ID</dt>
            <dd className="font-mono text-slate-700">
              {invoice.business.taxId || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Invoice #</dt>
            <dd className="font-mono text-slate-700">
              {invoice.invoiceNumber || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-400">Date</dt>
            <dd className="text-slate-700">{invoice.invoiceDate || "—"}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-slate-400">Address / Contact</dt>
            <dd className="text-slate-700">
              {[
                invoice.business.address,
                invoice.business.phone,
                invoice.business.email,
              ]
                .filter(Boolean)
                .join(" • ") || "—"}
            </dd>
          </div>
        </dl>
      </div>

      {/* Line Items */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <h3 className="mb-2.5 flex items-center gap-2 font-semibold text-slate-800">
          <Receipt className="h-4 w-4 text-slate-600" />
          Line Items ({invoice.items.length})
        </h3>
        {invoice.items.length === 0 ? (
          <p className="text-xs text-slate-500">No line items extracted.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="pb-1.5 font-medium">Item</th>
                  <th className="pb-1.5 text-right font-medium">Qty</th>
                  <th className="pb-1.5 text-right font-medium">Unit Price</th>
                  <th className="pb-1.5 text-right font-medium">VAT</th>
                  <th className="pb-1.5 text-right font-medium">Amt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoice.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="py-1.5 pr-2">
                      <div className="font-medium text-slate-800">
                        {item.name}
                      </div>
                      {item.description && (
                        <div className="text-[11px] text-slate-500">
                          {item.description}
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 text-right font-mono">
                      {item.quantity}
                    </td>
                    <td className="py-1.5 text-right font-mono">
                      <span className="text-slate-400 line-through">
                        {item.unitPrice.toFixed(2)}
                      </span>{" "}
                      <span className="font-medium text-slate-800">
                        {(item.adjustedUnitPrice ?? item.unitPrice).toFixed(2)}
                      </span>
                    </td>
                    <td className="py-1.5 text-right font-mono">
                      <span className="text-slate-400 line-through">
                        {item.vatAmount.toFixed(2)}
                      </span>{" "}
                      <span className="font-semibold text-emerald-700">
                        {item.adjustedVatAmount.toFixed(2)}
                      </span>
                    </td>
                    <td className="py-1.5 text-right font-mono font-medium">
                      <span className="text-slate-400 line-through">
                        {item.total.toFixed(2)}
                      </span>{" "}
                      <span className="font-semibold text-slate-900">
                        {item.adjustedTotal.toFixed(2)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-2 flex justify-between border-t border-slate-100 pt-2 text-xs text-slate-600">
          <span>Subtotal: {formatMoney(invoice.subtotal, invoice.currency)}</span>
          <span>
            Discount: {formatMoney(invoice.discountTotal, invoice.currency)}
          </span>
        </div>
      </div>

      {/* Links & Other Text */}
      {(invoice.websiteLinks.length > 0 || invoice.otherText.length > 0) && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-slate-800">
            <Globe className="h-4 w-4 text-slate-600" />
            Links & Other Text
          </h3>
          {invoice.websiteLinks.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-1.5">
              {invoice.websiteLinks.map((link, i) => (
                <span
                  key={i}
                  className="rounded bg-slate-100 px-2 py-0.5 text-xs text-indigo-700"
                >
                  {link}
                </span>
              ))}
            </div>
          )}
          {invoice.otherText.length > 0 && (
            <ul className="space-y-1 text-xs text-slate-600">
              {invoice.otherText.map((txt, i) => (
                <li key={i} className="flex items-start gap-1.5">
                  <FileText className="mt-0.5 h-3 w-3 shrink-0 text-slate-400" />
                  <span>{txt}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}