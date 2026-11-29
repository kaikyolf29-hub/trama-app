-- Selo marcado na Agenda (29 nov 2026, docs/DECISIONS.md): marcar o selo de um cartão ("Vídeo
-- pronto") grava um evento automático `badge`, como o plano pede para o bloco "Status".

alter table public.events drop constraint events_type_check;
alter table public.events add constraint events_type_check
  check (type in ('created', 'edited', 'completed', 'badge', 'studied', 'reviewed', 'note'));

/*
 * Compara os cartões do fluxo antes e depois de salvar: cada selo que passou a "marcado" vira um
 * evento, com o texto do selo no título e o cartão e o fluxo no detalhe. A hora é a do
 * salvamento (o salvamento automático grava 2 s depois de marcar), não a que vem no conteúdo.
 * No máximo 20 por salvamento, para colar um quadro inteiro não encher a Agenda.
 */
create function private.log_badges_marked()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  with old_done as (
    select o.value ->> 'id' as id
    from jsonb_array_elements(coalesce(old.content -> 'blocks', '[]'::jsonb)) o
    where o.value ->> 'type' = 'card'
      and (o.value #>> '{status,done}') = 'true'
  )
  insert into public.events (owner_id, type, occurred_at, project_id, project_kind, title, detail, source)
  select
    new.owner_id,
    'badge',
    now(),
    new.id,
    new.kind,
    left(btrim(b.value #>> '{status,label}'), 200),
    left(
      case
        when btrim(coalesce(b.value ->> 'title', '')) <> ''
          then btrim(b.value ->> 'title') || ' · ' || new.title
        else new.title
      end,
      500
    ),
    'auto'
  from jsonb_array_elements(coalesce(new.content -> 'blocks', '[]'::jsonb)) b
  where b.value ->> 'type' = 'card'
    and (b.value #>> '{status,done}') = 'true'
    and btrim(coalesce(b.value #>> '{status,label}', '')) <> ''
    and coalesce(b.value ->> 'id', '') not in (select id from old_done where id is not null)
  limit 20;
  return new;
end;
$$;

create trigger projects_log_badges
  after update of content on public.projects
  for each row
  when (new.kind = 'flow' and new.content is distinct from old.content)
  execute function private.log_badges_marked();
