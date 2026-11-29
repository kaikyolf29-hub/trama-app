-- Testa o link só para leitura (project_shares e shared_flow). Transação desfeita no fim.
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

create temporary table if not exists t (token text) on commit drop;
grant all on t to authenticated, anon;

do $$
declare
  tok text;
begin
  insert into public.projects (id, kind, title, content) values
    ('33333333-3333-4333-8333-333333333333', 'flow', 'Episódio 12',
     '{"schemaVersion": 1, "blocks": [{"id": "i1", "type": "image", "src": "11111111-1111-4111-8111-111111111111/thumb.png"}]}'),
    ('44444444-4444-4444-8444-444444444444', 'script', 'Roteiro', '{"scenes": []}');

  -- Ligar: o banco gera o token.
  insert into public.project_shares (project_id) values ('33333333-3333-4333-8333-333333333333')
  returning token into tok;
  if tok !~ '^[0-9a-f]{64}$' then raise exception 'token deveria ter 64 hexadecimais'; end if;
  insert into t values (tok);

  -- Só fluxo tem link.
  begin
    insert into public.project_shares (project_id) values ('44444444-4444-4444-8444-444444444444');
    raise exception 'roteiro não deveria ganhar link';
  exception when insufficient_privilege then null;
  end;

  -- Não dá para escolher o token.
  begin
    insert into public.project_shares (project_id, token)
    values ('33333333-3333-4333-8333-333333333333', repeat('a', 64));
    raise exception 'não deveria escolher o token';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Sem login: o link mostra o fluxo; token errado não mostra nada.
reset role;
set local role anon;
select set_config('request.jwt.claims', '', true);
do $$
declare
  r record;
begin
  select * into r from public.shared_flow((select token from t));
  if not found or r.title <> 'Episódio 12' or r.content ->> 'schemaVersion' <> '1' then
    raise exception 'o link deveria mostrar o fluxo sem login';
  end if;
  if exists (select 1 from public.shared_flow(repeat('0', 64))) then
    raise exception 'token errado não deveria mostrar nada';
  end if;
  if exists (select 1 from public.shared_flow('x')) then
    raise exception 'token fora do formato não deveria mostrar nada';
  end if;
  -- A imagem do fluxo compartilhado aparece; outra da mesma pasta, não.
  if not public.is_shared_image('11111111-1111-4111-8111-111111111111/thumb.png') then
    raise exception 'a imagem do fluxo compartilhado deveria aparecer pelo link';
  end if;
  if public.is_shared_image('11111111-1111-4111-8111-111111111111/outra.png') then
    raise exception 'imagem que não está no fluxo não deveria aparecer';
  end if;
  if public.is_shared_image('22222222-2222-4222-8222-222222222222/thumb.png') then
    raise exception 'imagem de outra pasta não deveria aparecer';
  end if;
  -- Sem login, a tabela não aparece.
  begin
    perform 1 from public.project_shares;
    raise exception 'anon não deveria ler os links';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Outra pessoa não vê nem apaga o link de Ana.
reset role;
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "22222222-2222-4222-8222-222222222222", "role": "authenticated"}', true);
do $$
begin
  if exists (select 1 from public.project_shares) then
    raise exception 'Bia não deveria ver o link de Ana';
  end if;
  delete from public.project_shares;
end $$;

-- Ana desliga: o link para de mostrar.
select set_config('request.jwt.claims',
  '{"sub": "11111111-1111-4111-8111-111111111111", "role": "authenticated"}', true);
do $$
begin
  if (select count(*) from public.project_shares) <> 1 then
    raise exception 'Bia não deveria ter apagado o link de Ana';
  end if;
  delete from public.project_shares where project_id = '33333333-3333-4333-8333-333333333333';
  if exists (select 1 from public.shared_flow((select token from t))) then
    raise exception 'link desligado não deveria mostrar nada';
  end if;
  if public.is_shared_image('11111111-1111-4111-8111-111111111111/thumb.png') then
    raise exception 'link desligado não deveria mostrar a imagem';
  end if;
end $$;

rollback;
