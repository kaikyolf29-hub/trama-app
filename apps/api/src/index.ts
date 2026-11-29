import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { aiRoutes } from './ai/routes';
import { accountRoutes } from './account/routes';
import { defaultDeps, type Deps } from './deps';
import { runDigests } from './digest/run';
import { unsubscribeRoutes } from './digest/unsubscribe';
import { driveRoutes } from './drive/routes';
import type { Env } from './env';
import { allLessonsRoutes, notebookRoutes } from './organization/notebooks';
import { eventRoutes, lessonRoutes } from './organization/routes';
import type { OrganizationStore } from './organization/store';
import { isAllowedOrigin } from './origin';
import { projectRoutes } from './projects/routes';
import { shareRoutes } from './share/routes';
import { SessionError, type ProjectStore } from './projects/store';

export type { Env } from './env';
export { isAllowedOrigin } from './origin';

/** Até 5 MB por pedido, o mesmo limite do conteúdo no banco. */
const MAX_BODY = 5 * 1024 * 1024;

type StoreFactory = (env: Env, token: string) => ProjectStore;

type Variables = {
  store: ProjectStore;
  organization: OrganizationStore;
  token: string;
  deps: Deps;
};

/**
 * A API do Trama: a única porta para o banco, o Drive, os e-mails e as IAs
 * (docs/PLAN.md, "Stack técnica e arquitetura"). `storeFor` e `overrides` existem para os
 * testes trocarem o banco, o Google e o Resend por versões falsas.
 */
export function createApp(storeFor?: StoreFactory, overrides: Partial<Deps> = {}) {
  const deps: Deps = {
    ...defaultDeps(),
    ...(storeFor ? { projects: storeFor } : {}),
    ...overrides,
  };
  const app = new Hono<{ Bindings: Env; Variables: Variables }>();

  app.use(
    '*',
    cors({
      // O contexto do CORS não carrega o tipo do app; o env é o mesmo do Worker.
      origin: (origin, c) => (isAllowedOrigin(origin, (c.env ?? {}) as Env) ? origin : null),
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Authorization', 'Content-Type'],
      maxAge: 600,
    }),
  );

  /** Para o deploy e o monitoramento conferirem que a API está de pé. */
  app.get('/health', (c) => c.json({ ok: true, service: 'trama-api' }));

  app.use(
    '/projects/*',
    bodyLimit({
      maxSize: MAX_BODY,
      onError: (c) => c.json({ error: 'O projeto passou de 5 MB.' }, 413),
    }),
  );
  // Agenda e aulas só recebem textos curtos (as notas de uma aula chegam a 20.000 letras).
  for (const prefix of ['/events/*', '/notebooks/*', '/lessons/*']) {
    app.use(
      prefix,
      bodyLimit({
        maxSize: 256 * 1024,
        onError: (c) => c.json({ error: 'O pedido passou de 256 KB.' }, 413),
      }),
    );
  }
  // Drive e conta só trocam pedidos pequenos (ids, bilhete); o conteúdo grande vem do Google.
  for (const prefix of ['/drive/*', '/account/*']) {
    app.use(
      prefix,
      bodyLimit({
        maxSize: 64 * 1024,
        onError: (c) => c.json({ error: 'Pedido grande demais.' }, 413),
      }),
    );
  }

  // O texto a organizar tem até 20 mil caracteres (até 4 bytes cada, em UTF-8) e vai em JSON.
  // Arrumar o quadro (`/ai/tidy`) leva o fluxo inteiro: o mesmo limite de um projeto.
  const aiLimit = bodyLimit({
    maxSize: 128 * 1024,
    onError: (c) => c.json({ error: 'Pedido grande demais.' }, 413),
  });
  const tidyLimit = bodyLimit({
    maxSize: MAX_BODY,
    onError: (c) => c.json({ error: 'O quadro passou de 5 MB.' }, 413),
  });
  const aiBody: MiddlewareHandler = (c, next) =>
    new URL(c.req.url).pathname === '/ai/tidy' ? tidyLimit(c, next) : aiLimit(c, next);
  app.use('/ai/*', aiBody);

  // Quase toda rota precisa do token de login (Supabase) da pessoa. A exceção é o retorno do
  // Google (`/drive/callback`), que chega do navegador sem ele (veja drive/routes.ts).
  app.use('*', async (c, next) => {
    const path = new URL(c.req.url).pathname;
    const needsLogin =
      path.startsWith('/projects') ||
      path.startsWith('/events') ||
      path.startsWith('/notebooks') ||
      path.startsWith('/lessons') ||
      path.startsWith('/account') ||
      path.startsWith('/ai') ||
      (path.startsWith('/drive') && path !== '/drive/callback');
    c.set('deps', deps);
    if (!needsLogin || c.req.method === 'OPTIONS') return next();
    const token = /^Bearer (\S+)$/.exec(c.req.header('Authorization') ?? '')?.[1];
    if (!token) return c.json({ error: 'Entre na sua conta para continuar.' }, 401);
    c.set('token', token);
    if (path.startsWith('/projects') || path.startsWith('/notebooks')) {
      c.set('store', deps.projects(c.env ?? {}, token));
    }
    if (
      path.startsWith('/events') ||
      path.startsWith('/notebooks') ||
      path.startsWith('/lessons')
    ) {
      c.set('organization', deps.organization(c.env ?? {}, token));
    }
    await next();
  });

  app.route('/projects', projectRoutes());
  app.route('/events', eventRoutes());
  app.route('/notebooks', lessonRoutes());
  app.route('/notebooks', notebookRoutes());
  app.route('/lessons', allLessonsRoutes());
  app.route('/drive', driveRoutes());
  app.route('/account', accountRoutes());
  // Pública: o link de descadastro dos e-mails chega do navegador, sem o token da pessoa.
  app.route('/unsubscribe', unsubscribeRoutes());
  // Pública: o link só para leitura de um fluxo (etapa 4.1).
  app.route('/share', shareRoutes());
  app.route('/ai', aiRoutes());

  app.notFound((c) => c.json({ error: 'Rota não encontrada.' }, 404));

  app.onError((error, c) => {
    if (error instanceof SessionError) {
      return c.json({ error: 'Sua sessão acabou. Entre de novo para continuar.' }, 401);
    }
    console.error(error);
    return c.json({ error: 'Algo deu errado. Tente de novo em instantes.' }, 500);
  });

  return app;
}

export const app = createApp();

/** O que o Cloudflare passa à tarefa agendada (só o que usamos). */
interface ScheduledController {
  /** A expressão do Cron Trigger que disparou, ex.: `0 * * * *`. */
  cron: string;
}
interface Context {
  waitUntil(promise: Promise<unknown>): void;
}

/**
 * O Worker: as rotas (`fetch`) e a tarefa agendada (`scheduled`). O Cron Trigger de
 * `wrangler.jsonc` roda de hora em hora; `runDigests` escolhe quem está nas 8h de segunda (resumo
 * semanal) ou nas 8h de qualquer dia (lembrete de revisão), cada um no seu fuso.
 */
export default {
  fetch: app.fetch,
  scheduled(_controller: ScheduledController, env: Env, context: Context) {
    context.waitUntil(
      runDigests(env, defaultDeps()).catch((error: unknown) => {
        // Sem dado pessoal: só a mensagem do erro.
        console.error(
          'e-mails de estudo: a tarefa falhou',
          error instanceof Error ? error.message : 'erro',
        );
      }),
    );
  },
};
