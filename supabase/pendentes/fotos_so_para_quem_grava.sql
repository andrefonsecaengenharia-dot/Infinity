-- AINDA NÃO APLICADA. Separada de quem_acompanha_nao_ve_valores.sql para uma recusa aqui não desfazer a outra.
-- As fotos (diário, pendências, FVS) também.
alter policy fotos_select on storage.objects
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o) and (select public.posso_gravar()));
