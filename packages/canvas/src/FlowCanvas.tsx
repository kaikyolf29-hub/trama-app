import {
  presentationStepNumber,
  type Arrow,
  type Block,
  type FlowContent,
  type Frame,
  type PresentationStep,
} from '@trama/core';
import { cn } from '@trama/ui';
import {
  AiIcon,
  ArrowIcon,
  FrameIcon,
  HideIcon,
  ImageIcon,
  OrderIcon,
  PanIcon,
  SelectIcon,
  ShapeIcon,
  ShowIcon,
  StickyIcon,
  TextIcon,
  VideoIcon,
  VoiceIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from '@trama/ui/icons';
import { colors, GRID } from '@trama/ui/tokens';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MarkerType,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
  ViewportPortal,
  type Connection,
  type EdgeChangeset,
  type NodeChangeset,
  type OnNodeDrag,
  type PositionChange,
} from '@xyflow/react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type DragEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { canConnect, sideOf } from './arrows';
import { CanvasContext, type CanvasActions } from './canvas-context';
import {
  arrowToEdge,
  blockToNode,
  FRAME_LAYER,
  frameToNode,
  fromReactFlow,
  toReactFlow,
  type CanvasEdge,
  type CanvasNode,
} from './convert';
import {
  createArrow,
  createBlock,
  createFrame,
  createImageBlock,
  createLinkBlock,
  normalizeLink,
  type CreatableKind,
} from './create';
import { readImageSize } from './image-size';
import {
  IMAGE_TYPES,
  isAcceptedImage,
  localMedia,
  MAX_IMAGE_BYTES,
  type CanvasMedia,
} from './media';
import { ContextMenu, type MenuItem } from './context-menu';
import { duplicateNodes, groupIntoFrame, History } from './edit';
import { assignFrames, frameUnder } from './frames';
import { awaySide, growFrom, type GrowDirection } from './mindmap';
import { edgeTypes, nodeTypes } from './node-types';
import { alignmentGuides, type Guides, type Rect } from './guides';
import { removeNodes } from './remove';
import { FIT_VIEW } from './fit';
import { OrderPanel } from './order-panel';
import { Presenter } from './present-mode';
import { setNodeStep, type StepTarget } from './steps';

/** Selecionar, mover o quadro, ligar com setas, ou criar um tipo de bloco no próximo clique. */
export type CanvasTool = 'select' | 'pan' | 'arrow' | CreatableKind;
type ToolAction = 'image' | 'link' | 'order';
type ScreenPoint = { x: number; y: number };
/** Clique direito: onde abriu e, num nó, o que valia nele naquela hora. */
type MenuState = ScreenPoint & { node?: { id: string; locked: boolean; step?: number } };

export interface FlowCanvasProps {
  /** Conteúdo inicial. Depois disso o quadro guarda o estado e avisa cada mudança. */
  flow: FlowContent;
  /** Chamado a cada mudança (mover, criar, editar, apagar), já na grade de 8 px. */
  onFlowChange?: (flow: FlowContent) => void;
  /** Onde guardar e de onde ler as imagens. Sem ele, ficam só nesta aba. */
  media?: CanvasMedia;
  /** Nome do projeto, mostrado no canto de cima do modo aula. */
  title?: string;
  /** Barras do app por cima do quadro (título, compartilhar, apresentar...). */
  topLeft?: ReactNode;
  /** Pode ser uma função: recebe os controles do quadro (apresentar, ordem da apresentação). */
  topRight?: ReactNode | ((controls: CanvasControls) => ReactNode);
  /** Botão "Falar e organizar" da barra de ferramentas; sem ele, o botão fica desligado. */
  onVoice?: () => void;
  /** Botão "Organizar com IA" da barra de ferramentas; sem ele, o botão fica desligado. */
  onOrganize?: () => void;
  /**
   * Só para ver (o link só para leitura, etapa 4.1): dá para mover a câmera, dar zoom e
   * apresentar, mas não criar, mover, editar, ligar nem apagar. Sem barra de ferramentas.
   */
  readOnly?: boolean;
}

/** O que o app de fora pode pedir ao quadro, como o botão "Apresentar". */
export interface CanvasControls {
  /** Abre o modo aula em tela cheia. */
  present: () => void;
  /** Abre ou fecha o painel "Ordem da apresentação". */
  toggleOrder: () => void;
  /** O modo aula está aberto. */
  presenting: boolean;
  /**
   * Uma imagem PNG (data URL) do quadro inteiro, com 64 px de margem, em dobro de resolução e
   * até 4.000 px de lado. Rejeita se o quadro está vazio.
   */
  captureImage: () => Promise<{ dataUrl: string; width: number; height: number }>;
}

// Distância das barras flutuantes até a borda da tela (16 px, como na tela 1).
const PANEL = 'm-4!';
const CONNECTION_LINE_STYLE = { stroke: colors.selection, strokeWidth: 1.5 };
const MULTI_SELECT_KEYS = ['Shift', 'Meta', 'Control'];
/** Segurar para arrastar uma caixa de seleção (sem ela, arrastar no vazio move o quadro). */
const SELECTION_KEY = 'Shift';
const DELETE_KEYS = ['Backspace', 'Delete'];
/** A imagem exportada: margem em volta do quadro, resolução em dobro e lado máximo em px. */
const CAPTURE_MARGIN = 64;
const CAPTURE_SCALE = 2;
const CAPTURE_MAX = 4000;
/** Distância (px na tela) em que o bloco arrastado encaixa numa guia. */
const GUIDE_THRESHOLD = 6;
const NO_GUIDES: Guides = { vertical: [], horizontal: [] };
/** As linhas das guias atravessam o quadro todo. */
const GUIDE_REACH = 100_000;
/** Folga da borda (px) para a ideia nova do mapa contar como visível: fora das barras e do minimapa. */
const GROW_VIEW_MARGIN = 160;

/** Teclas que escolhem a ferramenta (docs/PLAN.md, "Blocos" e "Interações"). */
const SHORTCUTS: Partial<Record<string, CanvasTool>> = {
  v: 'select',
  h: 'pan',
  t: 'text',
  c: 'card',
  n: 'sticky',
  r: 'shape',
  s: 'arrow',
  e: 'checklist',
  f: 'frame',
};

/** Telas estreitas (celular em pé): sem o minimapa, que tomaria metade da largura. */
const NARROW = '(max-width: 639px)';

function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.(NARROW).matches === true,
  );
  useEffect(() => {
    const query = window.matchMedia?.(NARROW);
    if (!query) return;
    const update = () => setNarrow(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return narrow;
}

/** O quadro do Trama (tela 1): tela cheia, ferramentas flutuando, grade de 8 px. */
export function FlowCanvas(props: FlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}

/** A pessoa está digitando num campo: os atalhos de uma letra ficam quietos. */
function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

function Canvas({
  flow,
  onFlowChange,
  media = localMedia,
  title,
  topLeft,
  topRight,
  onVoice,
  onOrganize,
  readOnly = false,
}: FlowCanvasProps) {
  const initial = useMemo(() => toReactFlow(flow), [flow]);
  const [nodes, setNodes] = useState<CanvasNode[]>(initial.nodes);
  const [edges, setEdges] = useState<CanvasEdge[]>(initial.edges);
  const [tool, setTool] = useState<CanvasTool>('select');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // O fluxo de agora fica também em estado: a barra de contexto mostra "Aula: passo N" e o
  // painel da ordem mostra os nomes dos passos.
  const [snapshot, setSnapshot] = useState(flow);
  const presentation = snapshot.presentation;
  const [orderOpen, setOrderOpen] = useState(false);
  // O fluxo que está sendo apresentado (uma foto): enquanto houver, o modo aula está aberto.
  const [presenting, setPresenting] = useState<FlowContent | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  // Interface oculta (Ctrl+.): só o quadro, para gravar uma aula ou mostrar ao vivo.
  const [chromeHidden, setChromeHidden] = useState(false);
  const narrow = useNarrow();
  const reactFlow = useReactFlow<CanvasNode, CanvasEdge>();
  // O conteúdo do fluxo fica numa ref: os eventos leem e gravam sem esperar uma renderização.
  const content = useRef(flow);
  const history = useRef(new History());
  const wrapper = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // Onde o ponteiro está sobre o quadro: colar põe o bloco ali.
  const pointer = useRef<ScreenPoint | null>(null);
  // Onde o botão direito desceu: arrastar com ele move o quadro, clicar abre o menu.
  const rightDown = useRef<ScreenPoint | null>(null);

  /** Guarda o novo conteúdo, com as posições atuais dos nós, e avisa quem usa o quadro. */
  const commit = useCallback(
    (next: FlowContent, nodesNow: CanvasNode[] = reactFlow.getNodes()) => {
      const before = content.current;
      const after = fromReactFlow(next, nodesNow);
      // Soltar um bloco no mesmo lugar não é mudança: nem avisa, nem entra no histórico.
      if (JSON.stringify(after) === JSON.stringify(before)) return;
      history.current.record(before);
      content.current = after;
      setSnapshot(after);
      onFlowChange?.(after);
    },
    [onFlowChange, reactFlow],
  );

  /** Troca o quadro inteiro por um fluxo (desfazer, refazer, duplicar, agrupar). */
  const show = useCallback(
    (next: FlowContent, selected: readonly string[] = []) => {
      const chosen = new Set(selected);
      const rebuilt = toReactFlow(next);
      setNodes(rebuilt.nodes.map((node) => ({ ...node, selected: chosen.has(node.id) })));
      setEdges(rebuilt.edges);
      setEditingId(null);
      content.current = next;
      setSnapshot(next);
      onFlowChange?.(next);
    },
    [onFlowChange],
  );

  const undo = useCallback(() => {
    const previous = history.current.undo(content.current);
    if (previous) show(previous);
  }, [show]);

  const redo = useCallback(() => {
    const next = history.current.redo(content.current);
    if (next) show(next);
  }, [show]);

  /** O fluxo com as posições de agora e os ids selecionados. */
  const current = useCallback(() => {
    const nodesNow = reactFlow.getNodes();
    return {
      flow: fromReactFlow(content.current, nodesNow),
      selected: nodesNow.filter((node) => node.selected).map((node) => node.id),
    };
  }, [reactFlow]);

  /** Duplica os ids pedidos (clique direito) ou, sem eles, a seleção (Ctrl+D). */
  const duplicate = useCallback(
    (ids?: string[]) => {
      const { flow: base, selected: chosen } = current();
      const selected = ids ?? chosen;
      const { flow: next, copies } = duplicateNodes(base, selected);
      if (copies.length === 0) return;
      history.current.record(content.current);
      show(next, copies);
    },
    [current, show],
  );

  const group = useCallback(() => {
    const { flow: base, selected } = current();
    const result = groupIntoFrame(base, selected);
    if (!result) return;
    history.current.record(content.current);
    show(result.flow, [result.frameId]);
    setEditingId(result.frameId);
  }, [current, show]);

  const updateBlock = useCallback(
    (next: Block) => {
      setNodes((current) =>
        current.map((node) =>
          node.id === next.id && node.type === 'block'
            ? {
                ...node,
                width: next.size.width,
                height: next.size.height,
                zIndex: next.zIndex,
                draggable: !next.locked,
                deletable: !next.locked,
                data: { kind: 'block', block: next },
              }
            : node,
        ),
      );
      const base = content.current;
      commit({
        ...base,
        blocks: base.blocks.map((block) => (block.id === next.id ? next : block)),
      });
    },
    [commit],
  );

  const updateFrame = useCallback(
    (next: Frame) => {
      setNodes((current) =>
        current.map((node) =>
          node.id === next.id && node.type === 'frame'
            ? {
                ...node,
                zIndex: FRAME_LAYER + next.zIndex,
                draggable: !next.locked,
                deletable: !next.locked,
                data: { kind: 'frame', frame: next },
              }
            : node,
        ),
      );
      const base = content.current;
      commit({
        ...base,
        frames: base.frames.map((frame) => (frame.id === next.id ? next : frame)),
      });
    },
    [commit],
  );

  const updateArrow = useCallback(
    (next: Arrow) => {
      setEdges((current) =>
        current.map((edge) =>
          edge.id === next.id ? { ...arrowToEdge(next), selected: edge.selected } : edge,
        ),
      );
      const base = content.current;
      commit({
        ...base,
        arrows: base.arrows.map((arrow) => (arrow.id === next.id ? next : arrow)),
      });
    },
    [commit],
  );

  const setStep = useCallback(
    (id: string, target: StepTarget) => {
      const base = content.current;
      commit({ ...base, presentation: setNodeStep(base.presentation, id, target) });
    },
    [commit],
  );

  /** Painel "Ordem da apresentação": grava os passos pelo mesmo caminho do resto (e do desfazer). */
  const changeOrder = useCallback(
    (next: PresentationStep[]) => commit({ ...content.current, presentation: next }),
    [commit],
  );

  /** Mostra no quadro os nós de um passo: seleciona e leva a câmera até eles. */
  const showStep = useCallback(
    (step: PresentationStep) => {
      const ids = new Set(step.targetIds);
      setNodes((current) => current.map((node) => ({ ...node, selected: ids.has(node.id) })));
      void reactFlow.fitView({
        ...FIT_VIEW,
        nodes: step.targetIds.map((id) => ({ id })),
        duration: 300,
      });
    },
    [reactFlow],
  );

  /** Abre o modo aula com o fluxo de agora; o que acontece lá dentro não volta para o fluxo. */
  const present = useCallback(() => {
    setEditingId(null);
    setMenu(null);
    setPresenting(current().flow);
  }, [current]);
  const exitPresent = useCallback(() => setPresenting(null), []);

  /** Esconde barras, minimapa e zoom (e tira a seleção): fica só o quadro. */
  const hideChrome = useCallback(() => {
    setChromeHidden(true);
    setNodes((current) =>
      current.map((node) => (node.selected ? { ...node, selected: false } : node)),
    );
    setEdges((current) =>
      current.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)),
    );
    setOrderOpen(false);
    setLinkOpen(false);
    setMenu(null);
    setEditingId(null);
    setNotice('Interface oculta. Ctrl+. ou o botão no canto mostram de novo.');
  }, []);
  const showChrome = useCallback(() => setChromeHidden(false), []);
  const toggleOrder = useCallback(() => setOrderOpen((open) => !open), []);

  const removeNode = useCallback(
    (id: string) => void reactFlow.deleteElements({ nodes: [{ id }] }),
    [reactFlow],
  );

  /** Trava ou destrava: travado, o nó não se move, não apaga e não edita. */
  const toggleLock = useCallback(
    (id: string) => {
      const base = content.current;
      const block = base.blocks.find((b) => b.id === id);
      if (block) return updateBlock({ ...block, locked: !block.locked });
      const frame = base.frames.find((f) => f.id === id);
      if (frame) updateFrame({ ...frame, locked: !frame.locked });
    },
    [updateBlock, updateFrame],
  );

  /** Traz para frente: acima dos outros blocos (ou das outras molduras). */
  const bringToFront = useCallback(
    (id: string) => {
      const base = content.current;
      const block = base.blocks.find((b) => b.id === id);
      if (block) {
        const top = Math.max(...base.blocks.map((b) => b.zIndex));
        if (block.zIndex < top || base.blocks.filter((b) => b.zIndex === top).length > 1) {
          updateBlock({ ...block, zIndex: top + 1 });
        }
        return;
      }
      const frame = base.frames.find((f) => f.id === id);
      if (frame)
        updateFrame({ ...frame, zIndex: Math.max(...base.frames.map((f) => f.zIndex)) + 1 });
    },
    [updateBlock, updateFrame],
  );

  const isValidConnection = useCallback(
    (connection: Connection | CanvasEdge) =>
      canConnect(content.current.arrows, connection.source, connection.target),
    [],
  );

  // Puxar o ponto azul até outro bloco cria a seta (docs/PLAN.md, "Interações").
  const onConnect = useCallback(
    (connection: Connection) => {
      if (!isValidConnection(connection)) return;
      const arrow = createArrow(
        { nodeId: connection.source, ...sideOf(connection.sourceHandle) },
        { nodeId: connection.target, ...sideOf(connection.targetHandle) },
      );
      setEdges((current) => [
        ...current.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)),
        { ...arrowToEdge(arrow), selected: true },
      ]);
      const base = content.current;
      commit({ ...base, arrows: [...base.arrows, arrow] });
      setTool((current) => (current === 'arrow' ? 'select' : current));
    },
    [commit, isValidConnection],
  );

  /**
   * Põe um bloco novo no quadro, selecionado (e em edição, se pedir). Criado em cima de uma
   * moldura, já entra nela.
   */
  const addBlock = useCallback(
    (block: Block, edit: boolean) => {
      const base = content.current;
      const frame = frameUnder(block, base.frames);
      const placed: Block = frame ? { ...block, frameId: frame.id } : block;
      setNodes((current) => [
        ...current.map((node) => (node.selected ? { ...node, selected: false } : node)),
        { ...blockToNode(placed, frame), selected: true },
      ]);
      commit({ ...base, blocks: [...base.blocks, placed] });
      if (edit) setEditingId(block.id);
    },
    [commit],
  );

  /**
   * Mapa mental: a próxima ideia ligada ao bloco (Tab, Enter ou o "+" do lado), já selecionada e
   * em edição, com a seta, numa gravação só (um Ctrl+Z desfaz as duas).
   */
  const grow = useCallback(
    (id: string, direction: GrowDirection) => {
      const base = fromReactFlow(content.current, reactFlow.getNodes());
      const grown = growFrom(base, id, direction);
      if (!grown) return;
      const frame = frameUnder(grown.block, base.frames);
      const block: Block = frame ? { ...grown.block, frameId: frame.id } : grown.block;
      setNodes((current) => [
        ...current.map((node) => (node.selected ? { ...node, selected: false } : node)),
        { ...blockToNode(block, frame), selected: true },
      ]);
      setEdges((current) => [...current, arrowToEdge(grown.arrow)]);
      commit({ ...base, blocks: [...base.blocks, block], arrows: [...base.arrows, grown.arrow] });
      setEditingId(block.id);
      // Como no Miro: se a ideia nova caiu fora da tela (ou embaixo das barras), a câmera vai até ela.
      const view = wrapper.current?.getBoundingClientRect();
      if (view && view.width > 0) {
        const { position, size } = block;
        const start = reactFlow.flowToScreenPosition(position);
        const end = reactFlow.flowToScreenPosition({
          x: position.x + size.width,
          y: position.y + size.height,
        });
        const hidden =
          start.x < view.left + GROW_VIEW_MARGIN ||
          start.y < view.top + GROW_VIEW_MARGIN ||
          end.x > view.right - GROW_VIEW_MARGIN ||
          end.y > view.bottom - GROW_VIEW_MARGIN;
        if (hidden) {
          void reactFlow.setCenter(position.x + size.width / 2, position.y + size.height / 2, {
            zoom: reactFlow.getZoom(),
            duration: 200,
          });
        }
      }
    },
    [commit, reactFlow],
  );

  /** Cria um bloco (ou moldura) onde a pessoa clicou, já selecionado e em edição. */
  const create = useCallback(
    (kind: CreatableKind, screen: ScreenPoint) => {
      const at = reactFlow.screenToFlowPosition(screen);
      if (kind === 'frame') {
        const frame = createFrame(at);
        // Molduras vão no começo da lista: o React Flow pede pais antes dos filhos.
        setNodes((current) => [
          { ...frameToNode(frame), selected: true },
          ...current.map((node) => (node.selected ? { ...node, selected: false } : node)),
        ]);
        const base = content.current;
        commit({ ...base, frames: [...base.frames, frame] });
        setEditingId(frame.id);
      } else {
        addBlock(createBlock(kind, at), true);
      }
      setTool('select');
    },
    [addBlock, commit, reactFlow],
  );

  /** O meio do quadro na tela: onde entra o que vem pelos botões. */
  const center = useCallback((): ScreenPoint => {
    const rect = wrapper.current?.getBoundingClientRect();
    return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : { x: 0, y: 0 };
  }, []);

  /** Ponto da tela para o quadro; sem coordenadas válidas no evento, usa o meio. */
  const toFlow = useCallback(
    (screen: ScreenPoint) =>
      reactFlow.screenToFlowPosition(
        Number.isFinite(screen.x) && Number.isFinite(screen.y) ? screen : center(),
      ),
    [center, reactFlow],
  );

  const addLink = useCallback(
    (url: string, screen: ScreenPoint) => {
      addBlock(createLinkBlock(toFlow(screen), url), false);
    },
    [addBlock, toFlow],
  );

  /** Sobe as imagens (arrastadas, coladas ou escolhidas) e cria um bloco para cada uma. */
  const addImages = useCallback(
    async (files: File[], screen: ScreenPoint) => {
      const images = files.filter(isAcceptedImage);
      if (images.length === 0) {
        setNotice('Use uma imagem PNG, JPG, WebP ou GIF.');
        return;
      }
      const at = toFlow(screen);
      for (const [index, file] of images.entries()) {
        if (file.size > MAX_IMAGE_BYTES) {
          setNotice(`${file.name} passa de 10 MB.`);
          continue;
        }
        setNotice('Enviando imagem…');
        try {
          const [src, naturalSize] = await Promise.all([
            media.uploadImage(file),
            readImageSize(file),
          ]);
          // Várias imagens de uma vez ficam em escada, para nenhuma cobrir a outra.
          const offset = index * GRID * 3;
          const block = createImageBlock(
            { x: at.x + offset, y: at.y + offset },
            { src, fileName: file.name, ...(naturalSize ? { naturalSize } : {}) },
          );
          addBlock(block, false);
          setNotice(null);
        } catch {
          setNotice('Não deu para enviar a imagem. Tente de novo.');
        }
      }
    },
    [addBlock, media, toFlow],
  );

  // Guias de alinhamento: só ao arrastar um nó sozinho (docs/PLAN.md, "Interações").
  const dragging = useRef<string | null>(null);
  const [guides, setGuides] = useState<Guides>(NO_GUIDES);

  /** Retângulo de um nó em coordenadas absolutas do quadro. */
  const rectOf = useCallback(
    (node: CanvasNode): Rect | null => {
      const internal = reactFlow.getInternalNode(node.id);
      if (!internal) return null;
      const { x, y } = internal.internals.positionAbsolute;
      return {
        x,
        y,
        width: internal.measured.width ?? node.width ?? 0,
        height: internal.measured.height ?? node.height ?? 0,
      };
    },
    [reactFlow],
  );

  /** Encaixa o nó arrastado nas bordas e no meio dos vizinhos e mostra as linhas. */
  const snapToGuides = useCallback(
    (changes: NodeChangeset<CanvasNode>) => {
      const id = dragging.current;
      if (!id) return;
      const change = changes
        .getForNode(id)
        .find((item): item is PositionChange => item.type === 'position' && item.dragging === true);
      const node = reactFlow.getNode(id);
      if (!change?.position || !node) return;
      const parent = node.parentId ? reactFlow.getInternalNode(node.parentId) : undefined;
      const origin = parent?.internals.positionAbsolute ?? { x: 0, y: 0 };
      const size = rectOf(node);
      if (!size) return;
      const moving = {
        ...size,
        x: origin.x + change.position.x,
        y: origin.y + change.position.y,
      };
      const others = reactFlow
        .getNodes()
        .filter((other) => other.id !== id && other.parentId !== id)
        .map(rectOf)
        .filter((rect): rect is Rect => rect !== null);
      const found = alignmentGuides(moving, others, GUIDE_THRESHOLD / reactFlow.getZoom());
      if (found.x !== undefined || found.y !== undefined) {
        changes.remove(change);
        changes.add({
          ...change,
          position: { x: (found.x ?? moving.x) - origin.x, y: (found.y ?? moving.y) - origin.y },
        });
      }
      setGuides(found);
    },
    [reactFlow, rectOf],
  );

  const onNodesChange = useCallback(
    (changes: NodeChangeset<CanvasNode>) => {
      snapToGuides(changes);
      setNodes((current) => changes.applyTo(current));
    },
    [snapToGuides],
  );

  const onEdgesChange = useCallback((changes: EdgeChangeset<CanvasEdge>) => {
    setEdges((current) => changes.applyTo(current));
  }, []);

  /**
   * Grava depois de mover ou mudar o tamanho. Antes, acerta a moldura dos blocos pela posição
   * (`assignFrames`): sair da moldura solta o bloco, cair numa moldura põe o bloco nela. Se
   * alguma mudou, refaz os nós (a posição de um bloco numa moldura é relativa a ela).
   */
  const settle = useCallback(
    (ids?: Iterable<string>, resizedId?: string) => {
      const nodesNow = reactFlow.getNodes();
      const placed = fromReactFlow(content.current, nodesNow, resizedId ? [resizedId] : []);
      const next = assignFrames(placed, ids);
      if (next === placed) {
        commit(placed, nodesNow);
        return;
      }
      const chosen = new Set(nodesNow.filter((node) => node.selected).map((node) => node.id));
      const rebuilt = toReactFlow(next).nodes.map((node) => ({
        ...node,
        selected: chosen.has(node.id),
      }));
      setNodes(rebuilt);
      commit(next, rebuilt);
    },
    [commit, reactFlow],
  );

  const onNodeDragStop = useCallback<OnNodeDrag<CanvasNode>>(
    (_event, _node, dragged) => {
      dragging.current = null;
      setGuides(NO_GUIDES);
      settle(dragged.filter((node) => node.type === 'block').map((node) => node.id));
    },
    [settle],
  );

  /** Mudou o tamanho: um bloco só confere a moldura dele; uma moldura confere todos os blocos. */
  const resized = useCallback(
    (id: string) => {
      const isFrame = content.current.frames.some((frame) => frame.id === id);
      settle(isFrame ? undefined : [id], id);
    },
    [settle],
  );

  // Delete ou Backspace: some com os nós (e os filhos de uma moldura) e com o que apontava para eles.
  const onDelete = useCallback(
    ({ nodes: removed, edges: removedEdges }: { nodes: CanvasNode[]; edges: CanvasEdge[] }) => {
      const ids = new Set([...removed, ...removedEdges].map((item) => item.id));
      const remaining = reactFlow.getNodes().filter((node) => !ids.has(node.id));
      commit(removeNodes(content.current, ids), remaining);
    },
    [commit, reactFlow],
  );

  const onPaneClick = useCallback(
    (event: MouseEvent) => {
      setLinkOpen(false);
      if (tool !== 'select' && tool !== 'pan' && tool !== 'arrow') {
        create(tool, { x: event.clientX, y: event.clientY });
      }
    },
    [tool, create],
  );

  // Clique duplo num ponto vazio do quadro cria um texto (docs/PLAN.md, "Blocos").
  const onDoubleClick = useCallback(
    (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.classList.contains('react-flow__pane')) {
        create('text', { x: event.clientX, y: event.clientY });
      }
    },
    [create],
  );

  // Arrastar arquivos de imagem ou um link para o quadro cria o bloco no ponto em que soltou.
  const onDragOver = useCallback((event: DragEvent) => {
    const types = event.dataTransfer.types;
    if (types.includes('Files') || types.includes('text/uri-list')) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
  }, []);

  const onDrop = useCallback(
    (event: DragEvent) => {
      const point = { x: event.clientX, y: event.clientY };
      const files = Array.from(event.dataTransfer.files);
      if (files.length > 0) {
        event.preventDefault();
        void addImages(files, point);
        return;
      }
      const first = event.dataTransfer.getData('text/uri-list').split('\n')[0] ?? '';
      const url = normalizeLink(first);
      if (url) {
        event.preventDefault();
        addLink(url, point);
      }
    },
    [addImages, addLink],
  );

  // Colar uma imagem ou um link (fora de um campo de texto) cria o bloco certo.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (readOnly || presenting || isTyping(event.target) || !event.clipboardData) return;
      const point = pointer.current ?? center();
      const files = Array.from(event.clipboardData.files);
      if (files.length > 0) {
        event.preventDefault();
        void addImages(files, point);
        return;
      }
      const text = event.clipboardData.getData('text/plain').trim();
      const url = /^https?:\/\/\S+$/i.test(text) ? normalizeLink(text) : null;
      if (url) {
        event.preventDefault();
        addLink(url, point);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addImages, addLink, center, presenting, readOnly]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (presenting || isTyping(event.target)) return;
      // Ctrl+. (ou Ctrl+\\) esconde e mostra a interface; Esc também mostra. Vale no link só para
      // leitura também.
      if ((event.ctrlKey || event.metaKey) && (event.key === '.' || event.key === '\\')) {
        event.preventDefault();
        if (chromeHidden) showChrome();
        else hideChrome();
        return;
      }
      if (chromeHidden && event.key === 'Escape') {
        showChrome();
        return;
      }
      // No modo aula as teclas são dele (setas, Esc): o editor por baixo fica quieto.
      if (readOnly) return;
      // Ctrl no Windows e no Linux, Cmd no Mac (docs/PLAN.md, "Interações").
      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        const actions: Partial<Record<string, () => void>> = {
          z: event.shiftKey ? redo : undo,
          y: redo,
          d: () => duplicate(),
          g: group,
        };
        const action = actions[key];
        if (action && !event.altKey) {
          event.preventDefault();
          action();
        }
        return;
      }
      if (event.altKey) return;
      if (event.key === 'Escape') {
        setTool('select');
        setLinkOpen(false);
        return;
      }
      // Mapa mental, com um bloco só selecionado: Tab cria uma ideia ligada a ele (para longe de
      // onde ele veio) e Enter, uma ideia ao lado (irmã, embaixo).
      if ((event.key === 'Tab' || event.key === 'Enter') && !event.shiftKey) {
        const chosen = reactFlow.getNodes().filter((node) => node.selected);
        const only = chosen.length === 1 ? chosen[0] : undefined;
        if (only?.type === 'block' && !only.data.block.locked) {
          event.preventDefault();
          grow(only.id, event.key === 'Tab' ? awaySide(content.current, only.id) : 'below');
          return;
        }
      }
      const next = SHORTCUTS[event.key.toLowerCase()];
      if (next) {
        event.preventDefault();
        setTool(next);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    undo,
    redo,
    duplicate,
    group,
    grow,
    presenting,
    readOnly,
    reactFlow,
    chromeHidden,
    hideChrome,
    showChrome,
  ]);

  // O aviso some sozinho depois de alguns segundos.
  useEffect(() => {
    if (!notice || notice === 'Enviando imagem…') return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const onAction = useCallback((action: ToolAction) => {
    if (action === 'image') fileInput.current?.click();
    else setLinkOpen((open) => !open);
  }, []);

  const closeMenu = useCallback(() => setMenu(null), []);

  const menuHandlers = useMemo<MenuHandlers>(
    () => ({ create, duplicate, bringToFront, toggleLock, setStep, removeNode }),
    [create, duplicate, bringToFront, toggleLock, setStep, removeNode],
  );

  const selectedIds = useMemo(
    () => nodes.filter((node) => node.selected).map((node) => node.id),
    [nodes],
  );
  // Uma string (não a lista): os nós só renderizam de novo quando a seleção muda de verdade.
  const soleSelectedId = selectedIds.length === 1 ? (selectedIds[0] ?? null) : null;

  const actions = useMemo<CanvasActions>(() => {
    const nothing = () => undefined;
    return {
      editingId: readOnly ? null : editingId,
      soleSelectedId: readOnly ? null : soleSelectedId,
      quiet: chromeHidden,
      startEditing: readOnly ? nothing : setEditingId,
      stopEditing: () => setEditingId(null),
      updateBlock: readOnly ? nothing : updateBlock,
      updateFrame: readOnly ? nothing : updateFrame,
      updateArrow: readOnly ? nothing : updateArrow,
      stepOf: (id: string) => presentationStepNumber(presentation, id),
      stepCount: presentation.length,
      setStep: readOnly ? nothing : setStep,
      removeNode: readOnly ? nothing : removeNode,
      resized: readOnly ? nothing : resized,
      grow: readOnly ? nothing : grow,
      resolveImage: media.resolveImage,
    };
  }, [
    readOnly,
    editingId,
    soleSelectedId,
    chromeHidden,
    updateBlock,
    updateFrame,
    updateArrow,
    presentation,
    setStep,
    removeNode,
    resized,
    grow,
    media,
  ]);

  const captureImage = useCallback(async () => {
    const viewport = wrapper.current?.querySelector<HTMLElement>('.react-flow__viewport');
    const all = reactFlow.getNodes();
    if (!viewport || all.length === 0) throw new Error('O quadro está vazio.');
    const bounds = reactFlow.getNodesBounds(all);
    const full = {
      width: bounds.width + 2 * CAPTURE_MARGIN,
      height: bounds.height + 2 * CAPTURE_MARGIN,
    };
    const zoom = Math.min(1, CAPTURE_MAX / CAPTURE_SCALE / Math.max(full.width, full.height));
    const width = Math.ceil(full.width * zoom);
    const height = Math.ceil(full.height * zoom);
    const { toPng } = await import('html-to-image');
    const dataUrl = await toPng(viewport, {
      backgroundColor: colors.canvas,
      width,
      height,
      pixelRatio: CAPTURE_SCALE,
      style: {
        width: `${String(width)}px`,
        height: `${String(height)}px`,
        transform: `translate(${String((CAPTURE_MARGIN - bounds.x) * zoom)}px, ${String((CAPTURE_MARGIN - bounds.y) * zoom)}px) scale(${String(zoom)})`,
      },
    });
    return { dataUrl, width: width * CAPTURE_SCALE, height: height * CAPTURE_SCALE };
  }, [reactFlow]);

  const controls = useMemo<CanvasControls>(
    () => ({ present, toggleOrder, presenting: presenting !== null, captureImage }),
    [present, toggleOrder, presenting, captureImage],
  );

  const panning = tool === 'pan';
  const creating = tool !== 'select' && !panning && tool !== 'arrow';

  return (
    <CanvasContext.Provider value={actions}>
      <div
        ref={wrapper}
        // Com o modo aula aberto, o quadro do editor fica por baixo, sem foco nem clique.
        inert={presenting !== null}
        className="trama-canvas relative size-full bg-canvas"
        data-testid="quadro"
        data-creating={creating || undefined}
        data-connecting={tool === 'arrow' || undefined}
        onDoubleClick={readOnly ? undefined : onDoubleClick}
        onDragOver={readOnly ? undefined : onDragOver}
        onDrop={readOnly ? undefined : onDrop}
        onPointerMove={(event) => {
          pointer.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerDown={(event) => {
          if (event.button === 2) rightDown.current = { x: event.clientX, y: event.clientY };
        }}
        onContextMenu={(event) => {
          // O React Flow não chama onPaneContextMenu quando o botão direito também move o
          // quadro; por isso o menu do vazio é aberto aqui, se o ponteiro quase não andou.
          if (readOnly || !(event.target instanceof Element)) return;
          if (!event.target.classList.contains('react-flow__pane')) return;
          event.preventDefault();
          const down = rightDown.current;
          rightDown.current = null;
          if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 4) return;
          setMenu({ x: event.clientX, y: event.clientY });
        }}
        onPointerLeave={() => {
          pointer.current = null;
        }}
      >
        <input
          ref={fileInput}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          multiple
          hidden
          aria-label="Escolher imagem"
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            if (files.length > 0) void addImages(files, center());
          }}
        />
        <ReactFlow<CanvasNode, CanvasEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStart={(_, node, dragged) => {
            dragging.current = dragged.length === 1 ? node.id : null;
          }}
          onNodeDragStop={onNodeDragStop}
          onDelete={onDelete}
          onPaneClick={readOnly ? undefined : onPaneClick}
          onConnect={readOnly ? undefined : onConnect}
          onNodeContextMenu={(event, node) => {
            if (readOnly) return;
            event.preventDefault();
            const base = content.current;
            const found =
              base.blocks.find((b) => b.id === node.id) ??
              base.frames.find((f) => f.id === node.id);
            setMenu({
              x: event.clientX,
              y: event.clientY,
              node: {
                id: node.id,
                locked: found?.locked ?? false,
                step: presentationStepNumber(base.presentation, node.id),
              },
            });
          }}
          isValidConnection={isValidConnection}
          onEdgeDoubleClick={readOnly ? undefined : (_, edge) => setEditingId(edge.id)}
          connectionLineStyle={CONNECTION_LINE_STYLE}
          nodesDraggable={!readOnly && tool !== 'arrow'}
          nodesConnectable={!readOnly}
          elementsSelectable={!readOnly}
          multiSelectionKeyCode={MULTI_SELECT_KEYS}
          // Como no Miro: arrastar no vazio move o quadro (mouse ou um dedo); Shift + arrastar
          // faz a caixa de seleção.
          selectionKeyCode={readOnly ? null : SELECTION_KEY}
          deleteKeyCode={presenting || readOnly ? null : DELETE_KEYS}
          connectionMode={ConnectionMode.Loose}
          snapToGrid
          snapGrid={[GRID, GRID]}
          fitView
          fitViewOptions={FIT_VIEW}
          minZoom={0.1}
          maxZoom={4}
          panOnDrag
          selectionOnDrag={false}
          // Um tremido de até 4 px ainda é clique (criar um bloco), não arrasto.
          paneDragThreshold={4}
          panOnScroll={false}
          zoomOnScroll
          zoomOnPinch
          zoomOnDoubleClick={false}
          defaultEdgeOptions={{
            type: 'arrow',
            markerEnd: { type: MarkerType.ArrowClosed, color: colors.arrow, width: 14, height: 14 },
          }}
          proOptions={{ hideAttribution: true }}
          aria-label="Quadro"
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={24}
            size={1}
            color={colors.canvasDot}
            bgColor={colors.canvas}
          />
          <GuideLines guides={guides} />
          {topLeft && !chromeHidden && (
            <Panel position="top-left" className={PANEL}>
              {topLeft}
            </Panel>
          )}
          {topRight && !chromeHidden && (
            <Panel position="top-right" className={PANEL}>
              <Slot content={topRight} controls={controls} />
            </Panel>
          )}
          {orderOpen && (
            <Panel position="top-right" className="mt-20! mr-4! max-h-[calc(100%-176px)]">
              <OrderPanel
                flow={snapshot}
                selectedIds={selectedIds}
                onChange={changeOrder}
                onShow={showStep}
                onClose={() => setOrderOpen(false)}
              />
            </Panel>
          )}
          {!readOnly && !chromeHidden && (
            <Panel position="center-left" className={PANEL}>
              <div className="relative">
                <Tools
                  tool={tool}
                  onToolChange={setTool}
                  onAction={onAction}
                  linkOpen={linkOpen}
                  orderOpen={orderOpen}
                  onToggleOrder={toggleOrder}
                  onVoice={onVoice}
                  onOrganize={onOrganize}
                />
                {linkOpen && (
                  <LinkPrompt
                    onClose={() => setLinkOpen(false)}
                    onSubmit={(url) => {
                      addLink(url, center());
                      setLinkOpen(false);
                    }}
                  />
                )}
              </div>
            </Panel>
          )}
          {notice && (
            <Panel position="bottom-center" className={PANEL}>
              <p role="status" className={cn('px-4 py-2 text-sm text-text-strong', floatingPanel)}>
                {notice}
              </p>
            </Panel>
          )}
          {menu && <BoardMenu menu={menu} handlers={menuHandlers} onClose={closeMenu} />}
          {chromeHidden ? (
            // Só o botão de voltar, discreto num canto (no celular não há Ctrl+.).
            <Panel position="bottom-right" className={PANEL}>
              <button
                type="button"
                aria-label="Mostrar interface"
                title="Mostrar interface (Ctrl+.)"
                onClick={showChrome}
                className={cn(
                  'flex size-9 items-center justify-center text-text opacity-50 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-selection',
                  floatingPanel,
                )}
              >
                <ShowIcon size={16} aria-hidden />
              </button>
            </Panel>
          ) : (
            <>
              {!narrow && (
                <MiniMap
                  position="bottom-right"
                  pannable
                  zoomable
                  ariaLabel="Minimapa"
                  bgColor={colors.floating}
                  maskColor={colors.overlay}
                  nodeColor={colors.hover}
                  nodeStrokeWidth={0}
                  nodeBorderRadius={3}
                  className="m-4! mb-16!"
                  style={{ borderRadius: 10, border: `1px solid ${colors.border}` }}
                />
              )}
              <Panel position="bottom-right" className={PANEL}>
                <ZoomControls onHide={hideChrome} />
              </Panel>
            </>
          )}
        </ReactFlow>
      </div>
      {presenting && (
        <Presenter flow={presenting} title={title} media={media} onExit={exitPresent} />
      )}
    </CanvasContext.Provider>
  );
}

/** Um canto do quadro que o app preenche: um nó pronto, ou uma função que recebe os controles. */
function Slot({
  content,
  controls,
}: {
  content: ReactNode | ((controls: CanvasControls) => ReactNode);
  controls: CanvasControls;
}) {
  return <>{typeof content === 'function' ? content(controls) : content}</>;
}

/** Caixa para colar o link do vídeo ou do site, ao lado da barra de ferramentas. */
function LinkPrompt({
  onSubmit,
  onClose,
}: {
  onSubmit: (url: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  return (
    <form
      // A validação é a nossa (aceita "vimeo.com/123" sem https); a do navegador recusaria.
      noValidate
      className={cn('absolute top-1/2 left-16 flex w-80 flex-col gap-2 p-3', floatingPanel)}
      style={{ transform: 'translateY(-50%)' }}
      onSubmit={(event) => {
        event.preventDefault();
        const url = normalizeLink(value);
        if (url) onSubmit(url);
        else setInvalid(true);
      }}
    >
      <label htmlFor="trama-link" className="text-xs font-medium text-text-muted">
        Vídeo do YouTube ou do Vimeo, ou o link de um site
      </label>
      <input
        id="trama-link"
        autoFocus
        type="url"
        inputMode="url"
        value={value}
        placeholder="https://"
        aria-invalid={invalid}
        aria-describedby={invalid ? 'trama-link-erro' : undefined}
        onChange={(event) => {
          setValue(event.target.value);
          setInvalid(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
          }
        }}
        className="h-9 rounded-control border border-border bg-surface px-3 text-sm text-text-strong outline-none placeholder:text-text-muted focus:border-selection"
      />
      {invalid && (
        <p id="trama-link-erro" className="text-xs text-text">
          Esse link não parece certo. Confira e tente de novo.
        </p>
      )}
    </form>
  );
}

/** O que o clique direito pode fazer. */
type MenuHandlers = {
  create: (kind: CreatableKind, at: ScreenPoint) => void;
  duplicate: (ids: string[]) => void;
  bringToFront: (id: string) => void;
  toggleLock: (id: string) => void;
  setStep: (id: string, target: StepTarget) => void;
  removeNode: (id: string) => void;
};

/** O menu do clique direito, com os itens para o que foi clicado. */
function BoardMenu({
  menu,
  handlers,
  onClose,
}: {
  menu: MenuState;
  handlers: MenuHandlers;
  onClose: () => void;
}) {
  return (
    <ContextMenu
      x={menu.x}
      y={menu.y}
      label={menu.node ? 'Opções do bloco' : 'Adicionar ao quadro'}
      items={buildMenuItems(menu, handlers)}
      onClose={onClose}
    />
  );
}

/** Itens do clique direito: num nó, o que fazer com ele; no vazio, o menu de blocos. */
function buildMenuItems({ x, y, node }: MenuState, actions: MenuHandlers): MenuItem[] {
  const { create, duplicate, bringToFront, toggleLock, setStep, removeNode } = actions;
  if (!node) {
    const at = { x, y };
    const add = (label: string, kind: CreatableKind, shortcut: string): MenuItem => ({
      label,
      shortcut,
      onSelect: () => create(kind, at),
    });
    return [
      add('Texto', 'text', 'T'),
      add('Cartão', 'card', 'C'),
      add('Nota adesiva', 'sticky', 'N'),
      add('Forma', 'shape', 'R'),
      add('Etapas', 'checklist', 'E'),
      add('Moldura', 'frame', 'F'),
    ];
  }
  const { id, locked, step } = node;
  const items: MenuItem[] = [
    { label: 'Duplicar', shortcut: 'Ctrl+D', onSelect: () => duplicate([id]) },
    { label: 'Trazer para frente', onSelect: () => bringToFront(id) },
    { label: locked ? 'Destravar' : 'Travar', onSelect: () => toggleLock(id) },
    step
      ? {
          label: `Tirar da aula (passo ${step})`,
          separated: true,
          onSelect: () => setStep(id, null),
        }
      : {
          label: 'Pôr num passo novo da aula',
          separated: true,
          onSelect: () => setStep(id, 'new'),
        },
  ];
  if (!locked) {
    items.push({
      label: 'Apagar',
      shortcut: 'Delete',
      separated: true,
      onSelect: () => removeNode(id),
    });
  }
  return items;
}

/** As linhas azuis das guias, desenhadas no próprio quadro (acompanham zoom e movimento). */
function GuideLines({ guides }: { guides: Guides }) {
  if (guides.vertical.length === 0 && guides.horizontal.length === 0) return null;
  return (
    <ViewportPortal>
      <svg
        aria-hidden
        className="pointer-events-none absolute top-0 left-0 overflow-visible"
        width={1}
        height={1}
      >
        {guides.vertical.map((x) => (
          <line
            key={`v${x}`}
            x1={x}
            x2={x}
            y1={-GUIDE_REACH}
            y2={GUIDE_REACH}
            stroke={colors.selection}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {guides.horizontal.map((y) => (
          <line
            key={`h${y}`}
            x1={-GUIDE_REACH}
            x2={GUIDE_REACH}
            y1={y}
            y2={y}
            stroke={colors.selection}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    </ViewportPortal>
  );
}

type ToolButton = {
  label: string;
  icon: ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>;
  tool?: CanvasTool;
  /** Botão que faz algo na hora (abrir arquivo, colar link) em vez de escolher ferramenta. */
  action?: ToolAction;
  /** Tecla de atalho, mostrada na dica. */
  shortcut?: string;
};

// Na ordem da tela 1. Cartão e etapas não têm botão na barra: entram pelas teclas C e E.
const TOOLS: ToolButton[] = [
  { label: 'Selecionar', icon: SelectIcon, tool: 'select', shortcut: 'V' },
  { label: 'Mover quadro', icon: PanIcon, tool: 'pan', shortcut: 'H' },
  { label: 'Texto', icon: TextIcon, tool: 'text', shortcut: 'T' },
  { label: 'Nota adesiva', icon: StickyIcon, tool: 'sticky', shortcut: 'N' },
  { label: 'Forma', icon: ShapeIcon, tool: 'shape', shortcut: 'R' },
  { label: 'Seta', icon: ArrowIcon, tool: 'arrow', shortcut: 'S' },
  { label: 'Imagem', icon: ImageIcon, action: 'image' },
  { label: 'Vídeo ou link', icon: VideoIcon, action: 'link' },
  { label: 'Moldura', icon: FrameIcon, tool: 'frame', shortcut: 'F' },
];

// Abre o painel "Ordem da apresentação" (modo aula, etapa 1.7).
const ORDER_TOOL: ToolButton = { label: 'Ordem da apresentação', icon: OrderIcon, action: 'order' };

// Ligados pelo app (`onVoice`, `onOrganize`): o quadro não sabe falar com a IA sozinho.
const VOICE_TOOL: ToolButton = { label: 'Falar e organizar', icon: VoiceIcon };
const ORGANIZE_TOOL: ToolButton = { label: 'Organizar com IA', icon: AiIcon };

const floatingPanel = 'rounded-block border border-border bg-floating shadow-floating';

function ToolIconButton({
  item,
  active,
  onClick,
}: {
  item: ToolButton;
  active?: boolean;
  onClick?: (() => void) | undefined;
}) {
  const Icon = item.icon;
  const available = Boolean(onClick);
  const hint = !available
    ? `${item.label} (em breve)`
    : item.shortcut
      ? `${item.label} (${item.shortcut})`
      : item.label;
  return (
    <button
      type="button"
      aria-label={item.label}
      aria-keyshortcuts={item.shortcut}
      title={hint}
      aria-pressed={
        item.tool || item.action === 'link' || item.action === 'order' ? active : undefined
      }
      disabled={!available}
      onClick={onClick}
      className={cn(
        'flex size-[38px] items-center justify-center rounded-control text-text transition-colors',
        'focus-visible:outline-2 focus-visible:outline-selection',
        active ? 'bg-border text-text-strong' : 'hover:bg-hover hover:text-text-strong',
        !available && 'cursor-not-allowed opacity-40 hover:bg-transparent',
      )}
    >
      <Icon size={18} strokeWidth={1.75} aria-hidden />
    </button>
  );
}

function Tools({
  tool,
  onToolChange,
  onAction,
  linkOpen,
  orderOpen,
  onToggleOrder,
  onVoice,
  onOrganize,
}: {
  tool: CanvasTool;
  onToolChange: (tool: CanvasTool) => void;
  onAction: (action: ToolAction) => void;
  linkOpen: boolean;
  orderOpen: boolean;
  onToggleOrder: () => void;
  onVoice?: (() => void) | undefined;
  onOrganize?: (() => void) | undefined;
}) {
  const handler = (item: ToolButton) => {
    const { tool: itemTool, action } = item;
    if (itemTool) return () => onToolChange(itemTool);
    if (action) return () => onAction(action);
    return undefined;
  };
  return (
    <div
      role="toolbar"
      aria-label="Ferramentas"
      className={cn('flex w-12 flex-col gap-0.5 p-1', floatingPanel)}
    >
      {TOOLS.map((item) => (
        <ToolIconButton
          key={item.label}
          item={item}
          active={item.tool ? item.tool === tool : item.action === 'link' && linkOpen}
          onClick={handler(item)}
        />
      ))}
      <span className="mx-1.5 my-1 h-px bg-border" aria-hidden />
      <ToolIconButton item={ORDER_TOOL} active={orderOpen} onClick={onToggleOrder} />
      <span className="mx-1.5 my-1 h-px bg-border" aria-hidden />
      <ToolIconButton item={VOICE_TOOL} onClick={onVoice} />
      <ToolIconButton item={ORGANIZE_TOOL} onClick={onOrganize} />
    </div>
  );
}

function ZoomControls({ onHide }: { onHide: () => void }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { zoom } = useViewport();
  const button =
    'flex h-7 items-center justify-center rounded-tag px-2 text-text transition-colors hover:bg-hover hover:text-text-strong focus-visible:outline-2 focus-visible:outline-selection';
  return (
    <div className={cn('flex h-9 items-center gap-0.5 px-1 text-xs', floatingPanel)}>
      <button
        type="button"
        aria-label="Diminuir zoom"
        className={button}
        onClick={() => void zoomOut({ duration: 150 })}
      >
        <ZoomOutIcon size={14} aria-hidden />
      </button>
      <span className="w-11 text-center text-text tabular-nums" aria-live="polite">
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        aria-label="Aumentar zoom"
        className={button}
        onClick={() => void zoomIn({ duration: 150 })}
      >
        <ZoomInIcon size={14} aria-hidden />
      </button>
      <span className="mx-1 h-4 w-px bg-border" aria-hidden />
      <button type="button" className={button} onClick={() => void fitView(FIT_VIEW)}>
        Ajustar
      </button>
      <span className="mx-1 h-4 w-px bg-border" aria-hidden />
      <button
        type="button"
        aria-label="Ocultar interface"
        aria-keyshortcuts="Control+."
        title="Ocultar interface (Ctrl+.)"
        className={button}
        onClick={onHide}
      >
        <HideIcon size={14} aria-hidden />
      </button>
    </div>
  );
}
