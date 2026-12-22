// Tela de quem acompanha (pedido do dono, 21/12): a programação do plano de concretagem, só para ver, sem valores.
// Junta a etapa do plano e a concretagem do dia ligada a ela num item só. Puras: sem React, sem banco.
import { distribuicaoDoCaminhao, duracaoDaConcretagem, ehConcretagemDoDia, faseDoCaminhao, foiNaoRealizada, lancadoPorPeca, pecasComLancamentoConcluido, situacaoProgramada, temposDoCaminhao } from './concretagem.js'
import { ehEtapaDoPlano } from './planoConcretagem.js'
import { CORES_4D } from './project.js'
import { diasEntre } from './datas.js'

// As cores do 4D aprovadas pelo dono: amarelo vem aí, laranja em andamento, verde pronta, vermelho não aconteceu.
export const SITUACOES_PROGRAMACAO = {
  andamento: { nome: 'Em andamento', cor: CORES_4D.andamento },
  programada: { nome: 'Programada', cor: CORES_4D.vinculada },
  nao_realizada: { nome: 'Não realizada', cor: CORES_4D.atrasada },
  concluida: { nome: 'Concluída', cor: CORES_4D.concluida },
}

// O que a tela de quem acompanha não usa e não recebe: quem registrou, nota, placa, lacre, concreteira e a justificativa escrita.
const INTERNOS = new Set(['por', 'nf', 'placa', 'lacre', 'concreteira', 'justificativa'])
export const semDadosInternos = (lista) => JSON.parse(JSON.stringify(lista, (k, v) => (INTERNOS.has(k) ? undefined : v)))

const r3 = (n) => Math.round(n * 1000) / 1000

// Ligada: a etapa e a concretagem dela contam uma vez só. Concretagem sem etapa e etapa sem concretagem também entram.
// lista: a lista 'concretagens' da obra. volumeDe(guid) → m³ de projeto | null; classeDe(guid) → 'C35' | null.
export function programacaoDasConcretagens(lista, { volumeDe, classeDe = () => null, hoje }) {
  const concs = lista.filter(ehConcretagemDoDia)
  const etapas = lista.filter(ehEtapaDoPlano)
  const prontas = pecasComLancamentoConcluido(concs, volumeDe)
  const etapaDa = Object.fromEntries(etapas.filter((e) => e.concretagemId).map((e) => [e.concretagemId, e]))
  const comConc = new Set(concs.map((c) => c.id))
  const pares = [...concs.map((conc) => ({ conc, etapa: etapaDa[conc.id] ?? null })), ...etapas.filter((e) => !comConc.has(e.concretagemId)).map((etapa) => ({ conc: null, etapa }))]
  return pares.map(({ conc, etapa }) => {
    const pecas = conc?.pecas.length ? conc.pecas : etapa?.pecas ?? []
    const data = conc?.data ?? etapa?.data ?? null
    const programada = conc ? situacaoProgramada(conc, hoje) : null
    const pronta = Boolean(conc?.finalizada) || (Boolean(conc?.caminhoes?.length) && pecas.length > 0 && pecas.every((g) => prontas.has(g)))
    const aCaminho = conc?.aCaminho ?? []
    const situacao = pronta ? 'concluida'
      : programada === 'realizada' || (programada === 'programada' && data === hoje && aCaminho.length) ? 'andamento'
        : ['nao_realizada', 'sem_justificativa'].includes(programada) || (!conc && data && data < hoje) ? 'nao_realizada' : 'programada'
    const volume = r3(pecas.reduce((s, g) => s + (volumeDe(g) ?? 0), 0))
    const lancadoDe = conc ? lancadoPorPeca(conc).porPeca : {}
    const lancado = r3(Object.values(lancadoDe).reduce((s, l) => s + l.m3, 0))
    return {
      id: conc?.id ?? etapa.id, nome: etapa?.nome || conc?.titulo || 'Concretagem', numero: conc?.numero || null,
      data, inicio: conc?.horaInicio ?? null, fim: conc?.horaFim ?? null, terminouEm: conc?.finalizada ?? null, pecas, situacao, volume, solicitado: conc?.pedidoM3 ?? null, lancado,
      // bloco a bloco (pedido do dono, 21/12): volume do IFC e o que já foi lançado nele
      blocos: pecas.map((guid) => { const projeto = volumeDe(guid) ?? null; const m3 = lancadoDe[guid]?.m3 ?? 0; return { guid, projeto, lancado: m3, pct: projeto > 0 ? Math.min(100, Math.round((m3 / projeto) * 100)) : 0 } }),
      pct: pronta ? 100 : volume > 0 ? Math.min(100, Math.round((lancado / volume) * 100)) : 0,
      classes: [...new Set(pecas.map(classeDe).filter(Boolean))].sort(),
      motivo: conc && foiNaoRealizada(conc) ? conc.naoRealizadas.at(-1).motivo : null,
      remarcadaDe: conc && situacao !== 'nao_realizada' ? conc.naoRealizadas?.at(-1)?.data ?? null : null,
      ...tempoDaConcretagem(conc, situacao, data === hoje),
      caminhoes: [...(conc?.caminhoes ?? []), ...aCaminho].sort((a, b) => ordemNaObra(a).localeCompare(ordemNaObra(b))).map((c) => horariosDoCaminhao(c, conc, data === hoje && !pronta)),
    }
  })
}

// Cronômetro da concretagem (pedido do dono, 22/12): em andamento no dia, conta da hora de início da equipe (a mesma do
// relatório); sem ela, da 1ª saída da usina (ou chegada). Concluída: quanto durou, se início e término foram informados.
const HORA_OK = /^\d{2}:\d{2}$/
function tempoDaConcretagem(conc, situacao, ehHoje) {
  if (!conc) return { cronometro: null, duracao: null }
  if (situacao === 'concluida') return { cronometro: null, duracao: duracaoDaConcretagem(conc) }
  if (situacao !== 'andamento' || !ehHoje) return { cronometro: null, duracao: null }
  const horas = [...(conc.caminhoes ?? []), ...(conc.aCaminho ?? [])].map((c) => c.usina || c.chegada).filter((h) => HORA_OK.test(h ?? '')).sort()
  return { cronometro: HORA_OK.test(conc.horaInicio ?? '') ? conc.horaInicio : horas[0] ?? null, duracao: null }
}

// Os horários de cada caminhão (pedido do dono, 21/12): saída da usina, chegada, início e fim da descarga.
// desde: de que hora o cronômetro conta (só no dia da concretagem). min: quanto durou cada parte que já acabou.
const ordemNaObra = (c) => c.chegada || `99 ${c.usina ?? ''}` // quem ainda não chegou fica por último
function horariosDoCaminhao(c, conc, aoVivo) {
  const onde = conc.caminhoes?.includes(c) ? distribuicaoDoCaminhao(c, conc) : [] // a caminho ainda não lançou nada
  const t = temposDoCaminhao(c)
  const { fase, desde } = faseDoCaminhao(c)
  return {
    id: c.id, numero: c.numero || null, m3: c.m3 ?? null, lancado: r3(onde.reduce((s, d) => s + d.m3, 0)), onde: onde.map((d) => d.guid), usina: t.usina, chegada: t.chegada, inicio: t.inicio, fim: t.fim, situacao: fase, desde: aoVivo ? desde : null,
    // tempo corrido desde a saída da usina até o fim da descarga (pedido do dono, 22/12); terminou: vale o total
    desdeUsina: aoVivo && !t.fim && !c.descarregado ? t.usina || t.chegada : null,
    min: { chegada: t.trajeto, inicio: t.espera, fim: t.descarga }, total: t.total,
  }
}

// A lista em blocos, na ordem de quem quer saber "o que acontece agora e o que vem". Blocos vazios não aparecem.
export function blocosDaProgramacao(itens, hoje) {
  const pelaData = (a, b) => (a.data ?? '9').localeCompare(b.data ?? '9') || (a.inicio ?? '99').localeCompare(b.inicio ?? '99')
  const de = (s, filtro = () => true) => itens.filter((x) => x.situacao === s && filtro(x)).sort(pelaData)
  return [
    { id: 'andamento', nome: 'Em andamento', itens: de('andamento') },
    { id: 'hoje', nome: 'Hoje', itens: de('programada', (x) => x.data === hoje) },
    { id: 'proximas', nome: 'Próximas', itens: de('programada', (x) => x.data && x.data !== hoje) },
    { id: 'sem_data', nome: 'Ainda sem data', itens: de('programada', (x) => !x.data) },
    { id: 'nao_realizada', nome: 'Não realizadas, esperando nova data', itens: de('nao_realizada') },
    { id: 'concluida', nome: 'Concluídas', itens: de('concluida').reverse() },
  ].filter((b) => b.itens.length)
}

export function resumoDaProgramacao(itens, hoje) {
  const programadas = itens.filter((x) => x.situacao === 'programada' && x.data).sort((a, b) => a.data.localeCompare(b.data))
  return {
    total: itens.length, concluidas: itens.filter((x) => x.situacao === 'concluida').length, andamento: itens.filter((x) => x.situacao === 'andamento').length,
    volume: r3(itens.reduce((s, x) => s + x.volume, 0)), lancado: r3(itens.reduce((s, x) => s + x.lancado, 0)),
    proxima: programadas[0] ?? null, quando: programadas[0] ? quandoSera(programadas[0].data, hoje) : null,
  }
}

export function quandoSera(data, hoje) {
  const n = diasEntre(hoje, data)
  return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : n > 0 ? `em ${n} dias` : `há ${-n} dias`
}

// O andar em que a obra está (pedido do dono, 21/12: o 3D de quem acompanha mostra sempre a obra até ele): o mais alto
// com concretagem começada, nunca abaixo do térreo; nada começado e sem térreo, o da próxima programada.
// pavimentoDe(guid): a tela não conta fundação, que alguns IFCs cadastram no andar de cima.
// aberto: a concretagem escolhida na lista entra na conta, para as peças dela aparecerem. null = prédio inteiro.
export function andarDaObra(itens, pavimentos, pavimentoDe, aberto = null) {
  const semAcento = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const comecadas = itens.filter((x) => ['andamento', 'concluida'].includes(x.situacao) || x.lancado > 0)
  const andaresDe = (lista) => { const ids = new Set(lista.flatMap((x) => x.pecas.map(pavimentoDe))); return pavimentos.filter((p) => ids.has(p.id)) }
  let base = [...andaresDe(comecadas), ...pavimentos.filter((p) => /\bterreo\b/.test(semAcento(p.nome)))]
  if (!base.length) base = andaresDe(itens.filter((x) => x.situacao === 'programada' && x.data).sort((a, b) => a.data.localeCompare(b.data)).slice(0, 1))
  if (!base.length && comecadas.length) base = [...pavimentos].sort((a, b) => (a.elevacao ?? 0) - (b.elevacao ?? 0)).slice(0, 1) // só fundação feita
  const altura = (p) => p.elevacao ?? -Infinity
  return [...base, ...andaresDe(aberto ? [aberto] : [])].reduce((alto, p) => (!alto || altura(p) > altura(alto) ? p : alto), null)?.id ?? null
}

// guid → item, para pintar o 3D. Peça em dois itens: vale o que pede mais atenção agora.
const PESO = ['andamento', 'nao_realizada', 'programada', 'concluida']
export function itemDasPecas(itens) {
  const m = {}
  for (const x of [...itens].sort((a, b) => PESO.indexOf(b.situacao) - PESO.indexOf(a.situacao))) for (const g of x.pecas) m[g] = x
  return m
}
