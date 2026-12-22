import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bill & Invoice Tax Adjuster (+AED 20.00)",
  description:
    "Upload a PDF or image bill, extract details with OCR + Groq AI, distribute AED 20.00 across taxes, and export as PDF or PNG.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
