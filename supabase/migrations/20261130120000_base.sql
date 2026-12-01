-- ============================================================
-- Base do Infinity: perfis, obras, quem participa de cada obra e o
-- estado da ferramenta 4D-5D guardado por obra.
-- Decisões do dono (30/11/2026): só entra quem ele convidar (cadastro
-- público desligado no painel); nesta etapa só o engenheiro tem login;
-- a equipe de campo, quando entrar, terá o mesmo acesso dele.
-- ============================================================

-- Perfis, ligados ao login. O perfil (engenheiro, campo, cliente) nunca
-- muda pelo navegador: só pelo painel ou por SQL.
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  nome       text not null default '',
  perfil     text not null default 'cliente' check (perfil in ('engenheiro', 'campo', 'cliente')),
  cargo      text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (nome) on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nome) values (new.id, coalesce(new.raw_user_meta_data->>'nome', ''));
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Obras e quem participa de cada uma. Quem cria obra e convida gente é o
-- engenheiro pelo painel/SQL por enquanto: o app só lê.
create table public.obras (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  created_at timestamptz not null default now()
);

create table public.membros (
  obra_id    uuid not null references public.obras (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (obra_id, user_id)
);
create index membros_user_idx on public.membros (user_id);

alter table public.obras enable row level security;
alter table public.membros enable row level security;
revoke all on public.obras from anon;
revoke all on public.membros from anon;
grant select on public.obras to authenticated;
grant select on public.membros to authenticated;
grant select, insert, update, delete on public.obras to service_role;
grant select, insert, update, delete on public.membros to service_role;

-- Obras da pessoa logada. Uma função só, usada por todas as regras.
create or replace function public.minhas_obras()
returns setof uuid language sql stable security definer set search_path = public as $$
  select obra_id from public.membros where user_id = (select auth.uid());
$$;
revoke all on function public.minhas_obras() from public, anon;
grant execute on function public.minhas_obras() to authenticated;

-- Quem grava: engenheiro e campo (o cliente só lê).
create or replace function public.posso_gravar()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and perfil in ('engenheiro', 'campo'));
$$;
revoke all on function public.posso_gravar() from public, anon;
grant execute on function public.posso_gravar() to authenticated;

-- Perfis: cada um vê o seu e o de quem divide alguma obra com ele.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or id in (select m.user_id from public.membros m where m.obra_id in (select public.minhas_obras())));
create policy profiles_update_dono on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy obras_select on public.obras for select to authenticated
  using (id in (select public.minhas_obras()));
create policy membros_select on public.membros for select to authenticated
  using (obra_id in (select public.minhas_obras()));

-- Estado da ferramenta 4D-5D, uma linha por obra e por assunto. Cada assunto
-- guarda o mesmo objeto que o app monta (regras em src/lib, com teste).
-- shortcut: a linha é trocada inteira (o último a salvar ganha); com várias
-- pessoas gravando o mesmo assunto ao mesmo tempo, quebrar em tabelas por registro.
create table public.obra_estado (
  obra_id        uuid not null references public.obras (id) on delete cascade,
  chave          text not null check (chave in ('ifcs', 'precos', 'cronograma', 'execucao_obra', 'concretagens', 'execucoes_mdo', 'orcamento_modelo', 'pecas_app')),
  dados          jsonb not null,
  atualizado_em  timestamptz not null default now(),
  atualizado_por uuid default auth.uid() references auth.users (id) on delete set null,
  primary key (obra_id, chave)
);

alter table public.obra_estado enable row level security;
revoke all on public.obra_estado from anon;
grant select, insert, update, delete on public.obra_estado to authenticated;
grant select, insert, update, delete on public.obra_estado to service_role;

create policy obra_estado_select on public.obra_estado for select to authenticated
  using (obra_id in (select public.minhas_obras()));
create policy obra_estado_insert on public.obra_estado for insert to authenticated
  with check (obra_id in (select public.minhas_obras()) and (select public.posso_gravar()));
create policy obra_estado_update on public.obra_estado for update to authenticated
  using (obra_id in (select public.minhas_obras()) and (select public.posso_gravar()))
  with check (obra_id in (select public.minhas_obras()) and (select public.posso_gravar()));
create policy obra_estado_delete on public.obra_estado for delete to authenticated
  using (obra_id in (select public.minhas_obras()) and (select public.posso_gravar()));

-- Arquivos IFC: pasta privada, um caminho por obra (<obra_id>/<arquivo>).
insert into storage.buckets (id, name, public) values ('ifc', 'ifc', false);

create policy ifc_select on storage.objects for select to authenticated
  using (bucket_id = 'ifc' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o));
create policy ifc_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'ifc' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o) and (select public.posso_gravar()));
create policy ifc_update on storage.objects for update to authenticated
  using (bucket_id = 'ifc' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o) and (select public.posso_gravar()));
create policy ifc_delete on storage.objects for delete to authenticated
  using (bucket_id = 'ifc' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o) and (select public.posso_gravar()));
