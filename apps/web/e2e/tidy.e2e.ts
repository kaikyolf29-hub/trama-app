import { flowContentSchema } from '@trama/core';
import { videoFlowExample } from '@trama/core/fixtures';
import { expect, test } from './support/fixtures';

/** "Organizar com IA" no quadro, de ponta a ponta, com a IA simulada pela `FakeApi`. */
test('arruma o quadro com a IA, mostra a prévia, aplica e salva', async ({ page, api, signIn }) => {
  await signIn();
  const project = api.seed({
    title: 'Episódio 12',
    content: flowContentSchema.parse(videoFlowExample),
  });
  await page.goto(`/p/${project.id}`);
  await page.getByRole('button', { name: 'Organizar com IA' }).click();
  const dialog = page.getByRole('dialog', { name: 'Organizar com IA' });
  await dialog.getByRole('button', { name: 'Arrumar' }).click();
  await expect(dialog.getByTestId('flow-preview')).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'Próximos passos' })).toContainText(
    'Gravar a introdução',
  );
  await dialog.getByRole('button', { name: 'Aplicar no quadro' }).click();
  await expect(page.getByText('Próximo passo: Gravar a introdução')).toBeVisible();
  await expect(page.getByText('Salvo', { exact: true })).toBeVisible({ timeout: 10_000 });
  const saved = flowContentSchema.parse(api.lastSave(project.id)?.content);
  expect(saved.frames.map((frame) => frame.title)).toEqual(['Produção']);
  expect(saved.blocks).toHaveLength(project.content.blocks.length + 1);
});
