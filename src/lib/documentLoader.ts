import type { OcrLine } from "@/types/invoice";

export interface LoadedDocument {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  nativeText: string;
  nativeLines: OcrLine[];
  sourceType: "pdf" | "image";
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode the uploaded image."));
    };
    img.src = url;
  });
}

export async function loadDocumentToCanvas(file: File): Promise<LoadedDocument> {
  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

  if (!isPdf) {
    const img = await loadImageFromFile(file);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");
    ctx.drawImage(img, 0, 0);

    return {
      canvas,
      width: canvas.width,
      height: canvas.height,
      nativeText: "",
      nativeLines: [],
      sourceType: "image",
    };
  }

  const pdfjsLib = await import("pdfjs-dist");
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url
  ).toString();

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const page = await pdf.getPage(1);

  const scale = 2.0;
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;

  // Extract native PDF text items with coordinates when present
  const textContent = await page.getTextContent();
  const rawItems: Array<{ text: string; x0: number; y0: number; x1: number; y1: number }> = [];

  for (const item of textContent.items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const x0 = tx[4];
    const fontHeight = Math.hypot(tx[2], tx[3]) || 12 * scale;
    const y1 = tx[5];
    const y0 = y1 - fontHeight;
    const width = (item.width || 0) * scale;
    rawItems.push({
      text: item.str,
      x0,
      y0,
      x1: x0 + Math.max(width, 10),
      y1,
    });
  }

  // Group items on similar Y coordinates into lines
  const linesMap = new Map<number, typeof rawItems>();
  for (const item of rawItems) {
    const bucket = Math.round(item.y0 / 8) * 8;
    const existing = linesMap.get(bucket) || [];
    existing.push(item);
    linesMap.set(bucket, existing);
  }

  const nativeLines: OcrLine[] = Array.from(linesMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, items]) => {
      items.sort((a, b) => a.x0 - b.x0);
      const text = items.map((i) => i.text).join(" ");
      const x0 = Math.min(...items.map((i) => i.x0));
      const y0 = Math.min(...items.map((i) => i.y0));
      const x1 = Math.max(...items.map((i) => i.x1));
      const y1 = Math.max(...items.map((i) => i.y1));
      return {
        text,
        bbox: { x0, y0, x1, y1 },
        words: items.map((i) => ({
          text: i.text,
          bbox: { x0: i.x0, y0: i.y0, x1: i.x1, y1: i.y1 },
        })),
      };
    });

  const nativeText = nativeLines.map((l) => l.text).join("\n");

  return {
    canvas,
    width: canvas.width,
    height: canvas.height,
    nativeText,
    nativeLines,
    sourceType: "pdf",
  };
}
