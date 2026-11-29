// Teste de fumaça em produção: cria uma conta temporária e passa pelas telas principais, inclusive
// uma IA que se conecta pelo conector MCP e anota na página do projeto. A conta é apagada depois,
// pelo banco (`delete from auth.users where email = '<o e-mail>'`).
// Uso: NODE_USE_ENV_PROXY=1 node docs/processo/teste-de-fumaca-producao.cjs <pasta> <e-mail>
// (o NODE_USE_ENV_PROXY faz o fetch do Node passar pelo proxy do ambiente, quando houver um).
const crypto = require('node:crypto');
const { chromium, devices } = require('playwright');

// TRAMA_SITE troca o site (por exemplo, o preview de um PR); a API e o conector são os de produção.
const SITE = process.env.TRAMA_SITE ?? 'https://trama.trama-kaiky.workers.dev';
const MCP = 'https://trama-mcp.trama-kaiky.workers.dev';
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
  const pageTimes = [];
  page.on('response', (r) => {
    if (r.url().includes('trama-api') && r.status() >= 400)
      failed.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
  });
  // Quanto cada mudança da página leva, do pedido ao fim da resposta.
  page.on('requestfinished', (request) => {
    if (request.method() === 'POST' && /\/projects\/[^/]+\/page$/.test(request.url())) {
      const timing = request.timing();
      if (timing.responseEnd > 0) pageTimes.push(Math.round(timing.responseEnd));
    }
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
  let pageUrl = '';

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

  await step('página do projeto: tarefas, bolinha e atualização', async () => {
    await page.goto(SITE + '/');
    await page
      .getByRole('button', { name: /Página de projeto/ })
      .first()
      .click();
    await page.waitForURL(/\/p\//, { timeout: 15000 });
    await page.getByRole('textbox', { name: 'Título da página' }).waitFor({ timeout: 15000 });
    pageUrl = page.url();
    const field = page.getByRole('textbox', { name: 'Nova tarefa' });
    await field.fill('Desenhar o personagem');
    await field.press('Enter');
    await field.fill('Fazer a primeira fase');
    await field.press('Enter');
    await page.getByRole('checkbox', { name: /Marcar "Desenhar o personagem"/ }).click();
    await page.getByRole('button', { name: /Feitas/ }).waitFor({ timeout: 10000 });
    await page
      .getByRole('textbox', { name: 'Escrever uma atualização' })
      .fill('Comecei o projeto.');
    await page.getByRole('button', { name: 'Publicar' }).click();
    const timeline = page.getByRole('list', { name: 'Linha do tempo' });
    await timeline.getByText('Comecei o projeto.').waitFor({ timeout: 10000 });
    // Recarregar mostra o que a API guardou. Antes, espera a fila de mudanças terminar: o topo
    // sai de "Salvando…" e volta a "Atualizada …".
    await page
      .getByRole('status')
      .filter({ hasText: /^Atualizada/ })
      .waitFor({ timeout: 20000 });
    await page.reload();
    await page.getByText('1 de 2 feitas').waitFor({ timeout: 15000 });
    await timeline.getByText('Comecei o projeto.').waitFor({ timeout: 10000 });
  });

  await step('conector MCP: a IA anota na página', async () => {
    const id = new URL(pageUrl).pathname.split('/')[2];
    const redirect = 'http://127.0.0.1:8976/callback';
    const registered = await fetch(MCP + '/oauth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Teste de fumaca',
        redirect_uris: [redirect],
        token_endpoint_auth_method: 'none',
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
      }),
    }).then((r) => r.json());
    if (!registered.client_id) throw new Error('registro: ' + JSON.stringify(registered));
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const authorize = new URL(MCP + '/authorize');
    authorize.search = new URLSearchParams({
      response_type: 'code',
      client_id: registered.client_id,
      redirect_uri: redirect,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      scope: 'trama:read trama:write',
      state: 'fumaca',
    }).toString();
    // O "aplicativo" não existe de verdade: o retorno é interceptado para pegar o código.
    let code = '';
    await page.route('http://127.0.0.1:8976/**', async (route) => {
      code = new URL(route.request().url()).searchParams.get('code') ?? '';
      await route.fulfill({ status: 200, contentType: 'text/plain', body: 'ok' });
    });
    await page.goto(authorize.toString());
    await page.getByLabel('Confirme a sua senha').fill(password);
    await page.screenshot({ path: `${out}/7c-consentimento.png` });
    await page.getByRole('button', { name: 'Permitir' }).click();
    await page.waitForURL(/127\.0\.0\.1:8976/, { timeout: 20000 });
    if (!code) throw new Error('sem o código de autorização');
    const token = await fetch(MCP + '/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirect,
        client_id: registered.client_id,
        code_verifier: verifier,
      }),
    }).then((r) => r.json());
    if (!token.access_token) throw new Error('token: ' + JSON.stringify(token).slice(0, 200));
    // JSON-RPC no /mcp; a resposta pode vir em JSON ou em SSE ("data: {...}").
    let rpcId = 0;
    const rpc = async (method, params) => {
      const response = await fetch(MCP + '/mcp', {
        method: 'POST',
        headers: {
          authorization: 'Bearer ' + token.access_token,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
      });
      const text = await response.text();
      const data = text.includes('data:')
        ? text
            .split('\n')
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trim())
            .pop()
        : text;
      const message = JSON.parse(data);
      if (message.error) throw new Error(method + ': ' + JSON.stringify(message.error));
      return message.result;
    };
    await rpc('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'teste-de-fumaca', version: '1.0.0' },
    });
    const call = async (name, args) => {
      const result = await rpc('tools/call', { name, arguments: args });
      if (result.isError) throw new Error(name + ': ' + JSON.stringify(result.content));
      return result;
    };
    await call('ler_pagina', { id });
    await call('adicionar_tarefas', { id, tasks: ['Arrumar a colisão do pulo'] });
    await call('marcar_tarefa', { id, text: 'Fazer a primeira fase', done: true });
    await call('registrar_atualizacao', { id, text: '## Fase 1\n- Jogável\n- Falta a colisão' });
    // O site mostra o que a IA anotou, com o nome dela.
    await page.goto(pageUrl);
    const timeline = page.getByRole('list', { name: 'Linha do tempo' });
    await timeline.getByRole('heading', { name: 'Fase 1' }).waitFor({ timeout: 15000 });
    await page.getByText('Arrumar a colisão do pulo').waitFor({ timeout: 10000 });
    await page.getByText('2 de 3 feitas').waitFor({ timeout: 10000 });
    await page.screenshot({ path: `${out}/7b-pagina.png`, fullPage: true });
  });

  await step('estudos', async () => {
    await page.goto(SITE + '/estudos');
    await page.getByRole('button', { name: /Novo caderno/ }).click();
    await page.getByLabel(/nome/i).first().fill('Caderno de teste');
    await page.getByRole('button', { name: /Criar/ }).last().click();
    await page.getByText('Caderno de teste').first().waitFor({ timeout: 15000 });
    await page.screenshot({ path: `${out}/8-estudos.png` });
  });

  await step('agenda com cada evento: fluxo, selo, roteiro, página e caderno', async () => {
    await page.goto(SITE + '/agenda');
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${out}/9-agenda.png` });
    // Cada evento que o teste gerou, pelo nome (o selo aparece com o texto dele).
    const missing = [];
    for (const label of [
      'Fluxo criado',
      'Vídeo pronto',
      'Roteiro criado',
      'Página criada',
      'Caderno criado',
    ]) {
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
    // A IA está ligada no servidor? (Com a chave de cifragem no Worker, os provedores aparecem.)
    const ai = page.getByRole('region', { name: 'IA' });
    const on = (await ai.getByRole('radio').count()) > 0;
    results.push(`info    IA ${on ? 'ligada' : 'desligada'} no servidor`);
  });

  console.log(results.join('\n'));
  console.log('erros do console:', JSON.stringify(errors.slice(0, 8)));
  console.log('respostas da API com erro:', JSON.stringify(failed.slice(0, 12)));
  console.log('mudanças da página (ms):', JSON.stringify(pageTimes));
  await browser.close();
})();
