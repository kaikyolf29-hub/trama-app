# Pedido para o Codex (o que só a pessoa dona do projeto pode fazer)

Estado em 29 nov 2026. Um pedido só, pronto para colar no Codex. Sem Google: a pessoa dona do
projeto decidiu não usar nada do Google (nem Drive, nem entrar com Google), então não há passo
de Google Cloud. A migration dos e-mails já foi aplicada pelo Claude Code.

---

Codex, preciso que você ligue os e-mails, a IA e o conector MCP do Trama (repositório
`kaikyolf29-hub/trama-app`). Tudo em planos grátis. **Nenhum segredo vai para chat, issue, PR,
commit, arquivo ou log**: cada valor sai de um painel e vai direto para o campo do outro painel.
Se algum painel pedir pagamento, verificação ou algo que não está aqui, pare e me diga.

## As contas certas

- **Cloudflare:** a conta onde estão os Workers `trama` e `trama-api`, com o endereço
  `trama-kaiky.workers.dev` (em Workers e Pages, a lista mostra os dois). Não é a conta que só
  tem o Worker `mirante`.
- **Supabase:** a conta onde está o projeto `trama` (região São Paulo, `sa-east-1`, id
  `jebksiyftodpbvhndoqf`).
- **Resend:** a conta que já existe.
- **GitHub:** o repositório `kaikyolf29-hub/trama-app`.

## 1. Resend (resend.com)

Crie uma API key chamada `trama-api`, com permissão só de envio ("Sending access"). Guarde-a só
até o passo 3.

## 2. Supabase (projeto `trama`)

1. **Chave secreta:** Project Settings → API Keys → Secret keys. Copie a `sb_secret_...` (crie
   uma chamada `trama-api` se não houver) e guarde só até o passo 3.
2. **Modelos de e-mail do login:** Authentication → Emails → Templates.
   - **Change Email Address:** assunto `Confirme o novo e-mail do Trama`; no corpo, cole o
     conteúdo inteiro de `supabase/templates/email_change.html` do repositório.
   - **Reset Password:** confira se o assunto é `Crie uma senha nova no Trama` e o corpo é o de
     `supabase/templates/recovery.html`. Se não for, ponha esses dois.
3. Authentication → Sign In / Providers → Email: deixe **Secure email change** ligado.

## 3. Cloudflare, Worker `trama-api`

Workers e Pages → `trama-api` → Configurações → Variáveis e segredos. Antes de criar, veja o que
já existe: **se `TOKEN_ENCRYPTION_KEY` já estiver lá, não troque** (trocar apaga as chaves de IA
que as pessoas já guardaram).

Como **Segredo** (tipo Secret, não texto):

| Nome                   | Valor                                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `TOKEN_ENCRYPTION_KEY` | 32 bytes aleatórios em base64: gere com `openssl rand -base64 32` e cole direto no campo, sem mostrar nem salvar em lugar nenhum |
| `RESEND_API_KEY`       | a API key do passo 1                                                                                                             |
| `EMAIL_FROM`           | `Trama <onboarding@resend.dev>`                                                                                                  |
| `SUPABASE_SECRET_KEY`  | a chave secreta do passo 2.1                                                                                                     |

Como **Variável** (texto): `API_URL` = `https://trama-api.trama-kaiky.workers.dev`.

Com o remetente de teste do Resend (`onboarding@resend.dev`), os e-mails só chegam ao endereço da
própria conta do Resend. Isso muda quando houver domínio próprio (fica para quando o projeto
crescer).

## 4. Conector MCP

1. Cloudflare (mesma conta) → Storage e bancos de dados → KV: crie o namespace `trama-mcp-oauth`
   e copie o id (32 letras e números; não é segredo).
2. GitHub → repositório → Settings → Secrets and variables → Actions → aba **Variables**: crie
   `MCP_KV_NAMESPACE_ID` com esse id.
3. GitHub → Actions → "Deploy": rode de novo a última execução da `main` e confirme que o passo
   "Publicar o conector MCP (produção)" rodou (e não foi pulado) e que tudo ficou verde.
4. Cloudflare → Workers e Pages → apareceu o Worker `trama-mcp`. Nele, crie o segredo
   `MCP_ENCRYPTION_KEY` (gere com `openssl rand -base64 32` e cole direto no campo, sem mostrar
   nem salvar). É diferente da `TOKEN_ENCRYPTION_KEY`.
5. Abra https://trama-mcp.trama-kaiky.workers.dev/health: tem de responder `{"ok":true,...}`.

## 5. Conferir

1. Abra https://trama.trama-kaiky.workers.dev, entre na conta e vá em Configurações → IA. Cole
   `teste` como chave do Claude e salve: a resposta tem de ser "Claude recusou a chave..." (a IA
   está ligada e conferiu a chave com o provedor), e não "A IA ainda não está ligada neste
   ambiente".
2. Configurações → Conectores: tem de mostrar o endereço do conector, sem erro.

Responda com: o que foi criado (só os nomes, nunca os valores), o resultado do deploy, a resposta
do `/health` e qualquer coisa que um painel pediu e você não conseguiu fazer.
