type Size = { width: number; height: number };

/** Places a rendered drawing on a single PDF page without a print dialog. */
export function drawingPdf(jpeg: ArrayBuffer, pixels: Size, drawing: Size) {
  const encoder = new TextEncoder();
  const chunks: BlobPart[] = [];
  let length = 0;
  const offsets = [0];
  const append = (content: string | ArrayBuffer) => {
    const bytes = typeof content === "string" ? encoder.encode(content) : content;
    chunks.push(bytes);
    length += bytes.byteLength;
  };
  const object = (id: number, write: () => void) => {
    offsets[id] = length;
    append(`${id} 0 obj\n`);
    write();
    append("\nendobj\n");
  };

  const margin = 12;
  const pointsPerUnit = Math.min(0.75, (14400 - margin * 2) / Math.max(drawing.width, drawing.height));
  const width = Math.max(1, Math.round(drawing.width * pointsPerUnit * 100) / 100);
  const height = Math.max(1, Math.round(drawing.height * pointsPerUnit * 100) / 100);
  const commands = `q\n${width} 0 0 ${height} ${margin} ${margin} cm\n/Diagram Do\nQ\n`;

  append("%PDF-1.4\n");
  object(1, () => append("<< /Type /Catalog /Pages 2 0 R >>"));
  object(2, () => append("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"));
  object(3, () => append(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width + margin * 2} ${height + margin * 2}]`
    + " /Resources << /XObject << /Diagram 4 0 R >> >> /Contents 5 0 R >>",
  ));
  object(4, () => {
    append(`<< /Type /XObject /Subtype /Image /Width ${pixels.width} /Height ${pixels.height}`
      + ` /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.byteLength} >>\nstream\n`);
    append(jpeg);
    append("\nendstream");
  });
  object(5, () => append(`<< /Length ${encoder.encode(commands).length} >>\nstream\n${commands}endstream`));

  const xref = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, "0")} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: "application/pdf" });
}
