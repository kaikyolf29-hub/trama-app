import { expect, test } from './support/fixtures';

test.describe('Configurações: IA', () => {
  test('com a IA ligada, mostra os provedores e a chave guardada', async ({ page, signIn }) => {
    await signIn();
    await page.goto('/configuracoes');
    const ia = page.getByRole('region', { name: 'IA' });
    await expect(ia.getByRole('radio', { name: /Claude/ })).toBeVisible();
    await expect(ia.getByText(/Chave guardada, termina em/)).toBeVisible();
    await expect(ia.getByText('A IA ainda não está ligada neste ambiente')).toHaveCount(0);
  });

  test('sem a chave de cifra no servidor, avisa e não deixa colar chave', async ({
    page,
    api,
    signIn,
  }) => {
    api.aiEnabled = false;
    await signIn();
    await page.goto('/configuracoes');
    const ia = page.getByRole('region', { name: 'IA' });
    await expect(ia.getByText('A IA ainda não está ligada neste ambiente')).toBeVisible();
    await expect(ia.getByLabel('Chave da API')).toHaveCount(0);
  });
});
