-- Equipe no 3D de quem acompanha (pedido do dono, 22/12/2026): quem não grava passa a ler também o carômetro. A linha
-- tem só onde cada funcionário está (peças e ponto), o nome e a função de quem aparece e a equipe das peças com serviço
-- em aberto; preço, valor, quantidade e foto não entram nela (publicoDoCarometro em src/lib/carometro.js; a MDO com
-- valores continua só para engenheiro e campo). Desfazer: tirar 'carometro' da lista.
alter policy obra_estado_select on public.obra_estado
  using (obra_id in (select public.minhas_obras())
    and (chave in ('ifcs', 'concretagens', 'pecas_app', 'cronograma', 'execucao_obra', 'carometro') or (select public.posso_gravar())));
