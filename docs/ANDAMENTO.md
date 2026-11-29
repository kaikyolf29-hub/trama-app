# Andamento do Trama

Atualizado em **29 nov 2026, à noite** pela sessão do Claude Code. **Todo o plano que cabe nos
planos grátis está feito e no ar** (etapas 0 a 4, menos a 4.2, que é paga), e o pedido de 29 nov
também: a **Página do projeto** (a função principal: a IA conectada pelo MCP anota o que falta e as
atualizações, e a pessoa marca na bolinha) e o **visual do Notion** no app todo. O que falta é a
revisão do Codex destas últimas entregas. Este arquivo diz o que está no ar,
o que falta e como continuar. O resto está nos lugares de sempre: `AGENTS.md` (regras),
`docs/PLAN.md` (plano), `docs/DECISIONS.md` (decisões), `docs/DEPLOY.md` (deploy).

## O que está no ar

- Site: https://trama.trama-kaiky.workers.dev · API: https://trama-api.trama-kaiky.workers.dev
  · Conector MCP: https://trama-mcp.trama-kaiky.workers.dev/mcp (no ar, com o login ligado: o
  segredo `MCP_ENCRYPTION_KEY` está no Worker). No Claude Code:
  `claude mcp add --transport http trama https://trama-mcp.trama-kaiky.workers.dev/mcp`; no
  Claude e no ChatGPT, o mesmo endereço como conector. Preview de cada PR em
  `https://pr-<N>-trama.trama-kaiky.workers.dev`.
- **App de computador:** o workflow "App de computador" gerou os instaladores de Windows, macOS
  (Apple e Intel) e Linux no rascunho de release "Trama para computador main" (tag `app-dev-2`,
  já com o logo de Vice City),
  em GitHub → Releases. Publicar o rascunho é opcional (só deixa o link aberto para outras
  pessoas). Como gerar de novo: `docs/DEPLOY.md`, "App de computador".
- Supabase: projeto `trama` (`jebksiyftodpbvhndoqf`, sa-east-1, plano grátis). Migrations
  aplicadas, na ordem: `profiles`, `arquivos`, `projetos`, `drive`, `boas_vindas`,
  `agenda_aulas`, `ia`, `emails_estudos`, `selo_agenda`, `compartilhar` e `paginas` (as três
  últimas em 29 nov). Os arquivos em `supabase/migrations/` têm a versão aplicada no nome.
- **Sem Google** (decisão de 29 nov): nada de Google Drive nem de entrar com Google. O código do
  Drive (etapa 1.6) fica no repositório, desligado, e o cartão do Drive some do Início.
- **Teste de fumaça em produção (29 nov, 22:25 UTC)**, com uma conta temporária apagada em
  seguida (conta, projetos e links). Os 19 passos passaram:
  1. criar conta;
  2. Início sem o cartão do Drive;
  3. Templates → "Fluxo de vídeo";
  4. arrastar no vazio move o quadro;
  5. marcar o selo "Vídeo pronto" e ver "Salvo";
  6. puxar o canto da moldura aumenta o tamanho dela;
  7. Compartilhar: baixar PNG e PDF e criar o link;
  8. abrir o link sem login ("Só leitura") e desligar o link;
  9. Organizar com IA, sem chave salva, explica o que falta;
  10. Mapa mental: Tab e Enter crescem o mapa, e salva;
  11. Ctrl+. oculta a interface e Esc traz de volta;
  12. no celular (iPhone 13), o "+" cria a ideia com um toque;
  13. Buscar (Ctrl+K);
  14. Roteiro, com o Modo foco;
  15. Página do projeto: duas tarefas, marcar na bolinha, publicar uma atualização e, depois
      de recarregar, tudo continua lá;
  16. **conector MCP de ponta a ponta**: um cliente se registra, a pessoa permite na tela de
      consentimento (com a senha), o cliente troca o código pela chave e usa `ler_pagina`,
      `adicionar_tarefas`, `marcar_tarefa` e `registrar_atualizacao`. A página mostra a tarefa
      nova, "2 de 3 feitas" e a atualização em tópicos com o nome do cliente;
  17. Estudos (caderno novo);
  18. Agenda com "Fluxo criado", "Vídeo pronto", "Roteiro criado", "Página criada" e "Caderno
      criado";
  19. Configurações, com a IA ligada no servidor (os provedores aparecem).

  A única resposta de erro da API foi o 409 de `/ai/tidy`, esperado (a conta temporária não tem
  chave de IA). Cada mudança da página levou de 0,7 a 1,2 s. Capturas em
  `docs/andamento/capturas/producao-*.png`; o roteiro do teste está em
  `docs/processo/teste-de-fumaca-producao.cjs`.

  As rodadas anteriores desse teste acharam três problemas na página, já corrigidos e no ar:
  - marcar uma tarefa recém-criada dava 409, porque a tela e a API davam ids diferentes à tarefa
    (#82, #83);
  - a anotação da IA feita enquanto uma mudança da pessoa ia para a API demorava 10 s para
    aparecer (#83);
  - recarregar ou fechar a aba com mudança na fila perdia a mudança. Agora o topo mostra
    "Salvando…" e o navegador pergunta antes (#84).

  Também saiu daí o texto da tela de consentimento, que agora cita as páginas (#85, #86).

## Etapas

O painel ao vivo era um Artifact da conta anterior; a cópia dos dados está em
`docs/andamento/painel.json` (até 28 nov).

| Etapa   | O que entra                                                                         | Estado                                                                |
| ------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 0.1–0.6 | Fundação: monorepo, tokens, Supabase, e-mails, login, deploy                        | Feito                                                                 |
| 1.1–1.5 | Quadro, blocos, imagem/vídeo/link/etapas, setas e atalhos, salvamento com histórico | Feito; quadro livre, molduras que crescem, mapa mental (#57, #63–#65) |
| 1.6     | Google Drive e e-mails da API (#19, #23, #30)                                       | Drive desligado (sem Google); os e-mails ligam com o pedido ao Codex  |
| 1.7     | Modo aula (#22, #27)                                                                | Feito                                                                 |
| 1.8     | Modelos de início e tela Início (#20, #21)                                          | Feito; 8 modelos com os mapas (#62), Templates e Buscar (#52)         |
| 1.9     | Playwright e teste de 500 blocos no CI (#24)                                        | Feito                                                                 |
| 2.1–2.2 | Roteiro/caderno/eventos no core, tabelas e Agenda (#25, #28, #31)                   | Feito; selo "Vídeo pronto" grava na Agenda (#50, #51)                 |
| 2.3     | Roteiros com Tiptap (#37, #42)                                                      | Feito; título longo quebra a linha (#51)                              |
| 2.4     | Estudos (#36, #40)                                                                  | Feito                                                                 |
| 2.5     | Configurações (#26, #29)                                                            | Feito; o modelo de e-mail de troca vai no pedido ao Codex             |
| 2.6     | Resumo semanal e lembrete de revisão (#43)                                          | Feito; liga com o pedido ao Codex                                     |
| 3.1     | IA: Claude, Gemini, ChatGPT, chaves cifradas, Configurações → IA (#32, #34)         | Feito; liga com a `TOKEN_ENCRYPTION_KEY` (pedido ao Codex)            |
| 3.2     | Voz local com Whisper (#33)                                                         | Feito                                                                 |
| 3.3     | Falar e organizar com a IA, layout automático, Inserir no quadro (#39, #44)         | Feito; Organizar com IA também arruma um quadro pronto (#55, #56)     |
| 3.4     | Conector MCP (#41, #45, #49)                                                        | Worker no ar; o login liga com a `MCP_ENCRYPTION_KEY` (Codex)         |
| 4.1     | Exportar PNG e PDF, link só para leitura (#53, #54)                                 | Feito                                                                 |
| 4.2     | Domínio, SPF e DKIM, Supabase Pro                                                   | Fica para quando o projeto crescer (é pago)                           |
| 4.3     | App de computador com Tauri (#58)                                                   | Feito; instaladores no rascunho de release                            |
| Pedido  | Página do projeto: o que falta, bolinha, atualizações, conector e voz (#71–#76)     | Feito e testado em produção com o conector (correções #82–#86)        |
| Pedido  | Visual do Notion: fonte, barra, Início, Configurações, Templates (#77–#81)          | Feito (29 nov)                                                        |

## O que entrou em 29 nov

- **Selo na Agenda (#50, #51):** marcar "Vídeo pronto" num cartão grava o evento "Selo marcado"
  (gatilho no banco, migration `selo_agenda`). O roteiro ganhou título que quebra a linha, e o
  quadro ganhou os botões de falar e de Organizar com IA.
- **Buscar e Templates (#52):** Ctrl+K busca fluxos, roteiros e cadernos; a página Templates
  (`/modelos`) cria um projeto a partir de cada modelo.
- **Etapa 4.1 (#53, #54):** Compartilhar no quadro baixa PNG e PDF (o PDF é escrito à mão, sem
  biblioteca) e cria um link só para leitura (`/s/<token>`), que abre sem login e pode ser
  desligado. A migration `compartilhar` criou `project_shares` e as funções `shared_flow` e
  `is_shared_image`, as duas chamáveis sem login de propósito (o Security Advisor aponta, e está
  em `docs/DECISIONS.md`).
- **Organizar com IA no quadro (#55, #56):** a IA agrupa os blocos em molduras e sugere até três
  próximos passos; o Trama arruma na grade, mostra a prévia e só troca o quadro ao aplicar.
- **Quadro livre e logo novo (#57):** arrastar no vazio move o quadro (mouse, dedo e caneta),
  Shift + arrastar seleciona; o logo é o T no estilo de capa de jogo (painel com sombra
  deslocada), também no favicon e nos e-mails.
- **Etapa 4.3 (#58):** app de computador com Tauri 2 (`apps/desktop`), com workflow próprio.
- **IA desligada avisa antes (#59, #60):** `GET /ai/settings` diz se a IA está ligada no
  servidor; sem a chave de cifra, Configurações → IA mostra um aviso no lugar do campo da chave e
  Falar e organizar mostra "IA desligada".
- **Mapa mental e mapa visual (#62):** dois modelos novos, soltos no quadro (sem moldura), logo
  depois do "Fluxo em branco"; o Início mostra os 8 modelos em 4 colunas.
- **Moldura que cresce (#63):** os cantos mudam o tamanho de molduras e blocos; arrastar um bloco
  para fora da moldura solta ele, e soltar em cima de uma moldura põe o bloco nela.
- **Mapa mental no quadro (#64):** com um bloco selecionado, Tab cria uma ideia ligada e Enter,
  uma ideia ao lado; os três "+" em volta do bloco fazem o mesmo no celular, e a câmera segue a
  ideia nova.
- **Ocultar interface e modo foco (#65):** Ctrl+. (ou o botão do olho) deixa só o quadro, para
  gravar uma aula; no roteiro, o "Modo foco" deixa só o título e o texto.
- **Logo de Vice City (#66):** o painel do logo ganhou o degradê rosa, roxo e azul (o único
  degradê do Trama), também no favicon, nos e-mails e nos ícones do app de computador.
- **Celular (#67):** sem o minimapa em tela estreita (tomava metade da largura).
- **Revisão do Codex (#68, "Aprovar"):** as três sugestões entraram em #69 e #70 (o nome do
  aplicativo na tela de consentimento vem do servidor; o e-mail de boas-vindas recusado pelo
  remetente de teste não trava mais).
- **Página do projeto (#71–#76)**, a função principal do pedido de 29 nov
  (`docs/superpowers/specs/2026-11-29-pagina-e-visual-design.md`):
  - novo tipo de projeto `page` (core em #71, banco em #72 com a migration `paginas`, API em
    #73): ícone, "sobre", tarefas e atualizações; cada mudança é uma operação pequena
    (`POST /projects/:id/page`), salva com nova tentativa quando duas chegam juntas;
  - conector MCP (#74) com cinco ferramentas novas: `criar_pagina`, `ler_pagina`,
    `adicionar_tarefas`, `marcar_tarefa` e `registrar_atualizacao`. A IA escreve com o nome
    dela ("Claude Code", "ChatGPT");
  - "Organizar em tópicos" (#75): a fala vira `## tópicos` e `- itens`, em ordem, do jeito que
    uma IA entende;
  - a tela (#76): a bolinha de marcar como a dos Lembretes do iPhone, "Feitas" recolhidas, a
    caixa de escrever com o microfone (transcreve no navegador) e a linha do tempo. Sem chat de
    IA dentro do Trama. A tela busca o que a IA anotou a cada 10 s e ao voltar para a aba.
- **Visual do Notion (#77–#81):** fonte do sistema (Segoe UI no Windows, SF no Mac); barra
  lateral com ícones, menu da conta e as seções Páginas, Fluxos e Roteiros com "+"; Início com a
  saudação no centro, "Visitados recentemente" em cartões e a lista com selos de status;
  Configurações com o menu à esquerda; Templates em galeria (e a "Página de projeto" não aparece
  mais como "Fluxo"); no roteiro, o título de cena vazio voltou para a linha do tempo, como na
  tela 3. Capturas em `docs/andamento/capturas/visual-*.png`.
- **Correções do teste em produção (#82–#86):** ids escolhidos pelo site nas tarefas e
  atualizações novas (marcar logo depois de criar funciona, e reenviar não duplica), a busca do
  que a IA anotou depois que a fila de mudanças esvazia, "Salvando…" com aviso antes de fechar a
  aba, e a tela de consentimento citando as páginas. O teste de fumaça agora cobre a página e o
  conector MCP de ponta a ponta.

## Pendências da pessoa dona do projeto (via Codex)

O pedido anterior (Resend, Supabase e os segredos dos Workers) foi feito pelo Codex. Conferido em
produção em 29 nov: a IA está ligada no servidor, e o login do conector MCP funciona. O pedido novo,
pronto para colar, está em `docs/processo/pedido-codex.md`:

1. ligar o Claude Code do computador da pessoa ao Trama e testar a função principal com uma IA
   de verdade (criar página, anotar, marcar, ler de volta);
2. opcional: publicar o rascunho de release do app de computador;
3. a revisão do #69 ao #87.

A etapa 4.2 (domínio, SPF e DKIM, Supabase Pro) é paga e fica para quando o projeto crescer.

Conectores do Claude nesta conta: o do Supabase enxerga o projeto `trama` (o Claude Code aplica
migrations, roda SQL e lê o Security Advisor). O da Cloudflare ("Cloudflare Developer Platform")
está na conta dos Workers do Trama: cria KV, D1 e R2 e lista Workers, mas não grava segredos nem
variáveis de Worker. Segredos novos continuam indo por pedido ao Codex.

## Pontos para a revisão do Codex e melhorias anotadas

- A troca de senha confere a senha atual só no navegador (`secure_password_change` está desligado
  no Supabase, como na etapa 0.3).
- O Security Advisor aponta funções `security definer`, todas intencionais e documentadas em
  `docs/DECISIONS.md`:
  - chamáveis por quem tem login: `claim_drive_notice`, `claim_welcome_email`,
    `release_welcome_email`;
  - chamáveis sem login, pelo link só para leitura: `shared_flow`, `is_shared_image`.
- Voz: WebGPU de verdade não foi testado (só WASM); a escolha do modelo padrão (base ou small)
  com voz humana fica com a pessoa dona do projeto.
- Falar e organizar: a prévia do fluxo é o layout de verdade em miniatura, e o texto dos blocos
  fica pequeno demais para ler num resultado grande.
- O remetente de teste do Resend (`onboarding@resend.dev`) só entrega no e-mail da própria conta:
  para outras pessoas receberem, é preciso domínio próprio (etapa 4.2, paga).
- App de computador sem assinatura (paga): o Windows e o macOS avisam na primeira vez
  (`docs/DEPLOY.md`).
- E-mail de boas-vindas com endereço de teste (`fumaca-<n>@example.com`): em duas de quatro
  rodadas do teste de fumaça, o `POST /account/welcome` respondeu 502, ou seja, o Resend recusou o
  envio com um erro diferente da recusa do remetente de teste (essa já é tratada e não vira erro).
  O site tenta de novo na próxima carga. A causa não foi confirmada daqui (os logs do Worker não
  estão ao alcance desta sessão).
- O teste de fumaça deixa no KV do conector o registro do cliente "Teste de fumaca" (sem dado
  pessoal: só o nome e o endereço de retorno local). A permissão dada a ele expira em 30 dias
  sem uso, e a conta temporária é apagada no fim.
- Página do projeto: a tela busca o que a IA anotou a cada 10 s, com a aba à vista, e ao voltar
  para a aba. Não há aviso instantâneo (seria um canal em tempo real, como o Realtime do Supabase).

## Próximos passos, em ordem

1. Revisão do Codex das entregas de 29 nov à noite (#69 a #87), no GitHub (veja `AGENTS.md`,
   "Branches, commits e PRs"). Pontos para olhar: a Página do projeto com uma IA de verdade
   conectada (Claude Code ou o app do Claude), e o visual novo no Windows (a fonte do sistema).
2. Quando o projeto crescer: etapa 4.2 (domínio, SPF e DKIM, Supabase Pro), por decisão da pessoa
   dona do projeto.

## Como continuar (processo que vinha funcionando)

- **pnpm 12 de verdade** (`npm install -g pnpm@12`); a troca automática a partir do pnpm 10 deixa
  um binário quebrado. O container da nuvem vem com essa troca: instale antes do primeiro
  `pnpm check`, ou o Turborepo falha com "Exec format error".
- **PRs empilhados:** mudança no core num PR só dela, a tela no seguinte (base = branch do core).
  Merge em ordem, com commit de merge, quando o CI estiver verde; o seguinte passa a apontar para
  a `main`.
- **Conflitos repetidos:** `git config rerere.enabled true` guarda cada resolução e a reaplica
  quando o mesmo conflito volta (por exemplo, ao refazer o merge da `main` numa branch).
- **Postgres local para testar migrations:** um Postgres 16 com a imitação mínima do Supabase em
  `docs/processo/supabase-local-shim.sql` (papéis `anon`/`authenticated`/`service_role`,
  `auth.users`, `auth.uid()` e o `storage`). Criar um banco base, aplicar o shim e as migrations
  em ordem, e rodar os testes de `supabase/tests/` (cada um termina em `rollback`).
- **Migration em produção:** só com a aprovação da pessoa dona (o `apply_migration` do conector
  do Supabase pede). Depois, renomear o arquivo para a versão aplicada.
- **Conflitos em `docs/DECISIONS.md`:** `python3 docs/processo/resolver-decisions.py docs/DECISIONS.md`
  mantém as duas partes (primeiro a da `main`).
- **Teste em produção:** `NODE_USE_ENV_PROXY=1 node docs/processo/teste-de-fumaca-producao.cjs
<pasta> <e-mail>` com um e-mail `fumaca-<n>@example.com` (o teste também conecta um cliente MCP
  de mentira, pelo login de verdade, e anota na página); depois, apagar a conta pelo SQL do conector do Supabase
  (`delete from auth.users where email = '<o e-mail>'`, que leva os projetos e os links junto).
- **Rede lenta nos testes:** a API falsa do e2e tem `api.delay` e a dos testes de unidade tem
  `holdPage()` (segura a operação inteira ou só a resposta). Os dois problemas da página achados
  em 29 nov só apareciam com a rede de verdade.
- **Nunca:** segredo no repositório ou no chat, plano pago, merge com CI vermelho, dado de teste
  deixado em produção.
