// Grupo de integração: mudanças em massa nas peças de uma tarefa (datas, mover, desvincular, duplicar).
import { readFileSync } from 'node:fs'
import * as dados from '../src/lib/dados.js'
import { grupoAberto, moverSucessoras, nomeDaParte, planejarMudanca, textoDoResumo, trechoDaPeca } from '../src/lib/grupoIntegracao.js'
import { ligarTarefas, tarefasDaPeca } from '../src/lib/project.js'
import { hojeISO, somarDias } from '../src/lib/datas.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// Cronograma à mão: A (seg 02/03 a sex 06/03) → B (seg 09 a qua 11) → C (seg 16 a sex 20, com folga depois da B).
const t = (uid, estrutura, nome, inicio, fim, extra = {}) => ({ uid, estrutura, nome, inicio, fim, pct: 0, nivel: estrutura.split('.').length, resumo: false, marco: false, predecessoras: [], acima: [], ...extra })
const tarefas = [
  t('1', '1', 'Estrutura', '2026-03-02', '2026-03-20', { resumo: true }),
  t('2', '1.1', 'Pilares', '2026-03-02', '2026-03-06'),
  t('3', '1.2', 'Vigas', '2026-03-09', '2026-03-11', { predecessoras: ['2'] }),
  t('4', '1.3', 'Lajes', '2026-03-16', '2026-03-20', { predecessoras: ['3'] }),
]
conferir('terminar 3 dias depois (seg) empurra a B para terça, com 3 dias úteis; a folga da C absorve', moverSucessoras(tarefas, { 2: { inicio: '2026-03-05', fim: '2026-03-09' } }), { 3: { inicio: '2026-03-10', fim: '2026-03-12' } })
conferir('terminar na sexta seguinte: B começa na segunda (não no sábado) e empurra a C', moverSucessoras(tarefas, { 2: { inicio: '2026-03-09', fim: '2026-03-13' } }), { 3: { inicio: '2026-03-16', fim: '2026-03-18' }, 4: { inicio: '2026-03-19', fim: '2026-03-25' } })
conferir('adiantar não puxa as seguintes', moverSucessoras(tarefas, { 2: { inicio: '2026-02-23', fim: '2026-02-27' } }), {})
conferir('tarefa concluída não anda', moverSucessoras(tarefas.map((x) => (x.uid === '3' ? { ...x, pct: 100 } : x)), { 2: { inicio: '2026-03-09', fim: '2026-03-13' } }), {})
conferir('vínculo em círculo não trava a conta', Object.keys(moverSucessoras(tarefas.map((x) => (x.uid === '3' ? { ...x, predecessoras: ['2', '4'] } : x)), { 2: { inicio: '2026-03-30', fim: '2026-04-03' } })), ['3', '4'])
conferir('predecessora que é resumo vale para as tarefas dentro dele', Object.keys(moverSucessoras([...tarefas, t('5', '2', 'Pintura', '2026-03-23', '2026-03-24', { predecessoras: ['1'] })], { 4: { inicio: '2026-03-23', fim: '2026-03-27' } })), ['5'])
conferir('nome da parte: segue a numeração', [nomeDaParte(tarefas, tarefas[1]), nomeDaParte([...tarefas, { nome: 'Pilares – parte 2' }], { nome: 'Pilares – parte 2' })], ['Pilares – parte 2', 'Pilares – parte 3'])

const elementos = [1, 2, 3].map((n) => ({ id: `#${n}`, guid: `g${n}` }))
const ligacoes = [{ uid: '2', pecas: ['#1', '#2', '#3'] }, { uid: '3', pecas: ['#3'] }, { uid: '4', pecas: [] }]
const cronograma = { projeto: { nome: 'x', tarefas }, ajustes: {}, pecas: {} }
const planejar = (acao, mais = {}) => planejarMudanca({ cronograma, elementos, ligacoes, acao: { uid: '2', guids: ['g1', 'g2', 'g3'], ...acao }, hoje: '2026-03-31', ...mais })
const tarefaDe = (plano, uid) => { const x = plano.projeto.tarefas.find((y) => y.uid === uid); return [x.inicio, x.fim] }

const tudo = planejar({ tipo: 'datas', dias: 7 })
conferir('todos marcados: muda a própria tarefa, empurra as sucessoras e refaz o resumo', [tarefaDe(tudo, '2'), tarefaDe(tudo, '3'), tarefaDe(tudo, '1'), tudo.pecas], [['2026-03-09', '2026-03-13'], ['2026-03-16', '2026-03-18'], ['2026-03-09', '2026-03-25'], {}])
conferir('texto da confirmação', textoDoResumo('datas', tudo.resumo), '3 elementos | Pilares | datas 02/03/2026 a 06/03/2026 → 09/03/2026 a 13/03/2026 | 2 sucessoras afetadas')
const no100 = { ...cronograma, projeto: { ...cronograma.projeto, tarefas: tarefas.map((x) => (x.uid === '3' ? { ...x, pct: 100 } : x)) } }
conferir('sucessora concluída é a marcada na obra, não a de 100% no arquivo', [{}, { '#3': '2026-03-11' }].map((feitas) => planejar({ tipo: 'datas', dias: 7 }, { cronograma: no100, feitas }).resumo.sucessoras.length), [2, 0])
const repetido = { ...cronograma, projeto: { ...cronograma.projeto, tarefas: tarefas.map((x) => (x.uid === '2' ? { ...x, acima: ['Laje G0'] } : x.uid === '4' ? { ...x, nome: 'Pilares', acima: ['TIP1'] } : x)) } }
conferir('tarefas de mesmo nome: o resumo mostra o grupo de cada uma', textoDoResumo('mover', planejar({ tipo: 'mover', por: ['4'] }, { cronograma: repetido }).resumo).split(' | ')[1], 'Laje G0 › Pilares → TIP1 › Pilares')
conferir('sem empurrar: só a tarefa muda', tarefaDe(planejar({ tipo: 'datas', dias: 7, sucessoras: false }), '3'), ['2026-03-09', '2026-03-11'])
conferir('o cronograma recebido não é mexido', tarefas[1].inicio, '2026-03-02')

const parte = planejar({ tipo: 'datas', guids: ['g1', 'g3'], inicio: '2026-03-09', fim: '2026-03-10' })
conferir('parte dos elementos: tarefa nova com eles; a original fica com as datas dela', [tarefaDe(parte, '2'), tarefaDe(parte, '5'), parte.pecas, parte.projeto.tarefas.find((x) => x.uid === '5').nome], [['2026-03-02', '2026-03-06'], ['2026-03-09', '2026-03-10'], { g1: ['5'], g3: ['3', '5'] }, 'Pilares – parte 2'])
conferir('a seguinte espera também a parte nova', [parte.projeto.tarefas.find((x) => x.uid === '3').predecessoras, tarefaDe(parte, '3')], [['2', '5'], ['2026-03-11', '2026-03-13']])
conferir('mover troca só esta tarefa; as outras ligações da peça ficam', planejar({ tipo: 'mover', por: ['4'] }).pecas, { g1: ['4'], g2: ['4'], g3: ['3', '4'] })
const troca = planejar({ tipo: 'mover', tirar: ['2', '3'], por: ['4'], guids: ['g1', 'g3'] })
conferir('desmarcar duas e marcar outra: sai das duas (quem estava) e entra na nova', [troca.pecas, textoDoResumo('mover', troca.resumo), troca.resumo.avisos], [{ g1: ['4'], g3: ['4'] }, '2 elementos | Pilares + Vigas → Lajes', ['"Vigas" fica no cronograma, sem elementos.']])
conferir('marcar outra sem desmarcar a atual: fica nas duas', planejar({ tipo: 'mover', tirar: [], por: ['4'], guids: ['g1'] }).pecas, { g1: ['2', '4'] })
conferir('duplicar acrescenta', planejar({ tipo: 'duplicar', por: ['4'], guids: ['g3'] }).pecas, { g3: ['2', '3', '4'] })
conferir('desvincular: fica sem tarefa, ou só com as outras', planejar({ tipo: 'desvincular' }).pecas, { g1: [], g2: [], g3: ['3'] })
conferir('recusas', [planejar({ tipo: 'mover', por: ['1'] }).erro, planejar({ tipo: 'mover', tirar: [], por: ['2'] }).erro, planejar({ tipo: 'desvincular', guids: [] }).erro, planejar({ tipo: 'datas', dias: 0 }).erro, planejar({ tipo: 'datas', inicio: '2026-03-10', fim: '2026-03-09' }).erro, Boolean(planejar({ tipo: 'mover', por: ['4'], guids: ['outro', 'g1'] }).erro)],
  ['Tarefa não encontrada no cronograma.', 'Desmarque a tarefa errada e marque a certa.', 'Marque pelo menos um elemento.', 'Informe quantos dias deslocar (ex.: 5 ou -3).', 'O término não pode ser antes do início.', true])
const exec = { g1: { inicio: '2026-03-02', fim: '2026-03-04' }, g2: { inicio: '2026-03-03', fim: null } }
conferir('datas reais: desloca quem tem, deixa quem não tem', planejar({ tipo: 'datas', real: true, dias: 2 }, { execucao: exec }).marcas, { g1: { inicio: '2026-03-04', fim: '2026-03-06' }, g2: { inicio: '2026-03-05', fim: null } })
conferir('data real no futuro é recusada', Boolean(planejar({ tipo: 'datas', real: true, dias: 60 }, { execucao: exec }).erro), true)
conferir('trecho: do IFC, do app (ganha) ou nenhum', [trechoDaPeca({ conjuntos: [{ itens: [{ nome: 'Trecho', valor: 'T1' }] }] }), trechoDaPeca({ conjuntos: [{ itens: [{ nome: 'Trecho', valor: 'T1' }] }] }, { 'Acrescentados no app::Setor': 'B' }), trechoDaPeca({ conjuntos: [] })], ['T1', 'B', null])

// Gravando de verdade (camada de dados): uma ação, o desfazer inteiro e o histórico.
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
dados.definirObraAtual('o1')
const m = (await dados.importarIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'), 'exemplo.ifc')).data
await dados.importarProject(readFileSync(new URL('../public/exemplo-cronograma.xml', import.meta.url), 'utf8'), 'x.xml')
const abrir = async () => (await dados.obterProject()).data
const ligar = (c) => ligarTarefas(c.projeto, m, c.ajustes, c.pecas)
const semHistorico = (c) => JSON.stringify([c.projeto, c.ajustes, c.pecas])
const antes = await abrir()
const grupo = ligar(antes).find((l) => l.pecas.length >= 4)
const guidsDo = (ids) => ids.map((id) => m.elementos.find((e) => e.id === id).guid)
const dois = guidsDo(grupo.pecas.slice(0, 2))
const r = await dados.mudarGrupo({ tipo: 'datas', uid: grupo.uid, guids: dois, dias: 7 })
const depois = await abrir()
const nova = r.data.destaque
conferir('dividir na obra: a parte nova tem só os 2 e a original perde só os 2 (o nome parecido não puxa ninguém)', [ligar(depois).find((l) => l.uid === nova).pecas.length, ligar(depois).find((l) => l.uid === grupo.uid).pecas.length], [2, grupo.pecas.length - 2])
conferir('histórico: quem, o quê e quantos', [depois.historico.length, depois.historico[0].por === (await dados.entrarComoDemo('engenheiro')).data.nome, depois.historico[0].n, depois.historico[0].desfeito], [1, true, 2, null])
const ontem = somarDias(hojeISO(), -1)
await dados.mudarGrupo({ tipo: 'datas', uid: nova, guids: dois, real: true, inicio: ontem, fim: ontem })
conferir('datas reais marcam as peças e o % da tarefa', [(await dados.listarExecucaoObra()).data.filter((x) => x.fim === ontem).length, (await abrir()).projeto.tarefas.find((x) => x.uid === nova).pct], [2, 100])
await dados.desfazerGrupo()
conferir('desfazer tira as marcas e volta o cronograma', [(await dados.listarExecucaoObra()).data.length, semHistorico(await abrir()) === semHistorico(depois)], [0, true])
await dados.desfazerGrupo()
conferir('desfazer de novo volta à ação anterior, e o histórico guarda as duas', [semHistorico(await abrir()) === semHistorico(antes), (await abrir()).historico.map((h) => Boolean(h.desfeito)), (await abrir()).podeDesfazer], [true, [true, true], false])
conferir('sem nada para desfazer, avisa', Boolean((await dados.desfazerGrupo()).erro), true)
await dados.mudarGrupo({ tipo: 'desvincular', uid: grupo.uid, guids: dois })
conferir('desvincular na obra', tarefasDaPeca(ligar(await abrir()), grupo.pecas[0]).includes(grupo.uid), false)
await dados.salvarLinhaDeBase()
const outra = (await abrir()).projeto.tarefas.find((x) => !x.resumo && !x.marco && x.uid !== grupo.uid)
await dados.salvarTarefa(outra.uid, { ...outra, nome: 'Renomeada' })
conferir('se o cronograma mudou depois, desfazer é recusado (não apaga a mudança nova)', [Boolean((await dados.desfazerGrupo()).erro), (await abrir()).projeto.tarefas.some((x) => x.nome === 'Renomeada')], [true, true])
const lig = [{ uid: '2', pecas: ['#1', '#2'] }, { uid: '3', pecas: ['#2'] }, { uid: '4', pecas: [] }]
conferir('tarefa escolhida no cronograma abre as peças dela, sem tocar em peça', grupoAberto(lig, { uid: '2' }), { uid: '2', uids: ['2'], pecas: ['#1', '#2'] })
conferir('peça tocada abre a primeira tarefa dela; escolher a outra troca', [grupoAberto(lig, { idPeca: '#2' }), grupoAberto(lig, { idPeca: '#2', uid: '3' })], [{ uid: '2', uids: ['2', '3'], pecas: ['#1', '#2'] }, { uid: '3', uids: ['2', '3'], pecas: ['#2'] }])
conferir('tarefa que não é da peça tocada: vale a escolhida', grupoAberto(lig, { idPeca: '#1', uid: '3' }), { uid: '3', uids: ['3'], pecas: ['#2'] })
conferir('tarefa sem peça, tarefa apagada ou nada escolhido: sem grupo', [grupoAberto(lig, { uid: '4' }), grupoAberto(lig, { uid: '99' }), grupoAberto(lig, {}), grupoAberto(lig, { idPeca: '#9' })], [null, null, null, null])
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data)
conferir('equipe de campo não muda o grupo', Boolean((await dados.mudarGrupo({ tipo: 'desvincular', uid: grupo.uid, guids: dois })).erro), true)

console.log(`${ok}/${tot} — grupo de integração`)
process.exit(ok === tot ? 0 : 1)
