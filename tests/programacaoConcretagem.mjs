// Programação das concretagens para quem só acompanha: situação, ordem e resumo de cada uma.
import { andarDaObra, blocosDaProgramacao, itemDasPecas, programacaoDasConcretagens, quandoSera, resumoDaProgramacao, semDadosInternos } from '../src/lib/programacaoConcretagem.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const hoje = '2026-12-21'
const conc = (id, data, pecas, extra = {}) => ({ id, numero: id, data, pecas, caminhoes: [], ...extra })
const etapa = (id, nome, extra = {}) => ({ id, plano: true, nome, data: null, pecas: [], ...extra })
const cam = (id, m3, distribuicao) => ({ id, m3, chegada: '08:00', distribuicao })
const lista = [
  conc('1', '2026-12-10', ['a'], { finalizada: '2026-12-10', horaFim: '11:00', caminhoes: [cam('c1', 5, [{ guid: 'a', m3: 5 }])] }),
  conc('2', '2026-12-21', ['b'], { caminhoes: [cam('c2', 4, [{ guid: 'b', m3: 4 }])] }),
  conc('3', '2026-12-15', ['c']),
  conc('4', '2026-12-28', ['d'], { horaInicio: '07:00', naoRealizadas: [{ data: '2026-12-18', motivo: 'Chuva', justificativa: 'texto interno' }] }),
  conc('5', '2026-12-21', ['e']),
  etapa('e1', 'Lajes', { concretagemId: '4', pecas: ['d'] }),
  etapa('e2', 'Pilares', { pecas: ['f'] }),
  etapa('e3', 'Fundação', { data: '2026-12-01', pecas: ['g'] }),
]
const itens = programacaoDasConcretagens(lista, { volumeDe: (g) => (g === 'g' ? null : 10), classeDe: () => 'C35', hoje })
const item = (id) => itens.find((x) => x.id === id)

conferir('etapa ligada à concretagem conta uma vez só', itens.map((x) => x.id), ['1', '2', '3', '4', '5', 'e2', 'e3'])
conferir('situação de cada uma', itens.map((x) => x.situacao), ['concluida', 'andamento', 'nao_realizada', 'programada', 'programada', 'programada', 'nao_realizada'])
conferir('finalizada vale 100%, mesmo com menos concreto que o projeto', [item('1').pct, item('1').lancado], [100, 5])
conferir('em andamento: % do lançado', item('2').pct, 40)
conferir('remarcada: o nome vem da etapa e diz a data que não aconteceu', [item('4').nome, item('4').remarcadaDe, item('4').motivo], ['Lajes', '2026-12-18', null])
conferir('sem volume no projeto não quebra', [item('e3').volume, item('e3').pct], [0, 0])
conferir('todo o concreto lançado conta como concluída', programacaoDasConcretagens([conc('9', hoje, ['z'], { caminhoes: [cam('c9', 10, [{ guid: 'z', m3: 10 }])] })], { volumeDe: () => 10, hoje })[0].situacao, 'concluida')
const duas = [conc('8', '2026-12-20', ['z'], { caminhoes: [cam('c8', 10, [{ guid: 'z', m3: 10 }])] }), conc('9', '2026-12-28', ['z'])]
conferir('sem caminhão não vira concluída só porque a peça ficou pronta em outra concretagem', programacaoDasConcretagens(duas, { volumeDe: () => 10, hoje }).map((x) => x.situacao), ['concluida', 'programada'])
conferir('dados internos não saem', semDadosInternos([{ id: '1', por: 'Fulano', caminhoes: [{ m3: 8, nf: '1', placa: 'X' }], naoRealizadas: [{ motivo: 'Chuva', justificativa: 'y' }] }]), [{ id: '1', caminhoes: [{ m3: 8 }], naoRealizadas: [{ motivo: 'Chuva' }] }])
conferir('nenhum valor em dinheiro nem justificativa interna sai no item', /preco|valor|custo|justificativa|texto interno/i.test(JSON.stringify(itens)), false)
conferir('blocos na ordem: agora, hoje, próximas, sem data, não realizadas, concluídas', blocosDaProgramacao(itens, hoje).map((b) => [b.id, b.itens.map((x) => x.id)]),
  [['andamento', ['2']], ['hoje', ['5']], ['proximas', ['4']], ['sem_data', ['e2']], ['nao_realizada', ['e3', '3']], ['concluida', ['1']]])
const horarios = (extra) => programacaoDasConcretagens([conc('7', hoje, ['z'], { caminhoes: extra })], { volumeDe: () => 100, hoje })[0].caminhoes.map((c) => [c.usina, c.chegada, c.inicio, c.fim, c.situacao])
conferir('horários dos caminhões, na ordem de chegada', horarios([
  { id: 'c', m3: 8, usina: '08:10', chegada: '08:50' }, { id: 'b', m3: 8, usina: '07:40', chegada: '08:20', inicioDescarga: '08:30' }, { id: 'a', m3: 8, usina: '07:00', chegada: '07:40', inicioDescarga: '07:50', saida: '08:15', descarregado: true },
]), [['07:00', '07:40', '07:50', '08:15', 'terminou'], ['07:40', '08:20', '08:30', null, 'descarregando'], ['08:10', '08:50', null, null, 'na obra, esperando descarregar']])
conferir('já lançou concreto sem marcar o início: está descarregando', horarios([{ id: 'd', m3: 8, chegada: '08:00', distribuicao: [{ guid: 'z', m3: 4 }] }])[0][4], 'descarregando')
const comSaida = (data) => programacaoDasConcretagens([conc('6', data, ['z'], { aCaminho: [{ id: 'k', usina: '07:10' }], caminhoes: [] })], { volumeDe: () => 100, hoje })[0]
conferir('caminhão saiu da usina hoje: em andamento, com o tempo contando', [comSaida(hoje).situacao, comSaida(hoje).caminhoes[0].situacao, comSaida(hoje).caminhoes[0].desde, comSaida(hoje).lancado], ['andamento', 'a caminho da obra', '07:10', 0])
conferir('em outro dia não conta tempo', [comSaida('2026-12-20').situacao, comSaida('2026-12-20').caminhoes[0].desde], ['nao_realizada', null])
const r = resumoDaProgramacao(itens, hoje)
conferir('resumo do topo', [r.total, r.concluidas, r.andamento, r.volume, r.lancado, r.proxima.id, r.quando], [7, 1, 1, 60, 9, '5', 'hoje'])
conferir('sem nada programado', [resumoDaProgramacao([], hoje).proxima, blocosDaProgramacao([], hoje)], [null, []])
conferir('quando será', ['2026-12-22', '2026-12-28', '2026-12-20', '2026-12-18'].map((d) => quandoSera(d, hoje)), ['amanhã', 'em 7 dias', 'ontem', 'há 3 dias'])
conferir('peça em duas: vale a que está em andamento', itemDasPecas([{ id: 'x', situacao: 'concluida', pecas: ['p'] }, { id: 'y', situacao: 'andamento', pecas: ['p'] }]).p.id, 'y')

const vol = programacaoDasConcretagens([conc('v', hoje, ['p', 'q'], { pedidoM3: 16, aCaminho: [{ id: 'z', usina: '09:00', m3: 8 }], caminhoes: [{ ...cam('k', 8, [{ guid: 'p', m3: 5 }, { guid: 'q', m3: 2 }]), usina: '07:20', inicioDescarga: '08:10', saida: '08:40' }] })], { volumeDe: (g) => (g === 'p' ? 5 : 8), hoje })[0]
conferir('volumes: IFC, solicitado e lançado, no total e bloco a bloco', [vol.volume, vol.solicitado, vol.lancado, vol.blocos], [13, 16, 7, [{ guid: 'p', projeto: 5, lancado: 5, pct: 100 }, { guid: 'q', projeto: 8, lancado: 2, pct: 25 }]])
conferir('caminhão: quanto lançou, onde e o tempo total; a caminho ainda não lançou', vol.caminhoes.map((k) => [k.lancado, k.onde, k.min, k.total]), [[7, ['p', 'q'], { chegada: 40, inicio: 10, fim: 30 }, 80], [0, [], { chegada: null, inicio: null, fim: null }, null]])
conferir('sem pedido informado', programacaoDasConcretagens([conc('v', hoje, ['p'])], { volumeDe: () => null, hoje })[0].solicitado, null)

const tempo = (extra, data = hoje) => { const x = programacaoDasConcretagens([conc('t', data, ['p'], extra)], { volumeDe: () => 100, hoje })[0]; return [x.situacao, x.cronometro, x.duracao] }
conferir('cronômetro: em andamento conta da hora de início da equipe', tempo({ horaInicio: '07:00', caminhoes: [{ id: 'k', m3: 8, usina: '07:20', chegada: '08:00' }] }), ['andamento', '07:00', null])
conferir('cronômetro: sem hora de início, da 1ª saída da usina (também a caminho)', tempo({ aCaminho: [{ id: 'a', usina: '06:50' }], caminhoes: [{ id: 'k', m3: 8, usina: '07:20', chegada: '08:00' }] }), ['andamento', '06:50', null])
conferir('cronômetro: programada não conta', tempo({ horaInicio: '07:00' }), ['programada', null, null])
conferir('concluída: quanto durou', tempo({ horaInicio: '07:00', finalizada: hoje, horaFim: '11:30', caminhoes: [{ id: 'k', m3: 8, chegada: '08:00' }] }), ['concluida', null, 270])
const kVivo = programacaoDasConcretagens([conc('t', hoje, ['p'], { caminhoes: [{ id: 'k', m3: 8, usina: '07:20', chegada: '08:00', distribuicao: [{ guid: 'p', m3: 3 }] }, { id: 'j', m3: 8, usina: '07:00', chegada: '07:40', saida: '08:10' }] })], { volumeDe: () => 100, hoje })[0].caminhoes
conferir('caminhão: tempo desde a usina enquanto não terminou a descarga', kVivo.map((k) => [k.desdeUsina, k.lancado]), [[null, 8], ['07:20', 3]])

const pavs = [{ id: 'f', nome: 'Fundação', elevacao: -1 }, { id: 't', nome: 'PAVIMENTO TÉRREO', elevacao: 0 }, { id: '1', nome: '1º', elevacao: 3 }, { id: '2', nome: '2º', elevacao: 6 }]
const it = (situacao, p, extra) => ({ situacao, pecas: [p], lancado: 0, data: hoje, ...extra })
const andarCom = (itens, aberto, lista = pavs) => andarDaObra(itens, lista, (g) => g, aberto)
conferir('andar da obra: só fundação feita mostra até o térreo', andarCom([it('concluida', 'f')]), 't')
conferir('andar da obra: o mais alto já começado; o programado acima não conta', andarCom([it('concluida', 'f'), it('andamento', '1'), it('programada', '2')]), '1')
conferir('andar da obra: não realizada que recebeu concreto conta', andarCom([it('nao_realizada', '1', { lancado: 2 })]), '1')
conferir('andar da obra: abrir uma programada acima sobe até ela, abaixo não desce', [andarCom([it('andamento', '1')], it('programada', '2')), andarCom([it('andamento', '1')], it('concluida', 'f'))], ['2', '1'])
conferir('andar da obra: sem térreo e nada começado, a próxima; sem nada, prédio inteiro', [andarCom([it('programada', '2', { data: '2026-12-30' }), it('programada', '1')], null, pavs.filter((p) => p.id !== 't')), andarCom([], null, [])], ['1', null])

conferir('andar da obra: só fundação feita e sem térreo, o mais baixo', andarDaObra([it('concluida', 'x')], pavs.filter((p) => p.id !== 't'), () => null), 'f')

console.log(`${ok}/${tot} — programação das concretagens (quem acompanha)`)
process.exit(ok === tot ? 0 : 1)
