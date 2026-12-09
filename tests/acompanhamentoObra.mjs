// Acompanhamento da obra: execução real de cada peça, situação e percentual executado.
import { readFileSync } from 'node:fs'
import { andamentoPorAndar, contarPorSituacao, diasDeTrabalho, fimRealDasPecas, inicioRealDasPecas, percentualExecutado, situacaoDaPeca, validarExecucaoPeca } from '../src/lib/acompanhamentoObra.js'
import { curvaS, estiloDoAvanco, executadoNaoExecutado, executadoXProjetado, pctProjetado, pendenciasDaLigacao, pesoNaTarefa, situacaoDoDesvio, situacaoNoAvanco } from '../src/lib/project.js'
import { custosDaPeca } from '../src/lib/orcamentoModelo.js'
import { lerIfc } from '../src/lib/ifc.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const modelo = lerIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'))
const terreo = modelo.pavimentos.find((p) => p.nome === 'Térreo').id
const laje = modelo.elementos.find((e) => e.tipo === 'laje' && e.pavimentoId === terreo)
const pilar = modelo.elementos.find((e) => e.tipo === 'pilar' && e.pavimentoId === terreo)
const hoje = '2026-11-29'

conferir('início obrigatório; término antes do início recusado', [validarExecucaoPeca({ inicio: '' }), validarExecucaoPeca({ inicio: '2026-11-10', fim: '2026-11-01' }), validarExecucaoPeca({ inicio: '2026-11-10', fim: '' })],
  ['Escolha a data de início.', 'O término não pode ser antes do início.', null])
conferir('situação: concluída, atrasada, em andamento, pendente', [
  situacaoDaPeca({ inicio: '2026-11-01', fim: '2026-11-05' }, { fim: '2026-11-01' }, hoje),
  situacaoDaPeca({ inicio: '2026-11-01' }, { fim: '2026-11-20' }, hoje),
  situacaoDaPeca({ inicio: '2026-11-01' }, { fim: '2026-12-20' }, hoje),
  situacaoDaPeca(null, null, hoje),
], ['concluido', 'atrasado', 'andamento', 'pendente'])
conferir('medição concluída conta como pronta', situacaoDaPeca(null, { fim: '2026-11-01' }, hoje, { medicaoConcluida: true }), 'concluido')
conferir('dias de trabalho contam o primeiro e o último', [diasDeTrabalho('2026-11-02', '2026-11-04'), diasDeTrabalho('2026-11-02', null)], [3, null])

const feitas = new Set([laje.guid])
const porPecas = percentualExecutado(modelo.elementos, (e) => feitas.has(e.guid))
const comGuid = modelo.elementos.filter((e) => e.guid).length
conferir('sem orçamento, % por peças', [porPecas.base, porPecas.feitas, porPecas.total, porPecas.pct], ['pecas', 1, comGuid, Math.round((1 / comGuid) * 1000) / 10])
const porCusto = percentualExecutado(modelo.elementos, (e) => feitas.has(e.guid), { [laje.id]: 750, [pilar.id]: 250 })
conferir('com orçamento, % pelo custo', [porCusto.base, porCusto.pct, porCusto.valorFeito, porCusto.valorTotal], ['custo', 75, 750, 1000])
conferir('obra vazia não divide por zero', percentualExecutado([], () => true).pct, 0)
conferir('contagem por situação', contarPorSituacao([laje, pilar, { guid: null }], (e) => (e === laje ? 'concluido' : 'pendente')), { concluido: 1, andamento: 0, atrasado: 0, pendente: 1 })

// Custo da peça separado em material e mão de obra (para a Medição)
const orc = { itens: [{ id: 'c', descricao: 'Concreto', unidade: 'm³', material: 400, maoDeObra: 100 }, { id: 'f', descricao: 'Forma', unidade: 'm²', material: '30', maoDeObra: '50' }], pecas: { [laje.guid]: ['c', 'f'] } }
const c = custosDaPeca(orc, laje)
const cent = (v) => Math.round(v * 100) / 100
conferir('custo da peça: material e mão de obra', [c.material, c.maoDeObra, c.total], [cent(laje.volume * 400 + laje.area * 30), cent(laje.volume * 100 + laje.area * 50), cent(laje.volume * 500 + laje.area * 80)])
conferir('peça sem item custa zero', custosDaPeca(orc, pilar), { material: 0, maoDeObra: 0, total: 0 })
conferir('dado do IFC não se altera: o volume digitado não muda o custo', custosDaPeca({ ...orc, medidas: { [laje.guid]: { volume: 10, area: 0 } } }, laje), c)
conferir('volume digitado vale na peça sem volume no IFC', custosDaPeca({ ...orc, medidas: { [laje.guid]: { volume: 10, area: 0 } } }, { ...laje, volume: null, area: null }), { material: 4000, maoDeObra: 1000, total: 5000 })

// Data real de término: acompanhamento primeiro, senão a concretagem concluída da medição
const parede = modelo.elementos.find((e) => e.tipo === 'parede' && e.guid)
const fimReal = fimRealDasPecas(modelo.elementos,
  [{ guid: laje.guid, inicio: '2026-11-01', fim: '2026-11-08' }],
  [{ guid: pilar.guid, servico: 'Armação', inicio: '2026-11-01', fim: '2026-11-03', concluida: true }, { guid: pilar.guid, servico: 'Concretagem', inicio: '2026-11-04', fim: '2026-11-05', concluida: true },
    { guid: parede.guid, servico: 'Execução', inicio: '2026-11-04', fim: null, concluida: false }])
conferir('fim real: acompanhamento, concretagem concluída; parede em execução fica de fora', fimReal, { [pilar.id]: '2026-11-05', [laje.id]: '2026-11-08' })
conferir('só a armação concluída não termina a peça', fimRealDasPecas([pilar], [], [{ guid: pilar.guid, servico: 'Armação', inicio: '2026-11-01', fim: '2026-11-03', concluida: true }]), {})

// Curva S: previsto pelo cronograma, real pelo que terminou, nada no futuro
const planejadas = { [laje.id]: { inicio: '2026-11-01', fim: '2026-11-10' }, [pilar.id]: { inicio: '2026-11-11', fim: '2026-11-20' } }
const custoPeca = { [laje.id]: 1000, [pilar.id]: 500 }
const curva = curvaS({ semanas: ['2026-11-05', '2026-11-12', '2026-11-26', '2026-12-03'], elementos: [laje, pilar], pecas: planejadas, precos: {}, custoPeca, fimReal: { [laje.id]: '2026-11-08' }, hoje: '2026-11-29' })
conferir('curva S: previsto acumula pelo término planejado', curva.pontos.map((p) => p.previsto), [0, 1000, 1500, 1500])
conferir('curva S: real acumula pelo término real e para em hoje', curva.pontos.map((p) => p.real), [0, 1000, 1000, null])
conferir('curva S: total do que está no cronograma', curva.total, 1500)

// Executado × projetado
conferir('projetado pelo prazo: antes, no meio (5 de 10 dias), depois', [pctProjetado('2026-11-01', '2026-11-10', '2026-10-30'), pctProjetado('2026-11-01', '2026-11-10', '2026-11-05'), pctProjetado('2026-11-01', '2026-11-10', '2026-11-10')], [0, 50, 100])
conferir('situação pelo desvio com 5 pontos de folga', [situacaoDoDesvio(6), situacaoDoDesvio(-2), situacaoDoDesvio(-5)], ['adiantada', 'no_prazo', 'atrasada'])
conferir('início real: acompanhamento primeiro, senão a medição', inicioRealDasPecas([laje, pilar], [{ guid: laje.guid, inicio: '2026-11-03' }], [{ guid: laje.guid, inicio: '2026-11-01' }, { guid: pilar.guid, inicio: '2026-11-04' }]), { [laje.id]: '2026-11-03', [pilar.id]: '2026-11-04' })
const projX = { tarefas: [
  { uid: 't1', nome: 'Lajes', acima: [], inicio: '2026-11-01', fim: '2026-11-10' },
  { uid: 't2', nome: 'Pilares', acima: [], inicio: '2026-11-11', fim: '2026-11-20' },
  { uid: 't3', nome: 'Pintura', acima: [], inicio: '2026-11-01', fim: '2026-11-04' },
] }
const ligX = [{ uid: 't1', pecas: [laje.id] }, { uid: 't2', pecas: [pilar.id] }, { uid: 't3', pecas: [] }]
const pecasX = { [laje.id]: { inicio: '2026-11-01', fim: '2026-11-10' }, [pilar.id]: { inicio: '2026-11-11', fim: '2026-11-20' } }
const ep = executadoXProjetado({ projeto: projX, ligacoes: ligX, elementos: [laje, pilar], pecas: pecasX, precos: {}, custoPeca: { [laje.id]: 750, [pilar.id]: 250 }, inicioReal: { [laje.id]: '2026-11-02' }, fimReal: { [laje.id]: '2026-11-09' }, data: '2026-11-15' })
conferir('obra: projetado pelo custo (laje inteira + metade do pilar), executado (laje)', [ep.obra.projetado, ep.obra.executado, ep.obra.desvio, ep.obra.situacao], [87.5, 75, -12.5, 'atrasada'])
conferir('tarefas: projetado, executado, datas reais e situação', ep.tarefas.map((x) => [x.nome, x.projetado, x.executado, x.inicioReal, x.fimReal, x.situacao]),
  [['Lajes', 100, 100, '2026-11-02', '2026-11-09', 'no_prazo'], ['Pintura', 100, null, null, null, null], ['Pilares', 50, 0, null, null, 'atrasada']])
conferir('o que termina depois da data ainda não conta como executado', executadoXProjetado({ projeto: projX, ligacoes: ligX, elementos: [laje, pilar], pecas: pecasX, precos: {}, custoPeca: { [laje.id]: 750, [pilar.id]: 250 }, fimReal: { [laje.id]: '2026-11-09' }, data: '2026-11-05' }).obra.executado, 0)
conferir('nada marcado: 0% executado, tudo não executado, atraso = previsto', executadoNaoExecutado({ executado: 0, projetado: 45.1 }), { executado: 0, naoExecutado: 100, previsto: 45.1, atraso: 45.1, adiantado: 0 })
conferir('adiantado não tem atraso', executadoNaoExecutado({ executado: 30, projetado: 20.4 }), { executado: 30, naoExecutado: 70, previsto: 20.4, atraso: 0, adiantado: 9.6 })
conferir('o % do arquivo não entra: sem término marcado, executado 0', executadoXProjetado({ projeto: projX, ligacoes: ligX, elementos: [laje, pilar], pecas: pecasX, precos: {}, custoPeca: { [laje.id]: 750, [pilar.id]: 250 }, data: '2026-11-15' }).obra.executado, 0)

// Avanço do cronograma no 3D
const plano = { inicio: '2026-11-10', fim: '2026-11-20' }
const sit = (o) => situacaoNoAvanco({ planejado: plano, hoje: '2026-11-29', ...o })
conferir('situação no avanço', [
  sit({ fimReal: '2026-11-18', data: '2026-11-25' }),
  sit({ inicioReal: '2026-11-12', data: '2026-11-15' }),
  sit({ inicioReal: '2026-11-12', data: '2026-11-25' }),
  sit({ data: '2026-11-25' }),
  sit({ data: '2026-11-15' }),
  sit({ data: '2026-11-01' }),
  sit({ data: '2026-12-25' }),
  situacaoNoAvanco({ data: '2026-11-15', hoje: '2026-11-29' }),
], ['executado', 'andamento', 'atrasado', 'atrasado', 'programado', 'futuro', 'pronto_no_plano', 'sem_tarefa'])
conferir('o que termina depois da data ainda não está executado', sit({ inicioReal: '2026-11-12', fimReal: '2026-11-19', data: '2026-11-15' }), 'andamento')
conferir('cores: executado sólido, futuro amarelo meio apagado, pronto no plano com a cor do modelo', [estiloDoAvanco('executado').opacidade, estiloDoAvanco('futuro').opacidade, estiloDoAvanco('pronto_no_plano')], [1, 0.45, null])
conferir('cores do 4D: verde, laranja, amarelo (próxima e vinculada), vermelho', ['executado', 'andamento', 'programado', 'futuro', 'atrasado'].map((s) => estiloDoAvanco(s).cor), ['#3BDC6C', '#FF8A1F', '#F5C518', '#F5C518', '#FF5A52'])
const ligP = [{ uid: 't1', pecas: [laje.id, pilar.id] }]
conferir('peso na tarefa pelo custo', pesoNaTarefa({ ligacoes: ligP, elementos: [laje, pilar], precos: {}, custoPeca: { [laje.id]: 750, [pilar.id]: 250 }, uid: 't1', id: pilar.id }), { pct: 25, base: 'custo', pecas: 2, custo: 250 })
conferir('sem custo, pela quantidade de peças; peça fora da tarefa: null', [pesoNaTarefa({ ligacoes: ligP, elementos: [laje, pilar], precos: {}, custoPeca: {}, uid: 't1', id: laje.id }).pct, pesoNaTarefa({ ligacoes: ligP, elementos: [laje, pilar], precos: {}, uid: 't2', id: laje.id })], [50, null])

// Andamento por andar: só os andares com peças ligadas, de baixo para cima
const segundo = modelo.elementos.find((e) => e.guid && e.pavimentoId && e.pavimentoId !== terreo)
const ligadasA = new Set([laje.id, pilar.id, segundo.id])
const porAndar = andamentoPorAndar(modelo.elementos, modelo.pavimentos, ligadasA, (e) => (e === laje ? 'concluido' : e === pilar ? 'andamento' : 'pendente'))
conferir('andamento por andar', porAndar.map((l) => [l.nome, l.total, l.concluidas, l.andamento, l.pct]), [['Térreo', 2, 1, 1, 50], [modelo.pavimentos.find((p) => p.id === segundo.pavimentoId).nome, 1, 0, 0, 0]])
conferir('sem nada ligado, nenhum andar', andamentoPorAndar(modelo.elementos, modelo.pavimentos, new Set(), () => 'pendente'), [])

// Integração: o que falta ligar
const projetoP = { tarefas: [
  { uid: '1', nome: 'Resumo', resumo: true, inicio: '2026-11-01' },
  { uid: '2', nome: 'Lajes', inicio: '2026-11-01' },
  { uid: '3', nome: 'Pintura', inicio: '2026-12-01' },
  { uid: '4', nome: 'Entrega', marco: true, inicio: '2026-12-20' },
] }
const pend = pendenciasDaLigacao(projetoP, [{ uid: '2', pecas: [laje.id] }, { uid: '3', pecas: [] }], { elementos: [laje, pilar] })
conferir('integração: tarefa sem peça (sem resumo nem marco), peça sem tarefa e %', [pend.tarefas, pend.tarefasSemPeca.map((x) => x.nome), pend.pecasSemTarefa.map((e) => e.id), pend.pct], [2, ['Pintura'], [pilar.id], 50])

// Camada de dados
const dados = await import('../src/lib/dados.js')
dados.definirUsuarioAtual((await dados.entrarComoDemo('cliente')).data); dados.definirObraAtual('o1')
conferir('cliente não marca execução', (await dados.marcarExecucaoPeca([laje.guid], { inicio: '2026-11-02' })).erro, 'Só o engenheiro e a equipe de campo marcam o andamento da obra.')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
const r1 = await dados.marcarExecucaoPeca([laje.guid, pilar.guid], { inicio: '2026-11-02' })
conferir('marca início em várias peças', r1.data.map((x) => [x.guid, x.inicio, x.fim]), [[laje.guid, '2026-11-02', null], [pilar.guid, '2026-11-02', null]])
conferir('término antes do início é recusado', (await dados.marcarExecucaoPeca([laje.guid], { inicio: '2026-11-05', fim: '2026-11-01' })).erro, 'O término não pode ser antes do início.')
conferir('marca término', (await dados.marcarExecucaoPeca([laje.guid], { inicio: '2026-11-02', fim: '2026-11-06' })).data.find((x) => x.guid === laje.guid).fim, '2026-11-06')
conferir('datas vazias limpam a peça', (await dados.marcarExecucaoPeca([pilar.guid], { inicio: '', fim: '' })).data.length, 1)
conferir('peça estranha é recusada', (await dados.marcarExecucaoPeca(['x'], { inicio: '2026-11-02' })).erro, 'Peça inválida.')
// Concluir várias mantendo o início de cada uma; "não concluída" tira só o término
await dados.marcarExecucaoPeca([pilar.guid], { inicio: '2026-11-03' })
const lote = await dados.marcarExecucaoPeca([laje.guid, pilar.guid, segundo.guid], { fim: '2026-11-10', manterInicio: true })
const porG = Object.fromEntries(lote.data.map((x) => [x.guid, [x.inicio, x.fim]]))
conferir('concluir em lote: cada peça guarda o início que tinha; sem início, usa o término', [porG[laje.guid], porG[pilar.guid], porG[segundo.guid]], [['2026-11-02', '2026-11-10'], ['2026-11-03', '2026-11-10'], ['2026-11-10', '2026-11-10']])
const desfaz = await dados.marcarExecucaoPeca([pilar.guid], { fim: null, manterInicio: true })
conferir('não concluída: tira o término e mantém o início', desfaz.data.find((x) => x.guid === pilar.guid), { guid: pilar.guid, inicio: '2026-11-03', horaInicio: null, fim: null, horaFim: null, m3: null, m3Solicitado: null, aco: null, por: desfaz.data.find((x) => x.guid === pilar.guid).por })
conferir('término inválido em lote é recusado', (await dados.marcarExecucaoPeca([pilar.guid], { fim: '10/11', manterInicio: true })).erro, 'Data de término inválida.')
dados.definirObraAtual('o2')
conferir('outra obra não vê o andamento', (await dados.listarExecucaoObra()).data.length, 0)

// Tarefa fora do orçamento (sem custo) não fica em 0% quando as peças dela terminam.
{
  const P2 = await import('../src/lib/project.js')
  const els = [{ id: 'a', guid: 'A'.repeat(22), tipo: 'pilar', volume: 1 }, { id: 'b', guid: 'B'.repeat(22), tipo: 'porta', volume: 0 }]
  const proj = { tarefas: [{ uid: 1, nome: 'Estrutura', acima: [], inicio: '2026-11-01', fim: '2026-11-10' }, { uid: 2, nome: 'Portas', acima: [], inicio: '2026-11-01', fim: '2026-11-10' }] }
  const lig = [{ uid: 1, pecas: ['a'] }, { uid: 2, pecas: ['b'] }]
  const pcs = { a: { inicio: '2026-11-01', fim: '2026-11-10' }, b: { inicio: '2026-11-01', fim: '2026-11-10' } }
  const ep = P2.executadoXProjetado({ projeto: proj, ligacoes: lig, elementos: els, pecas: pcs, precos: {}, custoPeca: { a: 100 }, fimReal: { b: '2026-11-05' }, data: '2026-11-30' })
  conferir('tarefa sem custo conta pelas peças', ep.tarefas.find((x) => x.nome === 'Portas').executado, 100)
}

console.log(`${ok}/${tot} — acompanhamento da obra peça por peça`)
process.exit(ok === tot ? 0 : 1)
