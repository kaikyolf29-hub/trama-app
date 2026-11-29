import type { Arrow, Block, Frame } from '@trama/core';
import { createContext, useContext } from 'react';
import type { CanvasMedia } from './media';
import type { GrowDirection } from './mindmap';
import type { StepTarget } from './steps';

/** O que um bloco ou moldura pode pedir ao quadro. */
export interface CanvasActions {
  /** O nó que está com o texto em edição (clique duplo), se houver. */
  editingId: string | null;
  /** O nó selecionado, quando é um só (os "+" do mapa mental só aparecem nele). */
  soleSelectedId: string | null;
  /**
   * A interface está oculta (gravar uma aula, apresentar ao vivo): os nós ficam sem barra de
   * contexto, cantos, pontos e "+".
   */
  quiet: boolean;
  startEditing: (id: string) => void;
  stopEditing: () => void;
  updateBlock: (next: Block) => void;
  updateFrame: (next: Frame) => void;
  updateArrow: (next: Arrow) => void;
  /** Número do passo da aula em que o nó aparece. */
  stepOf: (id: string) => number | undefined;
  stepCount: number;
  setStep: (id: string, target: StepTarget) => void;
  removeNode: (id: string) => void;
  /** O nó acabou de mudar de tamanho pelos cantos: o quadro grava (e acerta as molduras). */
  resized: (id: string) => void;
  /** Cria a próxima ideia ligada ao bloco (o "+" do lado, como no Tab e no Enter). */
  grow: (id: string, direction: GrowDirection) => void;
  /** Endereço para mostrar uma imagem guardada (veja `CanvasMedia`). */
  resolveImage: CanvasMedia['resolveImage'];
}

export const CanvasContext = createContext<CanvasActions | null>(null);

export function useCanvas(): CanvasActions {
  const canvas = useContext(CanvasContext);
  if (!canvas) throw new Error('useCanvas precisa estar dentro do FlowCanvas.');
  return canvas;
}
