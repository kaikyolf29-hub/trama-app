import { sharedFlowSchema, shareTokenSchema } from '@trama/core';
import { Hono } from 'hono';
import type { Deps } from '../deps';
import type { Env } from '../env';

type Variables = { deps: Deps };

const NOT_FOUND = 'Este link não existe ou foi desligado.';

/**
 * `GET /share/:token`, pública (etapa 4.1): o fluxo de um link só para leitura. Não precisa de
 * login; o banco só devolve título, conteúdo e data, pela função `shared_flow`. O conteúdo é
 * validado de novo antes de sair.
 */
export function shareRoutes() {
  const routes = new Hono<{ Bindings: Env; Variables: Variables }>();

  routes.get('/:token', async (c) => {
    const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
    const token = shareTokenSchema.safeParse(c.req.param('token'));
    if (!token.success) return c.json({ error: NOT_FOUND }, 404, headers);
    const row = await c.var.deps.sharedFlows(c.env ?? {}).get(token.data);
    if (!row) return c.json({ error: NOT_FOUND }, 404, headers);
    const shared = sharedFlowSchema.safeParse(row);
    if (!shared.success) {
      console.error('link com conteúdo inválido no banco');
      return c.json({ error: 'Este fluxo tem um conteúdo que o Trama não entende.' }, 422, headers);
    }
    return c.json(shared.data, 200, headers);
  });

  return routes;
}
