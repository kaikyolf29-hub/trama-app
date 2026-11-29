import { createMemoryHistory } from '@tanstack/react-router';
import { createEmptyPage, type PageProject } from '@trama/core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { defaultServices } from '../../services';
import { createFakeAi } from '../../test/fake-ai';
import { createFakeAuth } from '../../test/fake-auth';
import { createFakeProjects } from '../../test/fake-projects';
import { createFakeTranscriber, createFakeVoiceServices } from '../../test/fake-voice';
import { createFakeRecorder } from '../../test/fake-voice';

afterEach(cleanup);

const ID = '00000000-0000-4000-8000-0000000000aa';
const page: PageProject = {
  id: ID,
  kind: 'page',
  title: 'Jogo de plataforma',
  status: 'draft',
  revision: 1,
  driveFileId: null,
  createdAt: '2026-11-29T10:00:00.000Z',
  updatedAt: '2026-11-29T10:00:00.000Z',
  content: createEmptyPage(),
};

function renderPage(options: { texts?: string[] } = {}) {
  const projects = createFakeProjects([page]);
  const ai = createFakeAi();
  const recorder = createFakeRecorder();
  const { services: voice } = createFakeVoiceServices(
    recorder,
    createFakeTranscriber({ texts: options.texts ?? [] }),
  );
  const auth = createFakeAuth();
  auth.addAccount('Ana Souza', 'ana@exemplo.com', 'senha-segura-1');
  auth.signInAs('ana@exemplo.com');
  render(
    <App
      client={auth.client}
      history={createMemoryHistory({ initialEntries: [`/p/${ID}`] })}
      services={{ ...defaultServices, projects: projects.api, ai: ai.api, voice }}
    />,
  );
  return { projects, ai, recorder };
}

const tasks = () => within(screen.getByRole('region', { name: /O que falta/ }));

describe('página de projeto', () => {
  it('abre com o título, o "sobre", o que falta vazio e como ligar a IA', async () => {
    renderPage();
    expect(await screen.findByRole('textbox', { name: 'Título da página' })).toHaveProperty(
      'value',
      'Jogo de plataforma',
    );
    expect(screen.getByRole('textbox', { name: 'Sobre o projeto' })).toBeDefined();
    expect(screen.getByText('Deixe a sua IA anotar aqui')).toBeDefined();
    expect(screen.getByRole('navigation', { name: 'Onde você está' }).textContent).toContain(
      'Jogo de plataforma',
    );
  });

  it('adiciona tarefas com Enter, marca na bolinha e as feitas descem para "Feitas"', async () => {
    const { projects } = renderPage();
    const field = await screen.findByRole('textbox', { name: 'Nova tarefa' });
    fireEvent.change(field, { target: { value: 'Desenhar o personagem' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.change(field, { target: { value: 'Fazer a primeira fase' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(await tasks().findByText('Fazer a primeira fase')).toBeDefined();
    await waitFor(() => expect(projects.pageOps).toHaveLength(2));

    const check = tasks().getByRole('checkbox', { name: /Marcar "Desenhar o personagem"/ });
    fireEvent.click(check);
    // Aparece na hora, antes da API responder: some do que falta e entra em "Feitas".
    const feitas = await tasks().findByRole('button', { name: /Feitas/ });
    expect(feitas.textContent).toContain('1');
    expect(screen.getByText('1 de 2 feitas')).toBeDefined();
    fireEvent.click(feitas);
    const done = within(screen.getByRole('list', { name: 'Tarefas feitas' }));
    expect(done.getByRole('checkbox', { name: /Desmarcar/ })).toHaveProperty('ariaChecked', 'true');
    await waitFor(() =>
      expect(projects.projects.get(ID)?.content).toMatchObject({
        tasks: [expect.objectContaining({ done: true }), expect.objectContaining({ done: false })],
      }),
    );
  });

  it('marca a tarefa e apaga a atualização recém-criadas antes de a API responder', async () => {
    const { projects } = renderPage();
    // A API demora (como na rede de verdade): nada volta até soltar.
    const release = projects.holdPage();

    const field = await screen.findByRole('textbox', { name: 'Nova tarefa' });
    fireEvent.change(field, { target: { value: 'Desenhar o personagem' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.click(
      await tasks().findByRole('checkbox', { name: /Marcar "Desenhar o personagem"/ }),
    );
    const composer = screen.getByRole('textbox', { name: 'Escrever uma atualização' });
    fireEvent.change(composer, { target: { value: 'Rascunho que vou apagar.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar atualização' }));

    act(() => release());
    await waitFor(() => expect(projects.pageOps).toHaveLength(4));
    await waitFor(() =>
      expect(projects.projects.get(ID)?.content).toMatchObject({
        tasks: [expect.objectContaining({ text: 'Desenhar o personagem', done: true })],
        updates: [],
      }),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('publica a atualização com "Você" e mostra o que a IA anotou ao voltar para a aba', async () => {
    const { projects } = renderPage();
    const composer = await screen.findByRole('textbox', { name: 'Escrever uma atualização' });
    fireEvent.change(composer, { target: { value: 'Comecei o projeto.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    const timeline = await screen.findByRole('list', { name: 'Linha do tempo' });
    expect(within(timeline).getByText('Comecei o projeto.')).toBeDefined();
    expect(within(timeline).getByText('Você')).toBeDefined();
    expect(composer).toHaveProperty('value', '');

    await waitFor(() => expect(projects.pageOps).toHaveLength(1));
    projects.external(ID, { op: 'add_update', text: '## Fase 1\n- Jogável\n- Falta colisão' });
    projects.external(ID, { op: 'add_tasks', texts: ['Arrumar a colisão'] });
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(await within(timeline).findByText('Claude Code')).toBeDefined();
    expect(within(timeline).getByRole('heading', { name: 'Fase 1' })).toBeDefined();
    expect(within(timeline).getByText('Falta colisão')).toBeDefined();
    expect(await tasks().findByText('Arrumar a colisão')).toBeDefined();
  });

  it('voltar para a aba com uma mudança indo: busca a página quando ela termina', async () => {
    const { projects } = renderPage();
    const composer = await screen.findByRole('textbox', { name: 'Escrever uma atualização' });
    // A API grava a atualização da pessoa, mas a resposta demora.
    const release = projects.holdPage('response');
    fireEvent.change(composer, { target: { value: 'Comecei o projeto.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(projects.pageOps).toHaveLength(1));
    // Nesse meio-tempo a IA anota, e a pessoa volta para a aba.
    projects.external(ID, { op: 'add_update', text: 'Anotado pela IA no meio.' });
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    act(() => release());
    const timeline = await screen.findByRole('list', { name: 'Linha do tempo' });
    expect(await within(timeline).findByText('Anotado pela IA no meio.')).toBeDefined();
    expect(within(timeline).getByText('Comecei o projeto.')).toBeDefined();
  });

  it('mostra "Salvando…" e avisa antes de fechar a aba enquanto a mudança vai', async () => {
    const { projects } = renderPage();
    const field = await screen.findByRole('textbox', { name: 'Nova tarefa' });
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);

    const release = projects.holdPage();
    fireEvent.change(field, { target: { value: 'Desenhar o personagem' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(await screen.findByText('Salvando…')).toBeDefined();
    expect(leave()).toBe(true);

    act(() => release());
    expect(await screen.findByText('Atualizada agora')).toBeDefined();
    expect(leave()).toBe(false);
  });

  it('fala, transcreve e "Organizar em tópicos" arruma o texto antes de publicar', async () => {
    const { recorder, ai } = renderPage({ texts: ['então hoje eu terminei a fase'] });
    fireEvent.click(await screen.findByRole('button', { name: 'Falar' }));
    await screen.findByText(/^Gravando/);
    act(() => recorder.speak(2));
    fireEvent.click(screen.getByRole('button', { name: 'Parar de gravar' }));
    const composer = screen.getByRole<HTMLTextAreaElement>('textbox', {
      name: 'Escrever uma atualização',
    });
    await waitFor(() => expect(composer.value).toBe('então hoje eu terminei a fase'));

    fireEvent.click(screen.getByRole('button', { name: 'Organizar em tópicos' }));
    await waitFor(() => expect(composer.value).toContain('## '));
    expect(ai.state.organized.at(-1)).toMatchObject({ format: 'topics' });
  });

  it('troca o ícone pela grade', async () => {
    const { projects } = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Ícone: Pasta/ }));
    fireEvent.click(screen.getByRole('option', { name: 'Jogo' }));
    expect(await screen.findByRole('button', { name: /Ícone: Jogo/ })).toBeDefined();
    await waitFor(() =>
      expect(projects.projects.get(ID)?.content).toMatchObject({ icon: 'gamepad' }),
    );
  });
});
