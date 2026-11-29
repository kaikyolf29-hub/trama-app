-- Página de projeto (tipo `page`, etapa 1 do pedido "Notion"): o que falta e as atualizações, que a
-- pessoa e uma IA conectada pelo MCP vão anotando. O conteúdo é validado pela API com
-- `pageContentSchema` (`packages/core/src/page.ts`); aqui só o tipo novo passa a valer, nos projetos
-- e nos eventos da Agenda ("Página criada"). Desenho: docs/superpowers/specs/2026-11-29-pagina-e-visual-design.md.

alter table public.projects drop constraint projects_kind_check;
alter table public.projects
  add constraint projects_kind_check check (kind in ('flow', 'script', 'notebook', 'page'));

alter table public.events drop constraint events_project_kind_check;
alter table public.events
  add constraint events_project_kind_check
  check (project_kind in ('flow', 'script', 'notebook', 'page'));
