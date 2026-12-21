-- AINDA NÃO APLICADA (a permissão recusou em 30/11 e 01/12). Colar no SQL Editor do Supabase
-- ou aplicar com o ok do dono; depois mover para supabase/migrations/ com data no nome.
-- (A trava de leitura dos valores saiu daqui em 21/12: está em supabase/migrations/20261221120000_quem_acompanha_nao_ve_valores.sql.)
drop policy ifc_update on storage.objects;
create policy ifc_update on storage.objects for update to authenticated
  using (bucket_id = 'ifc' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o) and (select public.posso_gravar()))
  with check (bucket_id = 'ifc' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o) and (select public.posso_gravar()));

update storage.buckets set file_size_limit = 52428800 where id = 'ifc';

-- Liberações exatas (tirar tudo e dar só o que o app usa).
revoke all on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (nome) on public.profiles to authenticated;
revoke all on public.obras from authenticated;
grant select on public.obras to authenticated;
revoke all on public.membros from authenticated;
grant select on public.membros to authenticated;
