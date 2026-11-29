# Andamento do Trama

Atualizado em **28 nov 2026** pela sessão do Claude Code na conta nova. A passagem de bastão
anterior (12h UTC) deixou nove PRs abertos em quatro pilhas; esta sessão revisou, juntou e fez o
merge de todos (detalhes em "O que entrou nesta sessão"). Este arquivo diz o que está no ar, o que
falta e como continuar. O resto está nos lugares de sempre: `AGENTS.md` (regras), `docs/PLAN.md`
(plano), `docs/DECISIONS.md` (decisões), `docs/DEPLOY.md` (deploy).

## O que está no ar

- Site: https://trama.trama-kaiky.workers.dev · API: https://trama-api.trama-kaiky.workers.dev
  (preview de cada PR em `https://pr-<N>-trama.trama-kaiky.workers.dev`).
- Supabase: projeto `trama` (`jebksiyftodpbvhndoqf`, sa-east-1, plano grátis). Migrations
  aplicadas, na ordem: `profiles`, `arquivos`, `projetos`, `drive`, `boas_vindas`,
  `agenda_aulas`, `ia` — os arquivos em `supabase/migrations/` têm a versão aplicada no nome.
  **Falta aplicar** `20261128065500_emails_estudos.sql` (etapa 2.6): o conector do Supabase desta
  conta não enxerga o projeto, então vai pelo Codex (Parte B de `docs/processo/pedido-codex.md`).
- **Teste de fumaça em produção (28 nov, 11:32 UTC)**, com uma conta temporária apagada em
  seguida: criar conta, Início, criar fluxo e ver "Salvo", Agenda com o evento "Fluxo criado",
  Configurações e a tela Falar e organizar — tudo passou, sem erro no console nem resposta de erro
  da API. Capturas em `docs/andamento/capturas/`. O roteiro do teste está em
  `docs/processo/teste-de-fumaca-producao.cjs`.

## Etapas (cópia do painel de acompanhamento)

O painel ao vivo era um Artifact da conta anterior (https://claude.ai/artifact/LtCYaYKwWA17XHxH2svGFK);
em outra conta ele não abre. A cópia completa dos dados (etapas, painel e registro com 41 entradas)
está em `docs/andamento/painel.json`.

| Etapa   | O que entra                                                                         | Estado                                                                                  |
| ------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| 0.1–0.6 | Fundação: monorepo, tokens, Supabase, e-mails, login, deploy                        | Feito                                                                                   |
| 1.1–1.5 | Quadro, blocos, imagem/vídeo/link/etapas, setas e atalhos, salvamento com histórico | Feito                                                                                   |
| 1.6     | Google Drive e e-mails da API (#19, #23, #30)                                       | Feito no código; liga quando o Codex fizer a Parte A de `docs/processo/pedido-codex.md` |
| 1.7     | Modo aula (#22, #27)                                                                | Feito                                                                                   |
| 1.8     | Modelos de início e tela Início (#20, #21)                                          | Feito                                                                                   |
| 1.9     | Playwright e teste de 500 blocos no CI (#24)                                        | Feito                                                                                   |
| 2.1–2.2 | Roteiro/caderno/eventos no core, tabelas e Agenda (#25, #28, #31)                   | Feito                                                                                   |
| 2.3     | Roteiros com Tiptap (#37, #42)                                                      | Feito                                                                                   |
| 2.4     | Estudos (#36, #40)                                                                  | Feito                                                                                   |
| 2.5     | Configurações (#26, #29)                                                            | Feito; falta o modelo de e-mail de troca no Supabase (pedido ao Codex)                  |
| 2.6     | Resumo semanal e lembrete de revisão (#43)                                          | Feito no código; liga com a migration e a Parte B do pedido ao Codex                    |
| 3.1     | IA: Claude, Gemini, ChatGPT, chaves cifradas, Configurações → IA (#32, #34)         | Feito; liga com a `TOKEN_ENCRYPTION_KEY` no Worker                                      |
| 3.2     | Voz local com Whisper (#33)                                                         | Feito                                                                                   |
| 3.3     | Falar e organizar com a IA, layout automático, Inserir no quadro (#39, #44)         | Feito                                                                                   |
| 3.4     | Conector MCP (#41, #45)                                                             | Feito no código; o deploy do Worker espera o KV e o segredo (Parte B)                   |
| 4.1     | Exportar PNG e PDF, link só para leitura                                            | A fazer                                                                                 |
| 4.2     | Domínio, SPF e DKIM, Supabase Pro                                                   | Fica para quando o projeto crescer (é pago)                                             |
| 4.3     | App de computador com Tauri                                                         | A fazer                                                                                 |

## O que entrou nesta sessão

Os nove PRs das quatro pilhas entraram em ordem, com commit de merge: #37 → #42 (Roteiros),
#36 → #40 → #43 (Estudos e e-mails), #39 → #44 (Falar e organizar), #41 → #45 (conector MCP).
Cada um recebeu a `main` anterior, passou em `pnpm check` e `pnpm e2e` (85 testes no fim) e teve
o CI verde. O que a junção mudou além de resolver conflitos (tudo em `docs/DECISIONS.md`):

- **Um contrato só para criar projetos:** `createProjectRequestSchema` (só fluxo),
  `createScriptProjectRequestSchema`, `createNotebookProjectRequestSchema` e a união
  `createAnyProjectRequestSchema` (os três tipos; o `POST /projects` cria caderno para o MCP, e o
  site continua criando caderno pelo `POST /notebooks`). O #39 e o #41 tinham refeito o mesmo
  contrato com outros nomes.
- **"Criar roteiro"** (Falar e organizar) abre o roteiro novo no editor, e a lista do Início tem
  link para roteiros; um caderno aberto em `/p/<id>` vai para `/estudos/<id>`.
- **Descadastro dos e-mails:** abrir o link só pergunta; o botão (ou o "um clique" do programa de
  e-mail, por `POST`) desliga. Os verificadores de link abriam o `GET` e desligavam sozinhos.
- `organizedToFlow` (MCP) ignora o formato roteiro, que não vira quadro.
- A imitação do Supabase para o Postgres local (`docs/processo/supabase-local-shim.sql`) ganhou
  o papel `service_role` e `auth.users.email_confirmed_at`; a migration do #43 e os sete testes de
  `supabase/tests/` passam nela.

Telas conferidas no navegador contra `docs/telas/` (3, 5, 6, Início, Configurações → Conectores e
a tela de consentimento `/conectar`), com a API simulada dos testes de ponta a ponta.

## Pendências da pessoa dona do projeto (via Codex)

Tudo em `docs/processo/pedido-codex.md`, pronto para mandar ao Codex:

- **Parte A (já):** projeto no Google Cloud (Drive API, Picker API, cliente OAuth, chave de API),
  API key do Resend, segredos do Worker `trama-api` (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
  `TOKEN_ENCRYPTION_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`), variáveis do GitHub
  (`VITE_GOOGLE_CLIENT_ID`, `VITE_GOOGLE_API_KEY`) e o modelo de troca de e-mail no Supabase.
- **Parte B (os merges já aconteceram, pode fazer):** aplicar a migration
  `20261128065500_emails_estudos.sql`, `SUPABASE_SECRET_KEY` e `API_URL` (e-mails de Estudos);
  namespace KV, `MCP_KV_NAMESPACE_ID` e `MCP_ENCRYPTION_KEY` (conector MCP).
- **Na conta nova do Claude:** o conector do Supabase não enxerga o projeto `trama`. Se a pessoa
  dona conectar o Supabase (claude.ai → Configurações → Conectores) com a conta dona do projeto, o
  Claude Code volta a aplicar migrations e ler o Security Advisor sozinho.

Sem a Parte A, o Drive, os e-mails da API e a IA ficam desligados em produção (o resto funciona).

## Pontos para a revisão do Codex e melhorias anotadas

- A seção IA de Configurações mostra o campo da chave mesmo sem a `TOKEN_ENCRYPTION_KEY` no
  Worker; salvar dá erro em vez de avisar antes ("a IA ainda não está ligada neste ambiente").
- A troca de senha confere a senha atual só no navegador (`secure_password_change` está desligado
  no Supabase, como na etapa 0.3).
- O Security Advisor aponta três funções `security definer` chamáveis por quem tem login
  (`claim_drive_notice`, `claim_welcome_email`, `release_welcome_email`): são intencionais, mexem
  só na linha da própria pessoa e têm limite (`docs/DECISIONS.md`, etapa 1.6).
- O selo "Vídeo pronto" ainda não gera evento na Agenda (só o status do projeto "concluído").
- Voz: WebGPU de verdade não foi testado (só WASM); a escolha do modelo padrão (base ou small)
  com voz humana fica com a pessoa dona do projeto.
- Roteiro: título longo é cortado no fim da linha em vez de quebrar (tela 3, campo de título).
- Falar e organizar: a prévia do fluxo é o layout de verdade em miniatura, e o texto dos blocos
  fica pequeno demais para ler num resultado grande.
- O site é construído com `VITE_MCP_URL` mesmo antes de o Worker `trama-mcp` existir; até a
  Parte B, Configurações → Conectores mostra erro de conexão.
- O remetente de teste do Resend (`onboarding@resend.dev`) só entrega no e-mail da própria conta:
  para outras pessoas receberem, é preciso domínio próprio (etapa 4.2, paga).

## Próximos passos, em ordem

1. Codex: Partes A e B de `docs/processo/pedido-codex.md` (a migration dos e-mails primeiro).
2. Etapa 4.1 (exportar PNG/PDF e link só para leitura) e 4.3 (Tauri).
3. Repetir o teste de fumaça em produção e pedir a revisão final do Codex (veja `AGENTS.md`).

## Como continuar (processo que vinha funcionando)

- **Quem faz o quê:** o Claude Code coordena; o trabalho grande vai para agentes (Sonnet, esforço
  médio ou alto) em worktrees isolados, em pacotes grandes, com o roteiro de
  `docs/processo/roteiro-dos-agentes.md`. O coordenador revisa cada PR (contrato, migrations,
  segurança), resolve conflitos, confere no navegador e faz o merge. O limite de 5 horas do
  Sonnet acaba em cerca de uma hora com 3 ou 4 agentes; depois de voltar, os agentes retomam de
  onde pararam.
- **pnpm 12 de verdade** (`npm install -g pnpm@12`); a troca automática a partir do pnpm 10 deixa
  um binário quebrado. O container da nuvem vem com essa troca: instale antes do primeiro
  `pnpm check`, ou o Turborepo falha com "Exec format error".
- **Conflitos repetidos:** `git config rerere.enabled true` guarda cada resolução e a reaplica
  quando o mesmo conflito volta (por exemplo, ao refazer o merge da `main` numa branch).
- **Postgres local para testar migrations:** um Postgres 16 com a imitação mínima do Supabase em
  `docs/processo/supabase-local-shim.sql` (papéis `anon`/`authenticated`, `auth.users`,
  `auth.uid()` e o `storage`). Criar um banco base, aplicar o shim e as migrations em ordem, e
  rodar os testes de `supabase/tests/` (cada um termina em `rollback`).
- **Migration em produção:** só com a aprovação da pessoa dona (o `apply_migration` do conector
  do Supabase pede). Depois, renomear o arquivo para a versão aplicada.
- **Conflitos em `docs/DECISIONS.md`:** `python3 docs/processo/resolver-decisions.py docs/DECISIONS.md`
  mantém as duas partes (primeiro a da `main`).
- **Nunca:** segredo no repositório ou no chat, plano pago, merge com CI vermelho, dado de teste
  deixado em produção.
