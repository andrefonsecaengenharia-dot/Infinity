-- Toda gravação em obra_estado ganha versão nova (hora exata) e o autor: é o que deixa o app
-- perceber que outro aparelho salvou e não apagar o trabalho dele.
create or replace function public.marcar_versao()
returns trigger language plpgsql set search_path = public as $$
begin
  new.atualizado_em := clock_timestamp();
  new.atualizado_por := auth.uid();
  return new;
end;
$$;
revoke all on function public.marcar_versao() from public, anon, authenticated;

create trigger obra_estado_versao
  before insert or update on public.obra_estado
  for each row execute function public.marcar_versao();
