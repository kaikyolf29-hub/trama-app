import { flowContentSchema, getFlowTemplate, GRID_SIZE, type FlowContent } from '@trama/core';
import { describe, expect, it } from 'vitest';
import { awaySide, GROW_GAP_X, growFrom } from './mindmap';

const map = getFlowTemplate('mindmap').content();
const ids = () => {
  let n = 0;
  return () => `nova-${String(++n)}`;
};
const find = (flow: FlowContent, id: string) => {
  const block = flow.blocks.find((item) => item.id === id);
  if (!block) throw new Error(`sem o bloco ${id}`);
  return block;
};
/** O fluxo com a ideia nova dentro, validado pelo contrato. */
const withGrown = (flow: FlowContent, grown: NonNullable<ReturnType<typeof growFrom>>) =>
  flowContentSchema.parse({
    ...flow,
    blocks: [...flow.blocks, grown.block],
    arrows: [...flow.arrows, grown.arrow],
  });
const overlapping = (flow: FlowContent) =>
  flow.blocks.some((a, i) =>
    flow.blocks.some(
      (b, j) =>
        i < j &&
        a.position.x < b.position.x + b.size.width &&
        b.position.x < a.position.x + a.size.width &&
        a.position.y < b.position.y + b.size.height &&
        b.position.y < a.position.y + a.size.height,
    ),
  );

describe('mapa mental: crescer a partir de um bloco', () => {
  it('o Tab cresce para longe de onde a ideia veio', () => {
    expect(awaySide(map, 'ideia-central')).toBe('right');
    expect(awaySide(map, 'ramo-objetivo')).toBe('right');
    expect(awaySide(map, 'ramo-recursos')).toBe('left');
  });

  it('da ideia central sai um ramo retangular, embaixo dos ramos que já existem do lado', () => {
    const grown = growFrom(map, 'ideia-central', 'right', ids());
    if (!grown) throw new Error('não cresceu');
    const { block, arrow } = grown;
    const center = find(map, 'ideia-central');
    expect(block).toMatchObject({ type: 'shape', shape: 'rectangle', text: '' });
    expect(block.position.x).toBe(center.position.x + center.size.width + GROW_GAP_X);
    const ideias = find(map, 'ramo-ideias');
    expect(block.position.y).toBeGreaterThanOrEqual(ideias.position.y + ideias.size.height);
    expect(arrow).toMatchObject({
      from: { nodeId: 'ideia-central', side: 'right' },
      to: { nodeId: block.id, side: 'left' },
    });
    const next = withGrown(map, grown);
    expect(overlapping(next)).toBe(false);
  });

  it('para a esquerda, o bloco novo fica à esquerda e a seta sai pela esquerda', () => {
    const grown = growFrom(map, 'ramo-recursos', 'left', ids());
    if (!grown) throw new Error('não cresceu');
    const branch = find(map, 'ramo-recursos');
    expect(grown.block.position.x + grown.block.size.width).toBe(branch.position.x - GROW_GAP_X);
    expect(grown.arrow.from.side).toBe('left');
    expect(grown.arrow.to.side).toBe('right');
    // O ramo copia a forma e o tamanho de quem criou.
    expect(grown.block.size).toEqual(branch.size);
  });

  it('o Enter cria uma irmã embaixo, ligada ao mesmo bloco de antes, sem cair em cima de nada', () => {
    const grown = growFrom(map, 'objetivo-1', 'below', ids());
    if (!grown) throw new Error('não cresceu');
    expect(grown.arrow.from).toEqual({ nodeId: 'ramo-objetivo', side: 'right' });
    expect(grown.arrow.to).toEqual({ nodeId: grown.block.id, side: 'left' });
    expect(grown.block.position.x).toBe(find(map, 'objetivo-1').position.x);
    expect(overlapping(withGrown(map, grown))).toBe(false);
  });

  it('sem ninguém antes, o Enter cria uma filha embaixo, ligada por baixo', () => {
    const lonely = flowContentSchema.parse({
      schemaVersion: 1,
      blocks: [
        {
          id: 'nota',
          type: 'sticky',
          color: 'pink',
          position: { x: 0, y: 0 },
          size: { width: 160, height: 152 },
        },
      ],
    });
    const grown = growFrom(lonely, 'nota', 'below', ids());
    expect(grown?.block).toMatchObject({ type: 'sticky', color: 'pink', position: { x: 0 } });
    expect(grown?.arrow).toMatchObject({
      from: { nodeId: 'nota', side: 'bottom' },
      to: { side: 'top' },
    });
  });

  it('crescer várias vezes deixa tudo na grade, sem sobrepor, e o fluxo continua válido', () => {
    let flow = map;
    const makeId = ids();
    for (const [from, direction] of [
      ['ideia-central', 'right'],
      ['ideia-central', 'left'],
      ['ramo-objetivo', 'right'],
      ['ideia-1', 'below'],
      ['ideia-1', 'below'],
    ] as const) {
      const grown = growFrom(flow, from, direction, makeId);
      if (!grown) throw new Error('não cresceu');
      flow = withGrown(flow, grown);
    }
    expect(flow.blocks).toHaveLength(map.blocks.length + 5);
    for (const block of flow.blocks) {
      expect(block.position.x % GRID_SIZE).toBe(0);
      expect(block.position.y % GRID_SIZE).toBe(0);
    }
    expect(overlapping(flow)).toBe(false);
  });

  it('id que não é de um bloco não cresce', () => {
    expect(growFrom(map, 'nada', 'right')).toBeNull();
  });
});
