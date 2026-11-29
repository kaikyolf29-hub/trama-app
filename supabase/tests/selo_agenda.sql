-- Testa o evento de selo marcado (badge). Roda numa transação desfeita no fim. Sem erro = passou.
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111',
   'authenticated', 'authenticated', 'teste-a@trama.invalid', '{"name": "Ana"}', now(), now());

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);

do $$
declare
  p uuid := '33333333-3333-4333-8333-333333333333';
  card_off jsonb := '{"id": "c1", "type": "card", "title": "Thumbnail", "status": {"label": "Vídeo pronto", "done": false}}';
  card_on jsonb := '{"id": "c1", "type": "card", "title": "Thumbnail", "status": {"label": "Vídeo pronto", "done": true, "doneAt": "2026-11-29T10:00:00Z"}}';
  ev record;
begin
  insert into public.projects (id, kind, title, content)
  values (p, 'flow', 'Episódio 12', jsonb_build_object('schemaVersion', 1, 'blocks', jsonb_build_array(card_off)));

  -- Marcar o selo grava um evento, com o texto do selo e o cartão e o fluxo.
  perform public.save_project(p, jsonb_build_object('schemaVersion', 1, 'blocks', jsonb_build_array(card_on)), 1);
  select * into ev from public.events where type = 'badge';
  if not found or ev.title <> 'Vídeo pronto' or ev.detail <> 'Thumbnail · Episódio 12'
     or ev.source <> 'auto' or ev.project_id <> p or ev.project_kind <> 'flow' then
    raise exception 'marcar o selo deveria gravar o evento badge';
  end if;

  -- Salvar de novo com o selo ainda marcado: nada novo.
  perform public.save_project(p, jsonb_build_object('schemaVersion', 1, 'a', 1, 'blocks', jsonb_build_array(card_on)), 2);
  if (select count(*) from public.events where type = 'badge') <> 1 then
    raise exception 'selo que já estava marcado não grava de novo';
  end if;

  -- Desmarcar não grava; marcar de novo grava outro.
  perform public.save_project(p, jsonb_build_object('schemaVersion', 1, 'blocks', jsonb_build_array(card_off)), 3);
  perform public.save_project(p, jsonb_build_object('schemaVersion', 1, 'blocks', jsonb_build_array(card_on)), 4);
  if (select count(*) from public.events where type = 'badge') <> 2 then
    raise exception 'desmarcar e marcar de novo deveria gravar outro evento';
  end if;

  -- Cartão sem título: o detalhe é só o fluxo.
  perform public.save_project(p, jsonb_build_object('schemaVersion', 1, 'blocks', jsonb_build_array(
    card_on, '{"id": "c2", "type": "card", "title": "", "status": {"label": "Editado", "done": true, "doneAt": "2026-11-29T10:00:00Z"}}'::jsonb)), 5);
  if not exists (select 1 from public.events where type = 'badge' and title = 'Editado' and detail = 'Episódio 12') then
    raise exception 'cartão sem título deveria usar só o nome do fluxo no detalhe';
  end if;

  -- O evento automático não se forja pelo app.
  begin
    insert into public.events (type, title, source) values ('badge', 'Falso', 'auto');
    raise exception 'não deveria deixar gravar badge à mão';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
