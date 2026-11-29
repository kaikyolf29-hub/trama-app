import type {
  FlowContent,
  NotebookContent,
  ProjectKind,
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

/** O que se cria: fluxo (o site) ou roteiro e caderno (o conector MCP). */
export type NewProject =
  | { kind: 'flow'; title: string; content: FlowContent }
  | { kind: 'script'; title: string; content: ScriptContent }
  | { kind: 'notebook'; title: string; content: NotebookContent };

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
  /** Guarda o id do `projeto.trama` no Drive (não conta como mudança no projeto). */
  setDriveFileId(id: string, driveFileId: string): Promise<void>;
  remove(id: string): Promise<boolean>;
  versions(id: string): Promise<ProjectVersion[] | null>;
  restore(id: string, versionId: number): Promise<{ revision: number; updatedAt: string } | null>;
}

/** O token da pessoa não vale mais (expirou ou é falso). */
export class SessionError extends Error {
  constructor() {
    super('sessão inválida');
    this.name = 'SessionError';
  }
}
