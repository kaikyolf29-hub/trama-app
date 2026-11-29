import { createMemoryHistory } from '@tanstack/react-router';
import {
  createEmptyFlow,
  projectKindLabels,
  projectTemplates,
  type FlowProject,
  type Project,
} from '@trama/core';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { defaultServices } from '../../services';
import { createFakeAuth } from '../../test/fake-auth';
import { createFakeProjects } from '../../test/fake-projects';
import { templateContents } from '../templates/contents';

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  globalThis.DOMMatrixReadOnly ??= class {
    m22 = 1;
  } as unknown as typeof DOMMatrixReadOnly;
});

afterEach(cleanup);

function project(n: number, title: string, kind: Project['kind'] = 'flow'): FlowProject {
  const at = new Date(Date.now() - n * 60_000).toISOString();
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    kind,
    title,
    status: 'draft',
    revision: 1,
    driveFileId: null,
    createdAt: at,
    updatedAt: at,
    content: createEmptyFlow(),
  } as FlowProject;
}

function renderAt(path: string, initial: FlowProject[] = []) {
  const auth = createFakeAuth();
  auth.addAccount('Ana Souza', 'ana@exemplo.com', 'senha-segura-1');
  auth.signInAs('ana@exemplo.com');
  const fake = createFakeProjects(initial);
  const history = createMemoryHistory({ initialEntries: [path] });
  render(
    <App
      client={auth.client}
      history={history}
      services={{ ...defaultServices, projects: fake.api, autosaveDelay: 20 }}
    />,
  );
  return { fake, history };
}

describe('Buscar', () => {
  const projects = [
    project(1, 'Aula de edição — Módulo 1'),
    project(2, 'Inglês para viagem', 'notebook'),
    project(3, 'Plano do canal'),
  ];

  it('o item da barra abre a busca, que acha sem acento e abre o projeto com Enter', async () => {
    const { history } = renderAt('/', projects);
    fireEvent.click(await screen.findByRole('button', { name: 'Buscar' }));
    const dialog = screen.getByRole('dialog', { name: 'Buscar' });
    const box = within(dialog).getByRole('combobox', { name: 'Buscar projetos e cadernos' });
    expect(await within(dialog).findByRole('option', { name: /Aula de edição/ })).toBeDefined();
    fireEvent.change(box, { target: { value: 'EDICAO' } });
    expect(within(dialog).getAllByRole('option')).toHaveLength(1);
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(history.location.pathname).toBe(`/p/${projects[0]?.id ?? ''}`));
    expect(screen.queryByRole('dialog', { name: 'Buscar' })).toBeNull();
  });

  it('Ctrl+K abre; um caderno abre em Estudos; Esc fecha', async () => {
    const { history } = renderAt('/', projects);
    await screen.findByRole('button', { name: 'Buscar' });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const box = screen.getByRole('combobox', { name: 'Buscar projetos e cadernos' });
    fireEvent.change(box, { target: { value: 'ingles' } });
    expect(await screen.findByRole('option', { name: /Inglês para viagem/ })).toBeDefined();
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Buscar' })).toBeNull();
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    const again = screen.getByRole('combobox', { name: 'Buscar projetos e cadernos' });
    fireEvent.change(again, { target: { value: 'ingles' } });
    fireEvent.click(await screen.findByRole('option', { name: /Inglês para viagem/ }));
    await waitFor(() =>
      expect(history.location.pathname).toBe(`/estudos/${projects[1]?.id ?? ''}`),
    );
  });

  it('nada com o nome: avisa', async () => {
    renderAt('/', projects);
    fireEvent.click(await screen.findByRole('button', { name: 'Buscar' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Buscar projetos e cadernos' }), {
      target: { value: 'xyz' },
    });
    expect(await screen.findByText('Nada com esse nome.')).toBeDefined();
  });
});

describe('Templates', () => {
  it('lista os modelos com o que vem dentro, e um clique cria e abre o projeto', async () => {
    const { fake, history } = renderAt('/modelos');
    expect(await screen.findByRole('heading', { name: 'Templates', level: 1 })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Templates' }).getAttribute('aria-current')).toBe(
      'page',
    );
    for (const template of projectTemplates) {
      const card = screen.getByRole('heading', { name: template.title }).closest('li');
      expect(card).not.toBeNull();
      // O tipo que o modelo cria (a página de projeto não é um fluxo).
      expect(card?.textContent).toContain(projectKindLabels[template.kind]);
    }
    expect(
      screen.getByRole('heading', { name: 'Página de projeto' }).closest('li')?.textContent,
    ).not.toContain('Fluxo');
    const video = projectTemplates.find((template) => template.id === 'video');
    if (!video) throw new Error('sem o modelo de vídeo');
    expect(screen.getByText(templateContents(video))).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: `Usar o modelo ${video.title}` }));
    await waitFor(() => expect(history.location.pathname).toMatch(/^\/p\//));
    expect(await fake.api.list()).toHaveLength(1);
  });

  it('o que vem dentro de cada modelo', () => {
    const blank = projectTemplates.find((template) => template.id === 'blank');
    const script = projectTemplates.find((template) => template.kind === 'script');
    if (!blank || !script) throw new Error('modelos faltando');
    expect(templateContents(blank)).toBe('Quadro vazio');
    expect(templateContents(script)).toMatch(/^\d+ cenas$/);
  });
});
