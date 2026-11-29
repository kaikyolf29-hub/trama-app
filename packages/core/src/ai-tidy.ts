import { z } from 'zod';
import {
  arrowSides,
  layoutFrame,
  layoutNodes,
  LAYOUT_COLUMN_GAP,
  type LayoutEdge,
  type LayoutNode,
} from './ai-layout';
import { aiProviderSchema, aiUsageSchema } from './ai';
import type { Arrow } from './arrow';
import type { Block } from './blocks';
import { flowContentSchema, FLOW_SCHEMA_VERSION, type FlowContent } from './flow';
import type { Frame } from './frame';
import { snapToGrid } from './geometry';

/**
 * "Organizar com IA" no quadro (docs/PLAN.md, "O que a IA faz no Trama": arrumar um fluxo
 * existente, alinhar, agrupar em molduras e sugerir o próximo passo). A IA só lê um resumo do
 * quadro (`flowOutline`) e devolve grupos de blocos e sugestões; quem arruma é o Trama
 * (`applyTidy`), com o mesmo layout automático da etapa 3.3. Nenhum bloco é recriado nem perde
 * conteúdo: imagens, links e etapas continuam os mesmos, só mudam de lugar e de moldura.
 */

/** Limites do resumo que vai para a IA. */
export const TIDY_MAX_BLOCKS = 300;
const TEXT_LIMIT = 120;

/** O que a IA devolve: grupos (com os ids dos blocos) e até três sugestões de próximo passo. */
export const aiTidyOutputSchema = z.object({
  groups: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(80),
        blockIds: z.array(z.string().min(1)).min(1).max(TIDY_MAX_BLOCKS),
      }),
    )
    .max(12),
  nextSteps: z.array(z.string().trim().min(1).max(200)).max(3),
});
export type AiTidyOutput = z.infer<typeof aiTidyOutputSchema>;

/** `POST /ai/tidy`: o quadro de agora (validado pelo core). */
export const aiTidyRequestSchema = z.object({ flow: flowContentSchema });
export type AiTidyRequest = z.input<typeof aiTidyRequestSchema>;

/** A resposta: a saída já validada, mais o provedor, o modelo e o uso. */
export const aiTidyResponseSchema = z.object({
  provider: aiProviderSchema,
  model: z.string().min(1),
  usage: aiUsageSchema,
  output: aiTidyOutputSchema,
});
export type AiTidyResponse = z.infer<typeof aiTidyResponseSchema>;

const clip = (text: string) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > TEXT_LIMIT ? `${flat.slice(0, TEXT_LIMIT - 1)}…` : flat;
};

/** Uma linha de texto para cada bloco: o que a IA precisa para entender o assunto. */
function describe(block: Block): string {
  switch (block.type) {
    case 'text':
      return `texto: "${clip(block.text)}"`;
    case 'card':
      return `cartão: "${clip(block.title)}"${block.description ? ` — ${clip(block.description)}` : ''}`;
    case 'sticky':
      return `nota: "${clip(block.text)}"`;
    case 'shape':
      return `forma: "${clip(block.text)}"`;
    case 'image':
      return `imagem: ${clip(block.caption ?? block.fileName ?? 'sem legenda')}`;
    case 'link':
      return `link: ${clip(block.title ?? block.url)}`;
    case 'checklist':
      return `etapas "${clip(block.title)}": ${block.items.map((item) => clip(item.text)).join('; ')}`;
    case 'audio':
      return `áudio: ${clip(block.transcript ?? 'sem transcrição')}`;
  }
}

/**
 * O resumo do quadro que vai para a IA: os blocos (id, tipo e texto), as molduras de agora e as
 * setas. Até `TIDY_MAX_BLOCKS` blocos, na ordem do quadro (de cima para baixo, da esquerda para a
 * direita).
 */
export function flowOutline(flow: FlowContent): string {
  const blocks = [...flow.blocks]
    .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x)
    .slice(0, TIDY_MAX_BLOCKS);
  const lines = ['Blocos (id · o que é):', ...blocks.map((b) => `- ${b.id} · ${describe(b)}`)];
  if (flow.frames.length > 0) {
    lines.push('', 'Molduras de agora:');
    for (const frame of flow.frames) {
      const inside = flow.blocks.filter((b) => b.frameId === frame.id).map((b) => b.id);
      lines.push(`- "${clip(frame.title || 'Sem nome')}": ${inside.join(', ') || 'vazia'}`);
    }
  }
  if (flow.arrows.length > 0) {
    lines.push('', 'Setas (de → para):');
    for (const arrow of flow.arrows) {
      const label = arrow.label ? ` ("${clip(arrow.label)}")` : '';
      lines.push(`- ${arrow.from.nodeId} → ${arrow.to.nodeId}${label}`);
    }
  }
  return lines.join('\n');
}

export interface ApplyTidyOptions {
  newId?: () => string;
}

/** Espaço entre o quadro arrumado e a coluna das sugestões. */
const SUGGESTION_SIZE = { width: 192, height: 152 } as const;

/**
 * Arruma o quadro com os grupos da IA: cada grupo vira uma moldura com os blocos dele arrumados
 * por dentro; os blocos sem grupo ficam soltos; tudo em colunas seguindo as setas, na grade de
 * 8 px, começando no canto onde o quadro começava. As molduras antigas saem (os passos da aula
 * que apontavam para elas também); id que a IA inventou ou repetiu é ignorado. Cada sugestão vira
 * uma nota amarela ("Próximo passo: ..."), numa coluna à direita.
 */
export function applyTidy(
  flow: FlowContent,
  output: AiTidyOutput,
  options: ApplyTidyOptions = {},
): FlowContent {
  const newId = options.newId ?? (() => crypto.randomUUID());
  const blocksById = new Map(flow.blocks.map((block) => [block.id, block]));
  const origin = flow.blocks.reduce(
    (min, block) => ({
      x: Math.min(min.x, block.position.x),
      y: Math.min(min.y, block.position.y),
    }),
    { x: Infinity, y: Infinity },
  );
  const start = Number.isFinite(origin.x)
    ? { x: snapToGrid(origin.x), y: snapToGrid(origin.y) }
    : { x: 0, y: 0 };

  // Grupos válidos: só ids que existem, cada bloco num grupo só (o primeiro vence).
  const taken = new Set<string>();
  const groups = output.groups
    .map((group) => {
      const ids = group.blockIds.filter((id) => blocksById.has(id) && !taken.has(id));
      for (const id of ids) taken.add(id);
      return { id: newId(), title: group.title, ids };
    })
    .filter((group) => group.ids.length > 0);
  const groupOf = new Map<string, string>();
  for (const group of groups) for (const id of group.ids) groupOf.set(id, group.id);

  const blockEdges = flow.arrows
    .filter((arrow) => blocksById.has(arrow.from.nodeId) && blocksById.has(arrow.to.nodeId))
    .map((arrow) => [arrow.from.nodeId, arrow.to.nodeId] as const);
  const sizeOf = (id: string): LayoutNode => {
    const block = blocksById.get(id)!;
    return { id, width: block.size.width, height: block.size.height };
  };

  const frameLayouts = new Map(
    groups.map((group) => {
      const inside = new Set(group.ids);
      const edges = blockEdges.filter(([a, b]) => inside.has(a) && inside.has(b));
      return [group.id, layoutFrame(group.ids.map(sizeOf), edges)] as const;
    }),
  );

  // O primeiro nível: as molduras novas e os blocos soltos, na ordem do quadro.
  const topOf = (id: string) => groupOf.get(id) ?? id;
  const ordered = [...flow.blocks].sort(
    (a, b) => a.position.y - b.position.y || a.position.x - b.position.x,
  );
  const top: LayoutNode[] = [];
  const seen = new Set<string>();
  for (const block of ordered) {
    const id = topOf(block.id);
    if (seen.has(id)) continue;
    seen.add(id);
    const frame = frameLayouts.get(id);
    top.push(frame ? { id, width: frame.width, height: frame.height } : sizeOf(id));
  }
  const topEdges: LayoutEdge[] = blockEdges.map(([a, b]) => [topOf(a), topOf(b)]);
  const placed = layoutNodes(top, topEdges);
  const at = (id: string) => {
    const point = placed.positions.get(id)!;
    return { x: start.x + point.x, y: start.y + point.y };
  };

  const boxes = new Map<string, { x: number; y: number; width: number; height: number }>();
  const frames: Frame[] = groups.map((group) => {
    const layout = frameLayouts.get(group.id)!;
    const position = at(group.id);
    boxes.set(group.id, { ...position, width: layout.width, height: layout.height });
    return {
      id: group.id,
      title: group.title,
      position,
      size: { width: layout.width, height: layout.height },
      locked: false,
      zIndex: 0,
    };
  });

  const blocks: Block[] = flow.blocks.map((block) => {
    const group = groupOf.get(block.id);
    let position;
    if (group) {
      const frame = boxes.get(group)!;
      const inner = frameLayouts.get(group)!.inner.get(block.id)!;
      position = { x: frame.x + inner.x, y: frame.y + inner.y };
    } else {
      position = at(block.id);
    }
    boxes.set(block.id, { ...position, width: block.size.width, height: block.size.height });
    const { frameId: _old, ...rest } = block;
    return { ...rest, position, ...(group ? { frameId: group } : {}) };
  });

  // Setas: as que ligam blocos continuam, com o lado certo para o novo lugar.
  const arrows: Arrow[] = flow.arrows
    .filter((arrow) => boxes.has(arrow.from.nodeId) && boxes.has(arrow.to.nodeId))
    .map((arrow) => {
      const sides = arrowSides(boxes.get(arrow.from.nodeId)!, boxes.get(arrow.to.nodeId)!);
      return {
        ...arrow,
        from: { nodeId: arrow.from.nodeId, ...(sides ? { side: sides.from } : {}) },
        to: { nodeId: arrow.to.nodeId, ...(sides ? { side: sides.to } : {}) },
      };
    });

  // Sugestões: notas amarelas numa coluna à direita do quadro arrumado.
  const right = snapToGrid(start.x + placed.width + LAYOUT_COLUMN_GAP);
  output.nextSteps.forEach((text, index) => {
    blocks.push({
      id: newId(),
      type: 'sticky',
      text: `Próximo passo: ${text}`,
      color: 'yellow',
      position: { x: right, y: start.y + index * (SUGGESTION_SIZE.height + 32) },
      size: { ...SUGGESTION_SIZE },
      locked: false,
      zIndex: 0,
    });
  });

  const kept = new Set([...blocks.map((b) => b.id), ...frames.map((f) => f.id)]);
  return flowContentSchema.parse({
    ...flow,
    schemaVersion: FLOW_SCHEMA_VERSION,
    blocks,
    frames,
    arrows,
    // Passos da aula: só os nós que continuam (as molduras antigas saem); passo vazio sai.
    presentation: flow.presentation
      .map((step) => ({ ...step, targetIds: step.targetIds.filter((id) => kept.has(id)) }))
      .filter((step) => step.targetIds.length > 0),
  });
}
