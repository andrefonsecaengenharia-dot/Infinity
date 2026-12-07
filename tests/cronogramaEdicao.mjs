// Editar o cronograma no app: criar, mudar e apagar tarefas, e começar do zero.
import { readFileSync } from 'node:fs'
import { agendarTarefa, apagarTarefa, criarTarefa, cronogramaVazio, editarTarefa, nomeSugerido, recalcularResumos, validarTarefa } from '../src/lib/cronogramaEdicao.js'
import { lerProjectXml } from '../src/lib/project.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// Validação
conferir('tarefa completa passa', validarTarefa({ nome: 'Pilares', inicio: '2026-12-01', fim: '2026-12-05', pct: 0 }), {})
conferir('sem nome e sem datas', Object.keys(validarTarefa({ nome: ' ', inicio: '', fim: '' })).sort(), ['fim', 'inicio', 'nome'])
conferir('término antes do início', validarTarefa({ nome: 'X', inicio: '2026-12-05', fim: '2026-12-01' }).fim, 'O término não pode ser antes do início.')
conferir('% fora de 0 a 100', validarTarefa({ nome: 'X', inicio: '2026-12-01', fim: '2026-12-01', pct: '120' }).pct, 'Use um número de 0 a 100.')
conferir('% com vírgula passa', validarTarefa({ nome: 'X', inicio: '2026-12-01', fim: '2026-12-01', pct: '12,5' }), {})

// Começar do zero
let p = cronogramaVazio('Infinity')
conferir('cronograma vazio', [p.nome, p.tarefas.length, p.fonte], ['Cronograma Infinity', 0, 'app'])
let r = criarTarefa(p, { nome: 'Estrutura', grupo: true })
const grupo = r.uid
p = r.projeto
r = criarTarefa(p, { nome: ' Pilares · Térreo ', inicio: '2026-12-01', fim: '2026-12-05', paiUid: grupo })
const pilares = r.uid
p = r.projeto
r = criarTarefa(p, { nome: 'Lajes · Térreo', inicio: '2026-12-08', fim: '2026-12-15', pct: '50', paiUid: grupo })
const lajes = r.uid
p = r.projeto
r = criarTarefa(p, { nome: 'Pintura', inicio: '2027-01-04', fim: '2027-01-29' })
p = r.projeto
conferir('EAP montada: grupo, filhas e tarefa solta', p.tarefas.map((t) => [t.estrutura, t.nome, t.resumo]), [['1', 'Estrutura', true], ['1.1', 'Pilares · Térreo', false], ['1.2', 'Lajes · Térreo', false], ['2', 'Pintura', false]])
const est = p.tarefas.find((t) => t.uid === grupo)
conferir('o grupo pega as datas e o % médio das filhas', [est.inicio, est.fim, est.pct], ['2026-12-01', '2026-12-15', 25])
conferir('caminho acima da tarefa', p.tarefas.find((t) => t.uid === lajes).acima, ['Estrutura'])
conferir('início e fim do cronograma', [p.inicio, p.fim], ['2026-12-01', '2027-01-29'])
conferir('uids novos e diferentes', new Set(p.tarefas.map((t) => t.uid)).size, 4)
r = criarTarefa(p, { nome: 'Vigas · Térreo', inicio: '2026-12-06', fim: '2026-12-07', paiUid: grupo })
conferir('tarefa nova entra no fim do grupo, antes da tarefa solta', r.projeto.tarefas.map((t) => t.estrutura), ['1', '1.1', '1.2', '1.3', '2'])
let erro = null
try { criarTarefa(p, { nome: 'X', paiUid: '999' }) } catch (e) { erro = e.message }
conferir('grupo que não existe', erro, 'Grupo não encontrado no cronograma.')

// Editar
const editado = editarTarefa(p, pilares, { nome: 'Pilares do térreo', inicio: '2026-11-25', fim: '2026-12-05', pct: '100' })
const pil = editado.tarefas.find((t) => t.uid === pilares)
conferir('editar muda nome, datas e % e marca como editada', [pil.nome, pil.inicio, pil.pct, pil.editadaNoApp], ['Pilares do térreo', '2026-11-25', 100, true])
conferir('o grupo recalcula com a mudança', [editado.tarefas.find((t) => t.uid === grupo).inicio, editado.tarefas.find((t) => t.uid === grupo).pct], ['2026-11-25', 75])
conferir('não mexe no cronograma original', p.tarefas.find((t) => t.uid === pilares).nome, 'Pilares · Térreo')
const renomeado = editarTarefa(p, grupo, { nome: 'Superestrutura', inicio: '2020-01-01' })
conferir('no grupo só o nome muda, e as filhas mostram o nome novo acima', [renomeado.tarefas.find((t) => t.uid === grupo).inicio, renomeado.tarefas.find((t) => t.uid === lajes).acima], ['2026-12-01', ['Superestrutura']])

// Apagar
erro = null
try { apagarTarefa(p, grupo) } catch (e) { erro = e.message }
conferir('grupo com tarefas não se apaga', erro, 'Este grupo tem tarefas dentro. Apague ou mova as tarefas antes.')
const semLajes = apagarTarefa(p, lajes)
conferir('apagar a tarefa recalcula o grupo', [semLajes.tarefas.length, semLajes.tarefas.find((t) => t.uid === grupo).fim], [3, '2026-12-05'])
const semNada = apagarTarefa(apagarTarefa(semLajes, pilares), grupo)
conferir('grupo vazio sai', semNada.tarefas.map((t) => t.nome), ['Pintura'])

// Editar um cronograma importado do Project
const xml = lerProjectXml(readFileSync(new URL('../public/exemplo-cronograma.xml', import.meta.url), 'utf8'))
const vigas3 = xml.tarefas.find((t) => t.nome === 'Vigas' && t.acima.includes('3º Pavimento'))
const xml2 = editarTarefa(xml, vigas3.uid, { fim: '2026-12-20' })
conferir('editar uma tarefa do Project mantém a linha de base dela', [xml2.tarefas.find((t) => t.uid === vigas3.uid).fim, xml2.tarefas.find((t) => t.uid === vigas3.uid).baseFim], ['2026-12-20', vigas3.baseFim])
conferir('o resumo do Project acompanha', xml2.tarefas.find((t) => t.nome === '3º Pavimento').fim >= '2026-12-20', true)
conferir('recalcular não muda um cronograma já certo', recalcularResumos(xml).tarefas.map((t) => [t.inicio, t.fim]), xml.tarefas.map((t) => [t.inicio, t.fim]))

conferir('nome sugerido', [nomeSugerido('Pilares', '2º Pavimento'), nomeSugerido('Pilares', null)], ['Pilares · 2º Pavimento', 'Pilares'])

// Camada de dados: construir clicando nas peças
const dados = await import('../src/lib/dados.js')
const { lerIfc } = await import('../src/lib/ifc.js')
const textoIfc = readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8')
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data); dados.definirObraAtual('o1')
conferir('equipe de campo não constrói cronograma', (await dados.comecarCronogramaNoApp()).erro, 'Só o engenheiro carrega o cronograma.')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
await dados.importarIfc(textoIfc, 'exemplo.ifc')
const modelo = lerIfc(textoIfc)
conferir('sem cronograma, salvar tarefa avisa', (await dados.salvarTarefa(null, { nome: 'X', inicio: '2026-12-01', fim: '2026-12-02' })).erro, 'Carregue ou comece um cronograma antes.')
conferir('começa vazio, com o nome da obra', (await dados.comecarCronogramaNoApp()).data.projeto.nome, 'Cronograma Infinity')
conferir('não começa dois', (await dados.comecarCronogramaNoApp()).erro, 'Esta obra já tem um cronograma. Edite o que está aí, ou remova antes de começar outro.')
const g = (await dados.salvarTarefa(null, { nome: 'Estrutura', grupo: true })).data.uid
const pilaresTerreo = modelo.elementos.filter((e) => e.tipo === 'pilar' && e.pavimentoId === modelo.pavimentos.find((p) => p.nome === 'Térreo').id).map((e) => e.guid)
const r1 = await dados.salvarTarefa(null, { nome: 'Pilares · Térreo', inicio: '2026-12-01', fim: '2026-12-05', paiUid: g }, { guids: pilaresTerreo })
conferir('tarefa nova com as 6 peças ligadas', [r1.erro, Object.keys(r1.data.cronograma.pecas).length, r1.data.cronograma.pecas[pilaresTerreo[0]]], [null, 6, [r1.data.uid]])
conferir('tarefa inválida volta com o motivo', (await dados.salvarTarefa(null, { nome: 'Y', inicio: '2026-12-05', fim: '2026-12-01' })).erro, 'O término não pode ser antes do início.')
const r2 = await dados.salvarTarefa(null, { nome: 'Concreto dos pilares', inicio: '2026-12-06', fim: '2026-12-06', paiUid: g }, { guids: [pilaresTerreo[0]] })
conferir('a peça entra na segunda tarefa sem sair da primeira', r2.data.cronograma.pecas[pilaresTerreo[0]], [r1.data.uid, r2.data.uid])
const r3 = await dados.salvarTarefa(r1.data.uid, { nome: 'Pilares do térreo', inicio: '2026-12-01', fim: '2026-12-09', pct: 40 })
conferir('editar a tarefa', r3.data.cronograma.projeto.tarefas.find((x) => x.uid === r1.data.uid).fim, '2026-12-09')
conferir('editar tarefa que não existe', (await dados.salvarTarefa('999', { nome: 'X', inicio: '2026-12-01', fim: '2026-12-01' })).erro, 'Tarefa não encontrada no cronograma.')
const r4 = await dados.apagarTarefaDoCronograma(r2.data.uid)
conferir('apagar tira a tarefa das peças', r4.data.pecas[pilaresTerreo[0]], [r1.data.uid])
conferir('grupo com tarefa não se apaga', (await dados.apagarTarefaDoCronograma(g)).erro, 'Este grupo tem tarefas dentro. Apague ou mova as tarefas antes.')
dados.definirObraAtual('o2')
conferir('a outra obra não vê este cronograma', (await dados.obterProject()).data, null)
dados.definirObraAtual('o1')
await dados.removerProject()

// Prazo da peça no orçamento constrói o cronograma
const a1 = agendarTarefa(cronogramaVazio('X'), { grupo: '3º Pavimento', nome: 'Lajes · 3º Pavimento', inicio: '2026-12-01', fim: '2026-12-10' })
conferir('primeiro prazo cria o grupo do pavimento e a tarefa dentro', [a1.criada, a1.projeto.tarefas.map((x) => [x.nome, x.estrutura, x.inicio, x.fim])],
  [true, [['3º Pavimento', '1', '2026-12-01', '2026-12-10'], ['Lajes · 3º Pavimento', '1.1', '2026-12-01', '2026-12-10']]])
const a2 = agendarTarefa(a1.projeto, { grupo: '3º pavimento', nome: 'lajes · 3º pavimento', inicio: '2026-12-05', fim: '2026-12-15' })
conferir('mesmo serviço no mesmo pavimento muda as datas da mesma tarefa', [a2.criada, a2.uid === a1.uid, a2.projeto.tarefas.length, a2.projeto.tarefas[1].inicio, a2.projeto.tarefas[0].fim], [false, true, 2, '2026-12-05', '2026-12-15'])
const a3 = agendarTarefa(a2.projeto, { grupo: '3º Pavimento', nome: 'Pilares · 3º Pavimento', inicio: '2026-11-20', fim: '2026-11-28' })
conferir('outro serviço entra no mesmo grupo e o grupo cobre os dois', [a3.criada, a3.projeto.tarefas.map((x) => x.estrutura), a3.projeto.tarefas[0].inicio, a3.projeto.tarefas[0].fim], [true, ['1', '1.1', '1.2'], '2026-11-20', '2026-12-15'])
const a4 = agendarTarefa(a3.projeto, { grupo: 'Térreo', nome: 'Lajes · Térreo', inicio: '2026-10-01', fim: '2026-10-10' })
conferir('outro pavimento vira outro grupo', a4.projeto.tarefas.filter((x) => x.nivel === 1).map((x) => x.nome), ['3º Pavimento', 'Térreo'])
conferir('sem pavimento a tarefa fica no primeiro nível', agendarTarefa(cronogramaVazio('X'), { nome: 'Guarda-corpos', inicio: '2026-12-01', fim: '2026-12-02' }).projeto.tarefas.map((x) => [x.nome, x.nivel]), [['Guarda-corpos', 1]])

// Camada de dados: o prazo nasce o cronograma quando não há
const dadosA = await import('../src/lib/dados.js')
const modeloA = lerIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'))
const lajeA = modeloA.elementos.find((e) => e.tipo === 'laje' && e.guid)
dadosA.definirUsuarioAtual((await dadosA.entrarComoDemo('campo')).data); dadosA.definirObraAtual('o2')
conferir('campo não agenda no cronograma', (await dadosA.agendarPecas([lajeA.guid], { grupo: 'Térreo', nome: 'Lajes · Térreo', inicio: '2026-12-01', fim: '2026-12-05' })).erro, 'Só o engenheiro carrega o cronograma.')
dadosA.definirUsuarioAtual((await dadosA.entrarComoDemo('engenheiro')).data)
await dadosA.importarIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'), 'exemplo.ifc')
conferir('datas erradas são recusadas', (await dadosA.agendarPecas([lajeA.guid], { grupo: 'Térreo', nome: 'Lajes · Térreo', inicio: '2026-12-05', fim: '2026-12-01' })).erro, 'O término não pode ser antes do início.')
const ag = await dadosA.agendarPecas([lajeA.guid], { grupo: 'Térreo', nome: 'Lajes · Térreo', inicio: '2026-12-01', fim: '2026-12-05' })
conferir('sem cronograma, o primeiro prazo começa um e liga a peça', [ag.erro, ag.data.cronograma.arquivo, ag.data.cronograma.pecas[lajeA.guid], ag.data.cronograma.projeto.tarefas.length], [null, 'criado no app', [ag.data.uid], 2])
const ag2 = await dadosA.agendarPecas([lajeA.guid], { grupo: 'Térreo', nome: 'Lajes · Térreo', inicio: '2026-12-02', fim: '2026-12-09' })
conferir('de novo: mesma tarefa, datas novas, sem ligar duas vezes', [ag2.data.uid === ag.data.uid, ag2.data.cronograma.pecas[lajeA.guid], ag2.data.cronograma.projeto.tarefas[1].fim], [true, [ag.data.uid], '2026-12-09'])
const ag3 = await dadosA.agendarPecas([], { grupo: 'Térreo', nome: 'Pilares · Térreo', inicio: '2026-12-03', fim: '2026-12-06' })
conferir('sem peça: cria a tarefa e não liga nenhuma à mão', [ag3.erro, ag3.data.criada, Object.values(ag3.data.cronograma.pecas).some((u) => u.includes(ag3.data.uid))], [null, true, false])
conferir('peça inválida continua recusada', (await dadosA.agendarPecas(['x'], { nome: 'X', inicio: '2026-12-03', fim: '2026-12-06' })).erro, 'Peça inválida.')
await dadosA.removerProject()

console.log(`${ok}/${tot} — editar o cronograma no app`)
process.exit(ok === tot ? 0 : 1)
