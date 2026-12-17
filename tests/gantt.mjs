// Gantt do planejado × real.
import { atrasoPct, ganttDaAtividade, linhasDoGantt, posicaoNaRegua, resumoDoGantt, separarPelaIntegracao, situacaoDaAtividade } from '../src/lib/gantt.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

conferir('atraso: faltam 30 pontos', atrasoPct(80, 50), 30)
conferir('adiantada não tem atraso', atrasoPct(40, 60), 0)
conferir('sem peça: atraso desconhecido', atrasoPct(40, null), null)

const tarefas = [
  { uid: 1, nome: 'Fundação', acima: [], inicio: '2026-11-01', fim: '2026-11-10', projetado: 100, executado: 100, situacao: 'no_prazo', inicioReal: '2026-11-02', fimReal: '2026-11-12', pecas: 4, feitas: 4 },
  { uid: 2, nome: 'Pilares', acima: ['Estrutura'], inicio: '2026-11-11', fim: '2026-11-30', projetado: 60, executado: 25, situacao: 'atrasada', inicioReal: '2026-11-20', fimReal: null, pecas: 8, feitas: 2 },
  { uid: 3, nome: 'Lajes', acima: [], inicio: '2026-12-01', fim: '2026-12-10', projetado: 0, executado: 0, situacao: 'no_prazo', inicioReal: null, fimReal: null, pecas: 2, feitas: 0 },
]
const g = linhasDoGantt(tarefas, '2026-11-25')
conferir('intervalo do primeiro ao último dia', [g.de, g.ate], ['2026-11-01', '2026-12-10'])
conferir('barra do plano da 1ª tarefa começa no zero', g.linhas[0].plano, { esq: 0, larg: 25 })
conferir('real com término', g.linhas[0].real, { esq: 2.5, larg: 27.5 })
conferir('real sem término vai até hoje', g.linhas[1].real, { esq: 47.5, larg: 15 })
conferir('tarefa que não começou não tem barra real', g.linhas[2].real, null)
conferir('evolução, previsto e atraso', g.linhas.map((l) => [l.evolucao, l.previsto, l.atraso]), [[100, 100, 0], [25, 60, 35], [0, 0, 0]])
conferir('traço de hoje', g.hojePct, 60)
conferir('marcas de mês', g.meses.map((m) => [m.data, m.esq]), [['2026-11-01', 0], ['2026-12-01', 75]])
conferir('sem tarefas', linhasDoGantt([], '2026-11-25').linhas, [])
conferir('resumo da obra', resumoDoGantt({ executado: 42.5, projetado: 61.5, situacao: 'atrasada' }), { evolucao: 42.5, previsto: 61.5, atraso: 19, situacao: 'atrasada' })

// Gantt da atividade: as tarefas do mesmo grupo, numa régua de dias.
const grupo = ['Térreo']
const tarefasG = [
  { uid: 1, nome: 'Plano de carga', acima: grupo, inicio: '2026-12-01', fim: '2026-12-01', pct: 100, eap: '1.1' },
  { uid: 2, nome: 'Preparação da base', acima: grupo, inicio: '2026-12-02', fim: '2026-12-02', pct: 100 },
  { uid: 3, nome: 'Montagem', acima: grupo, inicio: '2026-12-03', fim: '2026-12-04', pct: 50 },
  { uid: 4, nome: 'Inspeção', acima: grupo, inicio: '2026-12-05', fim: '2026-12-05', pct: 0 },
  { uid: 5, nome: 'Outro andar', acima: ['1º'], inicio: '2026-12-01', fim: '2026-12-09' },
  { uid: 6, nome: 'Térreo', acima: [], resumo: true, inicio: '2026-12-01', fim: '2026-12-05' },
]
const ga = ganttDaAtividade({ tarefas: tarefasG, uid: 3 })
conferir('só as do mesmo grupo, em ordem', ga.linhas.map((x) => x.nome), ['Plano de carga', 'Preparação da base', 'Montagem', 'Inspeção'])
conferir('régua de 5 dias', [ga.dias, ga.colunas.map((c) => c.rotulo), ga.colunas[2].data], [5, ['Dia 1', 'Dia 2', 'Dia 3', 'Dia 4', 'Dia 5'], '03/12'])
conferir('barra da montagem: começa em 40% e ocupa 40%', [ga.linhas[2].esquerda, ga.linhas[2].largura], [40, 40])
conferir('código: EDT, senão o uid', [ga.linhas[0].codigo, ga.linhas[1].codigo], ['1.1', '2'])
conferir('situação no dia 3', ga.linhas.map((x) => situacaoDaAtividade(x, '2026-12-03')), ['concluida', 'concluida', 'execucao', 'planejada'])
conferir('traço do dia 3 no meio da coluna', posicaoNaRegua(ga, '2026-12-03'), 50)
const longa = ganttDaAtividade({ tarefas: [{ uid: 1, acima: [], inicio: '2026-12-01', fim: '2026-12-30' }], uid: 1 })
conferir('mais de 21 dias: semanas', [longa.colunas.length, longa.colunas[0].rotulo, Math.round(longa.colunas.at(-1).largura * 10) / 10], [5, 'Sem 1', 6.7])
const muitas = ganttDaAtividade({ tarefas: Array.from({ length: 20 }, (_, i) => ({ uid: i, acima: [], inicio: '2026-12-01', fim: '2026-12-02' })), uid: 15, maxLinhas: 8 })
conferir('mais de 14 semanas: meses', ganttDaAtividade({ tarefas: [{ uid: 1, acima: [], inicio: '2026-09-28', fim: '2027-01-07' }], uid: 1 }).colunas.map((c) => c.rotulo), ['Mês 1', 'Mês 2', 'Mês 3', 'Mês 4'])
conferir('muitas tarefas: 8, com a escolhida no meio', [muitas.linhas.length, muitas.linhas.some((x) => x.uid === 15)], [8, true])
const todo = ganttDaAtividade({ tarefas: tarefasG, uid: null, todas: true })
conferir('cronograma todo: todas as tarefas com data, sem o resumo, sem limite', [todo.linhas.length, todo.grupo, todo.inicio, todo.fim], [5, null, '2026-12-01', '2026-12-09'])
conferir('resumo não é atividade', ganttDaAtividade({ tarefas: tarefasG, uid: 6 }), null)

{
  const d = { inicio: '2026-12-01', fim: '2026-12-10' }
  const r = separarPelaIntegracao([{ uid: 'r', resumo: true, ...d }, { uid: 1, ...d }, { uid: 2, ...d }, { uid: 3, marco: true, ...d }, { uid: 4 }, { uid: 5, ...d }], [{ uid: 1, pecas: ['a'] }, { uid: 2, pecas: [] }])
  conferir('integradas têm peça; resumo, marco e tarefa sem data não são pendência', [r.integradas.map((t) => t.uid), [...r.naoIntegradas]], [[1], [2, 5]])
}
console.log(`${ok}/${tot} — Gantt planejado × real e da atividade`)
process.exit(ok === tot ? 0 : 1)
