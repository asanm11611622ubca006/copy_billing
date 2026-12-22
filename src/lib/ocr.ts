import type { BoundingBox, OcrLine } from "@/types/invoice";

export interface OcrResult {
  text: string;
  lines: OcrLine[];
}

function createPreprocessedOcrCanvas(source: HTMLCanvasElement): {
  canvas: HTMLCanvasElement;
  scale: number;
} {
  // Upscale smaller photos up to 2x (capped at 3200px) with grayscale + contrast
  // so decimal points and small receipt digits are read accurately.
  const maxDim = Math.max(source.width, source.height);
  const scale = maxDim < 1600 ? 2 : maxDim < 2400 ? 1.5 : 1;

  const ocrCanvas = document.createElement("canvas");
  ocrCanvas.width = Math.round(source.width * scale);
  ocrCanvas.height = Math.round(source.height * scale);

  const ctx = ocrCanvas.getContext("2d");
  if (!ctx) return { canvas: source, scale: 1 };

  ctx.filter = "grayscale(100%) contrast(145%) brightness(105%)";
  ctx.drawImage(source, 0, 0, ocrCanvas.width, ocrCanvas.height);
  ctx.filter = "none";

  return { canvas: ocrCanvas, scale };
}

function scaleBox(box: BoundingBox, scale: number): BoundingBox {
  return {
    x0: box.x0 / scale,
    y0: box.y0 / scale,
    x1: box.x1 / scale,
    y1: box.y1 / scale,
  };
}

export async function runTesseractOcr(
  canvas: HTMLCanvasElement,
  onProgress?: (progress: number) => void
): Promise<OcrResult> {
  const { canvas: ocrCanvas, scale } = createPreprocessedOcrCanvas(canvas);
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", undefined, {
    logger: (m) => {
      if (m.status === "recognizing text" && typeof m.progress === "number") {
        onProgress?.(Math.round(m.progress * 100));
      }
    },
  });

  try {
    const result = await worker.recognize(
      ocrCanvas,
      {},
      { text: true, blocks: true }
    );

    const lines: OcrLine[] = [];
    const blocks = result.data.blocks || [];

    for (const block of blocks) {
      for (const para of block.paragraphs || []) {
        for (const line of para.lines || []) {
          const text = line.text?.trim();
          if (!text) continue;
          lines.push({
            text,
            bbox: scaleBox(line.bbox, scale),
            words: (line.words || []).map((w) => ({
              text: w.text,
              bbox: scaleBox(w.bbox, scale),
            })),
          });
        }
      }
    }

    return {
      text: result.data.text || "",
      lines,
    };
  } finally {
    await worker.terminate();
  }
}
