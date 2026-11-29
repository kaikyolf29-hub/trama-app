import { createMemoryHistory } from '@tanstack/react-router';
import { flowContentSchema, type FlowProject, type ProjectShare } from '@trama/core';
import { videoFlowExample } from '@trama/core/fixtures';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { ApiError } from '../../api/http';
import type { ShareApi, SharedFlowsApi } from '../../api/share-api';
import { defaultServices, type Services } from '../../services';
import { createFakeAuth } from '../../test/fake-auth';
import { createFakeProjects } from '../../test/fake-projects';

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

const TOKEN = '0123456789abcdef'.repeat(4);
const content = flowContentSchema.parse(videoFlowExample);
const flow: FlowProject = {
  id: '00000000-0000-4000-8000-000000000001',
  kind: 'flow',
  title: 'Episódio 12',
  status: 'draft',
  revision: 1,
  driveFileId: null,
  createdAt: '2026-11-29T10:00:00.000Z',
  updatedAt: '2026-11-29T10:00:00.000Z',
  content,
};

function fakeShare(initial: ProjectShare | null = null) {
  let share = initial;
  const enable = vi.fn(() => {
    share = { token: TOKEN, createdAt: '2026-11-29T10:00:00.000Z' };
    return Promise.resolve(share);
  });
  const disable = vi.fn(() => {
    share = null;
    return Promise.resolve();
  });
  const api: ShareApi = { status: () => Promise.resolve(share), enable, disable };
  return { api, enable, disable };
}

function renderAt(path: string, services: Partial<Services>, signedIn = true) {
  const auth = createFakeAuth();
  auth.addAccount('Ana Souza', 'ana@exemplo.com', 'senha-segura-1');
  if (signedIn) auth.signInAs('ana@exemplo.com');
  const fake = createFakeProjects([flow]);
  const history = createMemoryHistory({ initialEntries: [path] });
  render(
    <App
      client={auth.client}
      history={history}
      services={{
        ...defaultServices,
        projects: fake.api,
        autosaveDelay: 20,
        appUrl: 'https://trama.exemplo.dev',
        ...services,
      }}
    />,
  );
  return { history };
}

describe('Compartilhar no quadro', () => {
  it('cria o link, mostra o endereço, copia e desliga', async () => {
    const share = fakeShare();
    const write = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: write },
      configurable: true,
    });
    renderAt(`/p/${flow.id}`, { share: share.api });

    fireEvent.click(await screen.findByRole('button', { name: 'Compartilhar' }));
    const dialog = screen.getByRole('dialog', { name: 'Compartilhar' });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Criar link' }));
    const field = await within(dialog).findByRole('textbox', { name: 'Link só para leitura' });
    expect((field as HTMLInputElement).value).toBe(`https://trama.exemplo.dev/s/${TOKEN}`);
    expect(share.enable).toHaveBeenCalledWith(flow.id);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Copiar link' }));
    await waitFor(() => expect(write).toHaveBeenCalledWith(`https://trama.exemplo.dev/s/${TOKEN}`));
    expect(await within(dialog).findByRole('button', { name: 'Copiado' })).toBeDefined();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Desligar o link' }));
    expect(await within(dialog).findByRole('button', { name: 'Criar link' })).toBeDefined();
    expect(share.disable).toHaveBeenCalledWith(flow.id);
  });

  it('com o link já ligado, mostra o endereço; Esc fecha', async () => {
    renderAt(`/p/${flow.id}`, {
      share: fakeShare({ token: TOKEN, createdAt: '2026-11-29T10:00:00.000Z' }).api,
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Compartilhar' }));
    expect(await screen.findByRole('textbox', { name: 'Link só para leitura' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'PNG' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'PDF' })).toBeDefined();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Compartilhar' })).toBeNull();
  });
});

describe('o link só para leitura', () => {
  it('abre sem login, com o título, "Só leitura" e sem ferramentas', async () => {
    const get = vi.fn(() =>
      Promise.resolve({ title: 'Episódio 12', content, updatedAt: '2026-11-29T10:00:00Z' }),
    );
    const sharedFlows: SharedFlowsApi = { get };
    renderAt(`/s/${TOKEN}`, { sharedFlows }, false);
    expect(await screen.findByRole('heading', { name: 'Episódio 12' })).toBeDefined();
    expect(screen.getByText('Só leitura')).toBeDefined();
    expect(screen.queryByRole('toolbar', { name: 'Ferramentas' })).toBeNull();
    expect(screen.getByRole('button', { name: /Apresentar/ })).toBeDefined();
    expect(get).toHaveBeenCalledWith(TOKEN);
  });

  it('link desligado mostra o aviso', async () => {
    const sharedFlows: SharedFlowsApi = {
      get: () => Promise.reject(new ApiError('Este link não existe ou foi desligado.', 404)),
    };
    renderAt(`/s/${TOKEN}`, { sharedFlows }, false);
    expect(await screen.findByText('Este link não existe ou foi desligado.')).toBeDefined();
  });
});
