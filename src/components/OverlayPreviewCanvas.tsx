"use client";

import React, { useEffect, useRef, useState } from "react";
import type { OcrLine, OverlayPatch, TextAlignment } from "@/types/invoice";
import { renderPatchedCanvas } from "@/lib/exporter";
import { createPatchFromBox } from "@/lib/overlayStyle";
import {
  SlidersHorizontal,
  Eye,
  EyeOff,
  Trash2,
  MousePointerClick,
  Undo2,
  RotateCcw,
} from "lucide-react";

interface Props {
  baseCanvas: HTMLCanvasElement;
  ocrLines: OcrLine[];
  patches: OverlayPatch[];
  canUndo: boolean;
  onUpdatePatch: (id: string, updates: Partial<OverlayPatch>) => void;
  onAddPatch: (patch: OverlayPatch) => void;
  onDeletePatch: (id: string) => void;
  onUndoPatch: () => void;
  onClearManualEdits: () => void;
}

export function OverlayPreviewCanvas({
  baseCanvas,
  ocrLines,
  patches,
  canUndo,
  onUpdatePatch,
  onAddPatch,
  onDeletePatch,
  onUndoPatch,
  onClearManualEdits,
}: Props) {
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedId, setSelectedId] = useState<string>("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showOutlines, setShowOutlines] = useState(true);

  // Only show items the user manually clicked/changed at the bottom
  const manualPatches = patches.filter(
    (p) => p.kind === "custom" || p.userModified
  );

  const selectedPatch =
    manualPatches.find((p) => p.id === selectedId) ||
    manualPatches[manualPatches.length - 1] ||
    null;

  const editingPatch = editingId
    ? patches.find((p) => p.id === editingId) || null
    : null;

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    renderPatchedCanvas(baseCanvas, patches, canvas);

    if (showOutlines) {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      for (const p of patches) {
        ctx.save();
        ctx.strokeStyle = p.id === selectedPatch?.id ? "#4f46e5" : "#10b981";
        ctx.lineWidth = p.id === selectedPatch?.id ? 2.5 : 1.5;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(p.x, p.y, p.width, p.height);
        ctx.restore();
      }
    }
  }, [baseCanvas, patches, showOutlines, selectedPatch?.id]);

  useEffect(() => {
    if (editingId && inlineInputRef.current) {
      inlineInputRef.current.focus();
      inlineInputRef.current.select();
    }
  }, [editingId]);

  function getCanvasCoords(e: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = previewRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      cx: (e.clientX - rect.left) * scaleX,
      cy: (e.clientY - rect.top) * scaleY,
    };
  }

  function handleCanvasClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const coords = getCanvasCoords(e);
    if (!coords) return;
    const { cx, cy } = coords;

    // 1. Check if clicking an existing patch
    const hitPatch = [...patches]
      .reverse()
      .find(
        (p) =>
          cx >= p.x &&
          cx <= p.x + p.width &&
          cy >= p.y &&
          cy <= p.y + p.height
      );

    if (hitPatch) {
      if (!hitPatch.userModified) {
        onUpdatePatch(hitPatch.id, { userModified: true });
      }
      setSelectedId(hitPatch.id);
      setEditingId(hitPatch.id);
      return;
    }

    // 2. Check if clicking any OCR word
    for (const line of ocrLines) {
      for (const word of line.words) {
        const pad = 4;
        if (
          cx >= word.bbox.x0 - pad &&
          cx <= word.bbox.x1 + pad &&
          cy >= word.bbox.y0 - pad &&
          cy <= word.bbox.y1 + pad
        ) {
          const isNumeric = /^[\d.,\-+]+$/.test(word.text.trim());
          const newPatch = createPatchFromBox(
            word.bbox,
            word.text,
            baseCanvas,
            isNumeric ? "right" : "left"
          );
          onAddPatch(newPatch);
          setSelectedId(newPatch.id);
          setEditingId(newPatch.id);
          return;
        }
      }
    }

    // 3. Fallback: check if clicking inside any OCR line bounding box
    for (const line of ocrLines) {
      const pad = 4;
      if (
        cx >= line.bbox.x0 - pad &&
        cx <= line.bbox.x1 + pad &&
        cy >= line.bbox.y0 - pad &&
        cy <= line.bbox.y1 + pad
      ) {
        const newPatch = createPatchFromBox(
          line.bbox,
          line.text,
          baseCanvas,
          "left"
        );
        onAddPatch(newPatch);
        setSelectedId(newPatch.id);
        setEditingId(newPatch.id);
        return;
      }
    }
  }

  function handleCanvasDoubleClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const coords = getCanvasCoords(e);
    if (!coords) return;
    const { cx, cy } = coords;

    const box = {
      x0: Math.max(0, cx - 60),
      y0: Math.max(0, cy - 12),
      x1: Math.min(baseCanvas.width, cx + 60),
      y1: Math.min(baseCanvas.height, cy + 12),
    };
    const newPatch = createPatchFromBox(box, "Text", baseCanvas, "left");
    onAddPatch(newPatch);
    setSelectedId(newPatch.id);
    setEditingId(newPatch.id);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
          <span className="text-sm font-semibold text-slate-800">
            Live Document Preview
          </span>
          <span className="hidden items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 sm:inline-flex">
            <MousePointerClick className="h-3 w-3" />
            Click any text/number to edit (double-click to add)
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowOutlines((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          {showOutlines ? (
            <>
              <EyeOff className="h-3.5 w-3.5" /> Hide Patch Boxes
            </>
          ) : (
            <>
              <Eye className="h-3.5 w-3.5" /> Show Patch Boxes
            </>
          )}
        </button>
      </div>

      {/* Canvas Container with Inline Floating Editor */}
      <div className="max-h-[680px] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-3">
        <div className="relative mx-auto w-fit">
          <canvas
            ref={previewRef}
            onClick={handleCanvasClick}
            onDoubleClick={handleCanvasDoubleClick}
            title="Click any text or number to edit directly; double-click blank space to add text"
            className="block h-auto max-w-full cursor-text rounded bg-white shadow-sm"
          />

          {editingPatch && (
            <input
              ref={inlineInputRef}
              type="text"
              value={editingPatch.newText}
              onChange={(e) =>
                onUpdatePatch(editingPatch.id, { newText: e.target.value })
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Escape") {
                  setEditingId(null);
                }
              }}
              onBlur={() => setEditingId(null)}
              style={{
                left: `${(editingPatch.x / baseCanvas.width) * 100}%`,
                top: `${(editingPatch.y / baseCanvas.height) * 100}%`,
                width: `${Math.max(8, (editingPatch.width / baseCanvas.width) * 100)}%`,
                height: `${Math.max(2.5, (editingPatch.height / baseCanvas.height) * 100)}%`,
                backgroundColor: editingPatch.bgColor,
                color: editingPatch.textColor,
                textAlign: editingPatch.align,
              }}
              className="absolute z-20 rounded border-2 border-indigo-600 px-1 font-sans text-xs font-semibold shadow-md outline-none"
            />
          )}
        </div>
      </div>

      {/* Bottom Bar: Only Manually Edited Items + Undo / Restore Original */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {manualPatches.length === 0 ? (
            <p className="text-xs text-slate-500">
              Click any text or number on the preview to edit it. Only your
              manually changed items will appear here.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {manualPatches.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                    selectedPatch?.id === p.id
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {p.newText || p.label}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5">
            {canUndo && (
              <button
                type="button"
                onClick={() => {
                  onUndoPatch();
                  setEditingId(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </button>
            )}

            {selectedPatch && (
              <button
                type="button"
                onClick={() => {
                  onDeletePatch(selectedPatch.id);
                  setEditingId(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Restore Original
              </button>
            )}

            {manualPatches.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  onClearManualEdits();
                  setEditingId(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset All
              </button>
            )}
          </div>
        </div>

        {selectedPatch && (
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-slate-500">
                Text (orig: {selectedPatch.originalText})
              </label>
              <input
                type="text"
                value={selectedPatch.newText}
                onChange={(e) =>
                  onUpdatePatch(selectedPatch.id, { newText: e.target.value })
                }
                className="w-full rounded border border-slate-200 px-2 py-1 font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-slate-500">
                Position X ({selectedPatch.x})
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePatch(selectedPatch.id, { x: selectedPatch.x - 4 })
                  }
                  className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50"
                >
                  -4
                </button>
                <input
                  type="number"
                  value={selectedPatch.x}
                  onChange={(e) =>
                    onUpdatePatch(selectedPatch.id, {
                      x: parseInt(e.target.value, 10) || 0,
                    })
                  }
                  className="w-full rounded border border-slate-200 px-1.5 py-1 font-mono"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePatch(selectedPatch.id, { x: selectedPatch.x + 4 })
                  }
                  className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50"
                >
                  +4
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-slate-500">
                Position Y ({selectedPatch.y})
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePatch(selectedPatch.id, { y: selectedPatch.y - 4 })
                  }
                  className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50"
                >
                  -4
                </button>
                <input
                  type="number"
                  value={selectedPatch.y}
                  onChange={(e) =>
                    onUpdatePatch(selectedPatch.id, {
                      y: parseInt(e.target.value, 10) || 0,
                    })
                  }
                  className="w-full rounded border border-slate-200 px-1.5 py-1 font-mono"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePatch(selectedPatch.id, { y: selectedPatch.y + 4 })
                  }
                  className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50"
                >
                  +4
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-slate-500">Font Size</label>
              <input
                type="number"
                min={8}
                max={72}
                value={selectedPatch.fontSize}
                onChange={(e) =>
                  onUpdatePatch(selectedPatch.id, {
                    fontSize: parseInt(e.target.value, 10) || 14,
                  })
                }
                className="w-full rounded border border-slate-200 px-2 py-1 font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-slate-500">Width</label>
              <input
                type="number"
                value={selectedPatch.width}
                onChange={(e) =>
                  onUpdatePatch(selectedPatch.id, {
                    width: parseInt(e.target.value, 10) || 80,
                  })
                }
                className="w-full rounded border border-slate-200 px-2 py-1 font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-slate-500">Height</label>
              <input
                type="number"
                value={selectedPatch.height}
                onChange={(e) =>
                  onUpdatePatch(selectedPatch.id, {
                    height: parseInt(e.target.value, 10) || 24,
                  })
                }
                className="w-full rounded border border-slate-200 px-2 py-1 font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-slate-500">Alignment</label>
              <select
                value={selectedPatch.align}
                onChange={(e) =>
                  onUpdatePatch(selectedPatch.id, {
                    align: e.target.value as TextAlignment,
                  })
                }
                className="w-full rounded border border-slate-200 bg-white px-2 py-1"
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </div>

            <div className="flex items-end gap-3">
              <div>
                <label className="mb-1 block text-slate-500">Bg</label>
                <input
                  type="color"
                  value={selectedPatch.bgColor}
                  onChange={(e) =>
                    onUpdatePatch(selectedPatch.id, {
                      bgColor: e.target.value,
                    })
                  }
                  className="h-7 w-10 cursor-pointer rounded border border-slate-200"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-500">Text</label>
                <input
                  type="color"
                  value={selectedPatch.textColor}
                  onChange={(e) =>
                    onUpdatePatch(selectedPatch.id, {
                      textColor: e.target.value,
                    })
                  }
                  className="h-7 w-10 cursor-pointer rounded border border-slate-200"
                />
              </div>
              <div className="flex-1">
                <label className="mb-1 block text-slate-500">
                  Blur ({(selectedPatch.blur ?? 0).toFixed(1)}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.1}
                  value={selectedPatch.blur ?? 0}
                  onChange={(e) =>
                    onUpdatePatch(selectedPatch.id, {
                      blur: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
