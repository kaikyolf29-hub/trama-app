import {
  blockSchema,
  snapToGrid,
  type AnchorSide,
  type Arrow,
  type Block,
  type FlowContent,
  type Point,
  type Size,
} from '@trama/core';
import { createArrow, newId } from './create';

/**
 * Para onde o mapa cresce a partir de um bloco: uma ideia ligada à direita ou à esquerda (o
 * Tab escolhe o lado), ou uma ideia "ao lado", embaixo (o Enter): irmã, ligada ao mesmo bloco
 * de antes, ou filha embaixo quando o bloco não vem de ninguém.
 */
export type GrowDirection = 'right' | 'left' | 'below';

/** Espaço entre um bloco e a ideia ligada a ele (para os lados) e entre irmãos (para baixo). */
export const GROW_GAP_X = 96;
export const GROW_GAP_Y = 24;
/** Tamanho de um ramo quando a ideia nova não copia o tamanho de quem a criou. */
export const BRANCH_SIZE: Size = { width: 192, height: 72 };

const centerX = (block: Block) => block.position.x + block.size.width / 2;
const centerY = (block: Block) => block.position.y + block.size.height / 2;

/** A seta que chega no bloco vinda de outro bloco: de onde a ideia veio. */
function incoming(flow: FlowContent, id: string): { arrow: Arrow; parent: Block } | undefined {
  for (const arrow of flow.arrows) {
    if (arrow.to.nodeId !== id) continue;
    const parent = flow.blocks.find((block) => block.id === arrow.from.nodeId);
    if (parent) return { arrow, parent };
  }
  return undefined;
}

/**
 * O lado para onde o mapa cresce com o Tab: o contrário de onde a ideia veio (um ramo à esquerda
 * do centro cresce para a esquerda). Sem ninguém antes, para a direita.
 */
export function awaySide(flow: FlowContent, id: string): 'right' | 'left' {
  const block = flow.blocks.find((item) => item.id === id);
  const from = incoming(flow, id);
  if (!block || !from) return 'right';
  return centerX(block) < centerX(from.parent) ? 'left' : 'right';
}

/** A ideia nova se parece com a de origem: mesma cara, sem o texto. */
function lookalike(source: Block, sibling: boolean, at: Point, id: string): Block {
  const base = { id, position: at };
  switch (source.type) {
    case 'sticky':
      return blockSchema.parse({ ...base, type: 'sticky', size: source.size, color: source.color });
    case 'text':
      return blockSchema.parse({
        ...base,
        type: 'text',
        size: source.size,
        font: source.font,
        fontSize: source.fontSize,
        color: source.color,
      });
    case 'card':
      return blockSchema.parse({ ...base, type: 'card', size: source.size });
    case 'shape': {
      // Do centro (elipse) saem ramos retangulares; irmãos copiam a forma.
      const fromCenter = source.shape === 'ellipse' && !sibling;
      return blockSchema.parse({
        ...base,
        type: 'shape',
        shape: fromCenter ? 'rectangle' : source.shape,
        size: fromCenter ? BRANCH_SIZE : source.size,
      });
    }
    default:
      return blockSchema.parse({ ...base, type: 'shape', size: BRANCH_SIZE });
  }
}

const overlaps = (a: { position: Point; size: Size }, b: { position: Point; size: Size }) =>
  a.position.x < b.position.x + b.size.width &&
  b.position.x < a.position.x + a.size.width &&
  a.position.y < b.position.y + b.size.height &&
  b.position.y < a.position.y + a.size.height;

/** Desce até achar um lugar livre (no máximo 200 tentativas), na grade. */
function freeSpot(flow: FlowContent, x: number, y: number, size: Size): Point {
  let spot = { x: snapToGrid(x), y: snapToGrid(y) };
  for (let tries = 0; tries < 200; tries++) {
    const taken = flow.blocks.some((block) => overlaps({ position: spot, size }, block));
    if (!taken) return spot;
    spot = { x: spot.x, y: snapToGrid(spot.y + size.height + GROW_GAP_Y) };
  }
  return spot;
}

const opposite: Record<AnchorSide, AnchorSide> = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
};

/**
 * Cria a próxima ideia do mapa a partir de um bloco (Tab, Enter ou o "+" do lado): o bloco novo,
 * parecido com o de origem, num lugar livre, e a seta que liga os dois. Os filhos de um lado
 * ficam um embaixo do outro. Devolve `null` se o id não é de um bloco.
 */
export function growFrom(
  flow: FlowContent,
  sourceId: string,
  direction: GrowDirection,
  makeId: () => string = newId,
): { block: Block; arrow: Arrow } | null {
  const source = flow.blocks.find((block) => block.id === sourceId);
  if (!source) return null;
  const id = makeId();

  if (direction === 'below') {
    const from = incoming(flow, sourceId);
    const probe = lookalike(source, true, source.position, id);
    const at = freeSpot(
      flow,
      source.position.x,
      source.position.y + source.size.height + GROW_GAP_Y,
      probe.size,
    );
    const block = { ...probe, position: at };
    // Irmã: ligada ao mesmo bloco de antes, pelos mesmos lados. Sem ninguém antes: filha embaixo.
    const arrow = from
      ? createArrow(
          {
            nodeId: from.parent.id,
            ...(from.arrow.from.side ? { side: from.arrow.from.side } : {}),
          },
          { nodeId: id, ...(from.arrow.to.side ? { side: from.arrow.to.side } : {}) },
        )
      : createArrow({ nodeId: sourceId, side: 'bottom' }, { nodeId: id, side: 'top' });
    return { block, arrow };
  }

  const probe = lookalike(source, false, source.position, id);
  const { width, height } = probe.size;
  const x =
    direction === 'right'
      ? source.position.x + source.size.width + GROW_GAP_X
      : source.position.x - GROW_GAP_X - width;
  // Os filhos que já existem deste lado: o novo entra embaixo do último.
  const children = flow.arrows
    .filter((arrow) => arrow.from.nodeId === sourceId)
    .map((arrow) => flow.blocks.find((block) => block.id === arrow.to.nodeId))
    .filter((block): block is Block => block !== undefined)
    .filter((block) =>
      direction === 'right' ? centerX(block) > centerX(source) : centerX(block) < centerX(source),
    );
  const y =
    children.length > 0
      ? Math.max(...children.map((child) => child.position.y + child.size.height)) + GROW_GAP_Y
      : centerY(source) - height / 2;
  const block = { ...probe, position: freeSpot(flow, x, y, probe.size) };
  const side: AnchorSide = direction === 'right' ? 'right' : 'left';
  const arrow = createArrow({ nodeId: sourceId, side }, { nodeId: id, side: opposite[side] });
  return { block, arrow };
}
