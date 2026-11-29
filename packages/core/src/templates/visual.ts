import type { FlowContentInput } from '../flow';

const STEP = { width: 192, height: 88 };
const END = { width: 176, height: 88 };

/**
 * Modelo "Mapa visual": um mapa de conceitos com formas (começo e resultado em elipse, decisão
 * em losango), setas com texto ("Sim", "Não") e duas notas, tudo solto no quadro, sem moldura,
 * para a pessoa arrastar e montar do jeito dela. Posições e tamanhos na grade de 8 px.
 */
export const visualTemplateContent = {
  schemaVersion: 1,
  frames: [],
  blocks: [
    {
      id: 'titulo',
      type: 'text',
      position: { x: 112, y: 32 },
      size: { width: 480, height: 48 },
      text: 'Mapa visual',
      font: 'serif',
      fontSize: 28,
      color: 'strong',
    },
    {
      id: 'subtitulo',
      type: 'text',
      position: { x: 112, y: 88 },
      size: { width: 640, height: 32 },
      text: 'Formas, setas com texto e notas: arraste e monte do jeito que quiser.',
      fontSize: 14,
      color: 'muted',
    },
    {
      id: 'comeco',
      type: 'shape',
      shape: 'ellipse',
      position: { x: 112, y: 192 },
      size: END,
      text: 'Começo',
    },
    {
      id: 'passo',
      type: 'shape',
      position: { x: 352, y: 192 },
      size: STEP,
      text: 'Primeiro passo',
    },
    {
      id: 'decisao',
      type: 'shape',
      shape: 'diamond',
      position: { x: 608, y: 176 },
      size: { width: 176, height: 120 },
      text: 'Deu certo?',
    },
    {
      id: 'caminho-sim',
      type: 'shape',
      position: { x: 864, y: 96 },
      size: STEP,
      text: 'Seguir em frente',
    },
    {
      id: 'caminho-nao',
      type: 'shape',
      position: { x: 864, y: 288 },
      size: STEP,
      text: 'Ajustar e tentar de novo',
    },
    {
      id: 'resultado',
      type: 'shape',
      shape: 'ellipse',
      position: { x: 1120, y: 96 },
      size: END,
      text: 'Resultado',
    },
    {
      id: 'nota-1',
      type: 'sticky',
      position: { x: 112, y: 408 },
      size: { width: 192, height: 152 },
      text: 'O que não pode faltar',
      color: 'yellow',
    },
    {
      id: 'nota-2',
      type: 'sticky',
      position: { x: 336, y: 408 },
      size: { width: 192, height: 152 },
      text: 'Dúvida para resolver',
      color: 'blue',
    },
  ],
  arrows: [
    {
      id: 'seta-comeco',
      from: { nodeId: 'comeco', side: 'right' },
      to: { nodeId: 'passo', side: 'left' },
    },
    {
      id: 'seta-passo',
      from: { nodeId: 'passo', side: 'right' },
      to: { nodeId: 'decisao', side: 'left' },
    },
    {
      id: 'seta-sim',
      from: { nodeId: 'decisao', side: 'top' },
      to: { nodeId: 'caminho-sim', side: 'left' },
      label: 'Sim',
    },
    {
      id: 'seta-nao',
      from: { nodeId: 'decisao', side: 'bottom' },
      to: { nodeId: 'caminho-nao', side: 'left' },
      label: 'Não',
    },
    {
      id: 'seta-resultado',
      from: { nodeId: 'caminho-sim', side: 'right' },
      to: { nodeId: 'resultado', side: 'left' },
    },
    {
      id: 'seta-de-novo',
      from: { nodeId: 'caminho-nao', side: 'bottom' },
      to: { nodeId: 'passo', side: 'bottom' },
      label: 'De novo',
    },
  ],
} satisfies FlowContentInput;
