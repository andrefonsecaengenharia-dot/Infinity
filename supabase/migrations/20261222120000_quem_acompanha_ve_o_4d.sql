-- Interação 4D de quem acompanha (pedido do dono, 22/12/2026): quem não grava passa a ler também o cronograma e a
-- execução das peças (datas de início e término, m³, aço e horas; nenhum valor em dinheiro). O resto continua só para
-- engenheiro e campo. Desfazer: voltar a lista a ('ifcs', 'concretagens', 'pecas_app').
alter policy obra_estado_select on public.obra_estado
  using (obra_id in (select public.minhas_obras())
    and (chave in ('ifcs', 'concretagens', 'pecas_app', 'cronograma', 'execucao_obra') or (select public.posso_gravar())));
