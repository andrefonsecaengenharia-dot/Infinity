// Gantt do planejado × real.
import { atrasoPct, linhasDoGantt, resumoDoGantt } from '../src/lib/gantt.js'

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

console.log(`${ok}/${tot} — Gantt planejado × real`)
process.exit(ok === tot ? 0 : 1)
