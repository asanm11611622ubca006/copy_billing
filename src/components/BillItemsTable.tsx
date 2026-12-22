"use client";

import React, { useMemo } from "react";
import { Undo2 } from "lucide-react";
import type {
  BoundingBox,
  ExtractedInvoice,
  OcrLine,
  OverlayPatch,
} from "@/types/invoice";
import { isNumericCell, locateTableCells } from "@/lib/tableCells";

export type ColumnRole =
  | "qty"
  | "discount"
  | "description"
  | "vat"
  | "price"
  | "amount"
  | "other";

function columnRole(header: string): ColumnRole {
  if (/qty|quantity|qnty/i.test(header)) return "qty";
  if (/dis/i.test(header)) return "discount";
  if (/price|rate/i.test(header)) return "price";
  if (/amt|amount|total/i.test(header)) return "amount";
  if (/vat|tax/i.test(header)) return "vat";
  if (/desc|item|particular|product/i.test(header)) return "description";
  return "other";
}

export interface CellEdit {
  row: number;
  cellId: string;
  role: ColumnRole;
  box: BoundingBox;
  text: string;
  align: OverlayPatch["align"];
  amountCell?: { cellId: string; box: BoundingBox };
}

interface Props {
  invoice: ExtractedInvoice;
  ocrLines: OcrLine[];
  patches: OverlayPatch[];
  canUndo: boolean;
  onUndo: () => void;
  onEdit: (edit: CellEdit) => void;
  onEditEnd: () => void;
}

export function BillItemsTable({
  invoice,
  ocrLines,
  patches,
  canUndo,
  onUndo,
  onEdit,
  onEditEnd,
}: Props) {
  const headers = invoice.table?.headers ?? [];
  const rows = invoice.table?.rows;
  const boxes = useMemo(
    () => locateTableCells(rows ?? [], ocrLines),
    [rows, ocrLines]
  );

  const roles = headers.map(columnRole);
  const amountCol = roles.lastIndexOf("amount");
  // the bill's own "#" column is hidden because we already show Sno
  const isSerial = (h: string) => /^(#|s\.?l?\.?\s*no\.?)$/i.test(h.trim());

  // show what is currently on the bill at that position
  function currentText(box: BoundingBox | null, original: string) {
    if (!box) return original;
    const x = (box.x0 + box.x1) / 2;
    const y = (box.y0 + box.y1) / 2;
    const patch = [...patches]
      .reverse()
      .find(
        (p) =>
          x >= p.x && x <= p.x + p.width && y >= p.y && y <= p.y + p.height
      );
    return patch ? patch.newText : original;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h3 className="flex items-center gap-2 font-semibold text-slate-800">
          Edit Bill Items
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
            {rows?.length ?? 0} items
          </span>
        </h3>
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
        >
          <Undo2 className="h-3.5 w-3.5" />
          Undo
        </button>
      </div>

      {!rows?.length ? (
        <p className="p-4 text-xs text-slate-500">No table found in this bill.</p>
      ) : (
        <div className="max-h-96 overflow-auto supports-[-moz-appearance:none]:[scrollbar-width:thin] [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-300">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50">
              <tr className="text-slate-500">
                <th className="whitespace-nowrap px-2 py-2 text-left font-semibold">
                  Sno
                </th>
                {headers.map((h, i) => (
                  <th
                    key={i}
                    hidden={isSerial(h)}
                    className={`whitespace-nowrap px-1.5 py-2 font-semibold ${
                      roles[i] === "description" ? "text-left" : "text-right"
                    }`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, r) => (
                <tr key={r} className="hover:bg-slate-50/60">
                  <td className="px-2 py-1.5 text-slate-400">{r + 1}</td>
                  {row.map((original, c) => {
                    const box = boxes[r]?.[c] ?? null;
                    const numeric = isNumericCell(original);
                    const role = roles[c] ?? "other";
                    const locked = ["qty", "discount", "description"].includes(role);
                    const amountBox = boxes[r]?.[amountCol] ?? null;
                    return (
                      <td
                        key={c}
                        hidden={isSerial(headers[c] ?? "")}
                        className="px-0.5 py-1.5"
                      >
                        {role === "description" ? (
                          <div className="min-w-24 px-1 text-slate-800">
                            {original}
                          </div>
                        ) : (
                        <input
                          type="text"
                          value={currentText(box, original)}
                          disabled={!box || locked}
                          title={
                            locked
                              ? "This column cannot be edited"
                              : box
                                ? undefined
                                : "Not found on the bill"
                          }
                          onChange={(e) =>
                            box &&
                            onEdit({
                              row: r,
                              cellId: `table-${r}-${c}`,
                              role,
                              box,
                              text: e.target.value,
                              align: numeric ? "right" : "left",
                              amountCell: amountBox
                                ? {
                                    cellId: `table-${r}-${amountCol}`,
                                    box: amountBox,
                                  }
                                : undefined,
                            })
                          }
                          onBlur={onEditEnd}
                          className={`rounded-md border border-slate-200 bg-white px-1.5 py-1 font-mono text-xs text-slate-800 focus:border-emerald-500 focus:outline-none disabled:border-transparent disabled:bg-transparent disabled:text-slate-500 ${
                            numeric ? "w-16 text-right" : "w-20"
                          }`}
                        />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}