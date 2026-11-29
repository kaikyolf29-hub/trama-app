import { describe, expect, it } from 'vitest';
import { imageSize, jpegToPdf } from './pdf';

/** Um JPEG mínimo: SOI, um APP0 qualquer, SOF0 com o tamanho e EOI (não precisa abrir). */
function fakeJpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0x00,
    0x04,
    0x00,
    0x00,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x03,
    0x01,
    0x22,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
    0xff,
    0xd9,
  ]);
}

describe('PDF de uma página com o quadro', () => {
  it('lê o tamanho do JPEG', () => {
    expect(imageSize(fakeJpeg(2400, 1350))).toEqual({ width: 2400, height: 1350 });
    expect(() => imageSize(new Uint8Array([1, 2, 3]))).toThrow();
  });

  it('monta um PDF válido: cabeçalho, objetos, tabela de posições certa e fim', () => {
    const jpeg = fakeJpeg(2400, 1350);
    const pdf = jpegToPdf(jpeg, 900, 506.25);
    const text = new TextDecoder('latin1').decode(pdf);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('/MediaBox [0 0 900 506.25]');
    expect(text).toContain('/Width 2400 /Height 1350');
    expect(text).toContain(`/Filter /DCTDecode /Length ${String(jpeg.length)}`);
    expect(text).toContain('q 900 0 0 506.25 0 0 cm /Im0 Do Q');

    // A tabela xref aponta para o começo de cada objeto, e startxref para a tabela.
    const startxref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(startxref, startxref + 4)).toBe('xref');
    const entries = text.slice(startxref).split('\n').slice(3, 8);
    entries.forEach((entry, index) => {
      const offset = Number(entry.slice(0, 10));
      expect(text.slice(offset, offset + 7)).toBe(`${String(index + 1)} 0 obj`);
    });
  });

  it('recusa tamanho de página inválido', () => {
    expect(() => jpegToPdf(fakeJpeg(10, 10), 0, 10)).toThrow();
  });
});
