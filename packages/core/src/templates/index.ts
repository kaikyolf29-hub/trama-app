import { z } from 'zod';
import type { CreateAnyProjectRequest, CreateProjectRequest } from '../api';
import {
  createEmptyFlow,
  flowContentSchema,
  type FlowContent,
  type FlowContentInput,
} from '../flow';
import type { ProjectKind } from '../project';
import { createEmptyPage, type PageContent } from '../page';
import type { ScriptContent } from '../script';
import { lessonTemplateContent } from './lesson';
import { mindmapTemplateContent } from './mindmap';
import { planTemplateContent } from './plan';
import { scriptTemplateContent } from './script';
import { scriptDocTemplateContent } from './script-doc';
import { videoTemplateContent } from './video';
import { visualTemplateContent } from './visual';
import { voiceTemplateContent } from './voice';

/**
 * Modelos de início (docs/PLAN.md, "Modelos de início" e tela 4): cada um é um fluxo válido,
 * montado na grade de 8 px, que a pessoa escolhe na tela Início para não começar do zero. O mapa
 * mental e o mapa visual entraram depois da tela 4, logo depois do fluxo em branco
 * (`docs/DECISIONS.md`, 29 nov 2026).
 */
export const flowTemplateIdSchema = z.enum([
  'blank',
  'mindmap',
  'visual',
  'lesson',
  'video',
  'plan',
  'script',
  'voice',
]);
export type FlowTemplateId = z.infer<typeof flowTemplateIdSchema>;

export interface FlowTemplate {
  id: FlowTemplateId;
  /** Nome do cartão na tela Início. */
  title: string;
  /** Uma linha que diz o que o modelo traz. */
  description: string;
  /**
   * Tipo do projeto criado. Todos os modelos de hoje criam um fluxo: o roteiro é, por enquanto,
   * a versão em quadro (cenas como cartões); os roteiros em texto são da V1.
   */
  kind: Extract<ProjectKind, 'flow'>;
  /** Título que o projeto novo recebe (a pessoa renomeia depois). */
  projectTitle: string;
  /** O conteúdo inicial: um fluxo novo e validado a cada chamada (nunca compartilhado). */
  content: () => FlowContent;
}

function template(
  fields: Omit<FlowTemplate, 'content' | 'kind'>,
  source: () => FlowContentInput,
): FlowTemplate {
  return { ...fields, kind: 'flow', content: () => flowContentSchema.parse(source()) };
}

/** Os modelos, na ordem da tela 4 (com os dois mapas depois do fluxo em branco). */
export const flowTemplates: readonly FlowTemplate[] = [
  template(
    {
      id: 'blank',
      title: 'Fluxo em branco',
      description: 'Quadro infinito, você monta do zero',
      projectTitle: 'Sem título',
    },
    createEmptyFlow,
  ),
  template(
    {
      id: 'mindmap',
      title: 'Mapa mental',
      description: 'Ideia no centro, ramos que crescem com Tab',
      projectTitle: 'Mapa mental',
    },
    () => mindmapTemplateContent,
  ),
  template(
    {
      id: 'visual',
      title: 'Mapa visual',
      description: 'Formas, setas com texto e notas soltas',
      projectTitle: 'Mapa visual',
    },
    () => visualTemplateContent,
  ),
  template(
    {
      id: 'lesson',
      title: 'Aula por etapas',
      description: 'Blocos que aparecem um de cada vez',
      projectTitle: 'Aula por etapas',
    },
    () => lessonTemplateContent,
  ),
  template(
    {
      id: 'video',
      title: 'Fluxo de vídeo',
      description: 'Tema, thumbnail, vídeo, texto e “vídeo pronto”',
      projectTitle: 'Fluxo de vídeo',
    },
    () => videoTemplateContent,
  ),
  template(
    {
      id: 'plan',
      title: 'Plano de projeto',
      description: 'Etapas, decisões e tarefas',
      projectTitle: 'Plano de projeto',
    },
    () => planTemplateContent,
  ),
  template(
    {
      id: 'script',
      title: 'Roteiro de vídeo',
      description: 'Cenas, falas e B-roll em sequência',
      projectTitle: 'Roteiro de vídeo',
    },
    () => scriptTemplateContent,
  ),
  template(
    {
      id: 'voice',
      title: 'Falar e organizar',
      description: 'Fale à vontade, a IA monta o fluxo',
      projectTitle: 'Sem título',
    },
    () => voiceTemplateContent,
  ),
];

export function getFlowTemplate(id: FlowTemplateId): FlowTemplate {
  const found = flowTemplates.find((item) => item.id === id);
  if (!found) throw new Error(`modelo inexistente: ${id}`);
  return found;
}

/** O pedido de criar projeto (`POST /projects`) que parte do modelo. */
export function createProjectRequestFromTemplate(template: FlowTemplate): CreateProjectRequest {
  return { kind: template.kind, title: template.projectTitle, content: template.content() };
}

/** O "Roteiro de vídeo" da tela Início quando cria um roteiro em texto (etapa 2.3). */
export interface ScriptTemplate {
  id: 'script';
  title: string;
  description: string;
  kind: 'script';
  projectTitle: string;
  /** Um roteiro novo (ids novos) a cada chamada. */
  content: () => ScriptContent;
}

export const scriptTemplate: ScriptTemplate = {
  id: 'script',
  title: 'Roteiro de vídeo',
  description: 'Cenas, falas e B-roll em sequência',
  kind: 'script',
  projectTitle: 'Roteiro de vídeo',
  content: scriptDocTemplateContent,
};

/**
 * A página de projeto: o que falta e as atualizações, que a IA conectada pelo MCP vai anotando.
 * Nasce vazia; quem enche é a pessoa (ou a IA dela).
 */
export interface PageTemplate {
  id: 'page';
  title: string;
  description: string;
  kind: 'page';
  projectTitle: string;
  content: () => PageContent;
}

export const pageTemplate: PageTemplate = {
  id: 'page',
  title: 'Página de projeto',
  description: 'O que falta e as atualizações; a sua IA anota',
  kind: 'page',
  projectTitle: 'Novo projeto',
  content: createEmptyPage,
};

/** Modelo da tela Início: cria um fluxo, um roteiro (`script`) ou uma página (`page`). */
export type ProjectTemplate = FlowTemplate | ScriptTemplate | PageTemplate;

/**
 * Os modelos da tela Início: a página de projeto primeiro (a função principal, pedido de 29 nov
 * 2026) e depois a lista de `flowTemplates`, com o "Roteiro de vídeo" criando um roteiro em texto
 * (tela 3); a versão em quadro dele continua em `flowTemplates`.
 */
export const projectTemplates: readonly ProjectTemplate[] = [
  pageTemplate,
  ...flowTemplates.map((item): ProjectTemplate => (item.id === 'script' ? scriptTemplate : item)),
];

/** O pedido de criar projeto (`POST /projects`) que parte de um modelo da tela Início. */
export function createRequestFromProjectTemplate(
  template: ProjectTemplate,
): CreateAnyProjectRequest {
  if (template.kind === 'script') {
    return { kind: 'script', title: template.projectTitle, content: template.content() };
  }
  if (template.kind === 'page') {
    return { kind: 'page', title: template.projectTitle, content: template.content() };
  }
  return { kind: 'flow', title: template.projectTitle, content: template.content() };
}
