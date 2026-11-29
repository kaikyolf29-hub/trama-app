import {
  applyPageOperation,
  createEmptyFlow,
  createEmptyPage,
  createEmptyScript,
  flowContentSchema,
  pageContentSchema,
  pageOperationSchema,
  PageOperationError,
  scriptContentSchema,
  type CreateAnyProjectRequest,
  type PageOperationInput,
  type PageProject,
  type Project,
  type SaveProjectRequest,
  type SaveScriptRequest,
  type ScriptProject,
  type UpdateProjectRequest,
} from '@trama/core';
import { vi } from 'vitest';
import { ApiError, type ProjectsApi } from '../api/projects-api';

type Operation = 'list' | 'create' | 'update' | 'remove' | 'save' | 'page';

/** API de projetos em memória para os testes das telas. */
export function createFakeProjects(initial: Project[] = []) {
  const projects = new Map(initial.map((project) => [project.id, project]));
  /** Gravações de fluxos e de roteiros, separadas para cada teste enxergar o tipo certo. */
  const saves: { id: string; request: SaveProjectRequest }[] = [];
  const scriptSaves: { id: string; request: SaveScriptRequest }[] = [];
  const pageOps: { id: string; operation: PageOperationInput }[] = [];
  /** Enquanto existir, as operações de página esperam por ele (a rede lenta de `holdPage`). */
  let pageGate: Promise<void> | null = null;
  /** Onde a rede lenta segura: antes de a "API" aplicar a operação, ou só a resposta. */
  let gateAt: 'request' | 'response' = 'request';
  const failures = new Map<Operation, string>();
  let counter = 0;
  // Sempre a partir de agora, para o que for editado aqui ficar mais recente que os projetos de teste.
  const now = () => new Date(Date.now() + counter++ * 1000).toISOString();

  /** Se a próxima chamada dessa operação deve falhar, devolve o erro (e gasta a falha). */
  const failure = (operation: Operation): ApiError | null => {
    const message = failures.get(operation);
    if (message === undefined) return null;
    failures.delete(operation);
    return new ApiError(message, 0);
  };

  const summary = ({ id, kind, title, status, revision, updatedAt }: Project) => ({
    id,
    kind,
    title,
    status,
    revision,
    updatedAt,
  });

  // Fora do `api` para os testes poderem conferir as chamadas (`expect(fake.update)`).
  const update = vi.fn((id: string, patch: UpdateProjectRequest) => {
    const error = failure('update');
    if (error) return Promise.reject(error);
    const project = projects.get(id);
    if (!project) return Promise.reject(new ApiError('Projeto não encontrado.', 404));
    const updated = { ...project, ...patch, updatedAt: now() };
    projects.set(id, updated);
    return Promise.resolve(summary(updated));
  });
  const remove = vi.fn((id: string) => {
    const error = failure('remove');
    if (error) return Promise.reject(error);
    return projects.delete(id)
      ? Promise.resolve()
      : Promise.reject(new ApiError('Projeto não encontrado.', 404));
  });

  const api: ProjectsApi = {
    list: vi.fn(() => {
      const error = failure('list');
      if (error) return Promise.reject(error);
      // Como a API: o mais recente primeiro.
      return Promise.resolve(
        [...projects.values()]
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .map((project) => summary(project)),
      );
    }),
    create: vi.fn((request: CreateAnyProjectRequest) => {
      const error = failure('create');
      if (error) return Promise.reject(error);
      // O site cria cadernos pelo POST /notebooks; aqui, fluxo, roteiro e página.
      if (request.kind === 'notebook') return Promise.reject(new ApiError('Pedido inválido.', 400));
      const at = now();
      const base = {
        id: crypto.randomUUID(),
        title: request.title ?? 'Sem título',
        status: 'draft' as const,
        revision: 1,
        driveFileId: null,
        createdAt: at,
        updatedAt: at,
      };
      const project: Project =
        request.kind === 'page'
          ? {
              ...base,
              kind: 'page',
              content: request.content
                ? pageContentSchema.parse(request.content)
                : createEmptyPage(),
            }
          : request.kind === 'script'
            ? {
                ...base,
                kind: 'script',
                content: request.content
                  ? scriptContentSchema.parse(request.content)
                  : createEmptyScript(),
              }
            : {
                ...base,
                kind: 'flow',
                content: request.content
                  ? flowContentSchema.parse(request.content)
                  : createEmptyFlow(),
              };
      projects.set(project.id, project);
      return Promise.resolve(project);
    }),
    get: vi.fn((id: string) => {
      const project = projects.get(id);
      return project
        ? Promise.resolve(project)
        : Promise.reject(new ApiError('Projeto não encontrado.', 404));
    }),
    update,
    remove,
    save: vi.fn((id: string, request: SaveProjectRequest | SaveScriptRequest) => {
      const error = failure('save');
      if (error) return Promise.reject(error);
      const project = projects.get(id);
      if (!project) return Promise.reject(new ApiError('Projeto não encontrado.', 404));
      if (project.kind === 'script')
        scriptSaves.push({ id, request: request as SaveScriptRequest });
      else saves.push({ id, request: request as SaveProjectRequest });
      const saved = {
        ...project,
        content: request.content,
        title: request.title ?? project.title,
        revision: project.revision + 1,
        updatedAt: now(),
      } as Project;
      projects.set(id, saved);
      return Promise.resolve({
        revision: saved.revision,
        updatedAt: saved.updatedAt,
        overwrote: request.baseRevision !== project.revision,
      });
    }),
    pageOperation: vi.fn(async (id: string, operation: PageOperationInput) => {
      if (pageGate && gateAt === 'request') await pageGate;
      const error = failure('page');
      if (error) return Promise.reject(error);
      const project = projects.get(id);
      if (!project) return Promise.reject(new ApiError('Projeto não encontrado.', 404));
      if (project.kind !== 'page') {
        return Promise.reject(new ApiError('Este projeto não é uma página.', 400));
      }
      pageOps.push({ id, operation });
      try {
        const current = pageContentSchema.parse(project.content);
        const content = applyPageOperation(current, pageOperationSchema.parse(operation), {
          now: now(),
          author: { kind: 'person', name: 'Você' },
        });
        const saved: PageProject =
          content === current
            ? project
            : { ...project, content, revision: project.revision + 1, updatedAt: now() };
        projects.set(id, saved);
        if (pageGate && gateAt === 'response') await pageGate;
        return saved;
      } catch (failed) {
        if (failed instanceof PageOperationError) {
          return Promise.reject(new ApiError(failed.message, 409));
        }
        throw failed;
      }
    }),
  };

  return {
    api,
    /** Os roteiros guardados (criados por `create` com `kind: 'script'` ou vindos de `initial`). */
    get scripts(): ScriptProject[] {
      return [...projects.values()].filter(
        (project): project is ScriptProject => project.kind === 'script',
      );
    },
    update,
    remove,
    projects,
    saves,
    scriptSaves,
    /** As operações de página recebidas, na ordem. */
    pageOps,
    /**
     * Segura as operações de página, como uma rede lenta: nada volta até chamar a função
     * devolvida. Com `'response'`, a "API" já aplica e grava; só a resposta demora.
     */
    holdPage(at: 'request' | 'response' = 'request') {
      gateAt = at;
      let release = () => {};
      pageGate = new Promise<void>((resolve) => {
        release = () => {
          pageGate = null;
          resolve();
        };
      });
      return release;
    },
    /**
     * Uma mudança feita "por fora" (a IA pelo conector), como no servidor: sobe a revisão sem
     * passar pela tela. Serve para testar a página se atualizando sozinha.
     */
    external(id: string, operation: PageOperationInput) {
      const project = projects.get(id);
      if (project?.kind !== 'page') throw new Error('sem a página');
      const content = applyPageOperation(project.content, pageOperationSchema.parse(operation), {
        now: now(),
        author: { kind: 'ai', name: 'Claude Code' },
      });
      projects.set(id, { ...project, content, revision: project.revision + 1, updatedAt: now() });
    },
    /** A próxima chamada da operação falha com esta mensagem (só uma vez). */
    failNext(operation: Operation, message: string) {
      failures.set(operation, message);
    },
    failNextSave(message: string) {
      failures.set('save', message);
    },
  };
}
