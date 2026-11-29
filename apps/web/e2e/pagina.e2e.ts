import { expect, test } from './support/fixtures';

test.describe('página de projeto', () => {
  test('cria pelo Início, anota o que falta, marca na bolinha e vê a IA escrever', async ({
    page,
    api,
    signIn,
  }) => {
    await signIn();
    await page.goto('/');
    await page.getByRole('button', { name: /Página de projeto/ }).click();
    await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}$/);
    const [project] = [...api.projects.values()];
    if (!project) throw new Error('a página não foi criada');
    expect(project.kind).toBe('page');

    const title = page.getByRole('textbox', { name: 'Título da página' });
    await title.fill('Jogo de plataforma');
    await title.press('Enter');
    await expect.poll(() => api.projects.get(project.id)?.title).toBe('Jogo de plataforma');

    const newTask = page.getByRole('textbox', { name: 'Nova tarefa' });
    for (const text of ['Desenhar o personagem', 'Fazer a primeira fase', 'Inimigos e vidas']) {
      await newTask.fill(text);
      await newTask.press('Enter');
    }
    await expect.poll(() => api.pageOps.length).toBe(3);
    await page.getByRole('checkbox', { name: /Marcar "Desenhar o personagem"/ }).click();
    await expect(page.getByText('1 de 3 feitas')).toBeVisible();

    const composer = page.getByRole('textbox', { name: 'Escrever uma atualização' });
    await composer.fill('Escolhi o motor do jogo.');
    await page.getByRole('button', { name: 'Publicar' }).click();
    const timeline = page.getByRole('list', { name: 'Linha do tempo' });
    await expect(timeline.getByText('Escolhi o motor do jogo.')).toBeVisible();

    // A IA anota pelo conector; a página aberta mostra sozinha ao voltar o foco.
    api.pageFromAi(project.id, {
      op: 'add_update',
      text: '## Fase 1\n- Jogável\n- Falta colisão nas plataformas',
    });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(timeline.getByText('Claude Code')).toBeVisible();
    await expect(timeline.getByRole('heading', { name: 'Fase 1' })).toBeVisible();
  });

  test('com a rede lenta, marcar a tarefa recém-criada vale e sobrevive a recarregar', async ({
    page,
    api,
    signIn,
  }) => {
    await signIn();
    const project = api.seedPage({ title: 'Jogo de plataforma' });
    await page.goto(`/p/${project.id}`);
    const newTask = page.getByRole('textbox', { name: 'Nova tarefa' });
    await newTask.waitFor();
    // Cada resposta da API demora, como em produção: a pessoa clica antes de ela voltar.
    api.delay = 400;
    await newTask.fill('Desenhar o personagem');
    await newTask.press('Enter');
    await newTask.fill('Fazer a primeira fase');
    await newTask.press('Enter');
    await page.getByRole('checkbox', { name: /Marcar "Desenhar o personagem"/ }).click();
    await expect(page.getByText('1 de 2 feitas')).toBeVisible();
    await expect.poll(() => api.pageOps.length, { timeout: 10000 }).toBe(3);
    await expect(page.getByRole('alert')).toHaveCount(0);

    api.delay = 0;
    await page.reload();
    await expect(page.getByText('1 de 2 feitas')).toBeVisible();
  });
});
