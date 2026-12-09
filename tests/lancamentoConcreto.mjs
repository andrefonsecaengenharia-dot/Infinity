// Lançamento de concreto: hora de início/término, m³ lançado × IFC e o relatório.
import { horasDeExecucao, validarExecucaoPeca, fimRealDasPecas } from '../src/lib/acompanhamentoObra.js'
import { coresDasDatas, dataNoRecorte, datasDeConcretagem, filtrarLancamento, comparativoDosVolumes, diferencaPct, graficoDosVolumes, htmlRelatorioLancamento, linhasDoLancamento, sobraDoPedido, totaisDoLancamento, volumeDeProjeto } from '../src/lib/lancamentoConcreto.js'
import * as dados from '../src/lib/dados.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

conferir('com horas ok', validarExecucaoPeca({ inicio: '2026-11-30', horaInicio: '07:00', fim: '2026-11-30', horaFim: '11:30', m3: 12.5 }), null)
conferir('sem horas continua valendo', validarExecucaoPeca({ inicio: '2026-11-30', fim: '2026-12-01' }), null)
conferir('mesmo dia, hora de término antes', validarExecucaoPeca({ inicio: '2026-11-30', horaInicio: '10:00', fim: '2026-11-30', horaFim: '09:00' }), 'O término não pode ser antes do início.')
conferir('hora de término sem data', validarExecucaoPeca({ inicio: '2026-11-30', horaFim: '09:00' }), 'Informe a data de término junto com a hora.')
conferir('m³ negativo', validarExecucaoPeca({ inicio: '2026-11-30', m3: -1 }), 'Volume lançado inválido: use m³ entre 0 e 1000.')
conferir('duração no mesmo dia', horasDeExecucao({ inicio: '2026-11-30', horaInicio: '07:00', fim: '2026-11-30', horaFim: '11:30' }), 4.5)
conferir('duração virando o dia', horasDeExecucao({ inicio: '2026-11-30', horaInicio: '22:00', fim: '2026-12-01', horaFim: '02:00' }), 4)
conferir('duração sem hora', horasDeExecucao({ inicio: '2026-11-30', fim: '2026-11-30' }), null)

conferir('diferença +4%', diferencaPct(10.4, 10), 4)
conferir('diferença sem IFC', diferencaPct(10.4, null), null)

const elementos = [
  { id: '#1', guid: 'A'.repeat(22), tipo: 'fundacao', nome: 'B1', pavimentoId: 'p0', volume: null },
  { id: '#2', guid: 'B'.repeat(22), tipo: 'fundacao', nome: 'B2', pavimentoId: 'p0', volume: 3 },
  { id: '#3', guid: 'C'.repeat(22), tipo: 'parede', nome: 'Alv', pavimentoId: 'p0', volume: 5 },
  { id: '#4', guid: 'D'.repeat(22), tipo: 'pilar', nome: 'P1', pavimentoId: 'p0', volume: 1 },
]
const exec = [
  { guid: 'B'.repeat(22), inicio: '2026-11-30', horaInicio: '07:00', fim: '2026-11-30', horaFim: '09:00', m3: 3.12, m3Solicitado: 3.5 },
  { guid: 'A'.repeat(22), inicio: '2026-11-29', fim: '2026-11-29', m3: 2.5 },
  { guid: 'C'.repeat(22), inicio: '2026-11-29', fim: '2026-11-30', m3: 4 },
  { guid: 'D'.repeat(22), inicio: '2026-11-30' },
]
const linhas = linhasDoLancamento(elementos, exec, { p0: 'Fundação' }, { ['A'.repeat(22)]: { volume: 2.5 } })
conferir('só concreto com lançamento, em ordem; projeto digitado vale na peça sem volume no IFC', linhas.map((l) => [l.nome, l.m3Projeto, l.m3Solicitado, l.m3Lancado, l.diferenca, l.sobra, l.horas]), [['B1', 2.5, null, 2.5, 0, null, null], ['B2', 3, 3.5, 3.12, 4, 0.38, 2]])
conferir('totais', totaisDoLancamento(linhas), { pecas: 2, m3Projeto: 5.5, m3Solicitado: 3.5, m3Lancado: 5.62 })
// B1: projeto 2,5 lançado 2,5 (sem pedido); B2: projeto 3 pedido 3,5 lançado 3,12.
conferir('comparativo: cada comparação só com as peças que têm os dois valores', comparativoDosVolumes(linhas).map((c) => [c.nome, c.m3, c.pct, c.pecas]), [['Lançado × projeto', 0.12, 2.2, 2], ['Solicitado × projeto', 0.5, 16.7, 1], ['Solicitado × lançado (sobra do pedido)', 0.38, 12.2, 1]])
conferir('peça só pedida não puxa o lançado × projeto para baixo', comparativoDosVolumes([{ m3Projeto: 10, m3Solicitado: null, m3Lancado: 10 }, { m3Projeto: 10, m3Solicitado: 10, m3Lancado: null }]).map((c) => [c.m3, c.pct]), [[0, 0], [0, 0], [null, null]])
const svg = graficoDosVolumes(linhas)
conferir('gráfico: total e uma barra por volume de cada peça', [svg.startsWith('<svg'), (svg.match(/<rect/g) ?? []).length, svg.includes('sem solicitado'), svg.includes('>Total<')], [true, 3 + 3 + 2 + 3, true, true])
conferir('gráfico escapa o nome', graficoDosVolumes([{ tipo: 'Pilar', nome: '<x>', m3Projeto: 1, m3Solicitado: null, m3Lancado: 1 }]).includes('&lt;x&gt;'), true)
conferir('datas de concretagem, mais recente primeiro', datasDeConcretagem(linhas), ['2026-11-30', '2026-11-29'])
conferir('filtro do dia (início ou término)', [filtrarLancamento(linhas, { datas: ['2026-11-29'] }).map((l) => l.nome), filtrarLancamento(linhas, { datas: ['2026-11-30'] }).map((l) => l.nome)], [['B1'], ['B2']])
const doDia = htmlRelatorioLancamento({ obra: 'O', linhas: filtrarLancamento(linhas, { datas: ['2026-11-29'] }), geradoEm: 'agora', datas: ['2026-11-29'], foto: 'data:image/jpeg;base64,AAAA' })
conferir('relatório do dia: título, foto e só as peças do dia', [doDia.includes('concretagem de 29/11/2026'), doDia.includes('<img src="data:image/jpeg'), doDia.includes('B1'), doDia.includes('>B2<')], [true, true, true, false])
conferir('dia sem peça avisa', htmlRelatorioLancamento({ obra: 'O', linhas: [], geradoEm: 'agora', datas: ['2026-11-01'] }).includes('Nenhuma peça de concreto marcada em 01/11/2026'), true)
const comAndar = linhas.map((l, i) => ({ ...l, pavimentoId: i === 0 ? 'p0' : 'p1' }))
conferir('filtro por andar', filtrarLancamento(comAndar, { andares: ['p1'] }).map((l) => l.nome), ['B2'])
conferir('filtro por dia e andar', [filtrarLancamento(comAndar, { datas: ['2026-11-29'], andares: ['p1'] }).length, filtrarLancamento(comAndar, { datas: ['2026-11-29'], andares: ['p0'] }).length], [0, 1])
conferir('várias datas', filtrarLancamento(comAndar, { datas: ['2026-11-29', '2026-11-30'] }).map((l) => l.nome), ['B1', 'B2'])
conferir('data da peça no recorte: início primeiro', [dataNoRecorte({ inicio: '2026-11-28', fim: '2026-11-29' }, ['2026-11-29', '2026-11-28']), dataNoRecorte({ inicio: '2026-11-28', fim: '2026-11-29' }, ['2026-11-29']), dataNoRecorte({ inicio: '2026-11-28', fim: null }, ['2026-11-30'])], ['2026-11-28', '2026-11-29', null])
conferir('cor por data, da mais antiga à mais nova', coresDasDatas(['2026-11-30', '2026-11-28']), { '2026-11-28': '#E6194B', '2026-11-30': '#3CB44B' })
const duasDatas = htmlRelatorioLancamento({ obra: 'O', linhas, geradoEm: 'agora', datas: ['2026-11-30', '2026-11-29'], foto: 'data:image/jpeg;base64,AAAA' })
conferir('relatório com duas datas: título, legenda e ponto colorido', [duasDatas.includes('concretagem de 29/11/2026, 30/11/2026'), duasDatas.includes('#E6194B"></i>concretados em 29/11/2026'), duasDatas.includes('#3CB44B"></i>concretados em 30/11/2026')], [true, true, true])
conferir('sem filtro: tudo', filtrarLancamento(comAndar).length, 2)
conferir('linha guarda o andar', linhas[0].pavimentoId, 'p0')
const soAndar = htmlRelatorioLancamento({ obra: 'O', linhas: [], geradoEm: 'agora', nomesAndares: ['Térreo'] })
conferir('relatório de andar vazio avisa e mostra o andar', [soAndar.includes('Andares: Térreo'), soAndar.includes('Nenhuma peça de concreto marcada em Térreo')], [true, true])
conferir('foto inválida é ignorada', htmlRelatorioLancamento({ obra: 'O', linhas, geradoEm: 'agora', foto: 'javascript:x' }).includes('<img'), false)
conferir('volume de projeto: o do IFC não se altera; digitado só sem IFC', [volumeDeProjeto({ volume: 2 }, { volume: 2.2 }), volumeDeProjeto({ volume: null }, { volume: 2.2 }), volumeDeProjeto({ volume: null })], [2, 2.2, null])
conferir('sobra negativa quando faltou', sobraDoPedido(3, 3.25), -0.25)
conferir('término conta no cronograma', fimRealDasPecas(elementos, exec, [])['#2'], '2026-11-30')
const html = htmlRelatorioLancamento({ obra: 'Obra <teste>', linhas, geradoEm: 'agora' })
conferir('relatório escapa o nome e soma', [html.includes('Obra &lt;teste&gt;'), html.includes('5,620'), html.includes('Sobra do pedido'), html.includes('+0,380'), html.includes('Comparativo dos volumes'), html.includes('<svg')], [true, true, true, true, true, true])

// Dados: grava horas e m³; concluir pelo atalho não apaga o m³.
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data); dados.definirObraAtual('o1')
const G = 'E'.repeat(22)
const r1 = await dados.marcarExecucaoPeca([G], { inicio: '2026-11-30', horaInicio: '07:10', m3: 2.8 })
conferir('grava hora e m³', (({ inicio, horaInicio, fim, m3 }) => ({ inicio, horaInicio, fim, m3 }))(r1.data.find((x) => x.guid === G)), { inicio: '2026-11-30', horaInicio: '07:10', fim: null, m3: 2.8 })
const r2 = await dados.marcarExecucaoPeca([G], { fim: '2026-11-30', manterInicio: true })
conferir('concluir pelo atalho mantém o m³', [r2.data.find((x) => x.guid === G).m3, r2.data.find((x) => x.guid === G).fim], [2.8, '2026-11-30'])
conferir('m³ em várias peças recusado', (await dados.marcarExecucaoPeca([G, 'F'.repeat(22)], { inicio: '2026-11-30', m3: 3 })).erro, 'Os volumes e o aço são de uma peça só: marque as peças uma por vez.')
conferir('aço negativo recusado', validarExecucaoPeca({ inicio: '2026-11-30', aco: -5 }), 'Aço inválido: use kg entre 0 e 100.000.')
const r3 = await dados.marcarExecucaoPeca([G], { inicio: '2026-11-30', fim: '2026-11-30', m3: 2.8, aco: 215.5 })
conferir('grava o aço', r3.data.find((x) => x.guid === G).aco, 215.5)
// "Concluir a tarefa" marca só as datas: volumes, aço e horas da peça ficam (antes eram apagados).
await dados.marcarExecucaoPeca([G], { inicio: '2026-11-30', horaInicio: '07:00', m3: 2.8, m3Solicitado: 3, aco: 200 })
const r5 = await dados.marcarExecucaoPeca([G], { inicio: '2026-11-29', fim: '2026-12-01', manterInicio: true })
const g5 = r5.data.find((x) => x.guid === G)
conferir('concluir a tarefa mantém início, hora, volumes e aço', [g5.inicio, g5.horaInicio, g5.fim, g5.m3, g5.m3Solicitado, g5.aco], ['2026-11-30', '07:00', '2026-12-01', 2.8, 3, 200])
const r6 = await dados.marcarExecucaoPeca([G], { inicio: '2026-11-30', fim: '2026-12-01' })
const g6 = r6.data.find((x) => x.guid === G)
conferir('marcar só as datas não apaga volumes e aço', [g6.m3, g6.m3Solicitado, g6.aco], [2.8, 3, 200])
const r7 = await dados.marcarExecucaoPeca([G], { inicio: '2026-11-30', fim: '2026-12-01', m3: null, aco: null })
conferir('limpar de propósito (campo vazio) apaga', [r7.data.find((x) => x.guid === G).m3, r7.data.find((x) => x.guid === G).aco, r7.data.find((x) => x.guid === G).m3Solicitado], [null, null, 3])
const r4 = await dados.marcarExecucaoPeca([G], { inicio: '2026-11-30', m3: 2.8, m3Solicitado: 3 })
conferir('grava o solicitado', r4.data.find((x) => x.guid === G).m3Solicitado, 3)
conferir('solicitado negativo recusado', validarExecucaoPeca({ inicio: '2026-11-30', m3Solicitado: -1 }), 'Volume solicitado inválido: use m³ entre 0 e 1000.')

console.log(`${ok}/${tot} — lançamento de concreto`)
process.exit(ok === tot ? 0 : 1)
