"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  BoundingBox,
  ExtractedInvoice,
  OcrLine,
  OverlayPatch,
} from "@/types/invoice";
import { loadDocumentToCanvas } from "@/lib/documentLoader";
import { runTesseractOcr } from "@/lib/ocr";
import {
  buildOverlayPatches,
  createPatchFromBox,
} from "@/lib/overlayStyle";
import {
  recalculateInvoiceTotals,
  distributeRecalculatedVatAcrossTaxes,
} from "@/lib/taxDistribution";
import { BillItemsTable, type CellEdit } from "./BillItemsTable";
import {
  downloadAsPdf,
  downloadAsPng,
  renderPatchedCanvas,
} from "@/lib/exporter";
import { ExtractedDetailsPanel } from "./ExtractedDetailsPanel";
import { OverlayPreviewCanvas } from "./OverlayPreviewCanvas";
import {
  Upload,
  Sparkles,
  Download,
  FileImage,
  FileText,
  Loader2,
  AlertCircle,
  LogOut,
  X,
  Printer,
} from "lucide-react";

function buildRowOrderedText(lines: OcrLine[], fallbackText: string): string {
  if (!lines || lines.length === 0) return fallbackText;
  const allWords = lines.flatMap((l) => l.words);
  if (allWords.length === 0) return fallbackText;

  const sorted = [...allWords].sort((a, b) => a.bbox.y0 - b.bbox.y0);
  const rows: Array<typeof allWords> = [];

  for (const w of sorted) {
    const wY = (w.bbox.y0 + w.bbox.y1) / 2;
    const lastRow = rows[rows.length - 1];
    if (lastRow) {
      const rowY = (lastRow[0].bbox.y0 + lastRow[0].bbox.y1) / 2;
      if (Math.abs(wY - rowY) <= 18) {
        lastRow.push(w);
        continue;
      }
    }
    rows.push([w]);
  }

  return rows
    .map((row) =>
      row
        .sort((a, b) => a.bbox.x0 - b.bbox.x0)
        .map((w) => w.text)
        .join(" ")
    )
    .join("\n");
}

function createSampleBillFile(): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 1150;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 900, 1150);

  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, 900, 150);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 32px sans-serif";
  ctx.fillText("AL NOOR TECH SOLUTIONS LLC", 50, 65);
  ctx.font = "16px sans-serif";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("Dubai Silicon Oasis, UAE  |  TRN: 100492817200003", 50, 98);
  ctx.fillText("https://alnoortech.ae  |  billing@alnoortech.ae", 50, 124);

  ctx.fillStyle = "#1e293b";
  ctx.font = "bold 22px sans-serif";
  ctx.fillText("TAX INVOICE", 50, 210);
  ctx.font = "16px sans-serif";
  ctx.fillStyle = "#475569";
  ctx.fillText("Invoice No: INV-2026-0842", 50, 242);
  ctx.fillText("Date: 18 Dec 2026", 50, 268);

  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(50, 310, 800, 42);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 15px sans-serif";
  ctx.fillText("Item & Description", 65, 336);
  ctx.fillText("Qty", 450, 336);
  ctx.fillText("Rate", 535, 336);
  ctx.fillText("VAT", 640, 336);
  ctx.textAlign = "right";
  ctx.fillText("Amount", 835, 336);
  ctx.textAlign = "left";

  const rows = [
    ["Cloud Backup Pro", "Annual enterprise storage", "2", "180.00", "17.00", "357.00"],
    ["SSL Wildcard Cert", "Domain security renewal", "1", "174.49", "8.73", "183.22"],
  ];

  let y = 390;
  ctx.font = "16px sans-serif";
  for (const r of rows) {
    ctx.fillStyle = "#0f172a";
    ctx.fillText(r[0], 65, y);
    ctx.fillStyle = "#64748b";
    ctx.font = "13px sans-serif";
    ctx.fillText(r[1], 65, y + 20);
    ctx.font = "16px sans-serif";
    ctx.fillStyle = "#1e293b";
    ctx.fillText(r[2], 455, y);
    ctx.fillText(r[3], 535, y);
    ctx.fillText(r[4], 640, y);
    ctx.textAlign = "right";
    ctx.fillText(r[5], 835, y);
    ctx.textAlign = "left";
    y += 75;
  }

  ctx.strokeStyle = "#cbd5e1";
  ctx.beginPath();
  ctx.moveTo(460, 610);
  ctx.lineTo(850, 610);
  ctx.stroke();

  const summary: Array<[string, string, boolean]> = [
    ["Total Net Amount", "514.49", false],
    ["Total VAT Amount", "25.73", false],
    ["Total Amount (Incl. VAT)", "540.22", true],
  ];

  let sy = 655;
  for (const [label, val, bold] of summary) {
    ctx.font = bold ? "bold 22px sans-serif" : "17px sans-serif";
    ctx.fillStyle = bold ? "#0f172a" : "#334155";
    ctx.fillText(label, 470, sy);
    ctx.textAlign = "right";
    ctx.fillText(val, 835, sy);
    ctx.textAlign = "left";
    sy += bold ? 45 : 36;
  }

  ctx.font = "14px sans-serif";
  ctx.fillStyle = "#64748b";
  ctx.fillText("Thank you for your business! Visit https://alnoortech.ae/pay", 50, 1060);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(new File([blob!], "sample-invoice.png", { type: "image/png" }));
    }, "image/png");
  });
}

// print only the edited bill, not the whole page
function printBill(baseCanvas: HTMLCanvasElement, patches: OverlayPatch[]) {
  const canvas = document.createElement("canvas");
  renderPatchedCanvas(baseCanvas, patches, canvas);

  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.appendChild(frame);

  const doc = frame.contentDocument!;
  const style = doc.createElement("style");
  style.textContent =
    "@page{margin:0}body{margin:0}img{display:block;margin:auto;max-width:100%;max-height:100vh}";
  doc.head.appendChild(style);

  const img = doc.createElement("img");
  img.onload = () => {
    const win = frame.contentWindow!;
    win.onafterprint = () => frame.remove();
    win.focus();
    win.print();
  };
  img.src = canvas.toDataURL("image/png");
  doc.body.appendChild(img);
}

export function InvoiceWorkbench() {
  const router = useRouter();
  const [status, setStatus] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const [baseCanvas, setBaseCanvas] = useState<HTMLCanvasElement | null>(null);
  const [lastFileName, setLastFileName] = useState<string>("");
  const [ocrLines, setOcrLines] = useState<OcrLine[]>([]);
  const [extraAmount, setExtraAmount] = useState<number>(0);
  const [extraInput, setExtraInput] = useState<string>("0");
  const [invoice, setInvoice] = useState<ExtractedInvoice | null>(null);
  const [patches, setPatches] = useState<OverlayPatch[]>([]);
  const [patchHistory, setPatchHistory] = useState<OverlayPatch[][]>([]);

  const lastCell = useRef("");
  const [tableHistory, setTableHistory] = useState<
    { invoice: ExtractedInvoice; patches: OverlayPatch[] }[]
  >([]);

  // table cell edit -> change the bill and all totals
  function handleEditCell(edit: CellEdit) {
    if (!invoice || !baseCanvas) return;
    const canvas = baseCanvas;
    const round = (n: number) => Math.round(n * 100) / 100;

    if (lastCell.current !== edit.cellId) {
      lastCell.current = edit.cellId;
      setTableHistory((h) => [...h.slice(-29), { invoice, patches }]);
    }

    const cellPatch = (
      id: string,
      box: BoundingBox,
      text: string,
      align: OverlayPatch["align"]
    ): OverlayPatch => ({
      ...createPatchFromBox(box, text, canvas, align),
      id,
      userModified: true,
    });
    const changed = [
      cellPatch(edit.cellId, edit.box, edit.text, edit.align),
    ];

    const value = Number(edit.text.replace(/,/g, "").trim());
    const old = invoice.items[edit.row];
    let updated = invoice;

    if (
      old &&
      edit.text.trim() !== "" &&
      Number.isFinite(value) &&
      (edit.role === "price" || edit.role === "vat" || edit.role === "amount")
    ) {
      const item = { ...old };

      if (edit.role === "price") {
        const diff = value - (old.adjustedUnitPrice ?? old.unitPrice);
        item.adjustedUnitPrice = value;
        item.adjustedTotal = round(
          old.adjustedTotal + diff * (old.quantity || 0)
        );
        if (edit.amountCell) {
          changed.push(
            cellPatch(
              edit.amountCell.cellId,
              edit.amountCell.box,
              item.adjustedTotal.toFixed(2),
              "right"
            )
          );
        }
      } else if (edit.role === "vat") {
        item.adjustedVatAmount = value;
      } else {
        item.adjustedTotal = value;
      }

      const totalDiff = item.adjustedTotal - old.adjustedTotal;
      const vatDiff = item.adjustedVatAmount - old.adjustedVatAmount;
      item.increaseAmount = round(old.increaseAmount + totalDiff);

      const vatTotal = round(
        (invoice.recalculatedVatTotal ?? 0) + vatDiff
      );

      updated = {
        ...invoice,
        items: invoice.items.map((it, i) => (i === edit.row ? item : it)),
        taxes: distributeRecalculatedVatAcrossTaxes(
          invoice.taxes,
          Math.round(vatTotal * 100)
        ),
        recalculatedVatTotal: vatTotal,
        adjustedSubtotal: round(
          (invoice.adjustedSubtotal ?? invoice.subtotal) + totalDiff - vatDiff
        ),
        totalIncrease: round(invoice.totalIncrease + totalDiff),
        finalTotal: round(invoice.finalTotal + totalDiff),
      };
      setInvoice(updated);
    }

    const ids = new Set(changed.map((p) => p.id));
    const autoPatches = buildOverlayPatches(updated, ocrLines, canvas);
    setPatches((prev) => [
      ...autoPatches,
      ...prev.filter((p) => p.kind === "custom" && !ids.has(p.id)),
      ...changed,
    ]);
  }

  function handleUndoTable() {
    const previous = tableHistory[tableHistory.length - 1];
    if (!previous) return;
    lastCell.current = "";
    setTableHistory((h) => h.slice(0, -1));
    setInvoice(previous.invoice);
    setPatches(previous.patches);
  }

  // every upload gets a number; cancel makes the old one stale
  const runId = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  function handleCancelUpload() {
    runId.current += 1;
    abortRef.current?.abort();
    setLoading(false);
    setStatus("");
  }

  async function processFile(file: File) {
    const run = ++runId.current;
    const controller = new AbortController();
    abortRef.current = controller;
    const cancelled = () => run !== runId.current;
    setLoading(true);
    setError("");
    setStatus("Loading document...");

    try {
      setLastFileName(file.name);
      const loaded = await loadDocumentToCanvas(file);
      if (cancelled()) return;

      let text = loaded.nativeText;
      let lines = loaded.nativeLines;

      if (!text || text.trim().length < 30) {
        setStatus("Running OCR (Tesseract.js)...");
        const ocr = await runTesseractOcr(loaded.canvas, (pct) => {
          if (!cancelled()) setStatus(`Running OCR... ${pct}%`);
        });
        if (cancelled()) return;
        text = ocr.text;
        lines = ocr.lines;
      }

      setStatus("Extracting fields with Groq AI...");

      const structuredOcrText = buildRowOrderedText(lines, text);

      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ocrText: structuredOcrText }),
        signal: controller.signal,
      });

      const data = await res.json();
      if (cancelled()) return;
      if (!res.ok) {
        throw new Error(data.error || "Extraction failed.");
      }

      const extracted = recalculateInvoiceTotals(
        data.invoice as ExtractedInvoice,
        extraAmount
      );
      setBaseCanvas(loaded.canvas);
      setOcrLines(lines);
      setTableHistory([]);
      setInvoice(extracted);
      setPatches(buildOverlayPatches(extracted, lines, loaded.canvas));
      setPatchHistory([]);
      setStatus("");
    } catch (err) {
      if (cancelled()) return;
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setStatus("");
    } finally {
      if (!cancelled()) setLoading(false);
    }
  }

  function rebuildWithCustomPatches(
    recalculated: ExtractedInvoice,
    canvas: HTMLCanvasElement
  ) {
    const autoPatches = buildOverlayPatches(recalculated, ocrLines, canvas);
    setPatches((prev) => [
      ...autoPatches,
      ...prev.filter((p) => p.kind === "custom"),
    ]);
  }

  function handleUpdateExtraAmount(newExtra: number) {
    const safeExtra = Number.isFinite(newExtra) ? newExtra : 0;
    setExtraAmount(safeExtra);
    setTableHistory([]);
    setPatches((prev) => prev.filter((p) => !p.id.startsWith("table-")));
    if (!invoice || !baseCanvas) return;
    const recalculated = recalculateInvoiceTotals(invoice, safeExtra);
    setInvoice(recalculated);
    rebuildWithCustomPatches(recalculated, baseCanvas);
  }

  function handleApplyExtraAmount() {
    const trimmedInput = extraInput.trim();
    const nextExtra = trimmedInput === "" ? 0 : Number(trimmedInput);
    const safeExtra = Number.isFinite(nextExtra) ? nextExtra : 0;

    if (!invoice || loading || safeExtra === 0 || safeExtra === extraAmount) return;

    setExtraInput(String(safeExtra));
    handleUpdateExtraAmount(safeExtra);
  }

  function handleUpdateTaxAmount(taxId: string, newOriginalAmount: number) {
    if (!invoice || !baseCanvas) return;
    const updatedTaxes = invoice.taxes.map((t) =>
      t.id === taxId ? { ...t, originalAmount: newOriginalAmount } : t
    );
    const recalculated = recalculateInvoiceTotals(
      {
        ...invoice,
        taxes: updatedTaxes,
      },
      extraAmount
    );
    setInvoice(recalculated);
    rebuildWithCustomPatches(recalculated, baseCanvas);
  }

  function handleUpdateOriginalTotal(newOriginalTotal: number) {
    if (!invoice || !baseCanvas) return;
    const recalculated = recalculateInvoiceTotals(
      {
        ...invoice,
        originalTotal: newOriginalTotal,
      },
      extraAmount
    );
    setInvoice(recalculated);
    rebuildWithCustomPatches(recalculated, baseCanvas);
  }

  function handleUpdatePatch(id: string, updates: Partial<OverlayPatch>) {
    setPatches((prev) => {
      setPatchHistory((hist) => [...hist.slice(-29), prev]);
      return prev.map((p) =>
        p.id === id ? { ...p, ...updates, userModified: true } : p
      );
    });
  }

  function handleAddPatch(patch: OverlayPatch) {
    setPatches((prev) => {
      setPatchHistory((hist) => [...hist.slice(-29), prev]);
      return [...prev, { ...patch, userModified: true }];
    });
  }

  function handleDeletePatch(id: string) {
    setPatches((prev) => {
      setPatchHistory((hist) => [...hist.slice(-29), prev]);
      return prev.filter((p) => p.id !== id);
    });
  }

  function handleUndoPatch() {
    setPatchHistory((hist) => {
      if (hist.length === 0) return hist;
      const previous = hist[hist.length - 1];
      setPatches(previous);
      return hist.slice(0, -1);
    });
  }

  function handleClearManualEdits() {
    if (!invoice || !baseCanvas) return;
    setPatchHistory((hist) => [...hist.slice(-29), patches]);
    setPatches(buildOverlayPatches(invoice, ocrLines, baseCanvas));
  }

  const pendingExtra = extraInput.trim() === "" ? 0 : Number(extraInput);
  const applyExtraEnabled =
    !loading &&
    invoice !== null &&
    Number.isFinite(pendingExtra) &&
    pendingExtra !== 0 &&
    pendingExtra !== extraAmount;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Bill & Invoice Tax Adjuster (+{invoice?.currency || "AED"}{" "}
            {extraAmount.toFixed(2)})
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload a PDF or image bill. OCR + Groq AI extracts every detail,
            distributes your extra amount across items & taxes, and lets you
            edit and export as PDF or PNG.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={async () => {
              const sample = await createSampleBillFile();
              await processFile(sample);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            Try Sample Bill
          </button>
          <button
            type="button"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" });
              router.push("/login");
              router.refresh();
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
        </div>
      </div>

      <label
        className={`mb-6 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center transition ${
          loading
            ? "cursor-not-allowed opacity-50"
            : "cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/30"
        }`}
      >
        <Upload className="mb-2 h-8 w-8 text-indigo-600" />
        <span className="text-sm font-semibold text-slate-800">
          Click to upload PDF, PNG, JPG, or WEBP
        </span>
        <span className="mt-1 text-xs text-slate-500">
          Single-page bills & invoices • Powered by Tesseract.js + PDF.js + Groq
        </span>
        <input
          type="file"
          accept=".pdf,image/png,image/jpeg,image/webp"
          className="hidden"
          disabled={loading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) processFile(file);
          }}
        />
      </label>

      {/* Extra Amount Distribution Bar */}
      <div className="mb-6 flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="extra-amount-input"
            className="text-sm font-semibold text-slate-800"
          >
            Extra Amount to Split ({invoice?.currency || "AED"}):
          </label>
          <input
            id="extra-amount-input"
            type="number"
            step="0.01"
            value={extraInput}
            onFocus={(e) => e.target.select()}
            onChange={(e) =>
              setExtraInput(e.target.value.replace(/^0+(?=\d)/, ""))
            }
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleApplyExtraAmount();
              }
            }}
            onBlur={() => {
              if (extraInput.trim() === "") setExtraInput("0");
            }}
            disabled={loading}
            className="w-32 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 font-mono text-sm font-bold text-emerald-800 shadow-xs focus:border-emerald-500 focus:outline-none"
          />
          <div className="flex items-center gap-1.5">
            {[10, 20, 50, 100].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setExtraInput(String(preset))}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  extraInput === String(preset)
                    ? "bg-emerald-600 text-white"
                    : "border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-100"
                }`}
              >
                +{preset}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-medium text-emerald-900">
          <div>
          {invoice ? (
            <span>
              Split across{" "}
              <strong>{invoice.items.length}</strong> item(s) &{" "}
              <strong>{invoice.taxes.length}</strong> tax line(s) → New Total:{" "}
              <strong className="font-mono text-sm text-emerald-700">
                {invoice.currency} {invoice.finalTotal.toFixed(2)}
              </strong>
            </span>
          ) : (
            <span>
              Upload a bill above to split{" "}
              <strong className="font-mono">AED {extraAmount.toFixed(2)}</strong>{" "}
              across all items & taxes
            </span>
          )}
          </div>
          <button
            type="button"
            disabled={!applyExtraEnabled}
            onClick={handleApplyExtraAmount}
            className="shrink-0 rounded-lg bg-emerald-600 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
          >
            Apply
          </button>
        </div>
      </div>

      {loading && (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-medium text-indigo-800">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{status || "Processing..."}</span>
          <button
            type="button"
            onClick={handleCancelUpload}
            aria-label="Cancel upload"
            title="Cancel"
            className="ml-auto rounded-md p-1 hover:bg-indigo-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="mb-6 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {invoice && baseCanvas && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => printBill(baseCanvas, patches)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-50"
            >
              <Printer className="h-4 w-4 text-indigo-600" />
              Print
            </button>
            <button
              type="button"
              onClick={() => downloadAsPng(baseCanvas, patches)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-50"
            >
              <FileImage className="h-4 w-4 text-indigo-600" />
              Download PNG
            </button>
            <button
              type="button"
              onClick={async () => {
                await downloadAsPdf(baseCanvas, patches);
                fetch("/api/activity/download", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    fileType: "pdf",
                    fileName: lastFileName || "adjusted-invoice.pdf",
                    businessName: invoice.business.name,
                    invoiceNumber: invoice.invoiceNumber,
                    originalTotal: invoice.originalTotal,
                    finalTotal: invoice.finalTotal,
                    currency: invoice.currency,
                  }),
                }).catch(() => {});
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              <Download className="h-4 w-4" />
              <FileText className="h-4 w-4" />
              Download PDF
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <ExtractedDetailsPanel
                invoice={invoice}
                onUpdateTaxAmount={handleUpdateTaxAmount}
                onUpdateOriginalTotal={handleUpdateOriginalTotal}
                itemsTable={
                  <BillItemsTable
                    invoice={invoice}
                    ocrLines={ocrLines}
                    patches={patches}
                    canUndo={tableHistory.length > 0}
                    onUndo={handleUndoTable}
                    onEdit={handleEditCell}
                    onEditEnd={() => {
                      lastCell.current = "";
                    }}
                  />
                }
              />
            </div>
            <div className="lg:col-span-7">
              <OverlayPreviewCanvas
                baseCanvas={baseCanvas}
                ocrLines={ocrLines}
                patches={patches}
                canUndo={patchHistory.length > 0}
                onUpdatePatch={handleUpdatePatch}
                onAddPatch={handleAddPatch}
                onDeletePatch={handleDeletePatch}
                onUndoPatch={handleUndoPatch}
                onClearManualEdits={handleClearManualEdits}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}