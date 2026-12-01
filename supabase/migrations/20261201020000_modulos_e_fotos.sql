-- Diário, pendências, FVS, plantas e funcionários também ficam em obra_estado; fotos numa pasta
-- privada por obra (<obra_id>/<arquivo>), como a do IFC.
alter table public.obra_estado drop constraint obra_estado_chave_check;
alter table public.obra_estado add constraint obra_estado_chave_check check (chave in (
  'ifcs', 'precos', 'cronograma', 'execucao_obra', 'concretagens', 'execucoes_mdo', 'orcamento_modelo', 'pecas_app',
  'funcionarios', 'diarios', 'pendencias', 'fvs', 'plantas'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 20971520, array['image/jpeg', 'image/png', 'image/webp']);

create policy fotos_select on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o));
create policy fotos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o) and (select public.posso_gravar()));
create policy fotos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o) and (select public.posso_gravar()));
