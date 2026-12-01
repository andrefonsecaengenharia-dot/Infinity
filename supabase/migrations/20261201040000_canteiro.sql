-- Canteiro da simulação 4D (portão e pilhas de material) também em obra_estado.
alter table public.obra_estado drop constraint obra_estado_chave_check;
alter table public.obra_estado add constraint obra_estado_chave_check check (chave in (
  'ifcs', 'precos', 'cronograma', 'execucao_obra', 'concretagens', 'execucoes_mdo', 'orcamento_modelo', 'pecas_app',
  'funcionarios', 'diarios', 'pendencias', 'fvs', 'plantas', 'canteiro'));
