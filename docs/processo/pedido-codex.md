# Pedido para o Codex (o que só a pessoa dona do projeto pode fazer)

Estado em 29 nov 2026, à noite. O pedido anterior (Resend, Supabase, segredos dos Workers
`trama-api` e `trama-mcp`) já foi feito, e a revisão #68 aprovou. Conferido em produção: a IA está
ligada no servidor, e o login do conector MCP funciona (o teste de fumaça conectou um cliente MCP
e anotou numa página). Sem Google: nada de Drive nem de entrar com Google.

O que entrou depois disso, e precisa da revisão, vai do #69 ao #87:

- a **Página do projeto**: a IA conectada pelo MCP anota o que falta e as atualizações, e a
  pessoa marca na bolinha;
- o **visual do Notion** no app todo;
- as correções que o teste em produção achou.

---

Codex, preciso de três coisas no Trama (repositório `kaikyolf29-hub/trama-app`). **Nenhum segredo
vai para chat, issue, PR, commit, arquivo ou log.** Se algum painel pedir pagamento ou algo que não
está aqui, pare e me diga.

## 1. Ligar o Claude Code do meu computador ao Trama e testar a função principal

1. No terminal do meu computador, rode:
   `claude mcp add --transport http trama https://trama-mcp.trama-kaiky.workers.dev/mcp`
2. Abra o Claude Code numa pasta qualquer e peça: "Use o Trama: crie uma página chamada Teste do
   conector e anote três coisas que faltam e uma atualização do que foi feito hoje". Na primeira
   vez, o navegador abre a tela "Permitir que Claude Code use o seu Trama?". Entre com a minha
   conta, deixe "Escrita" ligado, confirme a senha e clique em Permitir.
3. Abra https://trama.trama-kaiky.workers.dev. A página "Teste do conector" tem de aparecer na
   barra lateral, em Páginas, com as três tarefas e a atualização assinada por "Claude Code".
   Marque uma tarefa na bolinha e veja "1 de 3 feitas".
4. Volte ao Claude Code e peça: "Leia a página Teste do conector no Trama e me diga o que falta".
   Ele tem de listar só as duas que faltam.
5. Se der, repita o passo 2 no app do Claude (claude.ai → Configurações → Conectores → adicionar
   conector com o mesmo endereço).
6. No fim, apague a página "Teste do conector" pelo Início (lista "Todos os projetos", lixeira da
   linha). A conexão pode ficar; para revogar: Configurações → Conectores.

## 2. Opcional: publicar o app de computador

GitHub → `kaikyolf29-hub/trama-app` → Releases → use o rascunho "Trama para computador main"
**mais recente** (o de tag `app-dev-` com o maior número: é o que tem o logo novo, rosa, roxo e
azul). Ele já tem os instaladores de Windows, macOS e Linux. Para o link abrir para outras
pessoas, edite esse rascunho, troque a tag para `app-v0.1.0` e publique (sem marcar "latest" se o
GitHub perguntar); apague os rascunhos mais antigos. Se eu só quiser instalar no meu computador,
baixe o instalador do meu sistema direto do rascunho e pule a publicação.

## 3. Revisão do #69 ao #87

Faça a revisão como manda o `AGENTS.md` ("Branches, commits e PRs", item 6). Suba o site no seu
ambiente na nuvem e teste os fluxos de `docs/ANDAMENTO.md` ("Teste de fumaça em produção"). Olhe
com atenção:

- a Página do projeto: a bolinha, "Feitas", a caixa de escrever com o microfone, "Organizar em
  tópicos" e a linha do tempo;
- o visual novo no Windows: a fonte do sistema, a barra lateral, o Início, as Configurações e os
  Templates.

Escreva o relatório como comentário numa issue nova chamada "Revisão do Codex: página e visual".
Termine com **Aprovar** ou **Pedir mudanças**, com cada ponto marcado como `[bloqueia]`,
`[sugestão]` ou `[nit]`.

Responda com: o que o Claude Code anotou na página (resumo), se a marcação na bolinha apareceu
para ele no passo 4, o link da revisão e qualquer coisa que você não conseguiu fazer.
