import { flowContentSchema, type FlowContent } from '@trama/core';
import { describe, expect, it } from 'vitest';
import { assignFrames, frameUnder } from './frames';

const flow: FlowContent = flowContentSchema.parse({
  schemaVersion: 1,
  frames: [
    { id: 'grande', title: 'Grande', position: { x: 0, y: 0 }, size: { width: 800, height: 600 } },
    {
      id: 'pequena',
      title: 'Pequena',
      position: { x: 400, y: 320 },
      size: { width: 320, height: 240 },
      zIndex: 1,
    },
  ],
  blocks: [
    // Dentro da grande.
    {
      id: 'dentro',
      type: 'sticky',
      frameId: 'grande',
      position: { x: 40, y: 40 },
      size: { width: 160, height: 152 },
    },
    // Marcado na grande, mas arrastado para fora dela.
    {
      id: 'saiu',
      type: 'sticky',
      frameId: 'grande',
      position: { x: 960, y: 40 },
      size: { width: 160, height: 152 },
    },
    // Solto, mas em cima da pequena (que está por cima da grande).
    {
      id: 'caiu',
      type: 'sticky',
      position: { x: 480, y: 360 },
      size: { width: 160, height: 152 },
    },
    // Solto e longe de tudo.
    {
      id: 'longe',
      type: 'sticky',
      position: { x: 1200, y: 800 },
      size: { width: 160, height: 152 },
    },
  ],
});

const frameOf = (result: FlowContent, id: string) =>
  result.blocks.find((block) => block.id === id)?.frameId;

describe('moldura de cada bloco pela posição', () => {
  it('vale a moldura que contém o meio do bloco; com duas, a de cima', () => {
    const [, , caiu, longe] = flow.blocks;
    expect(caiu && frameUnder(caiu, flow.frames)?.id).toBe('pequena');
    expect(longe && frameUnder(longe, flow.frames)).toBeUndefined();
  });

  it('o bloco que sai fica solto, o que cai entra, e o resto não muda', () => {
    const result = assignFrames(flow);
    expect(frameOf(result, 'dentro')).toBe('grande');
    expect(frameOf(result, 'saiu')).toBeUndefined();
    expect(result.blocks.find((block) => block.id === 'saiu')).not.toHaveProperty('frameId');
    expect(frameOf(result, 'caiu')).toBe('pequena');
    expect(frameOf(result, 'longe')).toBeUndefined();
    expect(flowContentSchema.safeParse(result).success).toBe(true);
  });

  it('com ids, só mexe nesses blocos', () => {
    const result = assignFrames(flow, ['caiu']);
    expect(frameOf(result, 'caiu')).toBe('pequena');
    expect(frameOf(result, 'saiu')).toBe('grande');
  });

  it('sem nada para mudar, devolve o mesmo fluxo', () => {
    const settled = assignFrames(flow);
    expect(assignFrames(settled)).toBe(settled);
  });
});
