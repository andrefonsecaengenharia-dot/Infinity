// MS Project (XML) ligado ao IFC: leitura, ligação pelo nome, 4D por peça.
import { readFileSync } from 'node:fs'
import {
  custoAteData, custoPorTarefa, cronogramaDasPecas, ligarTarefas, lerProjectXml, normalizar, pavimentoCitado,
  companheirasDaPeca, desvioDaTarefa, fotografarLinhaDeBase, linhaDeBaseDoArquivo, resumoDaLigacao, semanasDoProjeto, trocarCronograma, situacaoPeloProject, tarefasDaPeca, tarefasNaData, tiposCitados, SEM_PAVIMENTO,
} from '../src/lib/project.js'
import { lerIfc } from '../src/lib/ifc.js'
import { precosPadrao } from '../src/lib/orcamento4d.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// Leitura do XML
const xml = (tarefas) => `<?xml version="1.0"?><Project xmlns="http://schemas.microsoft.com/project"><Title>Obra &amp; Cia</Title><Tasks>
<Task><UID>0</UID><Name>Resumo do projeto</Name><OutlineLevel>0</OutlineLevel><Summary>1</Summary></Task>${tarefas}</Tasks></Project>`
const t1 = `<Task><UID>1</UID><ID>1</ID><Name>Estrutura</Name><WBS>1</WBS><OutlineNumber>1</OutlineNumber><OutlineLevel>1</OutlineLevel><Start>2026-09-01T08:00:00</Start><Finish>2026-09-30T17:00:00</Finish><PercentComplete>50</PercentComplete><Summary>1</Summary></Task>
<Task><UID>2</UID><ID>2</ID><Name>Lajes do 2º pavimento</Name><WBS>1.1</WBS><OutlineNumber>1.1</OutlineNumber><OutlineLevel>2</OutlineLevel><Start>2026-09-01T08:00:00</Start><Finish>2026-09-10T17:00:00</Finish><PercentComplete>100</PercentComplete><Summary>0</Summary>
<Baseline><Number>0</Number><Start>2020-01-01T08:00:00</Start><Finish>2020-01-02T08:00:00</Finish></Baseline>
<PredecessorLink><PredecessorUID>9</PredecessorUID><Type>1</Type></PredecessorLink></Task>
<Task><UID>3</UID><Name></Name><OutlineLevel>1</OutlineLevel><IsNull>1</IsNull></Task>`
const p1 = lerProjectXml(xml(t1))
conferir('nome do projeto com &amp; decodificado', p1.nome, 'Obra & Cia')
conferir('pula o resumo do projeto e a linha em branco', p1.tarefas.map((t) => t.uid), ['1', '2'])
conferir('a data é a da tarefa, não a da linha de base', [p1.tarefas[1].inicio, p1.tarefas[1].fim], ['2026-09-01', '2026-09-10'])
conferir('lê %, resumo, predecessora e o caminho acima', [p1.tarefas[1].pct, p1.tarefas[0].resumo, p1.tarefas[1].predecessoras, p1.tarefas[1].acima], [100, true, ['9'], ['Estrutura']])
conferir('início e fim do projeto', [p1.inicio, p1.fim], ['2026-09-01', '2026-09-30'])
let erro = null
try { lerProjectXml('<html>planilha</html>') } catch (e) { erro = e.message }
conferir('arquivo que não é do Project avisa como salvar', erro?.startsWith('Este arquivo não parece um cronograma do MS Project em XML.'), true)
erro = null
try { lerProjectXml(xml('')) } catch (e) { erro = e.message }
conferir('Project sem tarefas avisa', erro, 'O XML do Project abriu, mas não tem nenhuma tarefa.')

// Pavimento e tipo pelo nome
conferir('normaliza acento e ordinal', normalizar('Lajes do 2º  Pavimento'), 'lajes do 2 pavimento')
conferir('pavimentos citados de vários jeitos', ['Térreo', '1o pavimento', '10º andar', 'Pav. 3', 'Laje do 2 pvto', 'Cobertura', '2º Subsolo', 'Instalações'].map(pavimentoCitado), ['t', '1', '10', '3', '2', 'cob', 'sub2', null])
conferir('código do nível (TQS/Project): Laje G1, L27, PAV. L5, G 0', ['Laje G1', 'Laje L27', 'PAV. L5', 'G 0', 'G1 - Garagem'].map(pavimentoCitado), ['g1', 'l27', 'l5', 'g0', 'g1'])
{
  const modeloG = { pavimentos: [{ id: 'p0', nome: 'G0' }, { id: 'p1', nome: 'G1' }], elementos: [{ id: 'a', tipo: 'pilar', pavimentoId: 'p1' }, { id: 'b', tipo: 'viga', pavimentoId: 'p1' }, { id: 'c', tipo: 'laje', pavimentoId: 'p1' }, { id: 'd', tipo: 'laje', pavimentoId: 'p0' }] }
  const projG = { tarefas: [{ uid: 1, nome: 'Laje G1', resumo: true, acima: [] }, { uid: 2, nome: 'Pilares, (Forma/Armação/Concretagem).', acima: ['Laje G1'] }, { uid: 3, nome: 'Concretagem', acima: ['Laje G1'] }] }
  conferir('"Laje G1": pilares nos pilares do G1; concretagem na laje e nas vigas do G1', ligarTarefas(projG, modeloG).map((l) => [l.uid, l.pecas]), [[2, ['a']], [3, ['b', 'c']]])
}
conferir('tipos citados', ['Pilares e vigas', 'Alvenaria de vedação', 'Esquadrias', 'Estrutura', 'Pintura'].map(tiposCitados), [['pilar', 'viga'], ['parede'], ['porta', 'janela'], ['pilar', 'viga', 'laje'], []])

// Ligação com o IFC de exemplo
const modelo = lerIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'))
const projeto = lerProjectXml(readFileSync(new URL('../public/exemplo-cronograma.xml', import.meta.url), 'utf8'))
const lig = ligarTarefas(projeto, modelo)
conferir('exemplo: 21 de 23 tarefas e 94 de 95 peças ligam sozinhas', resumoDaLigacao(lig, modelo), { tarefas: 23, tarefasLigadas: 21, pecas: 95, pecasLigadas: 94 })
const nomeDe = (uid) => projeto.tarefas.find((t) => t.uid === uid).nome
conferir('"Pilares" pega o pavimento do resumo acima', lig.filter((l) => nomeDe(l.uid) === 'Pilares').map((l) => l.pecas.length), [6, 6, 6, 6])
conferir('marco e resumo não entram na ligação', lig.some((l) => ['Entrega da obra', 'Estrutura'].includes(nomeDe(l.uid))), false)
const eletrica = lig.find((l) => nomeDe(l.uid) === 'Instalações elétricas')
conferir('tarefa sem pavimento nem tipo fica sem peças', [eletrica.pavimentoId, eletrica.pecas.length], [null, 0])
const guarda = projeto.tarefas.find((t) => t.nome === 'Instalações elétricas').uid
const ajustado = ligarTarefas(projeto, modelo, { [guarda]: { pavimentoId: SEM_PAVIMENTO, tipos: ['guarda_corpo'] } })
conferir('ajuste à mão liga a peça sem pavimento', [ajustado.find((l) => l.uid === guarda).pecas.length, ajustado.find((l) => l.uid === guarda).origem, resumoDaLigacao(ajustado, modelo).pecasLigadas], [1, 'manual', 95])
const terreoId = modelo.pavimentos.find((p) => p.nome === 'Térreo').id
const lajes2 = projeto.tarefas.find((t) => t.nome === 'Pilares' && t.acima.includes('2º Pavimento')).uid
conferir('ajuste à mão troca o pavimento', ligarTarefas(projeto, modelo, { [lajes2]: { pavimentoId: terreoId, tipos: ['pilar'] } }).find((l) => l.uid === lajes2).pecas.every((id) => modelo.elementos.find((e) => e.id === id).pavimentoId === terreoId), true)

// Ligação clicando na peça: ganha da automática
const pilarT = modelo.elementos.find((e) => e.tipo === 'pilar' && e.pavimentoId === terreoId)
const pilarTerreo = pilarT.id
const guidPilar = pilarT.guid
const uidPilaresT = lig.find((l) => l.pecas.includes(pilarTerreo)).uid
const uidEletr = projeto.tarefas.find((t) => t.nome === 'Instalações elétricas').uid
const comPeca = ligarTarefas(projeto, modelo, {}, { [guidPilar]: [uidEletr] })
conferir('peça ligada à mão sai da tarefa automática e entra na escolhida', [tarefasDaPeca(comPeca, pilarTerreo), comPeca.find((l) => l.uid === uidPilaresT).pecas.length], [[uidEletr], 5])
conferir('integradas junto: as das mesmas tarefas, sem repetir e sem a própria', companheirasDaPeca([{ uid: 1, pecas: ['a', 'b'] }, { uid: 2, pecas: ['a', 'b', 'c'] }, { uid: 3, pecas: ['d'] }], 'a'), ['b', 'c'])
conferir('peça sem tarefa não tem companheiras', companheirasDaPeca([{ uid: 1, pecas: ['b'] }], 'a'), [])
conferir('peça em duas tarefas escolhidas', tarefasDaPeca(ligarTarefas(projeto, modelo, {}, { [guidPilar]: [uidPilaresT, uidEletr] }), pilarTerreo).sort(), [uidPilaresT, uidEletr].sort())
conferir('lista vazia tira a peça de todas as tarefas', tarefasDaPeca(ligarTarefas(projeto, modelo, {}, { [guidPilar]: [] }), pilarTerreo), [])
// IFC revisado: o Revit exportou de novo e todos os números internos (#) mudaram
const revisado = { ...modelo, elementos: modelo.elementos.map((e) => ({ ...e, id: `#9${e.id.slice(1)}` })) }
conferir('ligação à mão sobrevive ao IFC exportado de novo (pelo GlobalId)', tarefasDaPeca(ligarTarefas(projeto, revisado, {}, { [guidPilar]: [uidEletr] }), `#9${pilarTerreo.slice(1)}`), [uidEletr])
conferir('peça que saiu do modelo é ignorada', ligarTarefas(projeto, modelo, {}, { AAAAAAAAAAAAAAAAAAAAAA: [uidEletr] }).find((l) => l.uid === uidEletr).pecas.length, 0)
conferir('as outras peças não mudam', ligarTarefas(projeto, modelo, {}, { [guidPilar]: [] }).reduce((s, l) => s + l.pecas.length, 0), lig.reduce((s, l) => s + l.pecas.length, 0) - 1)

// O 4D por peça
const pecas = cronogramaDasPecas(projeto, lig)
const lajeTerreo = modelo.elementos.find((e) => e.tipo === 'laje' && e.pavimentoId === terreoId).id
conferir('laje do térreo: datas e % da tarefa dela', pecas[lajeTerreo], { inicio: '2026-09-14', fim: '2026-09-20', tarefas: [lig.find((l) => l.pecas.includes(lajeTerreo)).uid], pct: 100 })
const duasTarefas = cronogramaDasPecas({ tarefas: [{ uid: 'a', inicio: '2026-01-05', fim: '2026-01-09', pct: 100 }, { uid: 'b', inicio: '2026-01-12', fim: '2026-01-20', pct: 0 }] },
  [{ uid: 'a', pecas: ['#x'] }, { uid: 'b', pecas: ['#x'] }])
conferir('peça com duas tarefas: da primeira à última, % médio', duasTarefas['#x'], { inicio: '2026-01-05', fim: '2026-01-20', tarefas: ['a', 'b'], pct: 50 })

const hoje = '2026-11-28'
conferir('situação pelo Project', [
  { inicio: '2026-09-01', fim: '2026-09-10', pct: 100 }, { inicio: '2026-11-01', fim: '2026-11-20', pct: 60 },
  { inicio: '2026-11-20', fim: '2026-12-20', pct: 0 }, { inicio: '2026-11-25', fim: '2026-12-20', pct: 30 }, { inicio: '2027-01-01', fim: '2027-01-10', pct: 0 },
].map((p) => situacaoPeloProject(p, hoje)), ['concluido', 'atrasado', 'atrasado', 'andamento', 'pendente'])

const semanas = semanasDoProjeto(projeto)
conferir('semanas do início ao fim, sem pular o último dia', [semanas[0], semanas[1], semanas.at(-1)], ['2026-08-03', '2026-08-10', '2027-03-01'])
conferir('custo até antes de tudo é zero e no fim é o das peças ligadas', [custoAteData(modelo.elementos, pecas, precosPadrao(), '2026-08-01'), custoAteData(modelo.elementos, pecas, precosPadrao(), '2027-03-01') > 0], [0, true])
conferir('tarefas em andamento numa data', tarefasNaData(projeto, '2026-12-01').map((t) => t.nome), ['Vigas', 'Alvenaria do 2º pavimento', 'Instalações elétricas'])

// Cores no 3D
const pecaX = duasTarefas['#x']

// 5D: custo por tarefa
const precos = precosPadrao()
const c5 = custoPorTarefa(lig, modelo.elementos, precos)
const somaTarefas = Object.values(c5.tarefas).reduce((s, v) => s + v, 0)
conferir('custo das tarefas + o que não tem tarefa = custo total do IFC', Math.abs(somaTarefas + c5.semTarefa - c5.total) <= Object.keys(c5.tarefas).length, true)
conferir('lajes do térreo custam o volume × o preço do m³', c5.tarefas[lig.find((l) => l.pecas.includes(lajeTerreo)).uid], Math.round(modelo.elementos.find((e) => e.id === lajeTerreo).volume * precos.laje))
const dividido = custoPorTarefa([{ uid: 'a', pecas: [lajeTerreo] }, { uid: 'b', pecas: [lajeTerreo] }], modelo.elementos, precos)
conferir('peça em duas tarefas: custo dividido, sem contar duas vezes', [dividido.tarefas.a + dividido.tarefas.b, dividido.tarefas.a], [Math.round(modelo.elementos.find((e) => e.id === lajeTerreo).volume * precos.laje), dividido.tarefas.b])
conferir('tarefa sem peças custa zero', c5.tarefas[eletrica.uid], 0)

// Linha de base e reprogramação
conferir('lê a linha de base 0 do Project', projeto.tarefas.filter((t) => t.nome === 'Vigas').map((t) => [t.baseFim, t.fim]).at(-1), ['2026-11-29', '2026-12-06'])
const baseArq = linhaDeBaseDoArquivo(projeto)
conferir('desvio: 3º pavimento atrasou 7 dias, térreo no prazo', [desvioDaTarefa(projeto, projeto.tarefas.find((t) => t.nome === 'Vigas' && t.acima.includes('3º Pavimento')), baseArq), desvioDaTarefa(projeto, projeto.tarefas.find((t) => t.nome === 'Vigas' && t.acima.includes('Térreo')), baseArq)], [7, 0])
conferir('sem base, sem desvio', desvioDaTarefa(projeto, projeto.tarefas[1], null), null)
conferir('arquivo sem linha de base', linhaDeBaseDoArquivo({ ...p1, tarefas: p1.tarefas.map((x) => ({ ...x, baseInicio: null, baseFim: null })) }), null)
const foto = fotografarLinhaDeBase(projeto, '2026-11-28')
conferir('fotografar a base guarda as datas de agora', [foto.origem, foto.data, foto.tarefas[`uid:${projeto.tarefas[1].uid}`]], ['app', '2026-11-28', { inicio: projeto.tarefas[1].inicio, fim: projeto.tarefas[1].fim }])
const anterior = { projeto: { ...projeto, tarefas: projeto.tarefas.map((x) => ({ ...x, baseInicio: null, baseFim: null })) }, ajustes: { [uidEletr]: { pavimentoId: null, tipos: [] }, '999': { pavimentoId: null, tipos: [] } }, pecas: { [guidPilar]: [uidEletr, '999'] }, linhaDeBase: foto }
const semBaseNoArquivo = { ...projeto, tarefas: projeto.tarefas.map((x) => ({ ...x, baseInicio: null, baseFim: null })) }
conferir('reprogramação sem base no arquivo mantém a base guardada e os ajustes das tarefas que existem', trocarCronograma(anterior, semBaseNoArquivo), { ajustes: { [uidEletr]: { pavimentoId: null, tipos: [] } }, pecas: { [guidPilar]: [uidEletr] }, linhaDeBase: foto })
conferir('arquivo com base própria: vale a do arquivo', trocarCronograma(anterior, projeto).linhaDeBase.origem, 'arquivo')
conferir('primeiro cronograma: nada para manter', trocarCronograma(undefined, semBaseNoArquivo), { ajustes: {}, pecas: {}, linhaDeBase: null })
conferir('PDF não herda ajustes do XML', trocarCronograma(anterior, { ...semBaseNoArquivo, fonte: 'pdf' }).ajustes, {})

// Camada de dados: só o engenheiro, um cronograma por obra, ajuste guardado
const dados = await import('../src/lib/dados.js')
const textoXml = readFileSync(new URL('../public/exemplo-cronograma.xml', import.meta.url), 'utf8')
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data); dados.definirObraAtual('o1')
conferir('equipe de campo não carrega cronograma', (await dados.importarProject(textoXml, 'x.xml')).erro, 'Só o engenheiro carrega o cronograma.')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
conferir('arquivo errado volta com a explicação', (await dados.importarProject('<planilha/>', 'x.xml')).erro.startsWith('Este arquivo não parece'), true)
conferir('engenheiro carrega', (await dados.importarProject(textoXml, 'meu.xml')).data.projeto.tarefas.length, 32)
dados.definirObraAtual('o2')
conferir('a outra obra não vê o cronograma', (await dados.obterProject()).data, null)
dados.definirObraAtual('o1')
const uidEletrica = projeto.tarefas.find((t) => t.nome === 'Instalações elétricas').uid
await dados.ajustarLigacao(uidEletrica, { pavimentoId: SEM_PAVIMENTO, tipos: ['guarda_corpo'] })
conferir('ajuste fica guardado', (await dados.obterProject()).data.ajustes[uidEletrica], { pavimentoId: SEM_PAVIMENTO, tipos: ['guarda_corpo'] })
await dados.ajustarLigacao(uidEletrica, null)
conferir('desfazer o ajuste volta ao automático', (await dados.obterProject()).data.ajustes, {})
conferir('não ajusta tarefa de resumo', (await dados.ajustarLigacao(projeto.tarefas.find((t) => t.resumo).uid, { pavimentoId: null, tipos: [] })).erro, 'Tarefa não encontrada no cronograma.')
conferir('peça ligada clicando fica guardada', (await dados.ligarPeca(guidPilar, [uidEletr])).data, { [guidPilar]: [uidEletr] })
conferir('não liga peça a tarefa que não existe', (await dados.ligarPeca(guidPilar, ['999'])).erro, 'Tarefa não encontrada no cronograma.')
conferir('não liga peça com nome estranho', (await dados.ligarPeca('drop table', [uidEletr])).erro, 'Peça inválida.')
conferir('null volta a peça ao automático', (await dados.ligarPeca(guidPilar, null)).data, {})
// O andar inteiro de uma vez: uma gravação só; se uma peça estiver errada, nenhuma entra.
const outrasGuids = modelo.elementos.filter((e) => e.guid && e.guid !== guidPilar).slice(0, 3).map((e) => e.guid)
const varias = await dados.ligarPecas([guidPilar, ...outrasGuids].map((guid) => ({ guid, uids: [uidEletr] })))
conferir('ligar várias de uma vez', [varias.erro, Object.keys(varias.data).length, Object.values(varias.data).every((u) => u[0] === uidEletr)], [null, 4, true])
conferir('uma peça errada recusa todas', [(await dados.ligarPecas([{ guid: guidPilar, uids: [] }, { guid: 'x', uids: [uidEletr] }])).erro, (await dados.obterProject()).data.pecas[guidPilar]], ['Peça inválida.', [uidEletr]])
conferir('lista vazia é recusada', (await dados.ligarPecas([])).erro, 'Escolha as peças.')
const desl = await dados.ligarPecas([guidPilar, ...outrasGuids].map((guid) => ({ guid, uids: [] })))
conferir('desligar o andar: todas as peças ficam sem tarefa numa gravação só', [desl.erro, [guidPilar, ...outrasGuids].every((g) => desl.data[g]?.length === 0)], [null, true])
conferir('peça desligada não volta pela ligação do nome', (await dados.obterProject()).data.pecas[guidPilar], [])
await dados.ligarPecas([guidPilar, ...outrasGuids].map((guid) => ({ guid, uids: null })))
await dados.ligarPeca(guidPilar, [uidEletr])
await dados.importarProject(textoXml, 'versão 2.xml')
conferir('recarregar o cronograma mantém a peça ligada à mão', (await dados.obterProject()).data.pecas, { [guidPilar]: [uidEletr] })
conferir('salvar a linha de base de agora', (await dados.salvarLinhaDeBase()).data.origem, 'app')
await dados.removerProject()
conferir('remover tira o cronograma da obra', (await dados.obterProject()).data, null)

console.log(`${ok}/${tot} — MS Project ligado ao IFC`)
process.exit(ok === tot ? 0 : 1)
