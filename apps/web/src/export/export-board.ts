import { exportFileName } from '@trama/core';
import { jpegToPdf } from './pdf';

export type Capture = () => Promise<{ dataUrl: string; width: number; height: number }>;

/** Baixa um arquivo gerado no navegador. */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  return (await fetch(dataUrl)).blob();
}

/** Redesenha a imagem PNG como JPEG (o PDF guarda o JPEG como está). */
async function toJpeg(dataUrl: string, width: number, height: number): Promise<Uint8Array> {
  const image = new Image();
  image.decoding = 'async';
  image.src = dataUrl;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('O navegador não deixou desenhar a imagem.');
  context.drawImage(image, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', 0.92);
  });
  if (!blob) throw new Error('O navegador não deixou gerar a imagem.');
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Exporta o quadro: PNG como sai da captura; PDF com uma página do tamanho do quadro (a imagem
 * vem em dobro de resolução, e cada 2 px viram 1,5 ponto, como 96 px por polegada).
 */
export async function exportBoard(
  capture: Capture,
  title: string,
  format: 'png' | 'pdf',
): Promise<void> {
  const { dataUrl, width, height } = await capture();
  if (format === 'png') {
    downloadBlob(await dataUrlToBlob(dataUrl), exportFileName(title, 'png'));
    return;
  }
  const jpeg = await toJpeg(dataUrl, width, height);
  const pdf = jpegToPdf(jpeg, (width / 2) * 0.75, (height / 2) * 0.75);
  downloadBlob(
    new Blob([pdf.slice().buffer], { type: 'application/pdf' }),
    exportFileName(title, 'pdf'),
  );
}
