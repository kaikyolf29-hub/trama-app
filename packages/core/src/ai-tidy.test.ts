import { describe, expect, it } from 'vitest';
import { applyTidy, aiTidyOutputSchema, flowOutline, type AiTidyOutput } from './ai-tidy';
import { videoFlowExample } from './fixtures';
import { createEmptyFlow, flowContentSchema, type FlowContent } from './flow';
import { GRID_SIZE } from './geometry';

const flow = flowContentSchema.parse(videoFlowExample);

const ids = () => {
  let n = 0;
  return () => `novo-${String(++n)}`;
};

const overlaps = (
  a: { position: { x: number; y: number }; size: { width: number; height: number } },
  b: { position: { x: number; y: number }; size: { width: number; height: number } },
) =>
  a.position.x < b.position.x + b.size.width &&
  b.position.x < a.position.x + a.size.width &&
  a.position.y < b.position.y + b.size.height &&
  b.position.y < a.position.y + a.size.height;

describe('resumo do quadro para a IA', () => {
  it('lista cada bloco com id e texto, as molduras e as setas', () => {
    const outline = flowOutline(flow);
    expect(outline).toContain('Blocos (id · o que é):');
    for (const block of flow.blocks) expect(outline).toContain(`- ${block.id} · `);
    expect(outline).toContain('Molduras de agora:');
    expect(outline).toContain('Setas (de → para):');
    expect(outline).toContain('nota: "Fixar comentário com o link do curso"');
  });

  it('corta texto longo', () => {
    const long: FlowContent = {
      ...flow,
      blocks: [
        {
          id: 'longo',
          type: 'sticky',
          text: 'a'.repeat(500),
          color: 'yellow',
          position: { x: 0, y: 0 },
          size: { width: 192, height: 152 },
          locked: false,
          zIndex: 0,
        },
      ],
      frames: [],
      arrows: [],
      presentation: [],
    };
    const line = flowOutline(long).split('\n')[1] ?? '';
    expect(line.length).toBeLessThan(160);
    expect(line.endsWith('…"')).toBe(true);
  });
});

describe('arrumar o quadro com os grupos da IA', () => {
  const [first, second, third] = flow.blocks;
  if (!first || !second || !third) throw new Error('fixture pequena demais');
  const output: AiTidyOutput = aiTidyOutputSchema.parse({
    groups: [
      { title: 'Produção', blockIds: [first.id, second.id, 'inventado'] },
      { title: 'Repetido', blockIds: [second.id, third.id] },
    ],
    nextSteps: ['Gravar a introdução', 'Escolher a música'],
  });
  const tidied = applyTidy(flow, output, { newId: ids() });

  it('mantém todos os blocos com o conteúdo, e acrescenta as sugestões', () => {
    const before = new Map(flow.blocks.map((block) => [block.id, block]));
    for (const block of flow.blocks) {
      const after = tidied.blocks.find((item) => item.id === block.id);
      expect(after?.type).toBe(block.type);
      expect(after?.size).toEqual(block.size);
    }
    const added = tidied.blocks.filter((block) => !before.has(block.id));
    expect(added.map((block) => (block.type === 'sticky' ? block.text : ''))).toEqual([
      'Próximo passo: Gravar a introdução',
      'Próximo passo: Escolher a música',
    ]);
  });

  it('cada grupo vira uma moldura; id inventado e bloco repetido são ignorados', () => {
    expect(tidied.frames.map((frame) => frame.title)).toEqual(['Produção', 'Repetido']);
    const [production, repeated] = tidied.frames;
    const inFrame = (frameId: string | undefined) =>
      tidied.blocks.filter((block) => block.frameId === frameId).map((block) => block.id);
    expect(inFrame(production?.id).sort()).toEqual([first.id, second.id].sort());
    expect(inFrame(repeated?.id)).toEqual([third.id]);
    // As molduras antigas saem; nenhum bloco aponta para elas.
    const old = new Set(flow.frames.map((frame) => frame.id));
    expect(tidied.blocks.some((block) => block.frameId && old.has(block.frameId))).toBe(false);
  });

  it('tudo na grade de 8 px, dentro da moldura certa e sem blocos soltos sobrepostos', () => {
    for (const node of [...tidied.blocks, ...tidied.frames]) {
      expect(node.position.x % GRID_SIZE).toBe(0);
      expect(node.position.y % GRID_SIZE).toBe(0);
    }
    for (const block of tidied.blocks) {
      const frame = tidied.frames.find((item) => item.id === block.frameId);
      if (!frame) continue;
      expect(block.position.x).toBeGreaterThanOrEqual(frame.position.x);
      expect(block.position.y).toBeGreaterThanOrEqual(frame.position.y);
      expect(block.position.x + block.size.width).toBeLessThanOrEqual(
        frame.position.x + frame.size.width,
      );
    }
    const top = [...tidied.frames, ...tidied.blocks.filter((block) => !block.frameId)];
    for (let i = 0; i < top.length; i++) {
      for (let j = i + 1; j < top.length; j++) {
        expect(overlaps(top[i]!, top[j]!)).toBe(false);
      }
    }
  });

  it('as setas entre blocos continuam; os passos da aula só com o que ficou', () => {
    const blockIds = new Set(flow.blocks.map((block) => block.id));
    const kept = flow.arrows.filter(
      (arrow) => blockIds.has(arrow.from.nodeId) && blockIds.has(arrow.to.nodeId),
    );
    expect(tidied.arrows.map((arrow) => arrow.id)).toEqual(kept.map((arrow) => arrow.id));
    const nodes = new Set([...tidied.blocks, ...tidied.frames].map((node) => node.id));
    for (const step of tidied.presentation) {
      expect(step.targetIds.length).toBeGreaterThan(0);
      for (const id of step.targetIds) expect(nodes.has(id)).toBe(true);
    }
  });

  it('sem grupos nem sugestões, só alinha; quadro vazio continua vazio', () => {
    const aligned = applyTidy(flow, { groups: [], nextSteps: [] }, { newId: ids() });
    expect(aligned.frames).toEqual([]);
    expect(aligned.blocks).toHaveLength(flow.blocks.length);
    const empty = createEmptyFlow();
    expect(applyTidy(empty, { groups: [], nextSteps: [] })).toEqual(empty);
  });

  it('a saída da IA tem limites', () => {
    expect(
      aiTidyOutputSchema.safeParse({ groups: [], nextSteps: ['a', 'b', 'c', 'd'] }).success,
    ).toBe(false);
    expect(
      aiTidyOutputSchema.safeParse({ groups: [{ title: '', blockIds: ['x'] }], nextSteps: [] })
        .success,
    ).toBe(false);
  });
});
