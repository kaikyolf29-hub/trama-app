import { describe, expect, it } from 'vitest';
import { createEmptyFlow } from './flow';
import {
  exportFileName,
  projectShareResponseSchema,
  sharedFlowSchema,
  shareTokenSchema,
  shareUrl,
} from './share';

const token = 'a'.repeat(32) + '0123456789abcdef'.repeat(2);

describe('link só para leitura', () => {
  it('o token tem 64 caracteres hexadecimais minúsculos', () => {
    expect(shareTokenSchema.safeParse(token).success).toBe(true);
    expect(shareTokenSchema.safeParse(token.toUpperCase()).success).toBe(false);
    expect(shareTokenSchema.safeParse(token.slice(1)).success).toBe(false);
    expect(shareTokenSchema.safeParse(`${token.slice(1)}/`).success).toBe(false);
  });

  it('a resposta diz o link ou que está desligado', () => {
    expect(projectShareResponseSchema.parse({ share: null })).toEqual({ share: null });
    expect(
      projectShareResponseSchema.parse({
        share: { token, createdAt: '2026-11-29T10:00:00.000Z' },
      }).share?.token,
    ).toBe(token);
  });

  it('o quadro compartilhado valida o fluxo', () => {
    const shared = {
      title: 'Episódio 12',
      content: createEmptyFlow(),
      updatedAt: '2026-11-29T10:00:00Z',
    };
    expect(sharedFlowSchema.safeParse(shared).success).toBe(true);
    expect(sharedFlowSchema.safeParse({ ...shared, content: { blocks: 1 } }).success).toBe(false);
  });

  it('o endereço do link fica no site', () => {
    expect(shareUrl('https://trama.exemplo.dev/', token)).toBe(
      `https://trama.exemplo.dev/s/${token}`,
    );
  });
});

describe('nome do arquivo exportado', () => {
  it('tira o que os sistemas de arquivo recusam e os acentos', () => {
    expect(exportFileName('Episódio 12: corte/final', 'png')).toBe('Episodio 12 corte final.png');
    expect(exportFileName('  ', 'pdf')).toBe('Trama.pdf');
    expect(exportFileName('a'.repeat(120), 'pdf')).toBe(`${'a'.repeat(80)}.pdf`);
  });
});
