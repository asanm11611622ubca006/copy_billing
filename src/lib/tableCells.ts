import type { BoundingBox, OcrLine } from "@/types/invoice";

const clean = (s: string) =>
  s.replace(/[^\p{L}\p{N}.\-]/gu, "").toLowerCase();

export const isNumericCell = (s: string) =>
  /\d/.test(s) && /^-?[\d,.]+%?$/.test(s.replace(/\s|AED|Dhs/gi, ""));

// every place in the OCR lines where this cell text is printed
function findBoxes(lines: OcrLine[], text: string): BoundingBox[] {
  const target = clean(text);
  const found: BoundingBox[] = [];
  if (!target) return found;

  for (const line of lines) {
    const words = line.words;
    for (let start = 0; start < words.length; start++) {
      if (!clean(words[start].text)) continue;
      let joined = "";
      for (let end = start; end < words.length; end++) {
        joined += clean(words[end].text);
        if (joined === target) {
          const part = words.slice(start, end + 1).map((w) => w.bbox);
          found.push({
            x0: Math.min(...part.map((b) => b.x0)),
            y0: Math.min(...part.map((b) => b.y0)),
            x1: Math.max(...part.map((b) => b.x1)),
            y1: Math.max(...part.map((b) => b.y1)),
          });
        }
        if (!target.startsWith(joined)) break;
      }
    }
  }
  return found;
}

const midY = (b: BoundingBox) => (b.y0 + b.y1) / 2;

// position of every table cell on the bill (null = not found)
export function locateTableCells(
  rows: string[][],
  lines: OcrLine[]
): (BoundingBox | null)[][] {
  let lastY = 0;

  return rows.map((row) => {
    const result: (BoundingBox | null)[] = row.map(() => null);

    // the right-most number (usually Amount) decides where the row is
    let anchorCol = -1;
    row.forEach((cell, i) => {
      if (isNumericCell(cell)) anchorCol = i;
    });
    if (anchorCol === -1) return result;

    const anchor = findBoxes(lines, row[anchorCol])
      .filter((b) => midY(b) > lastY)
      .sort((a, b) => midY(a) - midY(b) || b.x0 - a.x0)[0];
    if (!anchor) return result;

    result[anchorCol] = anchor;
    const height = anchor.y1 - anchor.y0;
    let minX = 0;

    row.forEach((cell, i) => {
      if (i === anchorCol) return;
      const match = findBoxes(lines, cell)
        .filter(
          (b) =>
            Math.abs(midY(b) - midY(anchor)) <= height * 2.5 &&
            (!isNumericCell(cell) || (b.x0 >= minX && b.x1 <= anchor.x0))
        )
        .sort(
          (a, b) =>
            Math.abs(midY(a) - midY(anchor)) -
              Math.abs(midY(b) - midY(anchor)) || a.x0 - b.x0
        )[0];
      if (match) {
        result[i] = match;
        minX = match.x1;
      }
    });

    lastY = midY(anchor) + height / 2;
    return result;
  });
}