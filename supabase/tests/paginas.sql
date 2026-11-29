-- Testa a página de projeto (tipo `page`). Roda numa transação desfeita no fim. Sem erro = passou.
begin;

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-4111-8111-111111111111',
   'authenticated', 'authenticated', 'teste-a@trama.invalid', '{"name": "Ana"}', now(), now()),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-4222-8222-222222222222',
   'authenticated', 'authenticated', 'teste-b@trama.invalid', '{"name": "Bia"}', now(), now());

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);

do $$
declare
  p uuid := '33333333-3333-4333-8333-333333333333';
  ev record;
begin
  -- A pessoa cria uma página: o projeto aceita o tipo novo e a Agenda registra "criada".
  insert into public.projects (id, kind, title, content)
  values (p, 'page', 'Jogo de plataforma', '{"schemaVersion": 1}'::jsonb);
  select * into ev from public.events where project_id = p and type = 'created';
  if not found or ev.project_kind <> 'page' then
    raise exception 'criar uma página deveria gravar o evento "criado" com o tipo page';
  end if;

  -- Gravar pela função de sempre (conferindo a revisão) também vale para páginas.
  perform public.save_project(p, '{"schemaVersion": 1, "about": "Um jogo"}'::jsonb, 1);
  if (select revision from public.projects where id = p) <> 2 then
    raise exception 'save_project deveria subir a revisão da página';
  end if;

  -- Tipo que não existe continua recusado.
  begin
    insert into public.projects (kind, title, content) values ('planilha', 'X', '{}'::jsonb);
    raise exception 'tipo desconhecido não deveria entrar';
  exception when check_violation then null;
  end;
end $$;

-- Outra pessoa não vê a página (a RLS de projetos vale para o tipo novo).
select set_config('request.jwt.claims',
  '{"sub": "22222222-2222-4222-8222-222222222222", "role": "authenticated"}', true);
do $$
begin
  if exists (select 1 from public.projects where id = '33333333-3333-4333-8333-333333333333') then
    raise exception 'a página de uma pessoa não pode aparecer para outra';
  end if;
end $$;

rollback;
