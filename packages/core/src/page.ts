import { z } from 'zod';
import { idSchema } from './geometry';
import { dateTimeSchema } from './status';

/**
 * Página de projeto (como uma página do Notion): o que falta (tarefas com a bolinha de marcar) e
 * as atualizações, numa linha do tempo. A pessoa escreve (ou fala) as dela no site; uma IA
 * conectada pelo MCP (Claude Code, ChatGPT...) anota as dela. Cada mudança é uma operação pequena
 * (`applyPageOperation`), nunca a página inteira: assim a IA e a pessoa mexem ao mesmo tempo sem
 * apagar o que a outra fez.
 */

/** Ícones da página: nomes de ícone (desenhados no site), nunca emoji. */
export const pageIconSchema = z.enum([
  'folder',
  'gamepad',
  'video',
  'book',
  'rocket',
  'code',
  'music',
  'camera',
  'pen',
  'star',
  'heart',
  'briefcase',
]);
export type PageIcon = z.infer<typeof pageIconSchema>;

export const pageIconLabels: Record<PageIcon, string> = {
  folder: 'Pasta',
  gamepad: 'Jogo',
  video: 'Vídeo',
  book: 'Livro',
  rocket: 'Lançamento',
  code: 'Código',
  music: 'Música',
  camera: 'Foto',
  pen: 'Escrita',
  star: 'Estrela',
  heart: 'Coração',
  briefcase: 'Trabalho',
};

/** "Sobre o projeto": uma ou duas frases embaixo do título. */
export const pageAboutSchema = z.string().trim().max(500);
/** Uma tarefa: uma linha curta. */
export const pageTaskTextSchema = z.string().trim().min(1).max(300);
/** Uma atualização: texto livre; linhas com "## " viram tópicos e com "- ", itens. */
export const pageUpdateTextSchema = z.string().trim().min(1).max(10_000);

/** Quem escreveu: a própria pessoa ou uma IA (com o nome que o cliente MCP deu a si mesmo). */
export const pageAuthorSchema = z.object({
  kind: z.enum(['person', 'ai']),
  name: z.string().trim().min(1).max(60),
});
export type PageAuthor = z.infer<typeof pageAuthorSchema>;

export const pageTaskSchema = z.object({
  id: idSchema,
  text: pageTaskTextSchema,
  done: z.boolean().default(false),
  doneAt: dateTimeSchema.nullable().default(null),
  createdAt: dateTimeSchema,
  by: pageAuthorSchema,
});
export type PageTask = z.infer<typeof pageTaskSchema>;

export const pageUpdateSchema = z.object({
  id: idSchema,
  at: dateTimeSchema,
  author: pageAuthorSchema,
  text: pageUpdateTextSchema,
});
export type PageUpdate = z.infer<typeof pageUpdateSchema>;

/** Limites de uma página: tarefas guardadas e atualizações (as mais antigas saem primeiro). */
export const PAGE_LIMITS = { tasks: 500, updates: 1000, tasksPerCall: 50 } as const;

export const pageContentSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    icon: pageIconSchema.default('folder'),
    about: pageAboutSchema.default(''),
    tasks: z.array(pageTaskSchema).max(PAGE_LIMITS.tasks).default([]),
    updates: z.array(pageUpdateSchema).max(PAGE_LIMITS.updates).default([]),
  })
  .superRefine((page, ctx) => {
    const seen = new Set<string>();
    const claim = (id: string, path: (string | number)[]) => {
      if (seen.has(id)) ctx.addIssue({ code: 'custom', message: `id repetido: ${id}`, path });
      seen.add(id);
    };
    page.tasks.forEach((task, i) => claim(task.id, ['tasks', i, 'id']));
    page.updates.forEach((update, i) => claim(update.id, ['updates', i, 'id']));
  });
export type PageContent = z.infer<typeof pageContentSchema>;
export type PageContentInput = z.input<typeof pageContentSchema>;

export function createEmptyPage(): PageContent {
  return pageContentSchema.parse({});
}

/** Uma mudança na página. A API aplica uma por vez, na revisão mais nova (`POST /projects/:id/page`). */
export const pageOperationSchema = z.discriminatedUnion('op', [
  z
    .object({
      op: z.literal('add_tasks'),
      texts: z.array(pageTaskTextSchema).min(1).max(PAGE_LIMITS.tasksPerCall),
      /**
       * Os ids das tarefas novas, um por texto, escolhidos por quem pede: o site manda os que já
       * mostra, para a pessoa marcar uma tarefa antes de a API responder. Sem eles, a API cria.
       */
      ids: z.array(idSchema).max(PAGE_LIMITS.tasksPerCall).optional(),
      author: pageAuthorSchema.optional(),
    })
    .refine(
      (op) =>
        op.ids === undefined ||
        (op.ids.length === op.texts.length && new Set(op.ids).size === op.ids.length),
      { message: 'Um id por tarefa, sem repetir.', path: ['ids'] },
    ),
  z
    .object({
      op: z.literal('set_task'),
      taskId: idSchema,
      done: z.boolean().optional(),
      text: pageTaskTextSchema.optional(),
    })
    .refine((op) => op.done !== undefined || op.text !== undefined, {
      message: 'Diga se a tarefa está feita ou o texto novo.',
    }),
  z.object({ op: z.literal('remove_task'), taskId: idSchema }),
  z.object({
    op: z.literal('add_update'),
    text: pageUpdateTextSchema,
    /** O id da atualização, escolhido por quem pede (como os `ids` de `add_tasks`). */
    id: idSchema.optional(),
    author: pageAuthorSchema.optional(),
  }),
  z.object({ op: z.literal('remove_update'), updateId: idSchema }),
  z
    .object({
      op: z.literal('set_details'),
      icon: pageIconSchema.optional(),
      about: pageAboutSchema.optional(),
    })
    .refine((op) => op.icon !== undefined || op.about !== undefined, {
      message: 'Diga o ícone ou o texto "sobre o projeto".',
    }),
]);
export type PageOperation = z.infer<typeof pageOperationSchema>;
export type PageOperationInput = z.input<typeof pageOperationSchema>;

/** A operação não cabe na página (tarefa que não existe, limite...). A mensagem é para a pessoa. */
export class PageOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PageOperationError';
  }
}

export interface PageOperationContext {
  /** Agora, em ISO 8601 com fuso. */
  now: string;
  /** Quem faz, quando a operação não diz (a pessoa no site; o cliente MCP no conector). */
  author: PageAuthor;
  newId?: () => string;
}

/** Tira acentos, maiúsculas e espaços repetidos: "Fazer  a Fase" e "fazer a fase" são iguais. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function taskIndex(page: PageContent, taskId: string): number {
  const index = page.tasks.findIndex((task) => task.id === taskId);
  if (index < 0) throw new PageOperationError('Essa tarefa não está mais na página.');
  return index;
}

/** Todos os ids da página (tarefas e atualizações dividem o mesmo espaço de ids). */
function pageIds(page: PageContent): Set<string> {
  return new Set([
    ...page.tasks.map((task) => task.id),
    ...page.updates.map((update) => update.id),
  ]);
}

/**
 * Aplica uma operação e devolve a página nova (sem mexer na de entrada). Tarefa repetida (o mesmo
 * texto de uma que ainda falta) não entra de novo: uma IA que manda a lista toda outra vez não
 * duplica nada. Um id escolhido que já está na página também não: é o mesmo pedido chegando de
 * novo. Quando passa do limite, saem primeiro as tarefas feitas mais antigas; as atualizações
 * mais antigas saem sozinhas.
 */
export function applyPageOperation(
  page: PageContent,
  operation: PageOperation,
  context: PageOperationContext,
): PageContent {
  const newId = context.newId ?? (() => crypto.randomUUID());
  switch (operation.op) {
    case 'add_tasks': {
      const pending = new Set(
        page.tasks.filter((task) => !task.done).map((task) => fold(task.text)),
      );
      const known = pageIds(page);
      const fresh: PageTask[] = [];
      for (const [index, text] of operation.texts.entries()) {
        const chosen = operation.ids?.[index];
        if (chosen !== undefined && known.has(chosen)) continue;
        const key = fold(text);
        if (pending.has(key)) continue;
        pending.add(key);
        const id = chosen ?? newId();
        known.add(id);
        fresh.push({
          id,
          text: text.trim(),
          done: false,
          doneAt: null,
          createdAt: context.now,
          by: operation.author ?? context.author,
        });
      }
      if (fresh.length === 0) return page;
      let tasks = [...page.tasks, ...fresh];
      if (tasks.length > PAGE_LIMITS.tasks) {
        // Abre espaço tirando as feitas mais antigas.
        const extra = tasks.length - PAGE_LIMITS.tasks;
        const oldestDone = tasks
          .filter((task) => task.done)
          .sort((a, b) => (a.doneAt ?? '').localeCompare(b.doneAt ?? ''))
          .slice(0, extra)
          .map((task) => task.id);
        const drop = new Set(oldestDone);
        tasks = tasks.filter((task) => !drop.has(task.id));
        if (tasks.length > PAGE_LIMITS.tasks) {
          throw new PageOperationError(
            `A página já tem ${String(PAGE_LIMITS.tasks)} tarefas. Termine ou apague algumas antes.`,
          );
        }
      }
      return { ...page, tasks };
    }
    case 'set_task': {
      const index = taskIndex(page, operation.taskId);
      const task = page.tasks[index] as PageTask;
      const done = operation.done ?? task.done;
      const next: PageTask = {
        ...task,
        text: operation.text?.trim() ?? task.text,
        done,
        doneAt: done ? (task.done ? task.doneAt : context.now) : null,
      };
      const tasks = [...page.tasks];
      tasks[index] = next;
      return { ...page, tasks };
    }
    case 'remove_task': {
      const index = taskIndex(page, operation.taskId);
      return { ...page, tasks: page.tasks.filter((_, i) => i !== index) };
    }
    case 'add_update': {
      if (operation.id !== undefined && pageIds(page).has(operation.id)) return page;
      const update: PageUpdate = {
        id: operation.id ?? newId(),
        at: context.now,
        author: operation.author ?? context.author,
        text: operation.text.trim(),
      };
      return { ...page, updates: [...page.updates, update].slice(-PAGE_LIMITS.updates) };
    }
    case 'remove_update': {
      if (!page.updates.some((update) => update.id === operation.updateId)) {
        throw new PageOperationError('Essa atualização não está mais na página.');
      }
      return {
        ...page,
        updates: page.updates.filter((update) => update.id !== operation.updateId),
      };
    }
    case 'set_details':
      return {
        ...page,
        icon: operation.icon ?? page.icon,
        about: operation.about?.trim() ?? page.about,
      };
  }
}

/** O que falta, na ordem em que entrou; as feitas, da mais recente para a mais antiga. */
export function splitPageTasks(page: PageContent): { pending: PageTask[]; done: PageTask[] } {
  const pending = page.tasks.filter((task) => !task.done);
  const done = page.tasks
    .filter((task) => task.done)
    .sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''));
  return { pending, done };
}

/** Quantas estão feitas, de quantas. */
export function pageProgress(page: PageContent): { done: number; total: number } {
  return { done: page.tasks.filter((task) => task.done).length, total: page.tasks.length };
}

/** As atualizações da mais nova para a mais antiga. */
export function latestPageUpdates(
  page: PageContent,
  limit: number = PAGE_LIMITS.updates,
): PageUpdate[] {
  return [...page.updates].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/**
 * Acha uma tarefa pelo id ou, para a IA que só lembra do texto, pelo texto (sem ligar para
 * acentos e maiúsculas; primeiro entre as que faltam).
 */
export function findPageTask(
  page: PageContent,
  target: { taskId?: string | undefined; text?: string | undefined },
): PageTask | undefined {
  if (target.taskId) return page.tasks.find((task) => task.id === target.taskId);
  if (!target.text) return undefined;
  const key = fold(target.text);
  const matches = page.tasks.filter((task) => fold(task.text) === key);
  return matches.find((task) => !task.done) ?? matches[0];
}
