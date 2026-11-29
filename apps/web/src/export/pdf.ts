/**
 * Um PDF de uma página com uma imagem JPEG do tamanho da página (exportar o quadro, etapa 4.1).
 * Feito à mão, sem biblioteca: o JPEG entra como está (filtro DCTDecode), e o resto são os
 * objetos mínimos de um PDF 1.4 (catálogo, páginas, página, imagem e o desenho dela).
 */
export function jpegToPdf(jpeg: Uint8Array, width: number, height: number): Uint8Array {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('tamanho de página inválido');
  }
  const encoder = new TextEncoder();
  const fmt = (value: number) => String(Math.round(value * 100) / 100);
  const draw = `q ${fmt(width)} 0 0 ${fmt(height)} 0 0 cm /Im0 Do Q`;
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (chunk: Uint8Array | string) => {
    const bytes = typeof chunk === 'string' ? encoder.encode(chunk) : chunk;
    parts.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, body: () => void) => {
    offsets[id] = length;
    push(`${String(id)} 0 obj\n`);
    body();
    push('\nendobj\n');
  };

  // O comentário com bytes altos avisa aos programas que o arquivo é binário.
  push('%PDF-1.4\n%âãÏÓ\n');
  object(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  object(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  object(3, () =>
    push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(width)} ${fmt(height)}] ` +
        '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>',
    ),
  );
  object(4, () => {
    push(
      `<< /Type /XObject /Subtype /Image /Width ${String(imageSize(jpeg).width)} ` +
        `/Height ${String(imageSize(jpeg).height)} /ColorSpace /DeviceRGB /BitsPerComponent 8 ` +
        `/Filter /DCTDecode /Length ${String(jpeg.length)} >>\nstream\n`,
    );
    push(jpeg);
    push('\nendstream');
  });
  object(5, () => push(`<< /Length ${String(draw.length)} >>\nstream\n${draw}\nendstream`));

  const xref = length;
  push(`xref\n0 6\n0000000000 65535 f \n`);
  for (let id = 1; id <= 5; id++) push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Largura e altura em pixels de um JPEG, lidas do cabeçalho SOF. */
export function imageSize(jpeg: Uint8Array): { width: number; height: number } {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) throw new Error('não é um JPEG');
  let at = 2;
  while (at + 9 < jpeg.length) {
    if (jpeg[at] !== 0xff) throw new Error('JPEG quebrado');
    const marker = jpeg[at + 1] ?? 0;
    const size = ((jpeg[at + 2] ?? 0) << 8) | (jpeg[at + 3] ?? 0);
    // SOF0 a SOF15, menos DHT (C4), JPG (C8) e DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = ((jpeg[at + 5] ?? 0) << 8) | (jpeg[at + 6] ?? 0);
      const width = ((jpeg[at + 7] ?? 0) << 8) | (jpeg[at + 8] ?? 0);
      return { width, height };
    }
    at += 2 + size;
  }
  throw new Error('JPEG sem tamanho');
}
