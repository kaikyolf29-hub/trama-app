-- Link só para leitura (etapa 4.1, docs/DECISIONS.md): um token aleatório por fluxo. Quem tem o
-- link vê o quadro sem entrar; desligar apaga o token.

create table public.project_shares (
  project_id uuid primary key references public.projects (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- 64 caracteres hexadecimais de dois UUIDs aleatórios (244 bits de acaso).
  token text not null unique default (
    replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
  ) check (token ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

comment on table public.project_shares is 'Links só para leitura dos fluxos: um token por projeto.';

create index project_shares_owner_idx on public.project_shares (owner_id);

alter table public.project_shares enable row level security;

create policy "project_shares: cada pessoa vê os próprios links"
  on public.project_shares for select to authenticated
  using (owner_id = (select auth.uid()));

-- Só a dona do projeto liga o link, e só de fluxo; o token é sempre o do banco.
create policy "project_shares: cada pessoa liga o link dos próprios fluxos"
  on public.project_shares for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.projects p
      where p.id = project_id and p.owner_id = (select auth.uid()) and p.kind = 'flow'
    )
  );

create policy "project_shares: cada pessoa desliga os próprios links"
  on public.project_shares for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Sem update: um link novo é outro token.
revoke all on public.project_shares from anon, authenticated;
grant select, delete on public.project_shares to authenticated;
-- No insert, só o projeto: o token e a dona vêm dos valores padrão.
grant insert (project_id) on public.project_shares to authenticated;

/*
 * O que o link mostra: título, conteúdo e data do fluxo cujo token bate. Chamável sem login
 * (anon), de propósito: é o link público. Não diz de quem é nem devolve id; token errado ou
 * desligado devolve nada.
 */
create function public.shared_flow(p_token text)
returns table (title text, content jsonb, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.title, p.content, p.updated_at
  from public.project_shares s
  join public.projects p on p.id = s.project_id
  where p_token ~ '^[0-9a-f]{64}$'
    and s.token = p_token
    and p.kind = 'flow';
$$;

revoke all on function public.shared_flow(text) from public;
grant execute on function public.shared_flow(text) to anon, authenticated;

/*
 * As imagens de um fluxo com link ligado também aparecem para quem tem o link: o arquivo precisa
 * estar na pasta da dona e ser o `src` de um bloco de imagem do fluxo. É uma função (e não uma
 * consulta na política) porque `anon` não lê `project_shares`; ela só devolve sim ou não.
 */
create function public.is_shared_image(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_shares s
    join public.projects p on p.id = s.project_id
    where p.kind = 'flow'
      and p.owner_id::text = split_part(p_path, '/', 1)
      and p.content -> 'blocks' @> jsonb_build_array(jsonb_build_object('type', 'image', 'src', p_path))
  );
$$;

revoke all on function public.is_shared_image(text) from public;
grant execute on function public.is_shared_image(text) to anon, authenticated;

create policy "arquivos: o link só para leitura mostra as imagens do fluxo"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'arquivos' and public.is_shared_image(name));
