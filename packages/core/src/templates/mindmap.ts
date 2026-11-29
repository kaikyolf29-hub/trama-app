import type { FlowContentInput } from '../flow';

const BRANCH = { width: 192, height: 72 };
const LEAF = { width: 160, height: 56 };

/**
 * Modelo "Mapa mental": a ideia central numa elipse, quatro ramos (dois de cada lado) e duas
 * ideias em cada ramo, todos ligados por setas e soltos no quadro, sem moldura. A dica no pé diz
 * como crescer o mapa (Tab cria um filho, Enter um irmão, o + do lado no celular). Posições e
 * tamanhos na grade de 8 px.
 */
export const mindmapTemplateContent = {
  schemaVersion: 1,
  frames: [],
  blocks: [
    {
      id: 'ideia-central',
      type: 'shape',
      shape: 'ellipse',
      position: { x: 560, y: 304 },
      size: { width: 224, height: 112 },
      text: 'Ideia central',
    },
    {
      id: 'ramo-objetivo',
      type: 'shape',
      position: { x: 896, y: 176 },
      size: BRANCH,
      text: 'Objetivo',
    },
    {
      id: 'ramo-ideias',
      type: 'shape',
      position: { x: 896, y: 472 },
      size: BRANCH,
      text: 'Ideias',
    },
    {
      id: 'ramo-recursos',
      type: 'shape',
      position: { x: 256, y: 176 },
      size: BRANCH,
      text: 'Recursos',
    },
    {
      id: 'ramo-passos',
      type: 'shape',
      position: { x: 256, y: 472 },
      size: BRANCH,
      text: 'Próximos passos',
    },
    {
      id: 'objetivo-1',
      type: 'shape',
      position: { x: 1152, y: 128 },
      size: LEAF,
      text: 'Para quem é',
    },
    {
      id: 'objetivo-2',
      type: 'shape',
      position: { x: 1152, y: 224 },
      size: LEAF,
      text: 'O que muda',
    },
    {
      id: 'ideia-1',
      type: 'shape',
      position: { x: 1152, y: 424 },
      size: LEAF,
      text: 'Primeira ideia',
    },
    {
      id: 'ideia-2',
      type: 'shape',
      position: { x: 1152, y: 520 },
      size: LEAF,
      text: 'Segunda ideia',
    },
    {
      id: 'recurso-1',
      type: 'shape',
      position: { x: 32, y: 128 },
      size: LEAF,
      text: 'O que já tenho',
    },
    {
      id: 'recurso-2',
      type: 'shape',
      position: { x: 32, y: 224 },
      size: LEAF,
      text: 'O que falta',
    },
    {
      id: 'passo-1',
      type: 'shape',
      position: { x: 32, y: 424 },
      size: LEAF,
      text: 'Fazer primeiro',
    },
    { id: 'passo-2', type: 'shape', position: { x: 32, y: 520 }, size: LEAF, text: 'Depois' },
    {
      id: 'dica',
      type: 'text',
      position: { x: 256, y: 648 },
      size: { width: 832, height: 56 },
      text: 'Selecione um bloco e aperte Tab para criar uma ideia ligada a ele, ou Enter para uma ao lado. No celular, toque no + do lado do bloco.',
      fontSize: 14,
      color: 'muted',
    },
  ],
  arrows: [
    // Da ideia central para os ramos: para a direita e para a esquerda.
    {
      id: 'seta-objetivo',
      from: { nodeId: 'ideia-central', side: 'right' },
      to: { nodeId: 'ramo-objetivo', side: 'left' },
    },
    {
      id: 'seta-ideias',
      from: { nodeId: 'ideia-central', side: 'right' },
      to: { nodeId: 'ramo-ideias', side: 'left' },
    },
    {
      id: 'seta-recursos',
      from: { nodeId: 'ideia-central', side: 'left' },
      to: { nodeId: 'ramo-recursos', side: 'right' },
    },
    {
      id: 'seta-passos',
      from: { nodeId: 'ideia-central', side: 'left' },
      to: { nodeId: 'ramo-passos', side: 'right' },
    },
    // De cada ramo para as ideias dele.
    {
      id: 'seta-objetivo-1',
      from: { nodeId: 'ramo-objetivo', side: 'right' },
      to: { nodeId: 'objetivo-1', side: 'left' },
    },
    {
      id: 'seta-objetivo-2',
      from: { nodeId: 'ramo-objetivo', side: 'right' },
      to: { nodeId: 'objetivo-2', side: 'left' },
    },
    {
      id: 'seta-ideia-1',
      from: { nodeId: 'ramo-ideias', side: 'right' },
      to: { nodeId: 'ideia-1', side: 'left' },
    },
    {
      id: 'seta-ideia-2',
      from: { nodeId: 'ramo-ideias', side: 'right' },
      to: { nodeId: 'ideia-2', side: 'left' },
    },
    {
      id: 'seta-recurso-1',
      from: { nodeId: 'ramo-recursos', side: 'left' },
      to: { nodeId: 'recurso-1', side: 'right' },
    },
    {
      id: 'seta-recurso-2',
      from: { nodeId: 'ramo-recursos', side: 'left' },
      to: { nodeId: 'recurso-2', side: 'right' },
    },
    {
      id: 'seta-passo-1',
      from: { nodeId: 'ramo-passos', side: 'left' },
      to: { nodeId: 'passo-1', side: 'right' },
    },
    {
      id: 'seta-passo-2',
      from: { nodeId: 'ramo-passos', side: 'left' },
      to: { nodeId: 'passo-2', side: 'right' },
    },
  ],
} satisfies FlowContentInput;
