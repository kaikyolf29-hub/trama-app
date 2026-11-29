import { describe, expect, it } from 'vitest';
import { eventLabel } from './agenda';
import { createPageProjectRequestSchema } from './api';
import {
  addTasksInputSchema,
  createPageInputSchema,
  markTaskInputSchema,
  summarizePage,
} from './mcp-tools';
import {
  applyPageOperation,
  createEmptyPage,
  findPageTask,
  latestPageUpdates,
  PAGE_LIMITS,
  PageOperationError,
  pageContentSchema,
  pageOperationSchema,
  pageProgress,
  splitPageTasks,
  type PageAuthor,
  type PageContent,
  type PageOperationInput,
} from './page';
import { projectSchema } from './project';

const ME: PageAuthor = { kind: 'person', name: 'Você' };
const CLAUDE: PageAuthor = { kind: 'ai', name: 'Claude Code' };

/** Aplica operações em sequência, com relógio e ids previsíveis. */
function run(page: PageContent, ...ops: PageOperationInput[]): PageContent {
  let n = 0;
  let minute = 0;
  return ops.reduce(
    (current, op) =>
      applyPageOperation(current, pageOperationSchema.parse(op), {
        now: `2026-11-29T12:${String(minute++).padStart(2, '0')}:00.000Z`,
        author: ME,
        newId: () => `id-${String(++n)}`,
      }),
    page,
  );
}

describe('página de projeto', () => {
  it('nasce vazia, com a pasta como ícone, e {} vale como página', () => {
    expect(createEmptyPage()).toEqual({
      schemaVersion: 1,
      icon: 'folder',
      about: '',
      tasks: [],
      updates: [],
    });
    const project = projectSchema.parse({
      id: '00000000-0000-4000-8000-000000000001',
      kind: 'page',
      title: 'Jogo de plataforma',
      createdAt: '2026-11-29T12:00:00.000Z',
      updatedAt: '2026-11-29T12:00:00.000Z',
      content: {},
    });
    expect(project.kind).toBe('page');
    expect(createPageProjectRequestSchema.parse({ kind: 'page' }).title).toBe('Sem título');
  });

  it('adiciona tarefas sem repetir as que ainda faltam, com quem pediu', () => {
    const page = run(
      createEmptyPage(),
      { op: 'add_tasks', texts: ['Desenhar o personagem', 'Fazer a primeira fase'] },
      {
        op: 'add_tasks',
        texts: ['fazer a  PRIMEIRA fase', 'Inimigos e vidas'],
        author: CLAUDE,
      },
    );
    expect(page.tasks.map((task) => task.text)).toEqual([
      'Desenhar o personagem',
      'Fazer a primeira fase',
      'Inimigos e vidas',
    ]);
    expect(page.tasks[2]?.by).toEqual(CLAUDE);
    expect(page.tasks[0]?.by).toEqual(ME);
  });

  it('marcar guarda a hora; desmarcar limpa; as feitas vão para o fim, a mais nova primeiro', () => {
    let page = run(createEmptyPage(), { op: 'add_tasks', texts: ['A', 'B', 'C'] });
    page = run(
      page,
      { op: 'set_task', taskId: page.tasks[0]?.id ?? '', done: true },
      { op: 'set_task', taskId: page.tasks[2]?.id ?? '', done: true },
    );
    const { pending, done } = splitPageTasks(page);
    expect(pending.map((task) => task.text)).toEqual(['B']);
    expect(done.map((task) => task.text)).toEqual(['C', 'A']);
    expect(done[0]?.doneAt).not.toBeNull();
    expect(pageProgress(page)).toEqual({ done: 2, total: 3 });
    page = run(page, { op: 'set_task', taskId: page.tasks[0]?.id ?? '', done: false });
    expect(page.tasks[0]).toMatchObject({ done: false, doneAt: null });
  });

  it('marcar de novo uma feita não muda a hora em que ela foi feita', () => {
    let page = run(createEmptyPage(), { op: 'add_tasks', texts: ['A'] });
    const id = page.tasks[0]?.id ?? '';
    page = run(page, { op: 'set_task', taskId: id, done: true });
    const first = page.tasks[0]?.doneAt;
    page = run(page, { op: 'set_task', taskId: id, done: true, text: 'A revisada' });
    expect(page.tasks[0]).toMatchObject({ doneAt: first, text: 'A revisada' });
  });

  it('atualizações entram na linha do tempo, da mais nova para a mais antiga', () => {
    const page = run(
      createEmptyPage(),
      { op: 'add_update', text: 'Comecei o projeto.' },
      { op: 'add_update', text: '## Fase 1\n- Jogável\n- Falta colisão', author: CLAUDE },
    );
    expect(latestPageUpdates(page).map((update) => update.author.name)).toEqual([
      'Claude Code',
      'Você',
    ]);
    const removed = run(page, { op: 'remove_update', updateId: page.updates[0]?.id ?? '' });
    expect(removed.updates).toHaveLength(1);
  });

  it('muda o ícone e o "sobre", e recusa operação vazia ou de tarefa que não existe', () => {
    const page = run(createEmptyPage(), {
      op: 'set_details',
      icon: 'gamepad',
      about: '  Um jogo  ',
    });
    expect(page).toMatchObject({ icon: 'gamepad', about: 'Um jogo' });
    expect(pageOperationSchema.safeParse({ op: 'set_details' }).success).toBe(false);
    expect(pageOperationSchema.safeParse({ op: 'set_task', taskId: 'x' }).success).toBe(false);
    expect(() => run(page, { op: 'set_task', taskId: 'nada', done: true })).toThrow(
      PageOperationError,
    );
    expect(() => run(page, { op: 'remove_update', updateId: 'nada' })).toThrow(PageOperationError);
  });

  it('no limite, saem primeiro as tarefas feitas mais antigas; sem feitas, recusa', () => {
    const tasks = Array.from({ length: PAGE_LIMITS.tasks }, (_, i) => ({
      id: `t${String(i)}`,
      text: `Tarefa ${String(i)}`,
      done: i < 2,
      doneAt: i < 2 ? `2026-11-0${String(i + 1)}T00:00:00.000Z` : null,
      createdAt: '2026-11-01T00:00:00.000Z',
      by: ME,
    }));
    const full = pageContentSchema.parse({ tasks });
    const next = run(full, { op: 'add_tasks', texts: ['Nova'] });
    expect(next.tasks).toHaveLength(PAGE_LIMITS.tasks);
    expect(next.tasks.some((task) => task.id === 't0')).toBe(false);
    expect(next.tasks.some((task) => task.id === 't1')).toBe(true);
    const noneDone = pageContentSchema.parse({
      tasks: tasks.map((task) => ({ ...task, done: false, doneAt: null })),
    });
    expect(() => run(noneDone, { op: 'add_tasks', texts: ['Mais uma'] })).toThrow(/500 tarefas/);
  });

  it('quem pede escolhe os ids das tarefas e da atualização novas (o site marca antes de a API responder)', () => {
    const page = run(
      createEmptyPage(),
      { op: 'add_tasks', texts: ['Fase 1', 'Fase 2'], ids: ['tarefa-a', 'tarefa-b'] },
      { op: 'set_task', taskId: 'tarefa-a', done: true },
      { op: 'add_update', text: 'Comecei.', id: 'nota-a' },
      { op: 'remove_update', updateId: 'nota-a' },
    );
    expect(page.tasks.map((task) => [task.id, task.done])).toEqual([
      ['tarefa-a', true],
      ['tarefa-b', false],
    ]);
    expect(page.updates).toEqual([]);
  });

  it('o mesmo pedido de novo (a rede caiu e o site reenviou) não duplica nada', () => {
    const add: PageOperationInput = { op: 'add_tasks', texts: ['Fase 1'], ids: ['tarefa-a'] };
    const note: PageOperationInput = { op: 'add_update', text: 'Comecei.', id: 'nota-a' };
    const once = run(createEmptyPage(), add, note);
    // Mesmo com a tarefa já feita (o texto não conta mais como repetido), o id manda.
    const marked = run(once, { op: 'set_task', taskId: 'tarefa-a', done: true });
    expect(run(marked, add, note)).toEqual(marked);
  });

  it('ids escolhidos: um por texto, sem repetir', () => {
    expect(
      pageOperationSchema.safeParse({ op: 'add_tasks', texts: ['a', 'b'], ids: ['x'] }).success,
    ).toBe(false);
    expect(
      pageOperationSchema.safeParse({ op: 'add_tasks', texts: ['a', 'b'], ids: ['x', 'x'] })
        .success,
    ).toBe(false);
    expect(
      pageOperationSchema.safeParse({ op: 'add_tasks', texts: ['a', 'b'], ids: ['x', 'y'] })
        .success,
    ).toBe(true);
  });

  it('ids repetidos não passam pelo contrato', () => {
    const task = {
      id: 'x',
      text: 'A',
      createdAt: '2026-11-29T12:00:00.000Z',
      by: ME,
    };
    expect(pageContentSchema.safeParse({ tasks: [task, task] }).success).toBe(false);
  });

  it('acha a tarefa pelo id ou pelo texto, primeiro entre as que faltam', () => {
    let page = run(createEmptyPage(), { op: 'add_tasks', texts: ['Fazer a fase'] });
    page = run(page, { op: 'set_task', taskId: page.tasks[0]?.id ?? '', done: true });
    page = run(page, { op: 'add_tasks', texts: ['Fazer a fase'] });
    expect(findPageTask(page, { text: 'fazer a FASE' })?.done).toBe(false);
    expect(findPageTask(page, { taskId: page.tasks[0]?.id })?.done).toBe(true);
    expect(findPageTask(page, {})).toBeUndefined();
  });

  it('a Agenda diz "Página criada", no feminino', () => {
    expect(eventLabel({ type: 'created', projectKind: 'page' })).toBe('Página criada');
    expect(eventLabel({ type: 'completed', projectKind: 'page' })).toBe('Página concluída');
    expect(eventLabel({ type: 'created', projectKind: 'flow' })).toBe('Fluxo criado');
  });
});

describe('ferramentas de página do conector', () => {
  it('criar, adicionar e marcar validam a entrada', () => {
    expect(createPageInputSchema.parse({ title: 'Jogo', tasks: ['A'] })).toMatchObject({
      title: 'Jogo',
    });
    const id = '00000000-0000-4000-8000-000000000001';
    expect(addTasksInputSchema.safeParse({ id, tasks: [] }).success).toBe(false);
    expect(markTaskInputSchema.safeParse({ id }).success).toBe(false);
    expect(markTaskInputSchema.parse({ id, text: 'A' }).done).toBe(true);
  });

  it('o resumo traz o que falta inteiro e as atualizações mais novas primeiro', () => {
    let page = run(
      createEmptyPage(),
      { op: 'add_tasks', texts: ['A', 'B'] },
      { op: 'add_update', text: 'Primeira' },
      { op: 'add_update', text: 'Segunda', author: CLAUDE },
    );
    page = run(page, { op: 'set_task', taskId: page.tasks[0]?.id ?? '', done: true });
    const summary = summarizePage(page, 1);
    expect(summary.progress).toEqual({ done: 1, total: 2 });
    expect(summary.pending.map((task) => task.text)).toEqual(['B']);
    expect(summary.done.map((task) => task.text)).toEqual(['A']);
    expect(summary.updates).toEqual([
      { at: expect.any(String) as string, author: 'Claude Code', text: 'Segunda' },
    ]);
  });
});
