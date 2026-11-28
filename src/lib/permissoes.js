// Quem vê o quê. Mesma matriz do PLANO-DO-PROJETO.md. Na Etapa 7 a RLS do banco
// repete estas regras: a tela esconde, mas quem protege de verdade é o banco.

export const PERFIS = {
  engenheiro: { nome: 'Engenheiro', descricao: 'Vê tudo, inclusive valores' },
  campo: { nome: 'Equipe de campo', descricao: 'Diário, tarefas e estoque, sem valores' },
  cliente: { nome: 'Cliente', descricao: 'Só os relatórios liberados' },
}

// Telas de cada perfil, na ordem do menu. As 4 primeiras vão na barra do celular;
// o resto vai para "Mais".
export const TELAS_POR_PERFIL = {
  engenheiro: ['inicio', 'frentes', 'diario', 'estoque', 'tarefas', 'contratos', 'medicoes', 'relatorios', 'orcamento', 'modelo3d', 'qualidade', 'conta'],
  campo: ['tarefas', 'diario', 'estoque', 'frentes', 'qualidade', 'relatorios', 'conta'],
  cliente: ['relatorios', 'conta'],
}

const ACOES = {
  engenheiro: ['ver_valores', 'ver_painel', 'editar_cronograma', 'lancar_diario', 'movimentar_estoque', 'gerenciar_relatorios', 'gerenciar_tarefas', 'apagar', 'gerenciar_usuarios', 'registrar_qualidade', 'aprovar_qualidade'],
  campo: ['lancar_diario', 'movimentar_estoque', 'concluir_tarefa', 'registrar_qualidade'],
  cliente: [],
}

export function pode(perfil, acao) {
  if (perfil === 'engenheiro' && acao === 'concluir_tarefa') return true
  return (ACOES[perfil] ?? []).includes(acao)
}

export function podeAbrir(perfil, tela) {
  return (TELAS_POR_PERFIL[perfil] ?? []).includes(tela)
}

export function telaInicial(perfil) {
  return (TELAS_POR_PERFIL[perfil] ?? ['conta'])[0]
}

// Relatório: o engenheiro vê todos; os outros só o que ele liberou para o perfil deles.
export function relatorioVisivelPara(relatorio, perfil) {
  if (perfil === 'engenheiro') return true
  if (perfil === 'campo') return relatorio.visivel_campo === true
  if (perfil === 'cliente') return relatorio.visivel_cliente === true
  return false
}

// Tarefas: a equipe de campo vê só as dela.
export function tarefaVisivelPara(tarefa, usuario) {
  if (usuario.perfil === 'engenheiro') return true
  if (usuario.perfil === 'campo') return tarefa.responsavel_id === usuario.id
  return false
}
