import type {
  FlowContent,
  NotebookContent,
  PageContent,
  ProjectKind,
  ProjectShare,
  ProjectStatus,
  ProjectSummary,
  ProjectVersion,
  SaveProjectRequest,
  SaveProjectResponse,
  ScriptContent,
  UpdateProjectRequest,
} from '@trama/core';

/** Projeto como vem do banco; o conteúdo ainda passa pela validação antes de sair da API. */
export interface StoredProject {
  id: string;
  kind: ProjectKind;
  title: string;
  status: ProjectStatus;
  revision: number;
  driveFileId: string | null;
  createdAt: string;
  updatedAt: string;
  content: unknown;
}

/** O que se cria: fluxo, roteiro e página (o site e o conector MCP) e caderno (o conector). */
export type NewProject =
  | { kind: 'flow'; title: string; content: FlowContent }
  | { kind: 'script'; title: string; content: ScriptContent }
  | { kind: 'notebook'; title: string; content: NotebookContent }
  | { kind: 'page'; title: string; content: PageContent };

/**
 * Onde os projetos moram, do ponto de vista das rotas. A versão de verdade fala com o
 * Supabase usando o token da pessoa (a RLS decide o que ela vê); os testes usam uma em memória.
 * `null` quer dizer "não existe para esta pessoa".
 */
export interface ProjectStore {
  list(): Promise<ProjectSummary[]>;
  get(id: string): Promise<StoredProject | null>;
  /** Fluxo e roteiro (o site e o MCP) e caderno (o MCP; o site cria pelo `POST /notebooks`). */
  create(input: NewProject): Promise<StoredProject>;
  /** Todos os projetos de um tipo, com o conteúdo (a lista de cadernos do Estudos). */
  listByKind(kind: ProjectKind): Promise<StoredProject[]>;
  /** Só o tipo do projeto (o `PUT` precisa dele para validar o conteúdo sem ler o conteúdo). */
  kindOf(id: string): Promise<ProjectKind | null>;
  /** Renomeia e/ou muda o status; o conteúdo e a revisão ficam como estão. */
  update(id: string, patch: UpdateProjectRequest): Promise<ProjectSummary | null>;
  /** O conteúdo já foi validado pela rota para o tipo do projeto (fluxo, roteiro ou caderno). */
  save(
    id: string,
    request: Omit<SaveProjectRequest, 'content'> & { content: unknown },
  ): Promise<SaveProjectResponse | null>;
  /**
   * Página de projeto: grava o conteúdo novo só se a revisão ainda for `baseRevision` (outra
   * gravação no meio devolve `'conflict'`, e a rota relê e reaplica a operação). Diferente do
   * `save`, nunca grava por cima: a tarefa que a IA acabou de anotar não some.
   */
  savePage(
    id: string,
    baseRevision: number,
    content: unknown,
  ): Promise<{ revision: number; updatedAt: string } | 'conflict' | null>;
  /** Guarda o id do `projeto.trama` no Drive (não conta como mudança no projeto). */
  setDriveFileId(id: string, driveFileId: string): Promise<void>;
  remove(id: string): Promise<boolean>;
  versions(id: string): Promise<ProjectVersion[] | null>;
  restore(id: string, versionId: number): Promise<{ revision: number; updatedAt: string } | null>;
  /** O link só para leitura do fluxo (etapa 4.1); null quando está desligado. */
  getShare(id: string): Promise<ProjectShare | null>;
  /** Liga o link (o banco gera o token); se já estava ligado, devolve o mesmo. */
  createShare(id: string): Promise<ProjectShare>;
  /** Desliga o link: o token deixa de valer. */
  deleteShare(id: string): Promise<void>;
}

/** O que o link público lê, sem login (`GET /share/:token`). */
export interface SharedFlowReader {
  get(token: string): Promise<{ title: string; content: unknown; updatedAt: string } | null>;
}

/** O token da pessoa não vale mais (expirou ou é falso). */
export class SessionError extends Error {
  constructor() {
    super('sessão inválida');
    this.name = 'SessionError';
  }
}
