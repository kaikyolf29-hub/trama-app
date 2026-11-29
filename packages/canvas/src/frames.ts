import type { Block, FlowContent, Frame } from '@trama/core';

type Box = Pick<Block, 'position' | 'size'>;

/**
 * A moldura em que o bloco está: a que contém o meio dele. Com molduras uma sobre a outra, vale
 * a de cima (maior `zIndex`; no empate, a que vem depois na lista).
 */
export function frameUnder(block: Box, frames: readonly Frame[]): Frame | undefined {
  const x = block.position.x + block.size.width / 2;
  const y = block.position.y + block.size.height / 2;
  let found: Frame | undefined;
  for (const frame of frames) {
    const inside =
      x >= frame.position.x &&
      x <= frame.position.x + frame.size.width &&
      y >= frame.position.y &&
      y <= frame.position.y + frame.size.height;
    if (inside && (!found || frame.zIndex >= found.zIndex)) found = frame;
  }
  return found;
}

/**
 * Acerta a moldura dos blocos pela posição, como no Miro: o bloco que sai da moldura fica solto
 * no quadro, e o que cai numa moldura passa a ser dela (e anda junto com ela). Sem `ids`, vale
 * para todos (depois de mudar o tamanho de uma moldura). Devolve o mesmo fluxo se nada mudou.
 */
export function assignFrames(flow: FlowContent, ids?: Iterable<string>): FlowContent {
  const only = ids ? new Set(ids) : null;
  let changed = false;
  const blocks = flow.blocks.map((block): Block => {
    if (only && !only.has(block.id)) return block;
    const frame = frameUnder(block, flow.frames);
    if (frame?.id === block.frameId) return block;
    changed = true;
    if (frame) return { ...block, frameId: frame.id };
    const { frameId: _gone, ...rest } = block;
    return rest;
  });
  return changed ? { ...flow, blocks } : flow;
}
