// Simulação 4D do canteiro: numa régua de tempo única, as peças vão sendo construídas na ordem
// do cronograma, as pilhas de material chegam e acabam, e os caminhões do concreto entram pelo
// portão, ficam na peça e saem. Puras: sem React, sem 3D, sem banco. O tempo é um número de dias
// (dia inteiro = 00:00 daquele dia; 0,5 = meio-dia), para dias e horas caberem na mesma régua.
import { CORES_4D, pavimentoCitado, pctProjetado } from './project.js'
import { COR_CONCRETO } from './concretagem.js'

const DATA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/
const MINUTO = 1 / 1440

// "2026-12-01" (+ "08:30") → número de dias desde 1970 (sem fuso: a data é a da obra).
export function diaNum(iso, hora = null) {
  const [a, m, d] = iso.split('-').map(Number)
  const dia = Date.UTC(a, m - 1, d) / 864e5
  if (!hora) return dia
  return dia + (Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5))) * MINUTO
}

export function dataDoNum(t) {
  const d = new Date(Math.floor(t + 1e-9) * 864e5)
  return d.toISOString().slice(0, 10) // UTC de propósito: diaNum também é UTC
}

// "seg 01/12/2026" ou, com horaVisivel, "seg 01/12/2026 · 08:30".
export function rotuloDoInstante(t, horaVisivel = false) {
  const iso = dataDoNum(t)
  const dia = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(Math.floor(t + 1e-9) * 864e5).getUTCDay()]
  const texto = `${dia} ${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
  if (!horaVisivel) return texto
  const min = Math.round((t - Math.floor(t + 1e-9)) * 1440)
  return `${texto} · ${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
}

const limitar = (x) => Math.min(1, Math.max(0, x))

// A ordem em que as peças de uma tarefa são feitas: andar mais baixo primeiro (e um desempate fixo).
export const emOrdemDeObra = (ids, elevacaoDe = () => 0) => [...ids].sort((a, b) => elevacaoDe(a) - elevacaoDe(b) || String(a).localeCompare(String(b)))

// Janela de cada andar pelo cronograma: as tarefas que citam o nível (no nome ou no resumo acima,
// "Laje G1" › "Concretagem") vão do primeiro início ao último término. Se TODO andar do IFC acha o
// seu nível pelo nome ("G1", "PAV. L5"), vale o nome. Senão, pela ordem, espalhando os níveis por
// todos os andares de baixo para cima (o 1º nível no andar mais baixo, o último no topo): com mais
// andares no IFC que níveis no cronograma (Revit + TQS, níveis intermediários), nenhum andar fica de
// fora. Passe só os andares que têm peça. → { janelas: { pavimentoId: { de, ate } }, modo: 'nome' | 'ordem' | null }
export function janelasDosAndares({ tarefas, pavimentos }) {
  const niveis = {}
  for (const x of tarefas) {
    if (x.resumo || !DATA.test(x.inicio ?? '') || !DATA.test(x.fim ?? '')) continue
    const cod = [x.nome, ...[...(x.acima ?? [])].reverse()].map(pavimentoCitado).find(Boolean)
    if (!cod) continue
    const j = (niveis[cod] ??= { de: Infinity, ate: -Infinity })
    j.de = Math.min(j.de, diaNum(x.inicio)); j.ate = Math.max(j.ate, diaNum(x.fim) + 1)
  }
  const janelas = {}
  for (const p of pavimentos) { const c = pavimentoCitado(p.nome); if (c && niveis[c]) janelas[p.id] = niveis[c] }
  if (pavimentos.length && Object.keys(janelas).length === pavimentos.length) return { janelas, modo: 'nome' }
  const ordemNiveis = Object.values(niveis).sort((a, b) => a.de - b.de)
  if (!ordemNiveis.length) return { janelas: {}, modo: null }
  const ordemPavs = [...pavimentos].sort((a, b) => (a.elevacao ?? 0) - (b.elevacao ?? 0))
  const n = ordemNiveis.length
  const m = ordemPavs.length
  const porOrdem = {}
  ordemPavs.forEach((p, i) => { porOrdem[p.id] = ordemNiveis[m === 1 ? 0 : Math.round((i * (n - 1)) / (m - 1))] })
  return { janelas: porOrdem, modo: 'ordem' }
}

// ── Planejado na data (pedido do dono, 17/12): o prazo da integração contra o que foi executado ──
// prazo: { inicio, fim } das tarefas da peça; fim: dia em que foi executada (ou null).
// executada (verde, mesmo sem tarefa) · atrasada (vermelho: o prazo acabou e não foi feita) · no_prazo (cor de concreto: já
// devia ter começado e o prazo não acabou) · futura e sem_prazo (não aparecem). Numa data depois de hoje só é atraso
// o prazo que já venceu hoje: o resto ainda pode ser feito a tempo.
export function situacaoNoPrazo({ prazo = null, fim = null, data, hoje }) {
  if (fim && fim <= data) return 'executada'
  if (!prazo) return 'sem_prazo'
  if (prazo.inicio > data) return 'futura'
  return prazo.fim < (data < hoje ? data : hoje) ? 'atrasada' : 'no_prazo'
}
const CORES_NO_PRAZO = { executada: CORES_4D.concluida, atrasada: CORES_4D.atrasada, no_prazo: COR_CONCRETO }
export const estiloNoPrazo = (situacao) => (CORES_NO_PRAZO[situacao] ? { cor: CORES_NO_PRAZO[situacao], opacidade: 1 } : { cor: '#55625B', opacidade: 0 })
// O prazo de cada peça: o da integração. Sem nenhuma peça integrada, o do andar (janelasDosAndares).
export function prazosDaSimulacao({ pecas, elementos, janelasAndares = {} }) {
  if (Object.keys(pecas).length) return pecas
  return Object.fromEntries(elementos.filter((e) => janelasAndares[e.pavimentoId]).map((e) => {
    const j = janelasAndares[e.pavimentoId]
    return [e.id, { inicio: dataDoNum(j.de), fim: dataDoNum(j.ate - 1) }]
  }))
}

// Janelas pelo que foi feito na obra (Acompanhamento/Medição): a peça aparece no dia em que
// começou e fica pronta no fim do dia do término. Só término: aparece pronta naquele dia.
// Começada e sem término: em construção até hoje (ate = Infinity, nunca fica pronta).
export function janelasReais({ inicioReal = {}, fimReal = {} }) {
  const janelas = {}
  for (const id of new Set([...Object.keys(inicioReal), ...Object.keys(fimReal)])) {
    const ini = DATA.test(inicioReal[id] ?? '') ? inicioReal[id] : null
    const fim = DATA.test(fimReal[id] ?? '') ? fimReal[id] : null
    if (fim) janelas[id] = { de: diaNum(ini && ini <= fim ? ini : fim), ate: diaNum(fim) + 1 }
    else if (ini) janelas[id] = { de: diaNum(ini), ate: Infinity }
  }
  return janelas
}

// Situação da peça no instante: futura, em construção (f de 0 a 1) ou pronta.
export function situacaoNaSimulacao(janela, t) {
  if (!janela) return { estado: 'sem', f: 0 }
  if (t < janela.de) return { estado: 'futura', f: 0 }
  if (t >= janela.ate) return { estado: 'pronta', f: 1 }
  return { estado: 'construindo', f: Number.isFinite(janela.ate) ? (t - janela.de) / (janela.ate - janela.de) : 0.5 } // sem término: meio cheia
}

// Como a peça aparece: futura não aparece, em construção vai da cor de concreto transparente à cheia,
// executada fica verde. Sem tarefa não aparece (o 3D desenha qualquer transparência como vidro a 32%:
// 0,05 virava uma torre fantasma no primeiro dia).
export function estiloNaSimulacao({ estado, f }) {
  if (estado === 'sem') return { cor: '#55625B', opacidade: 0 }
  if (estado === 'futura') return { cor: '#9AA5A0', opacidade: 0 } // ainda não existe: não aparece
  if (estado === 'construindo') return { cor: COR_CONCRETO, opacidade: Math.round((0.35 + 0.65 * f) * 20) / 20 }
  return { cor: CORES_4D.concluida, opacidade: 1 }
}

// Material do canteiro: entregas ({ data, quantidade }) e consumo ao longo de uma tarefa
// ({ uid, quantidade }). → { entregue, consumido, saldo, estado, fracao } no instante.
// estado: 'antes' (nada chegou), 'estoque', 'acabou' (chegou e foi todo usado) ou 'falta'
// (o serviço já precisava de mais do que chegou). fracao: altura da pilha (0 a 1) pelo total entregue.
export function saldoDoMaterial(material, t, tarefas) {
  const entregas = material.entregas ?? []
  const total = entregas.reduce((s, e) => s + (Number(e.quantidade) || 0), 0)
  const entregue = entregas.filter((e) => diaNum(e.data) <= t).reduce((s, e) => s + (Number(e.quantidade) || 0), 0)
  const tarefa = material.consumo ? tarefas.find((x) => x.uid === material.consumo.uid && DATA.test(x.inicio ?? '') && DATA.test(x.fim ?? '')) : null
  const dur = tarefa ? diaNum(tarefa.fim) + 1 - diaNum(tarefa.inicio) : 0
  const andou = !tarefa ? 0 : dur > 0 ? limitar((t - diaNum(tarefa.inicio)) / dur) : t >= diaNum(tarefa.inicio) ? 1 : 0
  const precisa = tarefa ? (Number(material.consumo.quantidade) || 0) * andou : 0
  const consumido = Math.min(precisa, entregue)
  const saldo = entregue - consumido
  const estado = entregue === 0 ? (precisa > 0 ? 'falta' : 'antes') : precisa > entregue + 1e-9 ? 'falta' : saldo <= 1e-9 ? 'acabou' : 'estoque'
  return { entregue, consumido, saldo, estado, fracao: total > 0 ? saldo / total : 0 }
}

export const CORES_MATERIAL = { estoque: '#3DA5FF', acabou: '#9AA5A0', falta: CORES_4D.atrasada, antes: '#3DA5FF' }

// Caminhão do concreto no instante: vem do portão até a peça em 10 min antes da chegada, fica até
// a saída (sem saída, 1 h), volta em 10 min. → null fora da obra, ou { fase, x, z, angulo }.
const VIAGEM = 10 * MINUTO
export function caminhaoNoInstante(caminhao, t, portao, destino) {
  if (!portao || !destino || !DATA.test(caminhao.data ?? '') || !HORA.test(caminhao.chegada ?? '')) return null
  const chega = diaNum(caminhao.data, caminhao.chegada)
  const sai = HORA.test(caminhao.saida ?? '') ? diaNum(caminhao.data, caminhao.saida) : chega + 60 * MINUTO
  let fase, f
  if (t < chega - VIAGEM || t > sai + VIAGEM) return null
  if (t < chega) { fase = 'chegando'; f = (t - (chega - VIAGEM)) / VIAGEM }
  else if (t <= sai) { fase = 'descarregando'; f = 1 }
  else { fase = 'saindo'; f = 1 - (t - sai) / VIAGEM }
  const dx = destino.x - portao.x
  const dz = destino.z - portao.z
  return { fase, x: portao.x + dx * f, z: portao.z + dz * f, angulo: Math.atan2(dx, dz) + (fase === 'saindo' ? Math.PI : 0) }
}

// Os instantes da régua: um por dia do início ao fim; nos dias com caminhão, de 10 em 10 minutos
// entre 30 min antes da primeira chegada e 30 min depois da última saída (para ver os caminhões
// andando). → [{ t, hora }] em ordem; hora = true quando o instante é dentro do dia.
export function instantesDaSimulacao({ inicio, fim, caminhoes = [] }) {
  if (!DATA.test(inicio ?? '') || !DATA.test(fim ?? '') || fim < inicio) return []
  const janelaDia = {}
  for (const c of caminhoes) {
    if (!DATA.test(c.data ?? '') || !HORA.test(c.chegada ?? '')) continue
    const chega = diaNum(c.data, c.chegada)
    const sai = HORA.test(c.saida ?? '') ? diaNum(c.data, c.saida) : chega + 60 * MINUTO
    const j = (janelaDia[c.data] ??= { de: chega, ate: sai })
    j.de = Math.min(j.de, chega); j.ate = Math.max(j.ate, sai)
  }
  const lista = []
  for (let d = diaNum(inicio); d <= diaNum(fim); d++) {
    const j = janelaDia[dataDoNum(d)]
    lista.push({ t: d, hora: false })
    if (!j) continue
    // em minutos inteiros do dia (somar frações de dia perde o último passo)
    const de = Math.max(0, Math.floor((Math.round((j.de - d) * 1440) - 30) / 10) * 10)
    const ate = Math.min(1430, Math.round((j.ate - d) * 1440) + 30)
    for (let m = de; m <= ate; m += 10) if (m > 0) lista.push({ t: d + m / 1440, hora: true })
  }
  lista.push({ t: diaNum(fim) + 1, hora: false }) // o fim do último dia: tudo do cronograma pronto
  return lista
}

// A simulação inteira (a mesma no 4D-5D do engenheiro e na Interação 4D de quem acompanha, 22/12).
// real = Executado (pelo que foi marcado na obra); senão Planejado (prazo da integração contra o dia em que foi executada:
// término marcado ou todo o concreto lançado, diaConcreto por guid). caminhoes: os registros antigos de caminhão com dia e chegada.
export function montarSimulacao4D({ real, tarefas, pecas, elementos, pavimentos, inicioReal = {}, fimReal = {}, diaConcreto = {}, caminhoes = [], hoje }) {
  const comPeca = new Set(elementos.map((e) => e.pavimentoId))
  const integrada = Object.keys(pecas).length > 0
  const janelas = real ? janelasReais({ inicioReal, fimReal }) : {}
  const prazos = real ? {} : prazosDaSimulacao({ pecas, elementos, janelasAndares: integrada ? {} : janelasDosAndares({ tarefas, pavimentos: pavimentos.filter((p) => comPeca.has(p.id)) }).janelas })
  const fimDe = Object.fromEntries(elementos.map((e) => [e.id, fimReal[e.id] ?? diaConcreto[e.guid]]).filter(([, d]) => d))
  const ids = Object.keys(real ? janelas : { ...prazos, ...fimDe })
  // Executado: do primeiro dia marcado até hoje. Planejado: do início ao fim do cronograma.
  const datas = (real ? [...Object.values(inicioReal), ...Object.values(fimReal), ...caminhoes.map((c) => c.data)].filter((d) => d <= hoje).concat(hoje)
    : [...tarefas.filter((x) => !x.resumo && x.inicio && x.fim).flatMap((x) => [x.inicio, x.fim]), ...caminhoes.map((c) => c.data)]).sort()
  const idDoGuid = Object.fromEntries(elementos.filter((e) => e.guid).map((e) => [e.guid, e.id]))
  const instantes = datas.length && (!real || Object.keys(janelas).length) ? instantesDaSimulacao({ inicio: datas[0], fim: datas.at(-1), caminhoes }) : []
  return {
    janelas, ids, caminhoes, idDoGuid, real, instantes, integrada,
    semTarefa: elementos.filter((e) => !prazos[e.id] && !fimDe[e.id]).length,
    situacao: (id, t) => situacaoNoPrazo({ prazo: prazos[id], fim: fimDe[id], data: dataDoNum(t), hoje }),
    // como pintar a peça no instante t
    estilo: (id, t) => (real ? estiloNaSimulacao(situacaoNaSimulacao(janelas[id], t)) : estiloNoPrazo(situacaoNoPrazo({ prazo: prazos[id], fim: fimDe[id], data: dataDoNum(t), hoje }))),
  }
}
// Tocando: o próximo passo da régua. vel = 1 anda instante a instante; 7 ou 30 pulam esses dias.
export function proximoInstante(instantes, i, vel) {
  const fim = instantes.length - 1
  if (vel === 1) return Math.min(i + 1, fim)
  let j = i + 1
  while (j < fim && instantes[j].t < instantes[i].t + vel) j++
  return Math.min(j, fim)
}

// Data digitada na simulação (pedido do dono, 17/12). Enquanto se digita o ano, o campo passa por 0002, 0020…: ainda não vale.
export const dataDigitadaVale = (data) => DATA.test(data ?? '') && data >= '1990-01-01'
// Posição da régua para a data: o começo daquele dia; fora do cronograma, a ponta mais perto.
export function indiceDaData(instantes, data) {
  const i = instantes.findIndex((x) => x.t >= diaNum(data))
  return i < 0 ? Math.max(0, instantes.length - 1) : i
}

// Em que etapa a obra deveria estar na data, só pelo cronograma (não olha o que foi marcado feito).
// situacao: 'antes' (a obra ainda não começou), 'durante' ou 'depois' (já devia ter terminado).
// pct = quanto da obra devia estar pronto no fim do dia, pesado pelo prazo de cada tarefa (como o Project).
// ultimas/proximas: as que terminaram/começam mais perto da data. Marco e resumo não são etapa. Sem tarefa com datas: null.
export function etapaNaData(tarefas, data) {
  const lista = tarefas.filter((x) => !x.resumo && !x.marco && DATA.test(x.inicio ?? '') && DATA.test(x.fim ?? '') && x.inicio <= x.fim)
  if (!lista.length) return null
  const inicio = lista.reduce((m, x) => (x.inicio < m ? x.inicio : m), lista[0].inicio)
  const fim = lista.reduce((m, x) => (x.fim > m ? x.fim : m), lista[0].fim)
  let dias = 0
  let feito = 0
  for (const x of lista) {
    const dur = diaNum(x.fim) - diaNum(x.inicio) + 1
    dias += dur
    feito += dur * pctProjetado(x.inicio, x.fim, data)
  }
  const resumir = (x) => ({ uid: x.uid, nome: x.nome, acima: x.acima ?? [], inicio: x.inicio, fim: x.fim, pct: pctProjetado(x.inicio, x.fim, data) })
  const prontas = lista.filter((x) => x.fim < data)
  const futuras = lista.filter((x) => x.inicio > data)
  const ultimoFim = prontas.reduce((m, x) => (x.fim > m ? x.fim : m), '')
  const proximoInicio = futuras.reduce((m, x) => (m && m < x.inicio ? m : x.inicio), '')
  return {
    situacao: data < inicio ? 'antes' : data > fim ? 'depois' : 'durante', inicio, fim,
    pct: Math.round((feito / dias) * 10) / 10,
    total: lista.length, concluidas: prontas.length, faltam: futuras.length,
    emAndamento: lista.filter((x) => x.inicio <= data && x.fim >= data).sort((a, b) => a.inicio.localeCompare(b.inicio)).map(resumir),
    ultimas: prontas.filter((x) => x.fim === ultimoFim).map(resumir),
    proximas: futuras.filter((x) => x.inicio === proximoInicio).map(resumir),
  }
}

// O canteiro: portão (ponto no chão) e materiais. Confere antes de guardar.
export function validarMaterialCanteiro(m) {
  if (String(m.nome ?? '').trim().length < 2) return 'Dê um nome ao material.'
  if (!String(m.unidade ?? '').trim()) return 'Informe a unidade (m³, kg, un, saco…).'
  for (const e of m.entregas ?? []) {
    if (!DATA.test(e.data ?? '')) return 'Cada entrega precisa de uma data.'
    if (!(Number(e.quantidade) > 0)) return 'A quantidade de cada entrega precisa ser maior que zero.'
  }
  if (m.consumo && !(Number(m.consumo.quantidade) > 0)) return 'Informe quanto a tarefa consome (maior que zero).'
  return null
}
