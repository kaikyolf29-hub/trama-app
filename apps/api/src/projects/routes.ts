import {
  createAnyProjectRequestSchema,
  createEmptyFlow,
  createEmptyNotebook,
  createEmptyPage,
  createEmptyScript,
  applyPageOperation,
  flowContentSchema,
  pageContentSchema,
  pageOperationRequestSchema,
  PageOperationError,
  pageProjectSchema,
  projectShareResponseSchema,
  saveProjectRequestSchema,
  saveScriptRequestSchema,
  scriptContentSchema,
  updateProjectRequestSchema,
} from '@trama/core';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { ProjectStore } from './store';

const idSchema = z.uuid();
const versionIdSchema = z.coerce.number().int().positive();

const NOT_FOUND = 'Projeto não encontrado.';
/** Quantas vezes a página relê e reaplica a operação quando outra gravação chega antes. */
const PAGE_ATTEMPTS = 5;
/** Quem escreve pelo site, quando a operação não diz (a página é só da pessoa). */
const PERSON = { kind: 'person', name: 'Você' } as const;

type Variables = { store: ProjectStore };
type Ctx = Context<{ Variables: Variables }>;

/** Lê o corpo em JSON; corpo quebrado vira undefined (e a validação recusa). */
async function body(c: Ctx): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return undefined;
  }
}

function invalid(c: Ctx, message: string) {
  return c.json({ error: message }, 400);
}

/**
 * Rotas de projetos (docs/PLAN.md, etapa 1.5). Toda entrada passa pelos esquemas do
 * `@trama/core` antes de chegar no banco, e todo fluxo que sai é validado de novo.
 */
export function projectRoutes() {
  const routes = new Hono<{ Variables: Variables }>();

  routes.get('/', async (c) => c.json(await c.var.store.list()));

  routes.post('/', async (c) => {
    const parsed = createAnyProjectRequestSchema.safeParse(await body(c));
    if (!parsed.success) return invalid(c, 'Dados do projeto inválidos.');
    // Fluxo e roteiro (o site) e, pelo conector MCP, também caderno.
    const request = parsed.data;
    const project = await c.var.store.create(
      request.kind === 'script'
        ? { kind: 'script', title: request.title, content: request.content ?? createEmptyScript() }
        : request.kind === 'notebook'
          ? {
              kind: 'notebook',
              title: request.title,
              content: request.content ?? createEmptyNotebook(),
            }
          : request.kind === 'page'
            ? { kind: 'page', title: request.title, content: request.content ?? createEmptyPage() }
            : {
                kind: 'flow',
                title: request.title,
                content: request.content ?? createEmptyFlow(),
              },
    );
    return c.json(project, 201);
  });

  routes.get('/:id', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    if (!id.success) return c.json({ error: NOT_FOUND }, 404);
    const project = await c.var.store.get(id.data);
    if (!project) return c.json({ error: NOT_FOUND }, 404);
    if (project.kind === 'flow' || project.kind === 'script' || project.kind === 'page') {
      const schema =
        project.kind === 'flow'
          ? flowContentSchema
          : project.kind === 'script'
            ? scriptContentSchema
            : pageContentSchema;
      const content = schema.safeParse(project.content);
      // Nunca acontece pelo caminho normal (a API valida ao gravar); se acontecer, não piora.
      if (!content.success) {
        console.error('conteúdo inválido no banco', project.id, content.error.issues);
        return c.json({ error: 'Este projeto tem um conteúdo que o Trama não entende.' }, 422);
      }
      return c.json({ ...project, content: content.data });
    }
    return c.json(project);
  });

  routes.put('/:id', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    if (!id.success) return c.json({ error: NOT_FOUND }, 404);
    // O corpo não diz o tipo: o conteúdo é validado pelo esquema do tipo do projeto gravado.
    const kind = await c.var.store.kindOf(id.data);
    if (!kind) return c.json({ error: NOT_FOUND }, 404);
    if (kind === 'notebook') return invalid(c, 'Os cadernos ainda não são salvos por aqui.');
    // A página muda por operações pequenas (POST /projects/:id/page), nunca inteira.
    if (kind === 'page') return invalid(c, 'A página é salva pelas mudanças dela, não inteira.');
    const parsed =
      kind === 'script'
        ? saveScriptRequestSchema.safeParse(await body(c))
        : saveProjectRequestSchema.safeParse(await body(c));
    if (!parsed.success) {
      return invalid(
        c,
        kind === 'script' ? 'O roteiro enviado não é válido.' : 'O fluxo enviado não é válido.',
      );
    }
    const saved = await c.var.store.save(id.data, parsed.data);
    return saved ? c.json(saved) : c.json({ error: NOT_FOUND }, 404);
  });

  /**
   * Página de projeto: uma operação por vez (`pageOperationRequestSchema`), aplicada na revisão
   * mais nova. Se outra gravação chega no meio (a IA anotando enquanto a pessoa marca), relê e
   * reaplica, até `PAGE_ATTEMPTS` vezes. Responde com a página inteira, já validada.
   */
  routes.post('/:id/page', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    if (!id.success) return c.json({ error: NOT_FOUND }, 404);
    const operation = pageOperationRequestSchema.safeParse(await body(c));
    if (!operation.success) {
      return invalid(c, operation.error.issues[0]?.message ?? 'Mudança inválida na página.');
    }
    for (let attempt = 0; attempt < PAGE_ATTEMPTS; attempt++) {
      const stored = await c.var.store.get(id.data);
      if (!stored) return c.json({ error: NOT_FOUND }, 404);
      if (stored.kind !== 'page') return invalid(c, 'Este projeto não é uma página.');
      const current = pageContentSchema.safeParse(stored.content);
      if (!current.success) return c.json({ error: 'A página gravada não é válida.' }, 500);
      let next;
      try {
        next = applyPageOperation(current.data, operation.data, {
          now: new Date().toISOString(),
          author: PERSON,
        });
      } catch (error) {
        if (error instanceof PageOperationError) return c.json({ error: error.message }, 409);
        throw error;
      }
      const reply = (revision: number, updatedAt: string, content: unknown) =>
        c.json(pageProjectSchema.parse({ ...stored, revision, updatedAt, content }));
      // Nada mudou (tarefa repetida, por exemplo): devolve a página como está.
      if (next === current.data) return reply(stored.revision, stored.updatedAt, current.data);
      const saved = await c.var.store.savePage(id.data, stored.revision, next);
      if (saved === null) return c.json({ error: NOT_FOUND }, 404);
      if (saved !== 'conflict') return reply(saved.revision, saved.updatedAt, next);
    }
    return c.json({ error: 'A página mudou muitas vezes ao mesmo tempo. Tente de novo.' }, 409);
  });

  routes.patch('/:id', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    if (!id.success) return c.json({ error: NOT_FOUND }, 404);
    const parsed = updateProjectRequestSchema.safeParse(await body(c));
    if (!parsed.success) return invalid(c, 'Informe um título ou um status válido.');
    const updated = await c.var.store.update(id.data, parsed.data);
    return updated ? c.json(updated) : c.json({ error: NOT_FOUND }, 404);
  });

  routes.delete('/:id', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    if (!id.success || !(await c.var.store.remove(id.data))) {
      return c.json({ error: NOT_FOUND }, 404);
    }
    return c.body(null, 204);
  });

  // Link só para leitura (etapa 4.1): só de fluxo, e só pela dona (a RLS confere).
  routes.get('/:id/share', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    const kind = id.success ? await c.var.store.kindOf(id.data) : null;
    if (!id.success || !kind) return c.json({ error: NOT_FOUND }, 404);
    const share = kind === 'flow' ? await c.var.store.getShare(id.data) : null;
    return c.json(projectShareResponseSchema.parse({ share }));
  });

  routes.post('/:id/share', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    const kind = id.success ? await c.var.store.kindOf(id.data) : null;
    if (!id.success || !kind) return c.json({ error: NOT_FOUND }, 404);
    if (kind !== 'flow') return invalid(c, 'Só os fluxos têm link só para leitura.');
    const share = await c.var.store.createShare(id.data);
    return c.json(projectShareResponseSchema.parse({ share }));
  });

  routes.delete('/:id/share', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    const kind = id.success ? await c.var.store.kindOf(id.data) : null;
    if (!id.success || !kind) return c.json({ error: NOT_FOUND }, 404);
    await c.var.store.deleteShare(id.data);
    return c.json(projectShareResponseSchema.parse({ share: null }));
  });

  routes.get('/:id/versions', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    const versions = id.success ? await c.var.store.versions(id.data) : null;
    return versions ? c.json(versions) : c.json({ error: NOT_FOUND }, 404);
  });

  routes.post('/:id/versions/:versionId/restore', async (c) => {
    const id = idSchema.safeParse(c.req.param('id'));
    const versionId = versionIdSchema.safeParse(c.req.param('versionId'));
    const restored =
      id.success && versionId.success ? await c.var.store.restore(id.data, versionId.data) : null;
    return restored ? c.json(restored) : c.json({ error: 'Versão não encontrada.' }, 404);
  });

  return routes;
}
