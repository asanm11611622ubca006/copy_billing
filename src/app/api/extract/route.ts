import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";
import { getAuthenticatedUser } from "@/lib/auth";
import { recordActivity } from "@/lib/store";
import { recalculateInvoiceTotals } from "@/lib/taxDistribution";
import type { ExtractedInvoice } from "@/types/invoice";

const CANDIDATE_MODELS = [
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
];

const SYSTEM_PROMPT = `You are a high-precision invoice and bill parser.
Given raw OCR text (and optional line text) from an uploaded bill or invoice, extract all information into strict JSON matching this exact schema:
{
  "business": {
    "name": "string",
    "address": "string",
    "phone": "string",
    "email": "string",
    "taxId": "string (e.g. TRN / VAT registration number)",
    "website": "string"
  },
  "invoiceNumber": "string",
  "invoiceDate": "string",
  "currency": "string (default AED if AED/Dhs/Dirhams or unclear)",
  "items": [
    {
      "name": "string",
      "description": "string",
      "quantity": 1,
      "unitPrice": 0,
      "discount": 0,
      "vatAmount": 0,
      "rawVatText": "string (exact VAT column text on this item row, e.g. '1.25')",
      "total": 0,
      "rawTotalText": "string (exact Amt/Total column text on this item row, e.g. '26.25')"
    }
  ],
  "subtotal": 0,
  "discountTotal": 0,
  "taxes": [
    {
      "id": "tax-1",
      "label": "string (exact tax label on bill, e.g. Total VAT Amount, VAT 5%, Municipality Fee)",
      "rate": "string (e.g. 5%)",
      "originalAmount": 0,
      "rawAmountText": "string (exact numeric/currency text as printed on the bill for this tax amount, e.g. '25.73' or 'AED 25.73')"
    }
  ],
  "originalTotal": 0,
  "originalTotalRawText": "string (exact numeric/currency text as printed on the bill for the grand total, e.g. '540.22' or 'AED 540.22')",
  "paymentLabel": "string (e.g. EFT Cards, Cash, Card if a payment line equals the total)",
  "paymentAmount": 0,
  "rawPaymentText": "string (exact numeric/currency text on the payment line, e.g. '540.22')",
  "table": {
    "headers": ["string (every column heading of the item table, exactly as printed, left to right)"],
    "rows": [["string (cell text exactly as printed, one entry per heading, same order)"]]
  },
  "websiteLinks": ["string"],
  "otherText": ["string (any remaining notes, payment terms, cashier/table info, footer text)"]
}

Rules:
1. Return ONLY valid JSON. No markdown fences or commentary.
2. All numeric fields must be plain numbers (not strings).
3. Verify arithmetic: if OCR dropped a decimal point (e.g. "2800" instead of "28.00" when Qty is 5 and Amount is 140.00, or "14000" instead of "140.00"), correct the numeric value using Rate * Qty ~= Amount and Subtotal + VAT ~= Total, while keeping rawTotalText / rawVatText as the exact substring from the OCR text so coordinates still match.
4. Extract EVERY separate tax/VAT line (such as "Total VAT Amount", "VAT 5%", "Municipality Fee", "Service Tax") into "taxes". If a receipt only shows one summary VAT line (e.g. "Total VAT Amount: 25.73" or "VAT: 47.62"), put that single line in "taxes". Do not include a separate +20.00 line.
5. "rawAmountText" and "originalTotalRawText" must match the exact substring printed on the bill so the UI can locate their coordinates.
6. If a field is not present on the bill, use "" for strings, [] for arrays, and 0 for numbers.
7. "table" must copy the bill's own item table: same headings, same column order, same cell text. Do not add, rename, recalculate or reformat anything. Use "" for an empty cell. For a multi-line cell use only its main printed line.`;

async function callGroq(
  groq: Groq,
  model: string,
  ocrText: string,
  useJsonMode: boolean = true
) {
  const completion = await groq.chat.completions.create({
    model,
    temperature: 0.1,
    max_tokens: 8192,
    ...(useJsonMode ? { response_format: { type: "json_object" as const } } : {}),
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Extract all invoice fields from this OCR text:\n\n${ocrText.slice(0, 12000)}`,
      },
    ],
  });

  const content = completion.choices?.[0]?.message?.content;
  if (!content || !content.trim()) {
    throw new Error(`Model ${model} returned an empty response.`);
  }
  return completion;
}

async function callGroqWithFallback(groq: Groq, ocrText: string) {
  let lastError: unknown;
  for (const model of CANDIDATE_MODELS) {
    try {
      return await callGroq(groq, model, ocrText, true);
    } catch (err) {
      lastError = err;
      try {
        return await callGroq(groq, model, ocrText, false);
      } catch (err2) {
        lastError = err2;
      }
    }
  }

  // Dynamic fallback: query available models on this Groq key
  const list = await groq.models.list();
  const dynamicModels = (list.data || [])
    .map((m) => m.id)
    .filter(
      (id) =>
        !CANDIDATE_MODELS.includes(id) &&
        !/whisper|orpheus|prompt-guard|safeguard|allam/i.test(id)
    );

  for (const model of dynamicModels) {
    try {
      return await callGroq(groq, model, ocrText, false);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("No compatible Groq chat model available.");
}

function extractJsonObject(raw: string): Partial<ExtractedInvoice> {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Groq did not return a valid JSON object.");
  }
  return JSON.parse(cleaned.slice(start, end + 1)) as Partial<ExtractedInvoice>;
}

function extractNumberFromLine(ocrText: string, pattern: RegExp): number {
  const match = ocrText.match(pattern);
  if (!match || !match[1]) return 0;
  const val = parseFloat(match[1].replace(/,/g, ""));
  return Number.isFinite(val) ? val : 0;
}

export async function POST(req: NextRequest) {
  try {
    const username = await getAuthenticatedUser();
    if (!username) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GROQ_API_KEY is not configured in .env.local." },
        { status: 500 }
      );
    }

    const body = await req.json();
    const ocrText = typeof body?.ocrText === "string" ? body.ocrText.trim() : "";
    const fileType = body?.fileType === "pdf" ? "pdf" : "image";
    const fileName =
      typeof body?.fileName === "string" ? body.fileName.trim() : undefined;
    const fileSize =
      typeof body?.fileSize === "number" && Number.isFinite(body.fileSize)
        ? body.fileSize
        : undefined;

    if (!ocrText) {
      return NextResponse.json(
        { error: "No OCR text was provided for extraction." },
        { status: 400 }
      );
    }

    const groq = new Groq({ apiKey });

    const completion = await callGroqWithFallback(groq, ocrText);

    const rawContent = completion.choices?.[0]?.message?.content;
    if (!rawContent) {
      return NextResponse.json(
        { error: "Groq returned an empty response." },
        { status: 502 }
      );
    }

    const parsed = extractJsonObject(rawContent);

    let originalTotal = Number(parsed.originalTotal) || 0;
    if (originalTotal <= 0) {
      originalTotal =
        extractNumberFromLine(
          ocrText,
          /Total\s*Amount\s*\(?Incl\.?\s*VAT\)?[^\d\n]*([\d,]+\.\d{2})/i
        ) ||
        extractNumberFromLine(
          ocrText,
          /(?:Grand\s*Total|Total\s*Amount|Net\s*Total)[^\d\n]*([\d,]+\.\d{2})/i
        );
    }

    let parsedTaxes = Array.isArray(parsed.taxes) ? parsed.taxes : [];
    if (parsedTaxes.length === 0) {
      const vatFromText = extractNumberFromLine(
        ocrText,
        /Total\s*VAT\s*Amount[^\d\n]*([\d,]+\.\d{2})/i
      );
      if (vatFromText > 0) {
        parsedTaxes = [
          {
            id: "tax-1",
            label: "Total VAT Amount",
            rate: "",
            originalAmount: vatFromText,
            increaseAmount: 0,
            adjustedAmount: vatFromText,
            rawAmountText: vatFromText.toFixed(2),
          },
        ];
      }
    }

    let paymentAmount = Number(parsed.paymentAmount) || 0;
    let paymentLabel = String(parsed.paymentLabel || "");
    if (paymentAmount <= 0) {
      const eftVal = extractNumberFromLine(
        ocrText,
        /(?:EFT\s*Cards?|Card\s*Payment|Cash)[^\d\n]*([\d,]+\.\d{2})/i
      );
      if (eftVal > 0 && Math.abs(eftVal - originalTotal) < 0.05) {
        paymentAmount = eftVal;
        if (!paymentLabel) paymentLabel = "EFT Cards";
      }
    }

    const normalized: ExtractedInvoice = {
      business: {
        name: parsed.business?.name || "",
        address: parsed.business?.address || "",
        phone: parsed.business?.phone || "",
        email: parsed.business?.email || "",
        taxId: parsed.business?.taxId || "",
        website: parsed.business?.website || "",
      },
      invoiceNumber: parsed.invoiceNumber || "",
      invoiceDate: parsed.invoiceDate || "",
      currency: parsed.currency || "AED",
      items: Array.isArray(parsed.items)
        ? parsed.items.map((item) => {
            const qty = Number(item.quantity) || 0;
            let rate = Number(item.unitPrice) || 0;
            let total = Number(item.total) || 0;
            const vat = Number(item.vatAmount) || 0;

            // Fix missing decimal point from OCR (e.g. 14000 -> 140.00 when qty*rate ~= 140)
            if (qty > 0 && rate > 0 && total > 0) {
              if (Math.abs(rate / 100 * qty - total) < 1) rate = Number((rate / 100).toFixed(2));
              if (Math.abs(rate * qty - total / 100) < 1) total = Number((total / 100).toFixed(2));
            }

            return {
              name: String(item.name || ""),
              description: String(item.description || ""),
              quantity: qty,
              unitPrice: rate,
              discount: Number(item.discount) || 0,
              vatAmount: vat,
              rawVatText: String(item.rawVatText || ""),
              total,
              rawTotalText: String(item.rawTotalText || ""),
              increaseAmount: 0,
              adjustedVatAmount: vat,
              adjustedTotal: total,
            };
          })
        : [],
      subtotal: Number(parsed.subtotal) || 0,
      discountTotal: Number(parsed.discountTotal) || 0,
      taxes:
        parsedTaxes.length > 0
          ? parsedTaxes.map((t, idx) => ({
              id: String(t.id || `tax-${idx + 1}`),
              label: String(t.label || `Tax ${idx + 1}`),
              rate: String(t.rate || ""),
              originalAmount: Number(t.originalAmount) || 0,
              increaseAmount: 0,
              adjustedAmount: Number(t.originalAmount) || 0,
              rawAmountText: String(t.rawAmountText || ""),
            }))
          : originalTotal > Number(parsed.subtotal) && Number(parsed.subtotal) > 0
            ? [
                {
                  id: "tax-inferred-vat",
                  label: "Total VAT Amount",
                  rate: "",
                  originalAmount: Number(
                    (originalTotal - (Number(parsed.subtotal) || 0)).toFixed(2)
                  ),
                  increaseAmount: 0,
                  adjustedAmount: Number(
                    (originalTotal - (Number(parsed.subtotal) || 0)).toFixed(2)
                  ),
                  rawAmountText: (
                    originalTotal - (Number(parsed.subtotal) || 0)
                  ).toFixed(2),
                },
              ]
            : [],
      originalTotal,
      totalIncrease: 20,
      finalTotal: originalTotal + 20,
      originalTotalRawText:
        String(parsed.originalTotalRawText || "") ||
        (originalTotal > 0 ? originalTotal.toFixed(2) : ""),
      paymentLabel,
      paymentAmount,
      rawPaymentText:
        String(parsed.rawPaymentText || "") ||
        (paymentAmount > 0 ? paymentAmount.toFixed(2) : ""),
      table: {
        headers: Array.isArray(parsed.table?.headers)
          ? parsed.table.headers.map(String)
          : [],
        rows: Array.isArray(parsed.table?.rows)
          ? parsed.table.rows.filter(Array.isArray).map((row) =>
              (parsed.table?.headers ?? []).map((_, i) => String(row[i] ?? ""))
            )
          : [],
      },
      websiteLinks: Array.isArray(parsed.websiteLinks)
        ? parsed.websiteLinks.map(String)
        : [],
      otherText: Array.isArray(parsed.otherText)
        ? parsed.otherText.map(String)
        : [],
    };

    const calculated = recalculateInvoiceTotals(normalized);

    await recordActivity(
      fileType === "pdf" ? "pdf_upload" : "image_upload",
      username,
      {
        fileName,
        fileSize,
        businessName: calculated.business.name || undefined,
        invoiceNumber: calculated.invoiceNumber || undefined,
        originalTotal: calculated.originalTotal,
        finalTotal: calculated.finalTotal,
        currency: calculated.currency,
      }
    );

    return NextResponse.json({
      invoice: calculated,
      modelUsed: completion.model,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to extract invoice";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}