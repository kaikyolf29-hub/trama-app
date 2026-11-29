// Teste de fumaça em produção: cria uma conta temporária e passa pelas telas principais. A conta
// é apagada depois, pelo banco (`delete from auth.users where email = '<o e-mail>'`).
// Uso: node docs/processo/teste-de-fumaca-producao.cjs <pasta das capturas> <e-mail temporário>
const { chromium, devices } = require('playwright');

const SITE = 'https://trama.trama-kaiky.workers.dev';
const out = process.argv[2];
const email = process.argv[3];
const password = 'Fumaca-' + Date.now() + '!x';

(async () => {
  const browser = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY } });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    acceptDownloads: true,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  const errors = [];
  const failed = [];
  const results = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
  page.on('response', (r) => {
    if (r.url().includes('trama-api') && r.status() >= 400)
      failed.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
  });
  const step = async (name, fn) => {
    try {
      await fn();
      results.push(`ok      ${name}`);
    } catch (e) {
      results.push(`FALHOU  ${name}: ${String(e).slice(0, 240)}`);
      await page.screenshot({ path: `${out}/falhou-${name.replace(/\W+/g, '-')}.png` });
    }
  };
  let shareLink = '';
  let mapUrl = '';

  await step('cadastro', async () => {
    await page.goto(SITE + '/criar-conta');
    await page.getByLabel(/nome/i).first().fill('Teste Fumaça');
    await page
      .getByLabel(/e-mail/i)
      .first()
      .fill(email);
    await page
      .getByLabel(/^senha/i)
      .first()
      .fill(password);
    const confirm = page.getByLabel(/repita|confirme/i);
    if (await confirm.count()) await confirm.first().fill(password);
    await page.getByRole('button', { name: /criar conta/i }).click();
    await page.waitForURL((u) => !u.pathname.includes('criar-conta'), { timeout: 20000 });
  });

  await step('inicio sem o cartão do Drive', async () => {
    await page.goto(SITE + '/');
    await page
      .getByText(/em branco/i)
      .first()
      .waitFor({ timeout: 15000 });
    await page.waitForTimeout(1500);
    if (await page.getByRole('region', { name: 'Google Drive' }).count()) {
      throw new Error('o cartão do Google Drive ainda aparece');
    }
    await page.screenshot({ path: `${out}/1-inicio.png` });
  });

  await step('templates', async () => {
    await page.getByRole('link', { name: 'Templates' }).click();
    await page.getByRole('heading', { name: 'Templates', level: 1 }).waitFor({ timeout: 15000 });
    await page.screenshot({ path: `${out}/2-templates.png` });
    await page.getByRole('button', { name: /Usar o modelo Fluxo de vídeo/ }).click();
    await page.waitForURL(/\/p\//, { timeout: 15000 });
    await page.waitForSelector('.react-flow__node', { timeout: 15000 });
  });

  await step('quadro livre: arrastar no vazio move', async () => {
    const viewport = page.locator('.react-flow__viewport');
    const before = await viewport.evaluate((el) => el.style.transform);
    // Um ponto vazio embaixo do quadro (o canto de baixo à direita é o minimapa).
    await page.mouse.move(640, 840);
    await page.mouse.down();
    await page.mouse.move(700, 800, { steps: 12 });
    await page.mouse.up();
    const after = await viewport.evaluate((el) => el.style.transform);
    if (before === after) throw new Error('o quadro não se moveu');
  });

  await step('selo "Vídeo pronto" e Salvo', async () => {
    const badge = page.getByRole('checkbox', { name: /Vídeo pronto/ }).first();
    if (await badge.count()) {
      if (!(await badge.isChecked())) await badge.click();
    }
    await page
      .getByText(/^Salvo$/)
      .first()
      .waitFor({ timeout: 20000 });
    await page.screenshot({ path: `${out}/3-quadro.png` });
  });

  await step('moldura cresce pelo canto', async () => {
    const frame = page.locator('.react-flow__node[data-id="frame-ideias"]');
    await page.getByText('Ideias · próximos vídeos').click();
    const corner = frame.locator('.react-flow__resize-control.bottom.right');
    await corner.waitFor({ timeout: 10000 });
    const before = await frame.boundingBox();
    const from = await corner.boundingBox();
    if (!before || !from) throw new Error('moldura fora da tela');
    await page.mouse.move(from.x + 6, from.y + 6);
    await page.mouse.down();
    await page.mouse.move(from.x + 166, from.y + 126, { steps: 12 });
    await page.mouse.up();
    const after = await frame.boundingBox();
    if (!after || after.width - before.width < 120) throw new Error('a moldura não cresceu');
    await page.keyboard.press('Escape');
  });

  await step('compartilhar: PNG, PDF e link', async () => {
    await page.getByRole('button', { name: 'Compartilhar' }).click();
    const dialog = page.getByRole('dialog', { name: 'Compartilhar' });
    const [png] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'PNG' }).click(),
    ]);
    await png.saveAs(`${out}/quadro.png`);
    const [pdf] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: 'PDF' }).click(),
    ]);
    await pdf.saveAs(`${out}/quadro.pdf`);
    await dialog.getByRole('button', { name: 'Criar link' }).click();
    const field = dialog.getByRole('textbox', { name: 'Link só para leitura' });
    await field.waitFor({ timeout: 15000 });
    shareLink = await field.inputValue();
  });

  await step('link sem login', async () => {
    const visitor = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const view = await visitor.newPage();
    await view.goto(shareLink);
    await view.getByText('Só leitura').waitFor({ timeout: 20000 });
    await view.waitForTimeout(1500);
    await view.screenshot({ path: `${out}/4-link.png` });
    await visitor.close();
    await page
      .getByRole('dialog', { name: 'Compartilhar' })
      .getByRole('button', { name: 'Desligar o link' })
      .click();
  });

  await step('organizar com IA (sem chave: explica)', async () => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Organizar com IA' }).click();
    const dialog = page.getByRole('dialog', { name: 'Organizar com IA' });
    await dialog.getByRole('button', { name: 'Arrumar' }).click();
    await dialog.getByRole('alert').first().waitFor({ timeout: 20000 });
    await page.screenshot({ path: `${out}/5-organizar.png` });
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
  });

  await step('mapa mental: Tab e Enter', async () => {
    await page.goto(SITE + '/');
    await page.getByRole('button', { name: /Mapa mental/ }).click();
    await page.waitForURL(/\/p\//, { timeout: 15000 });
    mapUrl = page.url();
    const nodes = page.locator('.react-flow__node');
    await nodes.first().waitFor({ timeout: 15000 });
    const before = await nodes.count();
    await page.locator('.react-flow__node[data-id="ideia-central"]').click();
    await page.keyboard.press('Tab');
    const editor = page.getByRole('textbox', { name: 'Texto da forma' });
    await editor.fill('Ideia com Tab');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Enter');
    await editor.fill('Ideia com Enter');
    await page.keyboard.press('Escape');
    if ((await nodes.count()) !== before + 2) throw new Error('o mapa não cresceu');
    await page
      .getByText(/^Salvo$/)
      .first()
      .waitFor({ timeout: 20000 });
    await page.screenshot({ path: `${out}/5b-mapa.png` });
  });

  await step('ocultar interface', async () => {
    const tools = page.getByRole('toolbar', { name: 'Ferramentas' });
    await page.keyboard.press('Control+.');
    await tools.waitFor({ state: 'hidden', timeout: 5000 });
    await page.screenshot({ path: `${out}/5c-oculto.png` });
    await page.keyboard.press('Escape');
    await tools.waitFor({ state: 'visible', timeout: 5000 });
  });

  await step('celular: o + cresce o mapa', async () => {
    const phone = await browser.newContext({
      ...devices['iPhone 13'],
      storageState: await context.storageState(),
    });
    const mobile = await phone.newPage();
    await mobile.goto(mapUrl);
    const nodes = mobile.locator('.react-flow__node');
    await nodes.first().waitFor({ timeout: 20000 });
    const before = await nodes.count();
    await mobile.locator('.react-flow__node[data-id="ideia-central"]').tap();
    await mobile.getByRole('button', { name: 'Ideia ligada à esquerda' }).tap();
    await mobile.waitForTimeout(800);
    if ((await nodes.count()) !== before + 1) throw new Error('o + não criou a ideia');
    await mobile.screenshot({ path: `${out}/5d-celular.png` });
    await phone.close();
  });

  await step('buscar', async () => {
    await page.goto(SITE + '/');
    await page.getByRole('button', { name: 'Buscar' }).waitFor({ timeout: 15000 });
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Buscar projetos e cadernos' }).fill('video');
    await page.getByRole('option').first().waitFor({ timeout: 15000 });
    await page.screenshot({ path: `${out}/6-buscar.png` });
    await page.keyboard.press('Escape');
  });

  await step('roteiro', async () => {
    await page
      .getByRole('button', { name: /Roteiro de vídeo/ })
      .first()
      .click();
    await page.waitForURL(/\/p\//, { timeout: 15000 });
    await page.getByRole('textbox', { name: 'Título do roteiro' }).waitFor({ timeout: 15000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/7-roteiro.png` });
    await page.getByRole('button', { name: 'Modo foco' }).click();
    if (await page.getByText('Cenas no fluxo').count())
      throw new Error('o foco não escondeu as cenas');
    await page.getByRole('button', { name: 'Sair do foco' }).click();
  });

  await step('estudos', async () => {
    await page.goto(SITE + '/estudos');
    await page.getByRole('button', { name: /Novo caderno/ }).click();
    await page.getByLabel(/nome/i).first().fill('Caderno de teste');
    await page.getByRole('button', { name: /Criar/ }).last().click();
    await page.getByText('Caderno de teste').first().waitFor({ timeout: 15000 });
    await page.screenshot({ path: `${out}/8-estudos.png` });
  });

  await step('agenda com cada evento: fluxo, selo, roteiro e caderno', async () => {
    await page.goto(SITE + '/agenda');
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${out}/9-agenda.png` });
    // Cada evento que o teste gerou, pelo nome (o selo aparece com o texto dele).
    const missing = [];
    for (const label of ['Fluxo criado', 'Vídeo pronto', 'Roteiro criado', 'Caderno criado']) {
      try {
        await page.getByText(label, { exact: true }).first().waitFor({ timeout: 10000 });
      } catch {
        missing.push(label);
      }
    }
    if (missing.length > 0) throw new Error(`faltou na Agenda: ${missing.join(', ')}`);
  });

  await step('configuracoes', async () => {
    await page.goto(SITE + '/configuracoes');
    await page
      .getByText(/Fuso horário/)
      .first()
      .waitFor({ timeout: 15000 });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: `${out}/10-config.png`, fullPage: true });
  });

  console.log(results.join('\n'));
  console.log('erros do console:', JSON.stringify(errors.slice(0, 8)));
  console.log('respostas da API com erro:', JSON.stringify(failed.slice(0, 12)));
  await browser.close();
})();
