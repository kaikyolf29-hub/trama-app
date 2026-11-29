import { board } from './support/board';
import { expect, test } from './support/fixtures';

test.describe('mapa mental', () => {
  test('Tab, Enter e o "+" crescem o mapa, e tudo é salvo', async ({ page, api, signIn }) => {
    await signIn();
    await page.goto('/');
    await page.getByRole('button', { name: /Mapa mental/ }).click();
    await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}$/);
    await board.ready(page);
    const [project] = [...api.projects.values()];
    if (!project) throw new Error('o projeto não foi criado');
    const start = board.nodes(page);
    const before = await start.count();

    // Tab na ideia central: um ramo novo, já em edição.
    await board.node(page, 'ideia-central').click();
    await page.keyboard.press('Tab');
    const editor = page.getByRole('textbox', { name: 'Texto da forma' });
    await expect(editor).toBeFocused();
    await editor.fill('Público');
    await page.keyboard.press('Escape');

    // Enter no ramo novo: uma irmã embaixo, ligada à ideia central.
    await page.keyboard.press('Enter');
    await expect(editor).toBeFocused();
    await editor.fill('Formato');
    await page.keyboard.press('Escape');

    // O "+" da direita, no toque ou no clique.
    await page.getByRole('button', { name: 'Ideia ligada à direita (Tab)' }).click();
    await page.keyboard.press('Escape');

    await expect(board.nodes(page)).toHaveCount(before + 3);
    await expect.poll(() => api.lastSave(project.id)?.content.blocks.length).toBe(before + 3);
    const saved = api.lastSave(project.id)?.content;
    const texts = saved?.blocks.map((block) => (block.type === 'shape' ? block.text : ''));
    expect(texts).toEqual(expect.arrayContaining(['Público', 'Formato']));
    const fromCenter = saved?.arrows.filter((arrow) => arrow.from.nodeId === 'ideia-central');
    expect(fromCenter).toHaveLength(6);
  });
});
