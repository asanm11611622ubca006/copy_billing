export interface BoundingBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrLine {
  text: string;
  bbox: BoundingBox;
  words: Array<{
    text: string;
    bbox: BoundingBox;
  }>;
}

export interface BusinessDetails {
  name: string;
  address: string;
  phone: string;
  email: string;
  taxId: string;
  website: string;
}

export interface InvoiceLineItem {
  name: string;
  description: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  vatAmount: number;
  rawVatText: string;
  total: number;
  rawTotalText: string;
  increaseAmount: number;
  adjustedUnitPrice?: number;
  adjustedVatAmount: number;
  adjustedTotal: number;
}

export interface TaxLine {
  id: string;
  label: string;
  rate: string;
  originalAmount: number;
  increaseAmount: number;
  adjustedAmount: number;
  rawAmountText: string;
}

export interface ExtractedInvoice {
  business: BusinessDetails;
  invoiceNumber: string;
  invoiceDate: string;
  currency: string;
  items: InvoiceLineItem[];
  subtotal: number;
  adjustedSubtotal?: number;
  discountTotal: number;
  taxes: TaxLine[];
  recalculatedVatTotal?: number;
  originalTotal: number;
  totalIncrease: number;
  finalTotal: number;
  originalTotalRawText: string;
  paymentLabel: string;
  paymentAmount: number;
  rawPaymentText: string;
  table?: { headers: string[]; rows: string[][] };
  websiteLinks: string[];
  otherText: string[];
}

export type TextAlignment = "left" | "center" | "right";

export interface OverlayPatch {
  id: string;
  kind:
    | "item-rate"
    | "item-vat"
    | "item-amt"
    | "subtotal"
    | "tax"
    | "total"
    | "payment"
    | "custom";
  label: string;
  originalText: string;
  newText: string;
  x: number;
  y: number;
  width: number;
  height: number;
  bgColor: string;
  textColor: string;
  fontSize: number;
  fontFamily: string;
  fontWeight: "normal" | "bold";
  align: TextAlignment;
  blur?: number;
  matched: boolean;
  userModified?: boolean;
}