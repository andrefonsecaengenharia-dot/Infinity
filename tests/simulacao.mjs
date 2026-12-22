// Simulação 4D do canteiro: peças, material e caminhões na mesma régua de tempo.
import { montarSimulacao4D, proximoInstante, dataDigitadaVale, etapaNaData, indiceDaData, janelasDosAndares, janelasReais, caminhaoNoInstante, dataDoNum, diaNum, estiloNaSimulacao, instantesDaSimulacao, situacaoNoPrazo, estiloNoPrazo, prazosDaSimulacao, rotuloDoInstante, saldoDoMaterial, situacaoNaSimulacao, validarMaterialCanteiro } from '../src/lib/simulacao.js'
import { CORES_4D } from '../src/lib/project.js'
import { COR_CONCRETO } from '../src/lib/concretagem.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const D = (iso, h) => diaNum(iso, h)
conferir('dia e volta', dataDoNum(D('2026-12-01')), '2026-12-01')
conferir('hora no número', D('2026-12-01', '12:00') - D('2026-12-01'), 0.5)
conferir('rótulo com hora', rotuloDoInstante(D('2026-12-01', '08:30'), true), 'ter 01/12/2026 · 08:30')

const tarefas = [{ uid: 1, nome: 'Pilares', inicio: '2026-12-01', fim: '2026-12-04' }, { uid: 2, nome: 'Grupo', resumo: true, inicio: '2026-12-01', fim: '2026-12-10' }]
const j = { a: { de: D('2026-12-03'), ate: D('2026-12-04') } }
conferir('futura', situacaoNaSimulacao(j.a, D('2026-12-02')).estado, 'futura')
conferir('em construção no meio do dia dela', situacaoNaSimulacao(j.a, D('2026-12-03', '12:00')), { estado: 'construindo', f: 0.5 })
conferir('pronta depois do fim', situacaoNaSimulacao(j.a, D('2026-12-05')).estado, 'pronta')
conferir('executada fica verde', estiloNaSimulacao({ estado: 'pronta', f: 1 }), { cor: CORES_4D.concluida, opacidade: 1 })
conferir('em construção em laranja, ficando sólida', estiloNaSimulacao({ estado: 'construindo', f: 1 }).opacidade, 1)
{
  const prazo = { inicio: '2026-12-05', fim: '2026-12-10' }
  const s = (data, fim = null, p = prazo) => situacaoNoPrazo({ prazo: p, fim, data, hoje: '2026-12-17' })
  conferir('prazo da integração: antes, no prazo (o último dia ainda vale) e atrasada', [s('2026-12-04'), s('2026-12-05'), s('2026-12-10'), s('2026-12-11')], ['futura', 'no_prazo', 'no_prazo', 'atrasada'])
  conferir('executada só a partir do dia em que foi feita, com ou sem tarefa', [s('2026-12-12', '2026-12-13'), s('2026-12-13', '2026-12-13'), s('2026-12-01', '2026-12-01', null), s('2026-12-12', null, null)], ['atrasada', 'executada', 'executada', 'sem_prazo'])
  const vence20 = { inicio: '2026-12-16', fim: '2026-12-20' }
  conferir('data no futuro: só é atraso o que já venceu hoje', [s('2027-01-30', null, vence20), s('2027-01-30')], ['no_prazo', 'atrasada'])
  conferir('cores: verde, vermelho, concreto; futura não aparece', ['executada', 'atrasada', 'no_prazo'].map((x) => estiloNoPrazo(x).cor).concat(estiloNoPrazo('futura').opacidade), [CORES_4D.concluida, CORES_4D.atrasada, COR_CONCRETO, 0])
  const andar = { p1: { de: D('2026-12-01'), ate: D('2026-12-05') } }
  conferir('sem integração vale o prazo do andar; com ela, só o da tarefa', [prazosDaSimulacao({ pecas: {}, elementos: [{ id: 'a', pavimentoId: 'p1' }, { id: 'b', pavimentoId: 'p2' }], janelasAndares: andar }), prazosDaSimulacao({ pecas: { b: prazo }, elementos: [{ id: 'a', pavimentoId: 'p1' }], janelasAndares: andar })], [{ a: { inicio: '2026-12-01', fim: '2026-12-04' } }, { b: prazo }])
}

// Material: 100 sacos chegam dia 01, tarefa consome 150 em 4 dias, mais 100 chegam dia 03.
const cimento = { nome: 'Cimento', unidade: 'saco', entregas: [{ data: '2026-12-01', quantidade: 100 }, { data: '2026-12-03', quantidade: 100 }], consumo: { uid: 1, quantidade: 150 } }
conferir('antes da entrega', saldoDoMaterial(cimento, D('2026-11-30'), tarefas).estado, 'antes')
conferir('1,25 dia de 4: chegou 100, usou 46,875', saldoDoMaterial(cimento, D('2026-12-02', '06:00'), tarefas).saldo, 53.125)
conferir('fim: chegou 200, usou 150, sobra 50', [saldoDoMaterial(cimento, D('2026-12-06'), tarefas).saldo, saldoDoMaterial(cimento, D('2026-12-06'), tarefas).estado, saldoDoMaterial(cimento, D('2026-12-06'), tarefas).fracao], [50, 'estoque', 0.25])
const pouco = { ...cimento, entregas: [{ data: '2026-12-01', quantidade: 60 }] }
conferir('serviço precisa de mais do que chegou: falta', saldoDoMaterial(pouco, D('2026-12-03'), tarefas).estado, 'falta')
const certo = { ...cimento, entregas: [{ data: '2026-12-01', quantidade: 150 }] }
conferir('tudo usado no fim: acabou', saldoDoMaterial(certo, D('2026-12-05'), tarefas).estado, 'acabou')
const invertida = [{ uid: 7, inicio: '2026-12-05', fim: '2026-12-04' }]
conferir('tarefa com prazo invertido: consome tudo no início, sem erro de conta', saldoDoMaterial({ entregas: [{ data: '2026-12-01', quantidade: 10 }], consumo: { uid: 7, quantidade: 4 } }, D('2026-12-05'), invertida).saldo, 6)
conferir('futura não aparece', estiloNaSimulacao({ estado: 'futura', f: 0 }).opacidade, 0)
conferir('sem consumo, só estoque', saldoDoMaterial({ entregas: [{ data: '2026-12-01', quantidade: 5 }] }, D('2026-12-09'), tarefas).saldo, 5)

// Caminhão: chega 08:00, sai 09:00; portão em (0,0), peça em (30,40).
const cam = { data: '2026-12-02', chegada: '08:00', saida: '09:00' }
const P = { x: 0, z: 0 }
const Q = { x: 30, z: 40 }
conferir('fora da janela não aparece', caminhaoNoInstante(cam, D('2026-12-02', '07:40'), P, Q), null)
conferir('5 min antes: no meio do caminho', [caminhaoNoInstante(cam, D('2026-12-02', '07:55'), P, Q).fase, Math.round(caminhaoNoInstante(cam, D('2026-12-02', '07:55'), P, Q).x)], ['chegando', 15])
conferir('descarregando na peça', [caminhaoNoInstante(cam, D('2026-12-02', '08:30'), P, Q).fase, caminhaoNoInstante(cam, D('2026-12-02', '08:30'), P, Q).z], ['descarregando', 40])
conferir('saindo volta ao portão', Math.round(caminhaoNoInstante(cam, D('2026-12-02', '09:10'), P, Q).x * 1000) / 1000, 0)
conferir('sem portão marcado, nada', caminhaoNoInstante(cam, D('2026-12-02', '08:30'), null, Q), null)
conferir('sem saída fica 1 h', caminhaoNoInstante({ data: '2026-12-02', chegada: '08:00' }, D('2026-12-02', '08:59'), P, Q).fase, 'descarregando')

// Régua: um instante por dia; no dia do caminhão, de 10 em 10 min ao redor dele.
const inst = instantesDaSimulacao({ inicio: '2026-12-01', fim: '2026-12-03', caminhoes: [cam] })
conferir('3 dias + o fim do último + passos de 10 min no dia 02', [inst.filter((x) => !x.hora).length, inst.filter((x) => x.hora).length], [4, 13])
conferir('o último instante é o fim do último dia: a tarefa que acaba nele está pronta', [dataDoNum(inst.at(-1).t), situacaoNaSimulacao({ de: D('2026-12-03'), ate: D('2026-12-04') }, inst.at(-1).t).estado], ['2026-12-04', 'pronta'])
conferir('caminhão à meia-noite e meia não repete o instante do dia', new Set(instantesDaSimulacao({ inicio: '2026-12-02', fim: '2026-12-02', caminhoes: [{ data: '2026-12-02', chegada: '00:10' }] }).map((x) => x.t)).size, instantesDaSimulacao({ inicio: '2026-12-02', fim: '2026-12-02', caminhoes: [{ data: '2026-12-02', chegada: '00:10' }] }).length)
conferir('em ordem', inst.every((x, i) => i === 0 || x.t > inst[i - 1].t), true)
conferir('primeiro passo do dia 02 é 07:30', rotuloDoInstante(inst.find((x) => x.hora).t, true), 'qua 02/12/2026 · 07:30')
conferir('fim antes do início: vazio', instantesDaSimulacao({ inicio: '2026-12-03', fim: '2026-12-01' }), [])

conferir('material sem nome', validarMaterialCanteiro({ nome: '', unidade: 'kg' }), 'Dê um nome ao material.')
conferir('entrega sem data', validarMaterialCanteiro({ nome: 'Aço', unidade: 'kg', entregas: [{ data: '', quantidade: 3 }] }), 'Cada entrega precisa de uma data.')
conferir('material certo', validarMaterialCanteiro(cimento), null)

// Pelo executado na obra: aparece no início marcado, pronta no fim do dia do término.
const jr = janelasReais({ inicioReal: { a: '2026-12-02', b: '2026-12-03', c: '2026-12-09' }, fimReal: { a: '2026-12-04', d: '2026-12-05', c: '2026-12-08' } })
conferir('real: começou e terminou', [situacaoNaSimulacao(jr.a, D('2026-12-01')).estado, situacaoNaSimulacao(jr.a, D('2026-12-03')).estado, situacaoNaSimulacao(jr.a, D('2026-12-05')).estado], ['futura', 'construindo', 'pronta'])
conferir('real: começada sem término fica em construção (meio cheia)', [situacaoNaSimulacao(jr.b, D('2030-01-01'))], [{ estado: 'construindo', f: 0.5 }])
conferir('real: só término aparece pronta naquele dia', [situacaoNaSimulacao(jr.d, D('2026-12-04')).estado, situacaoNaSimulacao(jr.d, D('2026-12-06')).estado], ['futura', 'pronta'])
conferir('real: início depois do término vale o término', jr.c, { de: D('2026-12-08'), ate: D('2026-12-09') })
conferir('real: sem marca não tem janela', [jr.e, Object.keys(janelasReais({})).length], [undefined, 0])
// Andares pelo cronograma: "Laje G1" › tarefas; pelo nome do andar ou, sem casar, pela ordem.
const tarefasN = [{ uid: 1, nome: 'Laje G0', resumo: true, acima: [], inicio: '2027-01-01', fim: '2027-01-20' }, { uid: 2, nome: 'Pilares', acima: ['Laje G0'], inicio: '2027-01-01', fim: '2027-01-05' }, { uid: 3, nome: 'Concretagem', acima: ['Laje G0'], inicio: '2027-01-15', fim: '2027-01-20' }, { uid: 4, nome: 'Concretagem', acima: ['Laje G1'], inicio: '2027-02-01', fim: '2027-02-10' }]
const porNome = janelasDosAndares({ tarefas: tarefasN, pavimentos: [{ id: 'a', nome: 'G1', elevacao: 3 }, { id: 'b', nome: 'G0', elevacao: 0 }] })
conferir('andar pelo nome: G0 do 1º início ao último término', [porNome.modo, porNome.janelas.b, porNome.janelas.a], ['nome', { de: D('2027-01-01'), ate: D('2027-01-21') }, { de: D('2027-02-01'), ate: D('2027-02-11') }])
const porOrdem = janelasDosAndares({ tarefas: tarefasN, pavimentos: [{ id: 'x', nome: 'Pavimento Garagem Superior', elevacao: 3 }, { id: 'y', nome: 'Pavimento Garagem Inferior', elevacao: 0 }, { id: 'z', nome: 'Cobertura', elevacao: 6 }] })
conferir('sem casar o nome: pela ordem; o topo recebe o último nível (nenhum andar fica de fora)', [porOrdem.modo, porOrdem.janelas.y?.de, porOrdem.janelas.x?.de, porOrdem.janelas.z?.de], ['ordem', D('2027-01-01'), D('2027-02-01'), D('2027-02-01')])
{
  // Cronograma com 3 níveis; IFC com 6 andares (dois por nível) e só alguns casando pelo nome.
  const tr = ['G0', 'G1', 'L2'].map((c, i) => ({ uid: i + 1, nome: 'Concretagem', acima: ['Laje ' + c], inicio: `2027-0${i + 1}-01`, fim: `2027-0${i + 1}-10` }))
  const pavs = [{ id: 'a', nome: 'G0', elevacao: 0 }, { id: 'b', nome: 'G0 piso', elevacao: 0.5 }, { id: 'c', nome: 'G1', elevacao: 3 }, { id: 'd', nome: 'TIP-12-33-022', elevacao: 3.5 }, { id: 'e', nome: 'TIP-13-36-022', elevacao: 6 }, { id: 'f', nome: 'Barrilete', elevacao: 6.5 }]
  const j = janelasDosAndares({ tarefas: tr, pavimentos: pavs })
  conferir('nome casando só em parte: todos os 6 andares entram, em ordem, até o topo', [j.modo, pavs.map((p) => dataDoNum(j.janelas[p.id].de))], ['ordem', ['2027-01-01', '2027-01-01', '2027-02-01', '2027-02-01', '2027-03-01', '2027-03-01']])
}
conferir('sem nível no cronograma: nada', janelasDosAndares({ tarefas: [{ uid: 1, nome: 'Pintura', acima: [], inicio: '2027-01-01', fim: '2027-01-02' }], pavimentos: [{ id: 'a', nome: 'X' }] }), { janelas: {}, modo: null })
conferir('peça sem tarefa nem andar não aparece (nada de torre fantasma no 1º dia)', estiloNaSimulacao({ estado: 'sem', f: 0 }).opacidade, 0)
// Digitar a data e ver em que etapa a obra deveria estar (pedido do dono, 17/12).
{
  const T = [{ uid: 'r', nome: 'Térreo', resumo: true, inicio: '2026-12-01', fim: '2026-12-20' },
    { uid: 1, nome: 'Pilares', acima: ['Térreo'], inicio: '2026-12-01', fim: '2026-12-10' }, { uid: 2, nome: 'Lajes', acima: ['Térreo'], inicio: '2026-12-06', fim: '2026-12-15' },
    { uid: 3, nome: 'Alvenaria', acima: ['Térreo'], inicio: '2026-12-21', fim: '2026-12-30' }, { uid: 4, nome: 'Entrega', marco: true, inicio: '2027-01-10', fim: '2027-01-10' }, { uid: 5, nome: 'Sem data' }]
  const e = etapaNaData(T, '2026-12-08')
  conferir('etapa no meio: duas em andamento, com o % de cada uma e o da obra', [e.situacao, e.emAndamento.map((x) => [x.nome, x.pct]), e.pct, e.concluidas, e.total], ['durante', [['Pilares', 80], ['Lajes', 30]], 36.7, 0, 3])
  const v = etapaNaData(T, '2026-12-18')
  conferir('dia sem tarefa: a última terminada e a próxima', [v.situacao, v.emAndamento, v.ultimas.map((x) => x.nome), v.proximas.map((x) => x.nome), v.concluidas, v.faltam], ['durante', [], ['Lajes'], ['Alvenaria'], 2, 1])
  conferir('o dia do término ainda é andamento, a 100%', etapaNaData(T, '2026-12-15').emAndamento.map((x) => [x.nome, x.pct]), [['Lajes', 100]])
  conferir('antes e depois da obra (marco não conta)', ['2026-11-30', '2026-12-31'].map((d) => { const x = etapaNaData(T, d); return [x.situacao, x.pct, x.inicio, x.fim] }), [['antes', 0, '2026-12-01', '2026-12-30'], ['depois', 100, '2026-12-01', '2026-12-30']])
  conferir('cronograma sem datas: nada', etapaNaData([{ uid: 5, nome: 'Sem data' }], '2026-12-08'), null)
  const inst = instantesDaSimulacao({ inicio: '2026-12-01', fim: '2026-12-03', caminhoes: [{ data: '2026-12-01', chegada: '08:00', saida: '09:00' }] })
  conferir('a data põe a régua no começo do dia (pula as horas dos caminhões)', dataDoNum(inst[indiceDaData(inst, '2026-12-02')].t) + inst[indiceDaData(inst, '2026-12-02')].hora, '2026-12-02false')
  conferir('data fora do cronograma: a ponta mais perto', [indiceDaData(inst, '2020-01-01'), indiceDaData(inst, '2030-01-01')], [0, inst.length - 1])
  conferir('ano ainda sendo digitado não vale', ['0002-12-08', '0202-12-08', '', null, '2026-12-08'].map(dataDigitadaVale), [false, false, false, false, true])
}
{ // A simulação inteira, a mesma nas duas telas (22/12)
  const elementos = [{ id: 'a', guid: 'A', pavimentoId: 'p1' }, { id: 'b', guid: 'B', pavimentoId: 'p1' }]
  const base = { tarefas: [{ inicio: '2026-12-01', fim: '2026-12-10' }], pecas: { a: { inicio: '2026-12-01', fim: '2026-12-05' }, b: { inicio: '2026-12-06', fim: '2026-12-10' } }, elementos, pavimentos: [{ id: 'p1' }], hoje: '2026-12-08' }
  const p = montarSimulacao4D({ ...base, real: false, fimReal: { a: '2026-12-04' } })
  const em = (d) => diaNum(d)
  conferir('planejado: régua do início ao fim do cronograma', [dataDoNum(p.instantes[0].t), dataDoNum(p.instantes.at(-1).t)], ['2026-12-01', '2026-12-11'])
  conferir('planejado: executada verde, futura some, no prazo cor de concreto', [p.estilo('a', em('2026-12-04')).cor, p.estilo('b', em('2026-12-03')).opacidade, p.estilo('b', em('2026-12-07')).cor], [CORES_4D.concluida, 0, COR_CONCRETO])
  conferir('planejado: o concreto todo lançado também conta como executada', montarSimulacao4D({ ...base, real: false, diaConcreto: { B: '2026-12-07' } }).estilo('b', em('2026-12-07')).cor, CORES_4D.concluida)
  const r = montarSimulacao4D({ ...base, real: true, inicioReal: { a: '2026-12-02' }, fimReal: { a: '2026-12-04' } })
  conferir('executado: do 1º dia marcado até hoje', [dataDoNum(r.instantes[0].t), dataDoNum(r.instantes.at(-1).t)], ['2026-12-02', '2026-12-09'])
  conferir('executado: sem nada marcado, régua vazia', montarSimulacao4D({ ...base, real: true }).instantes.length, 0)
  const ins = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((t) => ({ t }))
  conferir('tocar: passo a passo e de 7 em 7 dias, sem passar do fim', [proximoInstante(ins, 0, 1), proximoInstante(ins, 0, 7), proximoInstante(ins, 9, 7)], [1, 7, 10])
}
console.log(`${ok}/${tot} — simulação do canteiro`)
process.exit(ok === tot ? 0 : 1)
