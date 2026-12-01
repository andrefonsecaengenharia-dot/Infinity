// Marcar a peça feita na obra atualiza o % das tarefas dela no cronograma (4D/5D construído
// conforme a obra anda).
import { readFileSync } from 'node:fs'
import * as dados from '../src/lib/dados.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
dados.definirObraAtual('o1')
const m = (await dados.importarIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'), 'exemplo.ifc')).data
const pilares = m.elementos.filter((e) => e.tipo === 'pilar' && e.guid).slice(0, 4).map((e) => e.guid)
const r1 = await dados.agendarPecas(pilares, { nome: 'Pilares de teste', inicio: '2026-11-01', fim: '2026-11-10' })
const uid = r1.data.uid
const pctDa = async () => (await dados.obterProject()).data.projeto.tarefas.find((t) => t.uid === uid).pct

conferir('tarefa nova começa em 0%', await pctDa(), 0)
await dados.marcarExecucaoPeca([pilares[0]], { inicio: '2026-11-01', fim: '2026-11-03' })
conferir('1 de 4 pilares feito (sem orçamento, por peça): 25%', await pctDa(), 25)
await dados.marcarExecucaoPeca([pilares[1], pilares[2]], { fim: '2026-11-05', manterInicio: true })
conferir('3 de 4: 75%', await pctDa(), 75)
await dados.marcarExecucaoPeca([pilares[2]], { fim: null, manterInicio: true })
conferir('desmarcar volta o %', await pctDa(), 50)
conferir('só marcar o início não conta como feita', (await dados.marcarExecucaoPeca([pilares[3]], { inicio: '2026-11-06' }), await pctDa()), 50)

// Com orçamento, pesa pelo custo: um pilar caro feito vale mais.
await dados.comecarOrcamentoModelo()
await dados.salvarItemOrcamento(null, { descricao: 'Pilar caro', unidade: 'un', material: '900', maoDeObra: '0' }, { guids: [pilares[0]] })
await dados.salvarItemOrcamento(null, { descricao: 'Pilar barato', unidade: 'un', material: '100', maoDeObra: '0' }, { guids: pilares.slice(1) })
await dados.marcarExecucaoPeca([pilares[1]], { fim: '2026-11-07', manterInicio: true })
conferir('pelo custo: o caro (900) + 1 barato (100) de 1.200 = 83%', await pctDa(), 83)

// Medição concluída do último serviço da peça (na viga, a concretagem) também conta, como no Acompanhamento.
const outro = m.elementos.find((e) => e.tipo === 'viga' && e.guid).guid
const r2 = await dados.agendarPecas([outro], { nome: 'Viga de teste', inicio: '2026-11-11', fim: '2026-11-12' })
const fu = (await dados.listarFuncionarios()).data[0].id
await dados.registrarExecucao([outro], [fu], { servico: 'Concretagem', inicio: '2026-11-11', fim: '2026-11-12', concluida: true })
conferir('medição concluída põe a tarefa em 100%', (await dados.obterProject()).data.projeto.tarefas.find((t) => t.uid === r2.data.uid).pct, 100)

// Tarefa que já estava em 60% (vinda do Project ou digitada): marcar uma peça não derruba.
const vigas = m.elementos.filter((e) => e.tipo === 'viga' && e.guid).slice(1, 5).map((e) => e.guid)
const r3 = await dados.agendarPecas(vigas, { nome: 'Vigas vindas do Project', inicio: '2026-11-13', fim: '2026-11-20' })
const t3 = (await dados.obterProject()).data.projeto.tarefas.find((t) => t.uid === r3.data.uid)
await dados.salvarTarefa(r3.data.uid, { nome: t3.nome, inicio: t3.inicio, fim: t3.fim, pct: 60 })
const pct3 = async () => (await dados.obterProject()).data.projeto.tarefas.find((t) => t.uid === r3.data.uid).pct
await dados.marcarExecucaoPeca([vigas[0]], { inicio: '2026-11-13', fim: '2026-11-14' })
conferir('tarefa em 60%: 1 peça de 4 marcada não derruba', await pct3(), 60)
await dados.marcarExecucaoPeca(vigas, { fim: '2026-11-16', manterInicio: true })
conferir('todas marcadas: 100%', await pct3(), 100)
await dados.marcarExecucaoPeca(vigas, { fim: null, manterInicio: true })
conferir('desmarcar todas volta ao % que tinha (60%), não a zero', await pct3(), 60)

console.log(`${ok}/${tot} — % do cronograma pelas peças marcadas`)
process.exit(ok === tot ? 0 : 1)
