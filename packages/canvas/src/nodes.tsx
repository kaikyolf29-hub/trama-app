import { cn } from '@trama/ui';
import { PlusIcon } from '@trama/ui/icons';
import {
  Handle,
  NodeResizeControl,
  Position,
  type ControlPosition,
  type NodeProps,
} from '@xyflow/react';
import { BlockView } from './block-views';
import { ContextBar } from './context-bar';
import { useCanvas } from './canvas-context';
import {
  MIN_SIDE,
  type BlockNode as BlockNodeType,
  type FrameNode as FrameNodeType,
} from './convert';
import { EditableText } from './EditableText';

const SIDES = [
  ['top', Position.Top],
  ['right', Position.Right],
  ['bottom', Position.Bottom],
  ['left', Position.Left],
] as const;

/**
 * Pontos de conexão no meio de cada borda (o "ponto azul" da tela 1). Cada um serve de
 * saída e de chegada: o quadro usa o modo de conexão solto. Na apresentação (`inert`) ficam
 * invisíveis e sem clique, só para as setas saberem onde ancorar.
 */
export function SideHandles({ visible, inert = false }: { visible: boolean; inert?: boolean }) {
  return (
    <>
      {SIDES.map(([id, position]) => (
        <Handle
          key={id}
          id={id}
          type="source"
          position={position}
          className={cn(
            'size-2.5! rounded-full! border-2! border-canvas! bg-selection! transition-opacity',
            visible ? 'opacity-100' : 'opacity-0',
            // Na apresentação os pontos só servem de âncora das setas: nada clica neles.
            inert && 'pointer-events-none!',
          )}
        />
      ))}
    </>
  );
}

const CORNERS: ControlPosition[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

/**
 * Os quatro cantos para mudar o tamanho (como no Miro), só no nó selecionado. Nos lados ficam os
 * pontos azuis das setas; por isso os cantos, e não as bordas inteiras.
 */
function CornerResizers({
  id,
  visible,
  keepAspectRatio = false,
}: {
  id: string;
  visible: boolean;
  keepAspectRatio?: boolean;
}) {
  const { resized } = useCanvas();
  if (!visible) return null;
  return (
    <>
      {CORNERS.map((position) => (
        <NodeResizeControl
          key={position}
          position={position}
          minWidth={MIN_SIDE}
          minHeight={MIN_SIDE}
          keepAspectRatio={keepAspectRatio}
          onResizeEnd={() => resized(id)}
          className="size-3! rounded-xs! border-2! border-selection! bg-canvas!"
        />
      ))}
    </>
  );
}

const GROW_BUTTONS = [
  {
    direction: 'right',
    label: 'Ideia ligada à direita (Tab)',
    place: 'top-1/2 -right-11 -translate-y-1/2',
  },
  {
    direction: 'left',
    label: 'Ideia ligada à esquerda',
    place: 'top-1/2 -left-11 -translate-y-1/2',
  },
  {
    direction: 'below',
    label: 'Ideia ao lado (Enter)',
    place: 'left-1/2 -bottom-11 -translate-x-1/2',
  },
] as const;

/**
 * Os "+" em volta do bloco selecionado (mapa mental, como no Miro): um toque cria a próxima
 * ideia ligada a ele, à direita, à esquerda ou embaixo. É o Tab e o Enter de quem está no
 * celular. Ficam longe da borda, para não brigar com os pontos azuis das setas.
 */
function GrowButtons({ id, visible }: { id: string; visible: boolean }) {
  const { grow, soleSelectedId } = useCanvas();
  if (!visible || soleSelectedId !== id) return null;
  return (
    <>
      {GROW_BUTTONS.map(({ direction, label, place }) => (
        <button
          key={direction}
          type="button"
          aria-label={label}
          title={label}
          onClick={(event) => {
            event.stopPropagation();
            grow(id, direction);
          }}
          className={cn(
            'nodrag nopan absolute flex size-7 items-center justify-center rounded-full border border-border bg-floating text-text shadow-floating transition-colors',
            'hover:border-selection hover:text-text-strong focus-visible:outline-2 focus-visible:outline-selection',
            place,
          )}
        >
          <PlusIcon size={14} aria-hidden />
        </button>
      ))}
    </>
  );
}

/** Um bloco no quadro. Clique duplo edita o texto. */
export function BlockNode({ id, data, selected, dragging }: NodeProps<BlockNodeType>) {
  const { editingId, startEditing, quiet } = useCanvas();
  const editing = editingId === id;
  const { block } = data;
  // Com a interface oculta, só o bloco: sem pontos, cantos, "+" nem barra.
  const tools = selected && !editing && !quiet;
  return (
    <div
      onDoubleClick={() => {
        // Bloco travado não muda até destravar (clique direito).
        if (!block.locked) startEditing(id);
      }}
      className={cn(
        'relative size-full',
        selected && 'rounded-block outline-2 outline-offset-4 outline-selection',
      )}
    >
      <BlockView block={block} editing={editing} />
      <SideHandles visible={tools} />
      <CornerResizers
        id={id}
        visible={tools && !block.locked && !dragging}
        keepAspectRatio={block.type === 'image'}
      />
      <GrowButtons id={id} visible={tools && !block.locked && !dragging} />
      <ContextBar id={id} block={block} hidden={!tools || block.locked || dragging} />
    </div>
  );
}

/**
 * Moldura: agrupa blocos e dá nome à seção. O nome fica acima da borda e edita no clique duplo.
 * Os cantos mudam o tamanho; arrastar um bloco para fora solta ele, e para dentro põe nela.
 */
export function FrameNode({ id, data, selected, dragging }: NodeProps<FrameNodeType>) {
  const { editingId, startEditing, stopEditing, updateFrame, quiet } = useCanvas();
  const editing = editingId === id;
  const { frame } = data;
  return (
    <div
      className={cn(
        'relative size-full rounded-frame border border-frame-border bg-frame',
        selected && 'outline-2 outline-offset-2 outline-selection',
      )}
    >
      <div
        className="absolute -top-8 left-0 w-full min-w-48"
        onDoubleClick={(event) => {
          event.stopPropagation();
          startEditing(id);
        }}
      >
        <EditableText
          singleLine
          selectAll
          value={frame.title}
          editing={editing}
          label="Nome da moldura"
          placeholder="Nome da seção"
          onCommit={(title) => {
            updateFrame({ ...frame, title });
            stopEditing();
          }}
          className="text-[13px] font-medium text-text-strong"
        >
          <span className="block truncate pt-1 text-[13px] font-medium text-text-muted">
            {frame.title || 'Sem nome'}
          </span>
        </EditableText>
      </div>
      <SideHandles visible={selected && !quiet} />
      <CornerResizers
        id={id}
        visible={selected && !editing && !frame.locked && !dragging && !quiet}
      />
      <ContextBar id={id} hidden={editing || frame.locked || dragging || quiet} />
    </div>
  );
}
