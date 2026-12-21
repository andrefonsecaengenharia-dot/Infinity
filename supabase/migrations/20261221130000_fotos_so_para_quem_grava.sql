-- Aplicada em 21/12/2026, com o ok do dono.
-- As fotos (diário, pendências, FVS) só para engenheiro e campo.
alter policy fotos_select on storage.objects
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o) and (select public.posso_gravar()));
