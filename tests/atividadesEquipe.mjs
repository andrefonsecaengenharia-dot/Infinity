// Atividades da equipe no Carômetro: situação, tempo, histórico, distribuição e rostos sem sobrepor.
import { acaoNaAtividade, afastarRostos, tamanhoDoRosto, distribuicaoAgora, equipeNaData, filtrarAtividades, horasDoPeriodo, intervalo, levarParaOLugar, minutosDaAtividade, montarAtividade, semTermino, situacaoDaAtividade, situacaoDoColaborador, textoDoTempo, validarAtividade } from '../src/lib/atividadesEquipe.js'

let ok = 0, tot = 0
function conferir(nome, veio, esperado) {
  tot++
  if (JSON.stringify(veio) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${nome}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(veio)}`)
}
const D = '2026-12-29', AG = `${D}T10:00`
const at = (x) => montarAtividade({}, { id: 'a1', funcionarioId: 'f1', nome: 'Ana', data: D, inicio: '08:00', descricao: 'Armação', ...x })

conferir('situação: em andamento, pausada, concluída, programada', [
  situacaoDaAtividade(at({}), AG), situacaoDaAtividade(at({ pausas: [{ de: `${D}T09:00`, ate: null }] }), AG),
  situacaoDaAtividade(at({ fim: '09:30' }), AG), situacaoDaAtividade(at({ inicio: '13:00' }), AG), situacaoDaAtividade(at({ fim: '17:00' }), AG),
], ['andamento', 'pausada', 'concluida', 'programada', 'andamento'])
conferir('tempo: até agora, até o término, sem as pausas, pausa aberta', [
  minutosDaAtividade(at({}), AG), minutosDaAtividade(at({ fim: '09:30' }), AG),
  minutosDaAtividade(at({ pausas: [{ de: `${D}T08:30`, ate: `${D}T08:50` }] }), AG), minutosDaAtividade(at({ pausas: [{ de: `${D}T09:00`, ate: null }] }), AG),
  minutosDaAtividade(at({ inicio: '13:00' }), AG), minutosDaAtividade(at({ pausas: [{ de: `${D}T07:00`, ate: `${D}T08:10` }] }), AG),
], [120, 90, 100, 60, 0, 110])
conferir('término programado para depois: conta só até agora', minutosDaAtividade(at({ fim: '17:00' }), AG), 120)
conferir('virou a noite (e o ano)', [intervalo(at({ data: '2026-12-31', inicio: '22:00', fim: '02:00' })).fim, minutosDaAtividade(at({ data: '2026-12-31', inicio: '22:00', fim: '02:00' }), '2027-01-01T09:00')], ['2027-01-01T02:00', 240])
conferir('esqueceram o término', [semTermino(at({ data: '2026-12-28' }), AG), semTermino(at({ data: '2026-12-28', fim: '17:00' }), AG), semTermino(at({}), AG)], [true, false, false])

const sit = (l, c) => { const s = situacaoDoColaborador('f1', l, AG, c); return [s.situacao, s.atividade?.id ?? null, s.minutos] }
conferir('pessoa sem nada: vermelho', sit([]), ['sem', null, null])
conferir('pessoa: a aberta ganha da concluída hoje', sit([at({ id: 'x', inicio: '07:00', fim: '07:30' }), at({ id: 'y' })]), ['andamento', 'y', 120])
conferir('pessoa: concluída hoje é azul, a de ontem não', [sit([at({ fim: '09:00' })]), sit([at({ data: '2026-12-28', fim: '17:00' })])], [['concluida', 'a1', 60], ['sem', null, null]])
conferir('pessoa: sem término ontem não fica verde e mostra a que falta fechar', sit([at({ data: '2026-12-28' })]).slice(0, 2), ['sem', 'a1'])
const conc = { id: 'c1', numero: 7, data: D, horaInicio: '09:00', pecas: ['g'], caminhoes: [] }
conferir('concretagem começada: em andamento desde a hora dela; antes da hora ou finalizada, não', [sit([], conc), sit([], { ...conc, horaInicio: '11:00' }), sit([], { ...conc, finalizada: D })], [['andamento', null, 60], ['sem', null, null], ['sem', null, null]])

conferir('validar', [
  validarAtividade(at({ descricao: ' ' }), [], AG), validarAtividade(at({ data: '' }), [], AG), validarAtividade(at({ inicio: '8h' }), [], AG), validarAtividade(at({}), [], AG),
  validarAtividade(at({ inicio: '14:00', fim: '13:00' }), [], AG),
], ['Descreva a atividade.', 'Informe a data da atividade.', 'Informe o horário de início.', null, 'Confira os horários: de 14:00 a 13:00 daria 23h00.'])
const aberta = at({ id: 'z', inicio: '07:00', descricao: 'Forma' })
conferir('uma atividade de cada vez: aberta, sobreposta, encostada, outra pessoa e ela mesma', [
  validarAtividade(at({}), [aberta], AG), validarAtividade(at({}), [{ ...aberta, fim: '08:30' }], AG), validarAtividade(at({}), [{ ...aberta, fim: '08:00' }], AG),
  validarAtividade(at({}), [{ ...aberta, funcionarioId: 'f2' }], AG), validarAtividade(aberta, [aberta], AG), validarAtividade(at({ inicio: '05:00', fim: '06:30' }), [aberta], AG),
], ['Já tem uma atividade aberta desde 29/12 às 07:00 ("Forma"): conclua essa antes.', 'Nesse horário já tem outra atividade: "Forma", 07:00 às 08:30.', null, null, null, null])

const pausada = { ...at({}), ...acaoNaAtividade(at({}), 'pausar', `${D}T09:00`) }
const voltou = { ...pausada, ...acaoNaAtividade(pausada, 'retomar', `${D}T09:20`) }
const fim = montarAtividade(voltou, acaoNaAtividade(voltou, 'concluir', AG))
conferir('pausar, retomar e concluir: o tempo desconta a pausa', [pausada.pausas, minutosDaAtividade(voltou, AG), fim.fim, situacaoDaAtividade(fim, AG), minutosDaAtividade(fim, `${D}T18:00`)], [[{ de: `${D}T09:00`, ate: null }], 100, '10:00', 'concluida', 100])
conferir('pausar duas vezes não abre outra pausa', acaoNaAtividade(pausada, 'pausar', AG), {})
conferir('concluir pausada: a pausa fecha no término', montarAtividade(pausada, { fim: '10:00' }).pausas, [{ de: `${D}T09:00`, ate: `${D}T10:00` }])

const lug = { guids: ['g2'], ponto: { x: 1, y: 2, z: 3 }, pavimento: '1º', local: 'Laje L2 · 1º', frente: 'Lajes 1º', uid: '9' }
const antes = at({ local: 'Laje L1 · Térreo', localSugerido: 'Laje L1 · Térreo', frente: 'Minha frente', frenteSugerida: 'Lajes', uid: null })
const foi = levarParaOLugar(antes, lug)
conferir('mudou de lugar: leva pavimento e local; o que foi escrito à mão fica', [foi.guids, foi.pavimento, foi.local, foi.frente, foi.uid, levarParaOLugar({ ...antes, local: 'Fachada' }, lug).local], [['g2'], '1º', 'Laje L2 · 1º', 'Minha frente', null, 'Fachada'])

const hist = [at({ id: '1', fim: '09:00', pavimento: 'Térreo', frente: 'Lajes' }), at({ id: '2', data: '2026-12-28', fim: '10:00', pavimento: '1º' }), at({ id: '3', funcionarioId: 'f2', nome: 'Bia', fim: '08:30', pavimento: 'Térreo', frente: 'Lajes' }), at({ id: '4', funcionarioId: 'f3', nome: 'Caio', data: '2026-12-20' })]
conferir('histórico por pessoa e por data', [filtrarAtividades(hist).map((a) => a.id), filtrarAtividades(hist, { funcionarioId: 'f1' }).map((a) => a.id), filtrarAtividades(hist, { de: D, ate: D }).map((a) => a.id)], [['1', '3', '2', '4'], ['1', '2'], ['1', '3']])
const h = horasDoPeriodo(hist, AG)
conferir('horas por pessoa, pavimento e frente; sem término fica fora', [h.total, h.semTermino, h.porPessoa, h.porPavimento, h.porFrente], [210, 1,
  [{ nome: 'Ana', minutos: 180, pessoas: 1 }, { nome: 'Bia', minutos: 30, pessoas: 1 }],
  [{ nome: '1º', minutos: 120, pessoas: 1 }, { nome: 'Térreo', minutos: 90, pessoas: 2 }],
  [{ nome: 'Sem frente de serviço', minutos: 120, pessoas: 1 }, { nome: 'Lajes', minutos: 90, pessoas: 2 }]])
const dist = distribuicaoAgora([{ nome: 'Ana', pavimentos: ['Térreo'], frente: 'Lajes' }, { nome: 'Bia', pavimentos: ['Térreo'], frente: '' }, { nome: 'Caio', pavimentos: [], frente: 'Lajes' }])
conferir('distribuição de agora', [dist.porPavimento.map((x) => [x.nome, x.gente.length]), dist.porFrente.map((x) => [x.nome, x.gente.length])], [[['Térreo', 2], ['Fora das peças', 1]], [['Lajes', 2], ['Sem frente de serviço', 1]]])

const naData = (d, hora) => equipeNaData(hist, d, hora, AG).map((a) => a.id)
conferir('simulação: quem trabalhou no dia e, com hora, quem estava lá', [naData(D), naData('2026-12-28'), naData('2026-12-27'), naData(D, '08:40'), naData('2026-12-20'), naData('2026-12-21')], [['1', '3'], ['2'], [], ['1'], ['4'], []])

const pos = (l) => { const s = afastarRostos(l, 60, 80); return l.map((p) => [p.x + s[p.id].dx, p.y + s[p.id].dy]) }
const dez = pos(Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, x: 100 + i, y: 100 })))
conferir('dez no mesmo lugar: nenhum rosto tapa o outro, o primeiro fica no ponto', [dez[0], dez.every((a, i) => dez.every((b, j) => i === j || Math.abs(a[0] - b[0]) >= 59.9 || Math.abs(a[1] - b[1]) >= 79.9))], [[100, 100], true])
conferir('encostando: anda só o necessário', pos([{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 50, y: 0 }]), [[0, 0], [65, 0]])
conferir('longe um do outro: ninguém sai do lugar', pos([{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 200, y: 0 }]), [[0, 0], [200, 0]])
const beira = afastarRostos([{ id: 'a', x: 100, y: 70 }, { id: 'b', x: 105, y: 70 }, { id: 'c', x: 110, y: 70 }], 60, 80, { w: 200, h: 300, acima: 60 })
conferir('perto da beira: quem se afasta continua dentro do quadro', ['a', 'b', 'c'].every((id, i) => { const x = 100 + 5 * i + beira[id].dx, y = 70 + beira[id].dy; return x >= 30 && x <= 170 && y >= 60 && y <= 300 }), true)
conferir('texto do tempo', [textoDoTempo(5), textoDoTempo(125), textoDoTempo(null)], ['5 min', '2h05', '—'])

conferir('rosto do carômetro: pequeno no prédio inteiro, cresce ao aproximar e para de crescer', [0.16, 0.055, 0.03, 0.01, 0].map(tamanhoDoRosto), [24, 24, 40, 52, 52])

console.log(`${ok}/${tot} — atividades da equipe`)
process.exit(ok === tot ? 0 : 1)
