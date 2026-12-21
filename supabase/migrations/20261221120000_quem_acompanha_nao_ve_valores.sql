-- Aplicada em 21/12/2026, com o ok do dono.
-- Quem não grava (perfil cliente = acompanhamento) lê só o modelo, o plano de concretagem e os dados das peças.
-- Preços, orçamento, medição, funcionários, diário e o resto só para engenheiro e campo. Assunto novo nasce fechado.
alter policy obra_estado_select on public.obra_estado
  using (obra_id in (select public.minhas_obras())
    and (chave in ('ifcs', 'concretagens', 'pecas_app') or (select public.posso_gravar())));
