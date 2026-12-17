// Execução da obra pelo % concluído do próprio cronograma.
import { estiloDaExecucao, execucaoPeloCronograma, pctDasTarefasPelasPecas, projetoPeloMarcado } from '../src/lib/execucaoCronograma.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// Pilares (10 dias, 50%) com 4 peças em 2 andares; Lajes (10 dias, 0%) com 2; Pintura (20 dias, 100%) sem peça.
const tarefas = [
  { uid: 1, nome: 'Estrutura', resumo: true, inicio: '2026-11-01', fim: '2026-12-10', pct: 40 },
  { uid: 2, nome: 'Pilares', acima: ['Estrutura'], inicio: '2026-11-01', fim: '2026-11-10', pct: 50 },
  { uid: 3, nome: 'Lajes', acima: ['Estrutura'], inicio: '2026-11-11', fim: '2026-11-20', pct: 0 },
  { uid: 4, nome: 'Pintura', inicio: '2026-11-21', fim: '2026-12-10', pct: 100 },
]
const elev = { a: 3, b: 0, c: 3, d: 0, l1: 0, l2: 3 }
const andar = { a: 'P1', c: 'P1', l2: 'P1', b: 'T', d: 'T', l1: 'T' }
const r = execucaoPeloCronograma({ tarefas, ligacoes: [{ uid: 2, pecas: ['a', 'b', 'c', 'd'] }, { uid: 3, pecas: ['l1', 'l2'] }], elevacaoDe: (id) => elev[id], andarDe: (id) => andar[id] })

conferir('50% dos pilares: os 2 do andar de baixo', [...r.executadas].sort(), ['b', 'd'])
conferir('obra pelas tarefas, pesada pelo prazo (10×50 + 10×0 + 20×100) / 40', r.obra.pelasTarefas, 62.5)
conferir('obra pelas peças do 3D: 2 de 6', [r.obra.pelasPecas, r.obra.feitas, r.obra.pecas], [33.3, 2, 6])
conferir('resumo fica de fora (só tarefas de verdade)', r.tarefas.map((t) => t.nome), ['Pilares', 'Lajes', 'Pintura'])
conferir('tarefa: % e peças feitas', r.tarefas.map((t) => [t.pct, t.feitas, t.pecas]), [[50, 2, 4], [0, 0, 2], [100, 0, 0]])
conferir('por andar: térreo 2 de 3, 1º andar 0 de 3', r.porAndar.map((a) => [a.andar, a.feitas, a.pecas, a.pct]), [['P1', 0, 3, 0], ['T', 2, 3, 66.7]])

// Pelo custo: a peça cara feita pesa mais.
const custo = { a: 10, b: 70, c: 10, d: 10, l1: 0, l2: 0 }
conferir('pelas peças, pesado pelo custo', execucaoPeloCronograma({ tarefas, ligacoes: [{ uid: 2, pecas: ['a', 'b', 'c', 'd'] }], elevacaoDe: (id) => elev[id], pesoDe: (id) => custo[id] }).obra.pelasPecas, 80)

// Peça em duas tarefas conta uma vez; % fora de 0–100 e sem % não quebram.
const dupla = execucaoPeloCronograma({ tarefas: [{ uid: 5, inicio: '2026-11-01', fim: '2026-11-01', pct: 150 }, { uid: 6, inicio: '2026-11-02', fim: '2026-11-02' }], ligacoes: [{ uid: 5, pecas: ['x'] }, { uid: 6, pecas: ['x'] }] })
conferir('peça em duas tarefas: uma vez no total, feita se uma delas fez', [dupla.obra.pecas, dupla.obra.feitas, dupla.tarefas.map((t) => t.pct)], [1, 1, [100, 0]])
conferir('sem cronograma: zero, sem erro', execucaoPeloCronograma({ tarefas: [], ligacoes: [] }).obra, { pelasTarefas: 0, faltaTarefas: 0, pelasPecas: 0, andamentoPecas: 0, faltaPecas: 0, base: 'pecas', valorTotal: null, valorFeito: null, pecas: 0, feitas: 0 })
conferir('orçamento sem custo nas peças: conta por peça', execucaoPeloCronograma({ tarefas, ligacoes: [{ uid: 2, pecas: ['a', 'b', 'c', 'd'] }], elevacaoDe: (id) => elev[id], pesoDe: () => 0 }).obra.pelasPecas, 50)

// Peças marcadas na obra contam primeiro: o pilar de cima marcado é o feito, não o de baixo.
const marcado = execucaoPeloCronograma({ tarefas: [{ uid: 2, inicio: '2026-11-01', fim: '2026-11-10', pct: 25 }], ligacoes: [{ uid: 2, pecas: ['a', 'b', 'c', 'd'] }], elevacaoDe: (id) => elev[id], feita: (id) => id === 'c' })
conferir('a peça marcada é a que aparece feita', [...marcado.executadas], ['c'])
conferir('peso da tarefa na obra (pelo prazo): 10, 10 e 20 dias de 40', r.tarefas.map((x) => x.pesoObra), [25, 25, 50])
const comValor = execucaoPeloCronograma({ tarefas, ligacoes: [{ uid: 2, pecas: ['a', 'b', 'c', 'd'] }], elevacaoDe: (id) => elev[id], pesoDe: (id) => custo[id] })
conferir('5D: valor ligado e valor executado', [comValor.obra.valorTotal, comValor.obra.valorFeito, comValor.tarefas[0].valor], [100, 80, 100])
conferir('sem orçamento: sem valor', [r.obra.valorTotal, r.tarefas[0].valor], [null, null])

// Em andamento: começada na obra e sem término; o que falta para terminar.
const comAndamento = execucaoPeloCronograma({ tarefas: [{ uid: 2, inicio: '2026-11-01', fim: '2026-11-10', pct: 25 }], ligacoes: [{ uid: 2, pecas: ['a', 'b', 'c', 'd'] }], elevacaoDe: (id) => elev[id], feita: (id) => id === 'c', andamento: (id) => id === 'a' || id === 'c' })
conferir('peça começada e não feita fica em andamento (a feita não)', [...comAndamento.emAndamento], ['a'])
conferir('tarefa: 25% feita, 25% em andamento, falta 75%', [comAndamento.tarefas[0].pct, comAndamento.tarefas[0].pctAndamento, comAndamento.tarefas[0].falta], [25, 25, 75])
conferir('obra: feito, em andamento e o que falta (por peça)', [comAndamento.obra.pelasPecas, comAndamento.obra.andamentoPecas, comAndamento.obra.faltaPecas, comAndamento.obra.faltaTarefas], [25, 25, 75, 75])

// % da tarefa pelas peças marcadas: pelo custo; sem custo, por peça.
conferir('% pelo custo das peças feitas', pctDasTarefasPelasPecas({ ligacoes: [{ uid: 2, pecas: ['a', 'b', 'c', 'd'] }], uids: [2], feita: (id) => id === 'b', pesoDe: (id) => custo[id] }), { 2: 70 })
conferir('% por peça sem custo', pctDasTarefasPelasPecas({ ligacoes: [{ uid: 2, pecas: ['a', 'b', 'c'] }], uids: [2], feita: (id) => id === 'b' }), { 2: 33 })
conferir('peça sem custo vale a média das outras (não zero)', pctDasTarefasPelasPecas({ ligacoes: [{ uid: 2, pecas: ['a', 'x', 'y'] }], uids: [2], feita: (id) => id !== 'a', pesoDe: (id) => (id === 'a' ? 30 : 0) }), { 2: 67 })
conferir('99% enquanto falta uma peça barata', pctDasTarefasPelasPecas({ ligacoes: [{ uid: 2, pecas: ['a', 'b'] }], uids: [2], feita: (id) => id === 'a', pesoDe: (id) => (id === 'a' ? 999 : 1) }), { 2: 99 })
conferir('tarefa sem peça fica de fora', pctDasTarefasPelasPecas({ ligacoes: [], uids: [9], feita: () => true }), {})

// Só o marcado (pedido do dono, 07/12): o "% concluída" do arquivo não conta.
const lig = [{ uid: 2, pecas: ['a', 'b', 'c', 'd'] }, { uid: 3, pecas: ['l1', 'l2'] }]
const nada = execucaoPeloCronograma({ tarefas, ligacoes: lig, soMarcadas: true })
conferir('nada marcado: nada executado, mesmo com 50% e 100% no arquivo', [nada.executadas.size, nada.obra.pelasTarefas, nada.tarefas.map((t) => t.pct)], [0, 0, [0, 0, 0]])
const uma = execucaoPeloCronograma({ tarefas, ligacoes: lig, soMarcadas: true, feita: (id) => id === 'c' })
conferir('uma peça marcada: só ela feita, sem arredondar para outra', [[...uma.executadas], uma.tarefas[0].pct, uma.tarefas[0].feitas], [['c'], 25, 1])
const pm = projetoPeloMarcado({ tarefas: [
  { uid: 1, nome: 'Estrutura', estrutura: '1', resumo: true, inicio: '2026-11-01', fim: '2026-11-20', pct: 40 },
  { uid: 2, nome: 'Pilares', estrutura: '1.1', inicio: '2026-11-01', fim: '2026-11-10', pct: 50 },
  { uid: 3, nome: 'Lajes', estrutura: '1.2', inicio: '2026-11-11', fim: '2026-11-20', pct: 80 },
] }, { ligacoes: lig, feita: (id) => ['a', 'b', 'c', 'd'].includes(id) })
conferir('cronograma pelo marcado: pilares todos marcados 100, lajes 0, resumo pelas filhas', pm.tarefas.map((t) => t.pct), [50, 100, 0])

conferir('3D da Execução: pronta sólida em verde; o que falta, transparente', [estiloDaExecucao(true).opacidade, estiloDaExecucao(false).opacidade < 0.9, estiloDaExecucao(false).opacidade > 0.02], [1, true, true])
console.log(`${ok}/${tot} — execução pelo cronograma`)
process.exit(ok === tot ? 0 : 1)
