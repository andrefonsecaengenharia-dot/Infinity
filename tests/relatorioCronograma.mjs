// Cronograma para fora: XML do MS Project (ida e volta), relatório Gantt e etapas por andar.
import { readFileSync } from 'node:fs'
import { cronogramaParaXml, diasUteis, htmlCronogramaGantt } from '../src/lib/relatorioCronograma.js'
import { lerProjectXml } from '../src/lib/project.js'
import { agendarTarefa, cronogramaVazio } from '../src/lib/cronogramaEdicao.js'
import { alternarEtapa, ETAPAS, etapaMarcada, etapasDoAndar, nomeDasEtapas, pecasDaEtapaNoAndar, pecasDosTiposNoAndar } from '../src/lib/etapasObra.js'
import { lerIfc } from '../src/lib/ifc.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

conferir('dias úteis: seg a sex, contando os dois dias; fim de semana fora', [diasUteis('2026-11-30', '2026-12-04'), diasUteis('2026-11-28', '2026-11-29'), diasUteis('2026-11-30', '2026-12-07'), diasUteis('2026-12-02', '2026-12-01')], [5, 0, 6, 0])

// Ida e volta com o cronograma de exemplo do Project
const original = lerProjectXml(readFileSync(new URL('../public/exemplo-cronograma.xml', import.meta.url), 'utf8'))
const xml = cronogramaParaXml(original, { titulo: 'Obra <teste>' })
const devolta = lerProjectXml(xml)
const resumo = (p) => p.tarefas.map((t) => [t.nome, t.estrutura, t.nivel, t.inicio, t.fim, t.pct, t.resumo, t.marco])
conferir('o XML exportado volta igual: nomes, EAP, níveis, datas, %, resumos e marcos', resumo(devolta), resumo(original))
conferir('predecessoras e linha de base vão junto', [devolta.tarefas.filter((t) => t.predecessoras.length).length, devolta.tarefas.filter((t) => t.baseInicio).length], [original.tarefas.filter((t) => t.predecessoras.length).length, original.tarefas.filter((t) => t.baseInicio).length])
conferir('título escapado e formato do Project', [xml.includes('<Title>Obra &lt;teste&gt;</Title>'), xml.includes('xmlns="http://schemas.microsoft.com/project"'), xml.includes('<Manual>1</Manual>')], [true, true, true])

// Cronograma montado no app (uids podem não ser números): também vira XML válido
let p = cronogramaVazio('X')
p = agendarTarefa(p, { grupo: '1º Pavimento', nome: 'Alvenaria · 1º Pavimento', inicio: '2026-12-01', fim: '2026-12-10' }).projeto
p = { ...p, tarefas: p.tarefas.map((t, i) => ({ ...t, uid: `a${i}` })) }
const doApp = lerProjectXml(cronogramaParaXml(p))
conferir('cronograma do app vira XML que o leitor abre', doApp.tarefas.map((t) => [t.nome, t.resumo, t.inicio, t.fim]), [['1º Pavimento', true, '2026-12-01', '2026-12-10'], ['Alvenaria · 1º Pavimento', false, '2026-12-01', '2026-12-10']])

// Relatório Gantt
const html = htmlCronogramaGantt({ obra: 'Obra <X>', projeto: original, hoje: original.tarefas.find((t) => t.inicio).inicio, geradoEm: '30/11/2026', executado: { [original.tarefas.find((t) => !t.resumo).uid]: 42.5 } })
conferir('relatório: cabeçalho escapado, uma linha por tarefa, barras, meses e % executado', [html.includes('Obra &lt;X&gt;'), (html.match(/<tr class=/g) ?? []).length, html.includes('class="barra'), html.includes('class="meses"'), html.includes('42,5%'), html.includes('A4 landscape')],
  [true, original.tarefas.length, true, true, true, true])
conferir('sem executado, sem a coluna', htmlCronogramaGantt({ obra: 'X', projeto: original, hoje: '2026-01-01', geradoEm: '' }).includes('% exec. 3D'), false)

// Etapas por andar
const modelo = lerIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'))
const terreo = modelo.pavimentos.find((p2) => p2.nome === 'Térreo').id
const est = pecasDaEtapaNoAndar(modelo.elementos, terreo, 'estrutura')
conferir('estrutura do térreo: pilares, vigas, lajes e escadas só do térreo', [est.length > 0, est.every((e) => ['pilar', 'viga', 'laje', 'escada'].includes(e.tipo) && e.pavimentoId === terreo)], [true, true])
conferir('etapas do andar só com as que têm peças', etapasDoAndar(modelo.elementos, terreo).every((e) => e.pecas > 0 && ETAPAS[e.id]), true)
// Várias etapas de uma vez
const pecaDe = (tipo, n) => ({ id: `#${n}`, guid: `g${n}`, tipo, pavimentoId: 'a' })
const andarA = [pecaDe('pilar', 1), pecaDe('pilar', 2), pecaDe('viga', 3), pecaDe('laje', 4), pecaDe('parede', 5), { ...pecaDe('laje', 6), pavimentoId: 'b' }]
const etA = etapasDoAndar(andarA, 'a')
const et = (id) => etA.find((e) => e.id === id)
const marcar = (...ids) => ids.reduce((t, id) => alternarEtapa(et(id), t), [])
const nomeA = (tipos) => nomeDasEtapas(etA, tipos, 'A')
conferir('pilares e lajes juntos: só as peças delas no andar', pecasDosTiposNoAndar(andarA, 'a', marcar('pilares', 'lajes')).map((e) => e.guid), ['g1', 'g2', 'g4'])
conferir('estrutura marca pilares, vigas e lajes; tirar as vigas deixa pilares e lajes', [['pilares', 'vigas', 'lajes'].every((id) => etapaMarcada(et(id), marcar('estrutura'))), etapaMarcada(et('estrutura'), marcar('estrutura', 'vigas')), marcar('estrutura', 'vigas')], [true, false, ['pilar', 'laje']])
conferir('nada marcado, nenhuma peça', pecasDosTiposNoAndar(andarA, 'a', []), [])
conferir('nome da tarefa das etapas', [nomeA(marcar('pilares', 'lajes')), nomeA(marcar('estrutura')), nomeA(marcar('pilares', 'lajes', 'alvenaria')), nomeA(marcar('todas')), nomeDasEtapas(etA, ['parede'], null)],
  ['Pilares e Lajes · A', 'Estrutura · A', 'Pilares, Lajes e Alvenaria · A', 'Todas as peças do andar · A', 'Alvenaria'])
const todasT = pecasDaEtapaNoAndar(modelo.elementos, terreo, 'todas')
conferir('todas: o andar inteiro, de todos os tipos, só do andar', [todasT.length, todasT.every((e) => e.pavimentoId === terreo)], [modelo.elementos.filter((e) => e.guid && e.pavimentoId === terreo).length, true])
conferir('todas soma as outras etapas do andar', todasT.length >= est.length && etapasDoAndar(modelo.elementos, terreo).some((e) => e.id === 'todas'), true)
conferir('etapa desconhecida não pega peça', pecasDaEtapaNoAndar(modelo.elementos, terreo, 'xyz'), [])

console.log(`${ok}/${tot} — cronograma para o MS Project e etapas por andar`)
process.exit(ok === tot ? 0 : 1)
