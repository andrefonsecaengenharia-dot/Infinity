// Obra 3D: situação do pavimento, cronograma no mês e o que cada aba pinta.
import { acompanhamento, contarSituacoes, custoAteMes, estadoNoMes, estiloDaPeca, mesesDoCronograma, situacaoNo3D, COR_DESTAQUE, SITUACOES } from '../src/lib/obra3d.js'
import { montarOrcamento4D, precosPadrao } from '../src/lib/orcamento4d.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}
const hoje = '2026-11-28'

// Situação do pavimento, nas cores da legenda
conferir('sem frente: pendente', situacaoNo3D([], hoje), 'pendente')
conferir('tudo concluído', situacaoNo3D([{ status: 'concluida', fim_previsto: '2026-01-01' }], hoje), 'concluido')
conferir('uma em andamento no prazo', situacaoNo3D([{ status: 'concluida' }, { status: 'em_andamento', fim_previsto: '2026-12-20' }], hoje), 'andamento')
conferir('parada é aguardando', situacaoNo3D([{ status: 'parada', fim_previsto: '2026-12-20' }], hoje), 'aguardando')
conferir('atraso pesa mais que parada', situacaoNo3D([{ status: 'parada', fim_previsto: '2026-12-20' }, { status: 'em_andamento', fim_previsto: '2026-11-01' }], hoje), 'atrasado')
conferir('só não iniciadas: pendente', situacaoNo3D([{ status: 'nao_iniciada', fim_previsto: '2027-01-01' }], hoje), 'pendente')

// Ligação IFC ↔ obra vem do orçamento 4D
const modelo = {
  pavimentos: [{ id: '#s', nome: 'Subsolo', elevacao: -3 }, { id: '#t', nome: 'Térreo', elevacao: 0 }, { id: '#1', nome: '1º', elevacao: 3 }],
  elementos: [{ id: '#a', tipo: 'pilar', pavimentoId: '#t', volume: 1 }, { id: '#b', tipo: 'pilar', pavimentoId: '#1', volume: 1 }],
}
const pavimentosObra = [{ id: 'p0', ordem: 0 }, { id: 'p1', ordem: 1 }]
const frentes = [
  { pavimento_id: 'p0', status: 'concluida', percentual: 100, fim_previsto: '2026-09-10' },
  { pavimento_id: 'p1', status: 'em_andamento', percentual: 50, fim_previsto: '2026-12-15' },
]
const orc = montarOrcamento4D({ modelo, precos: precosPadrao(), pavimentosObra, frentesObra: frentes })
conferir('cada pavimento do IFC sabe o pavimento da obra (subsolo fica sem)', orc.pavimentos.map((p) => [p.nome, p.pavimentoObraId]), [['Subsolo', null], ['Térreo', 'p0'], ['1º', 'p1']])
const linhas = acompanhamento(orc.pavimentos, frentes, hoje)
conferir('acompanhamento de cima para baixo', linhas.map((l) => [l.nome, l.situacao, l.fisico]), [['1º', 'andamento', 50], ['Térreo', 'concluido', 100], ['Subsolo', 'pendente', 0]])
conferir('contagem por situação', contarSituacoes(linhas), { pendente: 1, andamento: 1, concluido: 1, atrasado: 0, aguardando: 0 })

// Cronograma
conferir('meses em ordem, sem os sem data', mesesDoCronograma(orc.pavimentos), ['2026-09', '2026-12'])
conferir('estado no mês', ['2026-09', '2026-12', null].map((m) => estadoNoMes(m, '2026-12')), ['pronto', 'agora', 'sem_data'])
conferir('estado antes do mês', estadoNoMes('2026-12', '2026-09'), 'depois')
conferir('custo até o mês soma só os meses até ali', custoAteMes([{ mes: '2026-09', valor: 100 }, { mes: '2026-12', valor: 50 }, { mes: 'sem_data', valor: 7 }], '2026-09'), 100)

// O que cada aba pinta
conferir('orçamento sem pavimento escolhido: cor do modelo', estiloDaPeca({ aba: 'orcamento', pavimentoDaPeca: '#t' }), null)
conferir('orçamento: outro pavimento vira fantasma', estiloDaPeca({ aba: 'orcamento', pavimentoDaPeca: '#t', pavimentoEscolhido: '#1' }).opacidade, 0.12)
conferir('cronograma: o que termina no mês fica verde', estiloDaPeca({ aba: 'cronograma', pavimentoDaPeca: '#1', mesEscolhido: '2026-12', linhas }).cor, COR_DESTAQUE)
conferir('cronograma: o que já ficou pronto mantém a cor', estiloDaPeca({ aba: 'cronograma', pavimentoDaPeca: '#t', mesEscolhido: '2026-12', linhas }), null)
conferir('cronograma: o que vem depois é fantasma', estiloDaPeca({ aba: 'cronograma', pavimentoDaPeca: '#1', mesEscolhido: '2026-09', linhas }).opacidade, 0.12)
conferir('acompanhamento: cor da situação', estiloDaPeca({ aba: 'acompanhamento', pavimentoDaPeca: '#1', linhas }).cor, SITUACOES.andamento.cor)
conferir('peça sem pavimento some no acompanhamento', estiloDaPeca({ aba: 'acompanhamento', pavimentoDaPeca: null, linhas }).opacidade, 0.12)

console.log(`${ok}/${tot} — obra 3D (abas)`)
process.exit(ok === tot ? 0 : 1)
