import { createMemoryHistory } from '@tanstack/react-router';
import { flowContentSchema, type FlowProject } from '@trama/core';
import { videoFlowExample } from '@trama/core/fixtures';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { App } from '../../App';
import { defaultServices } from '../../services';
import { createFakeAi } from '../../test/fake-ai';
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

const content = flowContentSchema.parse(videoFlowExample);
const project: FlowProject = {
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

function renderBoard(withAi = true) {
  const ai = createFakeAi();
  const projects = createFakeProjects([project]);
  const auth = createFakeAuth();
  auth.addAccount('Ana Souza', 'ana@exemplo.com', 'senha-segura-1');
  auth.signInAs('ana@exemplo.com');
  render(
    <App
      client={auth.client}
      history={createMemoryHistory({ initialEntries: [`/p/${project.id}`] })}
      services={{
        ...defaultServices,
        projects: projects.api,
        ai: withAi ? ai.api : null,
        autosaveDelay: 20,
      }}
    />,
  );
  return { ai, projects };
}

describe('Organizar com IA no quadro', () => {
  it('arruma, mostra a prévia e aplica: moldura nova, sugestão em nota e salvo', async () => {
    const { ai, projects } = renderBoard();
    fireEvent.click(await screen.findByRole('button', { name: 'Organizar com IA' }));
    const dialog = screen.getByRole('dialog', { name: 'Organizar com IA' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Arrumar' }));

    const result = await within(dialog).findByTestId('arrumar-resultado');
    expect(
      within(within(result).getByRole('region', { name: 'Molduras' })).getByText('Produção'),
    ).toBeDefined();
    expect(
      within(within(result).getByRole('region', { name: 'Próximos passos' })).getByText(
        'Gravar a introdução',
      ),
    ).toBeDefined();
    expect(ai.state.tidied).toHaveLength(1);
    expect(ai.state.tidied[0]?.blocks).toHaveLength(content.blocks.length);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar no quadro' }));
    expect(screen.queryByRole('dialog', { name: 'Organizar com IA' })).toBeNull();
    expect(await screen.findByText('Próximo passo: Gravar a introdução')).toBeDefined();
    await waitFor(() => expect(projects.saves.length).toBeGreaterThan(0));
    const saved = projects.saves.at(-1)?.request.content;
    expect(saved?.frames.map((frame) => frame.title)).toEqual(['Produção']);
    expect(saved?.blocks).toHaveLength(content.blocks.length + 1);
  });

  it('erro de preferências leva a Configurações; Cancelar fecha sem mexer no quadro', async () => {
    const { ai, projects } = renderBoard();
    ai.state.organizeFailures.push({
      message: 'Escolha o provedor e o modelo em Configurações, na seção IA.',
      code: 'no_settings',
      status: 409,
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Organizar com IA' }));
    const dialog = screen.getByRole('dialog', { name: 'Organizar com IA' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Arrumar' }));
    expect(await within(dialog).findByText(/Escolha o provedor e o modelo/)).toBeDefined();
    expect(within(dialog).getByRole('link', { name: 'Abrir Configurações' })).toBeDefined();
    expect(within(dialog).queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog', { name: 'Organizar com IA' })).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(projects.saves).toEqual([]);
  });

  it('sem a IA no site, o botão fica desligado', async () => {
    renderBoard(false);
    expect(
      (await screen.findByRole('button', { name: 'Organizar com IA' })).hasAttribute('disabled'),
    ).toBe(true);
  });
});
