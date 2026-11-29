import { createEmptyFlow, projectShareResponseSchema, sharedFlowSchema } from '@trama/core';
import { describe, expect, it } from 'vitest';
import { createApp } from '../index';
import { createMemoryStore } from '../projects/memory-store';

const TOKEN = 'token-da-ana';

function setup() {
  const store = createMemoryStore();
  const app = createApp(() => store, { sharedFlows: () => store.sharedFlows });
  const call = (path: string, init: RequestInit = {}) =>
    app.request(path, {
      ...init,
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
        ...init.headers,
      },
    });
  const create = async (kind: 'flow' | 'script', title: string) => {
    const response = await call('/projects', {
      method: 'POST',
      body: JSON.stringify({ kind, title }),
    });
    return ((await response.json()) as { id: string }).id;
  };
  return { app, store, call, create };
}

describe('link só para leitura', () => {
  it('liga, mostra sem login, devolve o mesmo link e desliga', async () => {
    const { app, call, create } = setup();
    const id = await create('flow', 'Episódio 12');

    const off = projectShareResponseSchema.parse(
      await (await call(`/projects/${id}/share`)).json(),
    );
    expect(off.share).toBeNull();

    const on = projectShareResponseSchema.parse(
      await (await call(`/projects/${id}/share`, { method: 'POST' })).json(),
    );
    expect(on.share?.token).toMatch(/^[0-9a-f]{64}$/);
    const again = projectShareResponseSchema.parse(
      await (await call(`/projects/${id}/share`, { method: 'POST' })).json(),
    );
    expect(again.share?.token).toBe(on.share?.token);

    // Sem login: só título, conteúdo e data.
    const publicView = await app.request(`/share/${on.share?.token ?? ''}`);
    expect(publicView.status).toBe(200);
    expect(publicView.headers.get('cache-control')).toBe('no-store');
    const body = (await publicView.json()) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['content', 'title', 'updatedAt']);
    expect(sharedFlowSchema.parse(body)).toMatchObject({
      title: 'Episódio 12',
      content: createEmptyFlow(),
    });

    const deleted = projectShareResponseSchema.parse(
      await (await call(`/projects/${id}/share`, { method: 'DELETE' })).json(),
    );
    expect(deleted.share).toBeNull();
    expect((await app.request(`/share/${on.share?.token ?? ''}`)).status).toBe(404);
  });

  it('só fluxo tem link; projeto que não existe é 404', async () => {
    const { call, create } = setup();
    const script = await create('script', 'Roteiro');
    const response = await call(`/projects/${script}/share`, { method: 'POST' });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Só os fluxos têm link só para leitura.' });
    expect(
      projectShareResponseSchema.parse(await (await call(`/projects/${script}/share`)).json())
        .share,
    ).toBeNull();
    expect((await call(`/projects/${crypto.randomUUID()}/share`)).status).toBe(404);
    expect((await call('/projects/nao-e-id/share', { method: 'POST' })).status).toBe(404);
  });

  it('ligar e desligar exigem login; link fora do formato é 404', async () => {
    const { app, create } = setup();
    const id = await create('flow', 'Fluxo');
    expect((await app.request(`/projects/${id}/share`, { method: 'POST' })).status).toBe(401);
    expect((await app.request('/share/abc')).status).toBe(404);
    expect((await app.request(`/share/${'0'.repeat(64)}`)).status).toBe(404);
  });
});
