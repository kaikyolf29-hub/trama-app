# Página do projeto e visual Notion — desenho e plano

29 nov 2026. Pedido da pessoa dona do projeto, numa conversa com o Claude Code. Ela deixou as
escolhas técnicas com o Claude Code ("pode fazer do jeito que você quiser") e pediu para seguir
sem parar, em duas etapas.

## Por quê

- A referência é o **Notion**: a aparência (cores, fonte, espaçamento) e o jeito de organizar.
  O Trama já usa as cores do Notion escuro, mas ainda não tem o acabamento: "não ficou naquele
  visual premium".
- A função que mais importa: a pessoa trabalha com uma IA (o Claude Code fazendo um jogo, o app
  do Claude, o ChatGPT) e diz "conecta no Trama e vai colocando as atualizações e o que falta do
  projeto". A IA se liga pelo conector MCP e vai anotando. No Trama, a pessoa vê, marca as
  tarefas numa bolinha redonda (como nos Lembretes do iPhone) e escreve ou fala as dela.
- "Falar e organizar", para ela, é **organizar a fala**: falar solto, do jeito que vem, e o Trama
  devolver em tópicos, em ordem, com frases limpas (o jeito certo de passar para uma IA).

## Objetivos

1. Uma **página de projeto** como a do Notion: ícone, título, "sobre", **O que falta** (tarefas
   com a bolinha) e **Atualizações** (linha do tempo com quem escreveu e quando).
2. O conector MCP anota nela: criar a página, ler, adicionar tarefas, marcar e registrar uma
   atualização, com o nome da IA ("Claude Code") como autor.
3. Uma caixa de escrever na página, com microfone: transcreve no navegador e "Organizar em
   tópicos" arruma o texto com a IA da chave da pessoa.
4. O visual do app todo com o acabamento do Notion.

## Fora do escopo (por agora)

- Conversa com IA dentro do Trama (a pessoa não quer: a IA fica no app dela).
- Banco de dados estilo Notion (tabelas, quadros kanban), páginas dentro de páginas, comentários.
- Tempo real por WebSocket: a página aberta consulta a API a cada poucos segundos.

## O que não pode acontecer

- A IA e a pessoa mexendo ao mesmo tempo e uma apagar o que a outra fez.
- Emoji na interface (o ícone da página é um ícone desenhado, de uma lista fixa).
- Chave de IA fora do Worker da API.

## Caminhos considerados

- **A. Página do projeto estilo Notion (escolhido).** Um tipo novo de projeto (`page`), com
  tarefas e atualizações; o conector ganha ferramentas próprias. Maior, mas é o que foi pedido e
  já nasce com o visual novo.
- B. Painel de tarefas ao lado do quadro: menor, mas preso ao quadro e sem a cara de página.
- C. Só o quadro (a IA põe listas de etapas e notas): rápido, mas vira bagunça.

## Como (decisões do Claude Code)

- **Contrato** (`packages/core/src/page.ts`): `pageContentSchema` (`icon`, `about`, `tasks`,
  `updates`) e `pageOperationSchema`, com seis operações pequenas: `add_tasks`, `set_task`,
  `remove_task`, `add_update`, `remove_update` e `set_details`. `applyPageOperation` aplica uma
  operação sem mexer na entrada. Tarefa com o mesmo texto de uma que falta não entra de novo
  (a IA pode mandar a lista toda outra vez). Limites: 500 tarefas (saem primeiro as feitas mais
  antigas) e 1.000 atualizações (saem as mais antigas).
- **Banco:** o `kind` dos projetos e dos eventos da Agenda aceita `page` (migration nova).
- **API:** `POST /projects/:id/page` recebe uma operação, aplica na revisão mais nova (tenta de
  novo se outra gravação chegou antes) e devolve a página. Título continua no `PATCH`.
- **Conector:** `criar_pagina`, `ler_pagina`, `adicionar_tarefas`, `marcar_tarefa` (pelo id ou
  pelo texto) e `registrar_atualizacao`. O autor é o nome do cliente MCP.
- **IA:** formato novo "Em tópicos" no organizar (tópicos com itens, na ordem da fala), também
  na tela Falar e organizar.
- **Tela** (`/p/<id>`): coluna central de ~720 px, como no Notion. A bolinha de 22 px marca com
  uma animação curta, risca a tarefa e manda para "Feitas". A página consulta a API a cada
  10 s com a aba à vista e quando volta ao foco. Na barra lateral, a seção "Páginas"; no
  Início, o modelo "Página de projeto".

## Plano

### Etapa 1 — Página do projeto

1. Core: tipo `page`, contrato da página, entradas e saídas das ferramentas, "Página criada" na
   Agenda.
2. Banco: migration que aceita `page` (aprovação da pessoa dona no `apply_migration`).
3. API: `POST /projects/:id/page` e criação de página; testes de concorrência.
4. Conector: as cinco ferramentas (nomes na lista do core junto com a implementação).
5. IA: formato "Em tópicos" (core + prompt + rota).
6. Site: tela da página (estilo Notion), bolinha, atualizações, microfone e "Organizar em
   tópicos", consulta periódica; seção "Páginas" e modelo no Início; testes de ponta a ponta.
7. Teste em produção (com o Claude Code de verdade, se der) e `docs/ANDAMENTO.md`.

### Etapa 2 — Visual Notion no app todo

1. Fundamentos: fonte do sistema como o Notion, escala de texto, espaçamentos, ícones na barra
   lateral, estados de passar o mouse, de vazio e de carregando.
2. Barra lateral como a do Notion (espaço da pessoa, busca, Início, seções com ícones, "+" e
   "…" ao passar o mouse).
3. Início (saudação, "Visitados recentemente" em cartões, modelos), Configurações (menu à
   esquerda, como no Notion), Agenda e Estudos.
4. Barras do quadro e do roteiro.
5. Capturas antes e depois de cada tela, revisão com a pessoa dona.
