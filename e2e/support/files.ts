import { PDFDocument } from "pdf-lib";

/** A minimal, valid one-page PDF, built with a correct xref table so strict readers accept it. */
export function tinyPdf(text: string): Buffer {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    (() => {
      const stream = `BT /F1 12 Tf 24 72 Td (${text.replace(/[()\\]/g, "")}) Tj ET`;
      return `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    })(),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

/**
 * Opens the bytes as a PDF with a real parser (pdf-lib), which follows xref and object streams
 * as PDF 1.5+ writers produce them, and reports the page count. Throws if it is not a PDF.
 */
export async function openPdf(bytes: Buffer): Promise<{ pages: number; version: string }> {
  const header = bytes.subarray(0, 8).toString("latin1");
  if (!header.startsWith("%PDF-")) throw new Error(`not a PDF: starts with ${JSON.stringify(header)}`);
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return { pages: doc.getPageCount(), version: header.slice(5).trim() };
}
