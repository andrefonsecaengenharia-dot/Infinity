-- Aplicada em 29/12/2026, com o ok do dono.
-- Foto da equipe no Carômetro de quem acompanha (pedido do dono, 29/12/2026): quem não grava passa a abrir só as fotos
-- citadas na parte pública do carômetro da própria obra (publicoDoCarometro em src/lib/carometro.js). As do diário, das
-- pendências e das FVS continuam só para engenheiro e campo; saiu do carômetro, a foto fecha de novo.
-- Desfazer: a política de 20261221130000_fotos_so_para_quem_grava.sql.
alter policy fotos_select on storage.objects
  using (bucket_id = 'fotos'
    and (storage.foldername(name))[1] in (select o::text from public.minhas_obras() o)
    and ((select public.posso_gravar()) or exists (
      select 1 from public.obra_estado e
      where e.chave = 'carometro' and e.obra_id::text = (storage.foldername(objects.name))[1]
        and e.dados -> 'publico' -> 'pessoas' @> jsonb_build_array(jsonb_build_object('foto', 'foto:' || objects.name)))));
