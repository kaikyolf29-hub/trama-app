import { readFile } from 'node:fs/promises';
import { flowContentSchema } from '@trama/core';
import { videoFlowExample } from '@trama/core/fixtures';
import { expect, test } from './support/fixtures';

/**
 * Etapa 4.1 de ponta a ponta: exportar o quadro em PNG e PDF, criar o link só para leitura,
 * abrir o link sem login e desligar. A API é a falsa (`FakeApi`).
 */
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test('exporta PNG e PDF, cria o link, abre sem login e desliga', async ({
  page,
  api,
  signIn,
  browser,
}) => {
  await signIn();
  const project = api.seed({
    title: 'Episódio 12: corte final',
    content: flowContentSchema.parse(videoFlowExample),
  });
  await page.goto(`/p/${project.id}`);
  await expect(page.getByText('Fixar comentário com o link do curso')).toBeVisible();

  await page.getByRole('button', { name: 'Compartilhar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Compartilhar' });

  // PNG: o arquivo tem o nome do projeto e é uma imagem PNG de verdade.
  const [png] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'PNG' }).click(),
  ]);
  expect(png.suggestedFilename()).toBe('Episodio 12 corte final.png');
  const pngBytes = await readFile(await png.path());
  expect(pngBytes.subarray(1, 4).toString('latin1')).toBe('PNG');
  expect(pngBytes.length).toBeGreaterThan(10_000);

  // PDF: começa com %PDF e termina com %%EOF.
  const [pdf] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'PDF' }).click(),
  ]);
  expect(pdf.suggestedFilename()).toBe('Episodio 12 corte final.pdf');
  const pdfText = (await readFile(await pdf.path())).toString('latin1');
  expect(pdfText.startsWith('%PDF-1.4')).toBe(true);
  expect(pdfText.trimEnd().endsWith('%%EOF')).toBe(true);
  if (process.env.E2E_PDF_OUT) await pdf.saveAs(process.env.E2E_PDF_OUT);

  // O link: criar e copiar.
  await dialog.getByRole('button', { name: 'Criar link' }).click();
  const field = dialog.getByRole('textbox', { name: 'Link só para leitura' });
  await expect(field).toHaveValue(/\/s\/[0-9a-f]{64}$/);
  const link = await field.inputValue();
  await dialog.getByRole('button', { name: 'Copiar link' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  // Sem login, em outra janela: o quadro aparece, só para ver.
  const visitor = await browser.newContext();
  await api.attach(await visitor.newPage());
  const view = visitor.pages()[0];
  if (!view) throw new Error('sem a página do visitante');
  await view.goto(new URL(link).pathname);
  await expect(view.getByRole('heading', { name: 'Episódio 12: corte final' })).toBeVisible();
  await expect(view.getByText('Só leitura')).toBeVisible();
  await expect(view.getByText('Fixar comentário com o link do curso')).toBeVisible();
  await expect(view.getByRole('toolbar', { name: 'Ferramentas' })).toHaveCount(0);
  const call = api.calls.find((item) => item.path.startsWith('/share/'));
  expect(call?.authorization).toBeUndefined();

  // Desligar: o link para de abrir.
  await dialog.getByRole('button', { name: 'Desligar o link' }).click();
  await expect(dialog.getByRole('button', { name: 'Criar link' })).toBeVisible();
  await view.reload();
  await expect(view.getByText('Este link não existe ou foi desligado.')).toBeVisible();
  await visitor.close();
});
