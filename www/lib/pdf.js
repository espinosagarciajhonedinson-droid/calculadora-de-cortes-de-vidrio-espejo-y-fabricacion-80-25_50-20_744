function pdfEscape(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function joinLines(lines) {
  return lines.filter(Boolean).join("\n") + "\n";
}

export function buildSimplePdf({ title, lines }) {
  const pageW = 595.28;
  const pageH = 841.89;

  const marginX = 44;
  let y = pageH - 64;

  const content = [];
  content.push("q");
  content.push("0.07 0.10 0.18 rg");
  content.push(`${marginX} ${pageH - 92} ${pageW - marginX * 2} 44 re f`);
  content.push("Q");

  content.push("BT");
  content.push("/F1 18 Tf");
  content.push("1 1 1 rg");
  content.push(`${marginX + 12} ${pageH - 76} Td`);
  content.push(`(${pdfEscape(title || "Cotización")}) Tj`);
  content.push("ET");

  content.push("BT");
  content.push("/F1 11 Tf");
  content.push("0 0 0 rg");
  y = pageH - 120;
  for (const line of lines || []) {
    content.push(`${marginX} ${y} Td`);
    content.push(`(${pdfEscape(line)}) Tj`);
    content.push("T*");
    y -= 14;
    if (y < 60) break;
  }
  content.push("ET");

  const stream = joinLines(content);
  const streamBytes = new TextEncoder().encode(stream);

  // objetos
  const objects = [];
  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(`2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n`);
  objects.push(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );
  objects.push(`4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);
  objects.push(`5 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n${stream}endstream\nendobj\n`);

  // construir PDF
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefStart = pdf.length;
  pdf += "xref\n";
  pdf += `0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    const off = String(offsets[i]).padStart(10, "0");
    pdf += `${off} 00000 n \n`;
  }
  pdf += "trailer\n";
  pdf += `<< /Size ${objects.length + 1} /Root 1 0 R >>\n`;
  pdf += "startxref\n";
  pdf += `${xrefStart}\n`;
  pdf += "%%EOF\n";

  return new Blob([pdf], { type: "application/pdf" });
}

