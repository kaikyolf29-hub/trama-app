import type { Arrow, Block, FlowContent, Frame, Size } from '@trama/core';
import { GRID_SIZE, snapToGrid } from '@trama/core';
import type { Edge, Node } from '@xyflow/react';

/** Dados de um nó de bloco no React Flow. */
export type BlockNodeData = { kind: 'block'; block: Block };
/** Dados de um nó de moldura no React Flow. */
export type FrameNodeData = { kind: 'frame'; frame: Frame };

export type BlockNode = Node<BlockNodeData, 'block'>;
export type FrameNode = Node<FrameNodeData, 'frame'>;
export type CanvasNode = BlockNode | FrameNode;
export type CanvasEdge = Edge<{ arrow: Arrow }>;

/** Molduras ficam sempre atrás dos blocos. */
export const FRAME_LAYER = -1000;

/** Uma moldura como nó do React Flow. */
export function frameToNode(frame: Frame): FrameNode {
  return {
    id: frame.id,
    type: 'frame',
    position: { ...frame.position },
    width: frame.size.width,
    height: frame.size.height,
    zIndex: FRAME_LAYER + frame.zIndex,
    draggable: !frame.locked,
    deletable: !frame.locked,
    data: { kind: 'frame', frame },
  };
}

/** Um bloco como nó do React Flow; dentro de moldura, a posição fica relativa a ela. */
export function blockToNode(block: Block, parent?: Frame): BlockNode {
  const position = parent
    ? { x: block.position.x - parent.position.x, y: block.position.y - parent.position.y }
    : { ...block.position };
  return {
    id: block.id,
    type: 'block',
    position,
    ...(parent ? { parentId: parent.id } : {}),
    width: block.size.width,
    height: block.size.height,
    zIndex: block.zIndex,
    draggable: !block.locked,
    deletable: !block.locked,
    data: { kind: 'block', block },
  };
}

/** Uma seta como aresta do React Flow. */
export function arrowToEdge(arrow: Arrow): CanvasEdge {
  return {
    id: arrow.id,
    source: arrow.from.nodeId,
    target: arrow.to.nodeId,
    sourceHandle: arrow.from.side ?? null,
    targetHandle: arrow.to.side ?? null,
    type: 'arrow',
    data: { arrow },
  };
}

/**
 * Do formato do core (posições absolutas no quadro) para o React Flow, onde um bloco
 * dentro de moldura tem posição relativa à moldura (`parentId`). As molduras vêm antes
 * na lista, como o React Flow pede para pais e filhos.
 */
export function toReactFlow(flow: FlowContent): { nodes: CanvasNode[]; edges: CanvasEdge[] } {
  const frames = new Map(flow.frames.map((frame) => [frame.id, frame]));
  const frameNodes = flow.frames.map(frameToNode);
  const blockNodes = flow.blocks.map((block) =>
    blockToNode(block, block.frameId ? frames.get(block.frameId) : undefined),
  );
  const edges = flow.arrows.map(arrowToEdge);

  return { nodes: [...frameNodes, ...blockNodes], edges };
}

/** Menor lado que um bloco ou moldura pode ficar ao mudar de tamanho pelos cantos. */
export const MIN_SIDE = GRID_SIZE * 4;

/**
 * Do React Flow de volta para o core: posições absolutas, encaixadas na grade de 8 px. Os nós em
 * `resized` (redimensionados pelos cantos) levam o tamanho que o nó mostra, também na grade; os
 * outros ficam com o tamanho guardado (o nó pode estar um instante atrás, como as etapas que
 * acabaram de crescer). O resto de cada bloco e moldura vem dos dados originais.
 */
export function fromReactFlow(
  flow: FlowContent,
  nodes: CanvasNode[],
  resized: Iterable<string> = [],
): FlowContent {
  const sized = new Set(resized);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const absolute = (node: CanvasNode): { x: number; y: number } => {
    const parent = node.parentId ? byId.get(node.parentId) : undefined;
    const base = parent ? absolute(parent) : { x: 0, y: 0 };
    return { x: base.x + node.position.x, y: base.y + node.position.y };
  };
  const place = (id: string, fallback: { x: number; y: number }) => {
    const node = byId.get(id);
    if (!node) return fallback;
    const { x, y } = absolute(node);
    return { x: snapToGrid(x), y: snapToGrid(y) };
  };

  // Só muda o tamanho de quem o nó mostra diferente: uma imagem fora da grade não é arredondada.
  const measure = (id: string, stored: Size): Size => {
    const node = sized.has(id) ? byId.get(id) : undefined;
    if (!node?.width || !node.height) return stored;
    if (node.width === stored.width && node.height === stored.height) return stored;
    return {
      width: Math.max(MIN_SIDE, snapToGrid(node.width)),
      height: Math.max(MIN_SIDE, snapToGrid(node.height)),
    };
  };

  return {
    ...flow,
    frames: flow.frames.map((frame) => ({
      ...frame,
      position: place(frame.id, frame.position),
      size: measure(frame.id, frame.size),
    })),
    blocks: flow.blocks.map((block) => ({
      ...block,
      position: place(block.id, block.position),
      size: measure(block.id, block.size),
    })),
  };
}
