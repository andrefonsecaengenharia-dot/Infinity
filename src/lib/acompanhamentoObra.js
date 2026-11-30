// Acompanhamento da obra peça por peça: o engenheiro marca no 3D quando cada peça começou e
// terminou (execução real), e daqui sai a situação de cada uma e o percentual executado da obra.
// Registro por peça (GlobalId): { guid, inicio, horaInicio, fim, horaFim, m3, m3Solicitado, aco, por }
// (horas, m³ lançado, m³ solicitado à concreteira e aço em kg são opcionais). Puras: sem React, sem banco, sem window.
import { diasEntre } from './datas.js'
import { servicoDoRegistro, servicosDaPeca } from './mdo.js'

const DATA = /^\d{4}-\d{2}-\d{2}$/

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

export function validarExecucaoPeca({ inicio, fim, horaInicio = null, horaFim = null, m3 = null, m3Solicitado = null, aco = null }) {
  if (!DATA.test(inicio ?? '')) return 'Escolha a data de início.'
  if (fim && !DATA.test(fim)) return 'Data de término inválida.'
  if (fim && fim < inicio) return 'O término não pode ser antes do início.'
  if (horaInicio && !HORA.test(horaInicio)) return 'Hora de início inválida.'
  if (horaFim && !HORA.test(horaFim)) return 'Hora de término inválida.'
  if (horaFim && !fim) return 'Informe a data de término junto com a hora.'
  if (fim === inicio && horaInicio && horaFim && horaFim < horaInicio) return 'O término não pode ser antes do início.'
  if (m3 != null && (!(m3 >= 0) || m3 > 1000)) return 'Volume lançado inválido: use m³ entre 0 e 1000.'
  if (m3Solicitado != null && (!(m3Solicitado >= 0) || m3Solicitado > 1000)) return 'Volume solicitado inválido: use m³ entre 0 e 1000.'
  if (aco != null && (!(aco >= 0) || aco > 100000)) return 'Aço inválido: use kg entre 0 e 100.000.'
  return null
}

// Horas entre início e término (data + hora); sem as duas horas → null. Ex.: 2,5.
export function horasDeExecucao({ inicio, horaInicio, fim, horaFim }) {
  if (!inicio || !fim || !HORA.test(horaInicio ?? '') || !HORA.test(horaFim ?? '')) return null
  const min = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3))
  return (diasEntre(inicio, fim) * 1440 + min(horaFim) - min(horaInicio)) / 60
}

// Situação da peça: concluída (tem término), atrasada (não terminou e o cronograma mandava
// terminar antes de hoje), em andamento (começou) ou pendente. Chaves de SITUACOES (obra3d.js).
// A peça com a medição concluída (concretada) também conta como pronta.
export function situacaoDaPeca(registro, planejado, hoje, { medicaoConcluida = false } = {}) {
  if (registro?.fim || medicaoConcluida) return 'concluido'
  if (planejado?.fim && planejado.fim < hoje) return 'atrasado'
  if (registro?.inicio) return 'andamento'
  return 'pendente'
}

// Dias de trabalho contando o primeiro e o último (de 02 a 04 = 3 dias).
export const diasDeTrabalho = (inicio, fim) => (inicio && fim ? diasEntre(inicio, fim) + 1 : null)

export function contarPorSituacao(elementos, situacaoDe) {
  const c = { concluido: 0, andamento: 0, atrasado: 0, pendente: 0 }
  for (const e of elementos) if (e.guid) c[situacaoDe(e)]++
  return c
}

// Percentual executado da obra. Com orçamento, pesa pelo custo de cada peça (uma laje vale
// mais que uma porta); sem orçamento, conta peças. `executada(e)` diz se a peça terminou.
export function percentualExecutado(elementos, executada, custoPorPecaId = null) {
  const pecas = elementos.filter((e) => e.guid)
  const temCusto = Boolean(custoPorPecaId) && pecas.some((e) => custoPorPecaId[e.id] > 0)
  const peso = (e) => (temCusto ? custoPorPecaId[e.id] ?? 0 : 1)
  const feitas = pecas.filter(executada)
  const total = pecas.reduce((s, e) => s + peso(e), 0)
  const feito = feitas.reduce((s, e) => s + peso(e), 0)
  return {
    pct: total ? Math.round((feito / total) * 1000) / 10 : 0,
    base: temCusto ? 'custo' : 'pecas',
    feitas: feitas.length,
    total: pecas.length,
    valorFeito: temCusto ? Math.round(feito * 100) / 100 : null,
    valorTotal: temCusto ? Math.round(total * 100) / 100 : null,
  }
}

// Quando cada peça terminou de fato: o término marcado no acompanhamento ou, se não tiver,
// o término do último serviço da medição (concretagem/execução) concluído. { id: data }.
export function fimRealDasPecas(elementos, execucaoObra, execucoesMdo) {
  const exec = Object.fromEntries(execucaoObra.map((x) => [x.guid, x]))
  const r = {}
  for (const e of elementos) {
    if (!e.guid) continue
    if (exec[e.guid]?.fim) { r[e.id] = exec[e.guid].fim; continue }
    const ultimo = servicosDaPeca(e).at(-1)
    const m = execucoesMdo.find((x) => x.guid === e.guid && x.concluida && x.fim && servicoDoRegistro(x, e) === ultimo)
    if (m) r[e.id] = m.fim
  }
  return r
}

// Quando cada peça começou de fato: o início marcado no acompanhamento ou, se não tiver, o
// primeiro início registrado na medição. { id: data }.
export function inicioRealDasPecas(elementos, execucaoObra, execucoesMdo) {
  const exec = Object.fromEntries(execucaoObra.map((x) => [x.guid, x]))
  const r = {}
  for (const e of elementos) {
    if (!e.guid) continue
    const datas = [exec[e.guid]?.inicio, ...execucoesMdo.filter((x) => x.guid === e.guid).map((x) => x.inicio)].filter(Boolean).sort()
    if (datas.length) r[e.id] = exec[e.guid]?.inicio ?? datas[0]
  }
  return r
}

// O acompanhamento por andar: só os andares que já têm peças ligadas ao cronograma, de baixo
// para cima, com quantas estão concluídas. situacaoDe(e) → 'concluido' | 'andamento' | …
export function andamentoPorAndar(elementos, pavimentos, ligadas, situacaoDe) {
  const linhas = {}
  for (const e of elementos) {
    if (!e.guid || !ligadas.has(e.id)) continue
    const chave = e.pavimentoId ?? ''
    const l = (linhas[chave] ??= { pavimentoId: e.pavimentoId ?? null, total: 0, concluidas: 0, andamento: 0, ids: [] })
    l.total++
    l.ids.push(e.id)
    const s = situacaoDe(e)
    if (s === 'concluido') l.concluidas++
    else if (s === 'andamento') l.andamento++
  }
  const elevacao = Object.fromEntries(pavimentos.map((p) => [p.id, p.elevacao ?? 0]))
  const nome = Object.fromEntries(pavimentos.map((p) => [p.id, p.nome]))
  return Object.values(linhas)
    .map((l) => ({ ...l, nome: l.pavimentoId ? nome[l.pavimentoId] ?? 'Andar' : 'Sem pavimento', pct: Math.round((l.concluidas / l.total) * 100) }))
    .sort((a, b) => (elevacao[a.pavimentoId] ?? -1e9) - (elevacao[b.pavimentoId] ?? -1e9))
}
