import { PDFDocument } from "pdf-lib";
import type { OverlayPatch } from "@/types/invoice";

/**
 * Renders the base bill canvas with all overlay patches onto a target canvas.
 */
export function renderPatchedCanvas(
  baseCanvas: HTMLCanvasElement,
  patches: OverlayPatch[],
  targetCanvas?: HTMLCanvasElement
): HTMLCanvasElement {
  const out = targetCanvas || document.createElement("canvas");
  out.width = baseCanvas.width;
  out.height = baseCanvas.height;

  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  ctx.clearRect(0, 0, out.width, out.height);
  ctx.drawImage(baseCanvas, 0, 0);

  for (const patch of patches) {
    // 1. Mask original text region with sampled background color
    ctx.fillStyle = patch.bgColor;
    ctx.fillRect(patch.x, patch.y, patch.width, patch.height);

    // 2. Draw updated text in matching font, weight, color, softness, and alignment
    ctx.save();
    if (patch.blur && patch.blur > 0) {
      ctx.filter = `blur(${patch.blur}px)`;
    }
    ctx.fillStyle = patch.textColor;
    ctx.font = `${patch.fontWeight} ${patch.fontSize}px ${patch.fontFamily}`;
    ctx.textBaseline = "middle";

    let textX = patch.x + 2;
    if (patch.align === "right") {
      ctx.textAlign = "right";
      textX = patch.x + patch.width - 2;
    } else if (patch.align === "center") {
      ctx.textAlign = "center";
      textX = patch.x + patch.width / 2;
    } else {
      ctx.textAlign = "left";
    }

    const textY = patch.y + patch.height / 2;
    ctx.fillText(patch.newText, textX, textY, Math.max(20, patch.width - 4));
    ctx.restore();
  }

  return out;
}

export async function downloadAsPng(
  baseCanvas: HTMLCanvasElement,
  patches: OverlayPatch[],
  filename: string = "adjusted-invoice.png"
) {
  const patched = renderPatchedCanvas(baseCanvas, patches);
  const blob = await new Promise<Blob | null>((resolve) =>
    patched.toBlob(resolve, "image/png")
  );
  if (!blob) throw new Error("Failed to export PNG.");

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadAsPdf(
  baseCanvas: HTMLCanvasElement,
  patches: OverlayPatch[],
  filename: string = "adjusted-invoice.pdf"
) {
  const patched = renderPatchedCanvas(baseCanvas, patches);
  const pngDataUrl = patched.toDataURL("image/png");
  const pngBytes = await fetch(pngDataUrl).then((r) => r.arrayBuffer());

  const pdfDoc = await PDFDocument.create();
  const pngImage = await pdfDoc.embedPng(pngBytes);
  const page = pdfDoc.addPage([patched.width, patched.height]);
  page.drawImage(pngImage, {
    x: 0,
    y: 0,
    width: patched.width,
    height: patched.height,
  });

  const pdfBytes = await pdfDoc.save();
  const blob = new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
