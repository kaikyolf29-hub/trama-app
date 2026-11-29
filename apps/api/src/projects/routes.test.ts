import {
  applyPageOperation,
  createEmptyFlow,
  createEmptyNotebook,
  createEmptyScript,
  createScene,
  flowContentSchema,
  pageContentSchema,
  pageProjectSchema,
  projectSummarySchema,
  projectVersionSchema,
  saveProjectResponseSchema,
  scriptContentSchema,
} from '@trama/core';
import { videoFlowExample } from '@trama/core/fixtures';
import { describe, expect, it } from 'vitest';
import { createApp, isAllowedOrigin, type Env } from '../index';
import { createMemoryStore } from './memory-store';
import { SessionError, type ProjectStore } from './store';

const TOKEN = 'token-da-ana';

function setup(store: ProjectStore = createMemoryStore()) {
  const tokens: string[] = [];
  const app = createApp((_env, token) => {
    tokens.push(token);
    return store;
  });
  const call = (path: string, init: RequestInit = {}) =>
    app.request(path, {
      ...init,
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
        ...init.headers,
      },
    });
  const json = async <T>(response: Response) => (await response.json()) as T;
  return { app, call, json, tokens };
}

describe('API de projetos', () => {
  it('exige o token de login e passa o token para o banco', async () => {
    const { app, call, tokens } = setup();
    const response = await app.request('/projects');
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'Entre na sua conta para continuar.' });
    expect((await call('/projects')).status).toBe(200);
    expect(tokens).toEqual([TOKEN]);
  });

  it('cria, lista, abre, salva e apaga um fluxo', async () => {
    const { call, json } = setup();
    const created = await call('/projects', {
      method: 'POST',
      body: JSON.stringify({ kind: 'flow', title: ' Vídeo novo ' }),
    });
    expect(created.status).toBe(201);
    const project = await json<{ id: string; title: string; revision: number; content: unknown }>(
      created,
    );
    expect(project).toMatchObject({ title: 'Vídeo novo', revision: 1, content: createEmptyFlow() });

    const list = await json<unknown[]>(await call('/projects'));
    expect(list.map((item) => projectSummarySchema.parse(item).id)).toEqual([project.id]);

    const saved = await call(`/projects/${project.id}`, {
      method: 'PUT',
      body: JSON.stringify({ content: videoFlowExample, baseRevision: 1 }),
    });
    expect(saveProjectResponseSchema.parse(await saved.json())).toMatchObject({
      revision: 2,
      overwrote: false,
    });

    const opened = await json<{ content: { blocks: unknown[] } }>(
      await call(`/projects/${project.id}`),
    );
    expect(opened.content.blocks.length).toBe(videoFlowExample.blocks.length);

    expect((await call(`/projects/${project.id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await call(`/projects/${project.id}`)).status).toBe(404);
  });

  it('recusa fluxo inválido antes de chegar no banco', async () => {
    const store = createMemoryStore();
    const { call, json } = setup(store);
    const { id } = await json<{ id: string }>(
      await call('/projects', { method: 'POST', body: JSON.stringify({ kind: 'flow' }) }),
    );
    const broken = {
      ...createEmptyFlow(),
      arrows: [{ id: 'a', from: { nodeId: 'x' }, to: { nodeId: 'y' } }],
    };
    const response = await call(`/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ content: broken, baseRevision: 1 }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'O fluxo enviado não é válido.' });
    expect(store.projects.get(id)?.revision).toBe(1);
    expect((await call('/projects', { method: 'POST', body: '{não é json' })).status).toBe(400);
    expect(
      (await call('/projects', { method: 'POST', body: JSON.stringify({ kind: 'planilha' }) }))
        .status,
    ).toBe(400);
  });

  it('cria roteiro e caderno (conector MCP), vazios ou com conteúdo, e recusa conteúdo inválido', async () => {
    const { call, json } = setup();
    const script = await call('/projects', {
      method: 'POST',
      body: JSON.stringify({ kind: 'script', title: 'Roteiro' }),
    });
    expect(script.status).toBe(201);
    expect(await json<{ kind: string; content: { scenes: unknown[] } }>(script)).toMatchObject({
      kind: 'script',
      content: { scenes: [] },
    });
    const notebook = await call('/projects', {
      method: 'POST',
      body: JSON.stringify({ kind: 'notebook', title: 'Inglês', content: { reviewAfterDays: 3 } }),
    });
    expect(notebook.status).toBe(201);
    expect(
      await json<{ kind: string; content: { reviewAfterDays: number } }>(notebook),
    ).toMatchObject({ kind: 'notebook', content: { reviewAfterDays: 3 } });
    const bad = await call('/projects', {
      method: 'POST',
      body: JSON.stringify({ kind: 'script', content: { scenes: [{ id: 'a' }, { id: 'a' }] } }),
    });
    expect(bad.status).toBe(400);
  });

  it('cria um caderno vazio pelo POST /projects (o conector MCP usa)', async () => {
    const { call, json } = setup();
    const created = await call('/projects', {
      method: 'POST',
      body: JSON.stringify({ kind: 'notebook', title: 'Inglês' }),
    });
    expect(created.status).toBe(201);
    expect(await json<{ kind: string; content: unknown }>(created)).toMatchObject({
      kind: 'notebook',
      content: createEmptyNotebook(),
    });
  });

  it('cria, abre, salva e valida um roteiro', async () => {
    const store = createMemoryStore();
    const { call, json } = setup(store);
    const created = await call('/projects', {
      method: 'POST',
      body: JSON.stringify({ kind: 'script', title: ' Episódio 12 ' }),
    });
    expect(created.status).toBe(201);
    const project = await json<{ id: string; kind: string; content: unknown }>(created);
    expect(project).toMatchObject({ kind: 'script', content: createEmptyScript() });

    const content = {
      ...createEmptyScript(),
      targetDuration: '8–10 min',
      scenes: [createScene({ title: 'Gancho', narration: 'Oi', broll: ['Plano aberto'] })],
    };
    const saved = await call(`/projects/${project.id}`, {
      method: 'PUT',
      body: JSON.stringify({ content, baseRevision: 1 }),
    });
    expect(saveProjectResponseSchema.parse(await saved.json())).toMatchObject({ revision: 2 });
    const opened = await json<{ kind: string; content: unknown }>(
      await call(`/projects/${project.id}`),
    );
    expect(opened.kind).toBe('script');
    expect(scriptContentSchema.parse(opened.content)).toEqual(content);

    // Cena repetida e cartão ligado a duas cenas não passam.
    const card = { cardId: 'cartao-1' };
    for (const broken of [
      { ...content, scenes: [content.scenes[0], content.scenes[0]] },
      {
        ...content,
        scenes: [createScene({ title: 'A', ...card }), createScene({ title: 'B', ...card })],
      },
    ]) {
      const response = await call(`/projects/${project.id}`, {
        method: 'PUT',
        body: JSON.stringify({ content: broken, baseRevision: 2 }),
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: 'O roteiro enviado não é válido.' });
    }
    expect(store.projects.get(project.id)?.revision).toBe(2);
  });

  it('um fluxo não aceita o conteúdo de um roteiro', async () => {
    const { call, json } = setup();
    const flow = await json<{ id: string }>(
      await call('/projects', { method: 'POST', body: JSON.stringify({ kind: 'flow' }) }),
    );
    const response = await call(`/projects/${flow.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        content: { scenes: [createScene({ title: 'A' })] },
        baseRevision: 1,
      }),
    });
    expect(response.status).toBe(400);
  });

  it('salvar um projeto que não existe é 404, mesmo com corpo inválido', async () => {
    const { call } = setup();
    const response = await call(`/projects/${crypto.randomUUID()}`, {
      method: 'PUT',
      body: '{}',
    });
    expect(response.status).toBe(404);
  });

  it('gravação com revisão velha vale, avisa e guarda a substituída no histórico', async () => {
    const { call, json } = setup();
    const { id } = await json<{ id: string }>(
      await call('/projects', { method: 'POST', body: JSON.stringify({ kind: 'flow' }) }),
    );
    const save = (baseRevision: number) =>
      call(`/projects/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ content: createEmptyFlow(), baseRevision }),
      });
    await save(1);
    const late = saveProjectResponseSchema.parse(await (await save(1)).json());
    expect(late).toMatchObject({ revision: 3, overwrote: true });

    const versions = (await json<unknown[]>(await call(`/projects/${id}/versions`))).map((v) =>
      projectVersionSchema.parse(v),
    );
    expect(versions.map((v) => v.reason)).toEqual(['conflict', 'autosave']);

    const restored = await call(`/projects/${id}/versions/${versions[1]?.id}/restore`, {
      method: 'POST',
    });
    expect(await restored.json()).toMatchObject({ revision: 4 });
    expect((await call(`/projects/${id}/versions/999/restore`, { method: 'POST' })).status).toBe(
      404,
    );
  });

  it('renomeia e muda o status sem mexer no conteúdo nem na revisão', async () => {
    const store = createMemoryStore();
    const { call, json } = setup(store);
    const created = await json<{ id: string }>(
      await call('/projects', {
        method: 'POST',
        body: JSON.stringify({ kind: 'flow', title: 'Antes', content: videoFlowExample }),
      }),
    );
    const patch = (body: unknown) =>
      call(`/projects/${created.id}`, { method: 'PATCH', body: JSON.stringify(body) });

    const renamed = await patch({ title: '  Depois  ' });
    expect(renamed.status).toBe(200);
    expect(projectSummarySchema.parse(await renamed.json())).toMatchObject({
      id: created.id,
      title: 'Depois',
      status: 'draft',
      revision: 1,
    });

    const done = projectSummarySchema.parse(await (await patch({ status: 'done' })).json());
    expect(done).toMatchObject({ title: 'Depois', status: 'done', revision: 1 });

    const stored = store.projects.get(created.id);
    expect(stored).toMatchObject({ title: 'Depois', status: 'done', revision: 1 });
    expect(flowContentSchema.parse(stored?.content).blocks).toHaveLength(
      videoFlowExample.blocks.length,
    );
  });

  it('PATCH recusa corpo vazio, título em branco e status desconhecido', async () => {
    const store = createMemoryStore();
    const { call, json } = setup(store);
    const { id } = await json<{ id: string }>(
      await call('/projects', { method: 'POST', body: JSON.stringify({ kind: 'flow' }) }),
    );
    for (const body of [{}, { title: '   ' }, { status: 'arquivado' }, { title: 3 }]) {
      const response = await call(`/projects/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(400);
    }
    expect((await call(`/projects/${id}`, { method: 'PATCH', body: '{não é json' })).status).toBe(
      400,
    );
    expect(store.projects.get(id)).toMatchObject({ title: 'Sem título', status: 'draft' });
  });

  it('PATCH de projeto que não existe, ou de id que não é uuid, é 404', async () => {
    const { call } = setup();
    const patch = (id: string) =>
      call(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify({ title: 'x' }) });
    expect((await patch('00000000-0000-4000-8000-000000000000')).status).toBe(404);
    expect((await patch('nao-e-uuid')).status).toBe(404);
  });

  it('PATCH exige o token de login', async () => {
    const { app } = setup();
    const response = await app.request('/projects/00000000-0000-4000-8000-000000000000', {
      method: 'PATCH',
      body: JSON.stringify({ title: 'x' }),
    });
    expect(response.status).toBe(401);
  });

  it('id que não é uuid é 404, sem ir ao banco', async () => {
    const { call } = setup();
    expect((await call('/projects/nao-e-uuid')).status).toBe(404);
    expect((await call('/projects/nao-e-uuid', { method: 'DELETE' })).status).toBe(404);
  });

  it('sessão vencida vira 401 com mensagem em português', async () => {
    const store = createMemoryStore();
    store.list = () => Promise.reject(new SessionError());
    const { call } = setup(store);
    const response = await call('/projects');
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: 'Sua sessão acabou. Entre de novo para continuar.',
    });
  });

  it('recusa corpo maior que 5 MB', async () => {
    const { call } = setup();
    const response = await call('/projects', {
      method: 'POST',
      body: JSON.stringify({ kind: 'flow', title: 'x'.repeat(6 * 1024 * 1024) }),
    });
    expect(response.status).toBe(413);
  });
});

describe('página de projeto', () => {
  const CLAUDE = { kind: 'ai', name: 'Claude Code' } as const;

  async function createPage(call: ReturnType<typeof setup>['call']) {
    const response = await call('/projects', {
      method: 'POST',
      body: JSON.stringify({ kind: 'page', title: 'Jogo de plataforma' }),
    });
    expect(response.status).toBe(201);
    return pageProjectSchema.parse(await response.json());
  }
  const operate = (call: ReturnType<typeof setup>['call'], id: string, op: unknown) =>
    call(`/projects/${id}/page`, { method: 'POST', body: JSON.stringify(op) });

  it('cria a página vazia e o GET devolve o conteúdo completo', async () => {
    const { call, json } = setup();
    const page = await createPage(call);
    expect(page.content).toMatchObject({ icon: 'folder', tasks: [], updates: [] });
    const read = await json<unknown>(await call(`/projects/${page.id}`));
    expect(pageProjectSchema.parse(read).content.tasks).toEqual([]);
  });

  it('cada operação sobe a revisão e devolve a página inteira', async () => {
    const { call, json } = setup();
    const page = await createPage(call);
    const added = pageProjectSchema.parse(
      await json(await operate(call, page.id, { op: 'add_tasks', texts: ['Fase 1', 'Menu'] })),
    );
    expect(added.revision).toBe(page.revision + 1);
    expect(added.content.tasks.map((task) => task.text)).toEqual(['Fase 1', 'Menu']);
    expect(added.content.tasks[0]?.by).toEqual({ kind: 'person', name: 'Você' });

    const marked = pageProjectSchema.parse(
      await json(
        await operate(call, page.id, {
          op: 'set_task',
          taskId: added.content.tasks[0]?.id,
          done: true,
        }),
      ),
    );
    expect(marked.content.tasks[0]?.done).toBe(true);

    const updated = pageProjectSchema.parse(
      await json(
        await operate(call, page.id, { op: 'add_update', text: 'Fase 1 pronta.', author: CLAUDE }),
      ),
    );
    expect(updated.content.updates[0]).toMatchObject({ author: CLAUDE, text: 'Fase 1 pronta.' });
    // A mesma tarefa de novo não muda nada (nem a revisão).
    const same = pageProjectSchema.parse(
      await json(await operate(call, page.id, { op: 'add_tasks', texts: ['menu'] })),
    );
    expect(same.revision).toBe(updated.revision);
  });

  it('usa os ids que o site manda, e o mesmo pedido de novo não duplica nem sobe a revisão', async () => {
    const { call, json } = setup();
    const page = await createPage(call);
    const add = { op: 'add_tasks', texts: ['Fase 1'], ids: ['5f0c2c55-tarefa'] };
    const added = pageProjectSchema.parse(await json(await operate(call, page.id, add)));
    expect(added.content.tasks.map((task) => task.id)).toEqual(['5f0c2c55-tarefa']);
    // O site marca pelo mesmo id, sem ter visto a resposta da API.
    const marked = await operate(call, page.id, {
      op: 'set_task',
      taskId: '5f0c2c55-tarefa',
      done: true,
    });
    expect(marked.status).toBe(200);
    const again = pageProjectSchema.parse(await json(await operate(call, page.id, add)));
    expect(again.content.tasks).toHaveLength(1);
    expect(again.revision).toBe(added.revision + 1);
  });

  it('outra gravação no meio: relê, reaplica e as duas mudanças ficam', async () => {
    const base = createMemoryStore();
    let interrupted = false;
    const store: ProjectStore = {
      ...base,
      async savePage(id, revision, content) {
        if (!interrupted) {
          interrupted = true;
          // A IA anota uma atualização entre a leitura e a gravação da pessoa.
          const other = await base.get(id);
          if (!other) throw new Error('sem a página');
          const page = applyPageOperation(
            pageContentSchema.parse(other.content),
            { op: 'add_update', text: 'Anotado pela IA no meio.', author: CLAUDE },
            { now: '2026-11-29T12:00:00.000Z', author: CLAUDE },
          );
          await base.savePage(id, other.revision, page);
        }
        return base.savePage(id, revision, content);
      },
    };
    const { call, json } = setup(store);
    const page = await createPage(call);
    const result = pageProjectSchema.parse(
      await json(await operate(call, page.id, { op: 'add_tasks', texts: ['Fase 1'] })),
    );
    expect(result.content.tasks.map((task) => task.text)).toEqual(['Fase 1']);
    expect(result.content.updates.map((update) => update.text)).toEqual([
      'Anotado pela IA no meio.',
    ]);
    expect(result.revision).toBe(page.revision + 2);
  });

  it('recusa operação inválida, tarefa que sumiu, projeto que não é página e o PUT inteiro', async () => {
    const { call, json } = setup();
    const page = await createPage(call);
    expect((await operate(call, page.id, { op: 'set_details' })).status).toBe(400);
    const missing = await operate(call, page.id, { op: 'set_task', taskId: 'nada', done: true });
    expect(missing.status).toBe(409);
    expect(await json(missing)).toEqual({ error: 'Essa tarefa não está mais na página.' });
    const flow = await json<{ id: string }>(
      await call('/projects', { method: 'POST', body: JSON.stringify({ kind: 'flow' }) }),
    );
    expect((await operate(call, flow.id, { op: 'add_update', text: 'x' })).status).toBe(400);
    const unknown = '00000000-0000-4000-8000-000000000999';
    expect((await operate(call, unknown, { op: 'add_update', text: 'x' })).status).toBe(404);
    const put = await call(`/projects/${page.id}`, {
      method: 'PUT',
      body: JSON.stringify({ content: {}, baseRevision: 1 }),
    });
    expect(put.status).toBe(400);
  });
});

describe('CORS', () => {
  const env: Env = { WORKERS_SUBDOMAIN: 'conta' };

  it('aceita o site, os previews e o pnpm dev', () => {
    expect(isAllowedOrigin('https://trama.conta.workers.dev', env)).toBe(true);
    expect(isAllowedOrigin('https://pr-12-trama.conta.workers.dev', env)).toBe(true);
    expect(isAllowedOrigin('http://localhost:5173', {})).toBe(true);
  });

  it('aceita o app de computador (Tauri) no macOS, no Linux e no Windows', () => {
    expect(isAllowedOrigin('tauri://localhost', {})).toBe(true);
    expect(isAllowedOrigin('http://tauri.localhost', {})).toBe(true);
    expect(isAllowedOrigin('tauri://localhost.golpe.com', {})).toBe(false);
  });

  it('recusa qualquer outro site', () => {
    expect(isAllowedOrigin('https://trama.outra.workers.dev', env)).toBe(false);
    expect(isAllowedOrigin('https://golpe.com', env)).toBe(false);
    expect(isAllowedOrigin('https://trama.conta.workers.dev.golpe.com', env)).toBe(false);
    expect(isAllowedOrigin('https://trama.conta.workers.dev', { WORKERS_SUBDOMAIN: 'a.*' })).toBe(
      false,
    );
  });

  it('libera o PATCH no preflight (renomear e mudar o status)', async () => {
    const { app } = setup();
    const response = await app.request(
      '/projects/x',
      {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://trama.conta.workers.dev',
          'Access-Control-Request-Method': 'PATCH',
        },
      },
      env,
    );
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('PATCH');
  });

  it('responde ao preflight só para origem aceita', async () => {
    const { app } = setup();
    const preflight = (origin: string) =>
      app.request(
        '/projects',
        {
          method: 'OPTIONS',
          headers: { Origin: origin, 'Access-Control-Request-Method': 'PUT' },
        },
        env,
      );
    expect(
      (await preflight('https://trama.conta.workers.dev')).headers.get(
        'Access-Control-Allow-Origin',
      ),
    ).toBe('https://trama.conta.workers.dev');
    expect(
      (await preflight('https://golpe.com')).headers.get('Access-Control-Allow-Origin'),
    ).toBeNull();
  });
});
