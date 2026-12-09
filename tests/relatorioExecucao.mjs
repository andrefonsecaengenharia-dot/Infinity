// Relatório de execução: elementos executados, concreto, aço, colaboradores e percentual.
import { gruposPorAndar, htmlRelatorioExecucao, linhasDaExecucao, totaisDaExecucao } from '../src/lib/relatorioExecucao.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const G = (c) => c.repeat(22)
const elementos = [
  { id: '#1', guid: G('A'), tipo: 'fundacao', nome: 'B1', pavimentoId: 'p0', volume: 2.4 },
  { id: '#2', guid: G('B'), tipo: 'fundacao', nome: 'B2', pavimentoId: 'p0', volume: 3 },
  { id: '#3', guid: G('C'), tipo: 'parede', nome: 'Alv 1', pavimentoId: 'p1', volume: 5 },
  { id: '#4', guid: G('D'), tipo: 'pilar', nome: 'P1', pavimentoId: 'p1', volume: 1 },
]
const fimReal = { '#1': '2026-11-28', '#2': '2026-11-29', '#3': '2026-11-30' }
const execucaoObra = [
  { guid: G('A'), inicio: '2026-11-27', fim: '2026-11-28', m3: 2.5, aco: 180 },
  { guid: G('B'), inicio: '2026-11-29', fim: '2026-11-29' },
  { guid: G('D'), inicio: '2026-11-30' },
]
const funcionarios = [{ id: 'f1', nome: 'Carlos (fictício)', funcao: 'Pedreiro' }, { id: 'f2', nome: 'Ana (fictícia)', funcao: 'Armadora' }]
const execucoesMdo = [
  { guid: G('A'), servico: 'Armação', equipe: ['f2'], inicio: '2026-11-26' },
  { guid: G('A'), servico: 'Concretagem', equipe: ['f1', 'f2'], inicio: '2026-11-27' },
]
const linhas = linhasDaExecucao({ elementos, fimReal, execucaoObra, execucoesMdo, funcionarios, nomePav: { p0: 'Fundação', p1: 'Térreo' } })
conferir('só os executados, em ordem de término', linhas.map((l) => l.nome), ['B1', 'B2', 'Alv 1'])
conferir('m³ lançado ganha do IFC', [linhas[0].m3, linhas[0].fonteM3], [2.5, 'lançado'])
conferir('sem lançado usa o volume de projeto (IFC)', [linhas[1].m3, linhas[1].fonteM3], [3, 'projeto'])
const comMedida = linhasDaExecucao({ elementos, fimReal, execucaoObra, execucoesMdo, funcionarios, nomePav: {}, medidas: { [G('B')]: { volume: 3.4 } } })
conferir('dado do IFC não se altera: o volume digitado não troca o do IFC', comMedida.find((l) => l.nome === 'B2').m3, 3)
conferir('parede não tem concreto', [linhas[2].m3, linhas[2].fonteM3], [null, null])
conferir('aço da peça', linhas[0].acoKg, 180)
conferir('colaboradores sem repetir, em ordem', linhas[0].colaboradores.map((c) => c.nome), ['Ana (fictícia)', 'Carlos (fictício)'])
conferir('início mais cedo (armação)', linhas[0].inicio, '2026-11-26')
conferir('totais', totaisDaExecucao(linhas), { pecas: 3, m3: 5.5, acoKg: 180, colaboradores: 2 })
const html = htmlRelatorioExecucao({ obra: 'Obra <x>', linhas, percentual: { executado: 42.5, projetado: 50, base: 'custo', feitas: 3, total: 4 }, geradoEm: 'agora' })
conferir('relatório com percentual, previsto e escape', [html.includes('42,5%'), html.includes('50,0%'), html.includes('Obra &lt;x&gt;'), html.includes('3 de 4')], [true, true, true, true])
conferir('grupos na ordem do prédio', gruposPorAndar(linhas, ['p0', 'p1']).map((g) => [g.andar, g.linhas.length]), [['Fundação', 2], ['Térreo', 1]])
conferir('grupos de cima para baixo se a ordem pedir', gruposPorAndar(linhas, ['p1', 'p0']).map((g) => g.andar), ['Térreo', 'Fundação'])
const comFoto = htmlRelatorioExecucao({ obra: 'O', linhas, percentual: { executado: 10, projetado: null, base: 'pecas', feitas: 3, total: 4 }, geradoEm: 'agora', fotos: { p0: 'data:image/jpeg;base64,AAAA', p1: 'javascript:x' }, ordemAndares: ['p0', 'p1'] })
conferir('foto do andar entra, a inválida não', [comFoto.split('<img').length - 1, comFoto.indexOf('Fundação ·') < comFoto.indexOf('Térreo ·')], [1, true])
const vazio = htmlRelatorioExecucao({ obra: 'O', linhas: [], percentual: { executado: 0, projetado: null, base: 'pecas', feitas: 0, total: 4 }, geradoEm: 'agora' })
conferir('vazio avisa o que fazer', vazio.includes('Nenhum elemento executado ainda'), true)

console.log(`${ok}/${tot} — relatório de execução`)
process.exit(ok === tot ? 0 : 1)
