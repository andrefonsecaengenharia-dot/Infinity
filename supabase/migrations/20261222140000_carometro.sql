-- Carômetro (pedido do dono, 22/12/2026): onde cada funcionário está trabalhando, no 3D. Mais um assunto em
-- obra_estado; as travas de leitura e gravação continuam as da tabela (só quem grava lê assunto fora da lista de quem
-- acompanha, então quem só acompanha não vê nomes nem fotos). Desfazer: voltar a lista sem 'carometro'.
alter table public.obra_estado drop constraint obra_estado_chave_check;
alter table public.obra_estado add constraint obra_estado_chave_check check (chave in (
  'ifcs', 'precos', 'cronograma', 'execucao_obra', 'concretagens', 'execucoes_mdo', 'orcamento_modelo', 'pecas_app',
  'funcionarios', 'diarios', 'pendencias', 'fvs', 'plantas', 'canteiro', 'carometro'));
