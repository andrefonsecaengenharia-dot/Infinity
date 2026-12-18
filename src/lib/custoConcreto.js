// Custo do concreto (pedido do dono, 18/12): o item "concreto" do orçamento tem o preço por m³; com o volume do
// IFC dá o programado e, com o que os caminhões lançaram nas peças, o custo do consumo. Puras: sem React, sem banco.
// O item é um item comum do orçamento (em m³) com a marca concreto: { classe, slump } — classe null = as peças sem preço
// próprio; slump null = qualquer um. Item sem peça ligada vale como tabela: é o preço do caminhão daquele slump.
import { lerPreco, precosDoItem } from './orcamentoModelo.js'
import { distribuicaoDoCaminhao } from './concretagem.js'

const centavos = (v) => Math.round(v * 100) / 100

// Classes de abatimento da NBR 8953 (pedido do dono, 18/12: S100 e S160 têm preços diferentes). de/ate em cm, ate não entra.
export const CLASSES_SLUMP = [
  { id: 'S10', de: 1, ate: 5 }, { id: 'S50', de: 5, ate: 10 }, { id: 'S100', de: 10, ate: 16 }, { id: 'S160', de: 16, ate: 22 }, { id: 'S220', de: 22, ate: Infinity },
]
export const classeDoSlump = (cm) => CLASSES_SLUMP.find((c) => cm >= c.de && cm < c.ate)?.id ?? null
const chave = (classe, slump) => `${classe ?? ''}|${slump ?? ''}`
const chaveDoItem = (it) => chave(it.concreto.classe, it.concreto.slump)
export const itemDoConcreto = (itens, classe, slump) => (itens ?? []).find((it) => it.concreto && chaveDoItem(it) === chave(classe, slump)) ?? null
// Já há preço para esta classe, com ou sem slump? (só o primeiro entra ligado a todas as peças, senão tomaria o lugar dele)
export const temPrecoDaClasse = (itens, classe) => (itens ?? []).some((it) => it.concreto && (it.concreto.classe ?? null) === (classe ?? null))

export const nomeDoConcreto = (classe, slump = null) => ['Concreto', classe, slump].filter(Boolean).join(' ')
export function validarPrecoConcreto(preco) {
  const p = lerPreco(preco)
  return Number.isFinite(p) && p > 0 && p <= 100000 ? null : 'Preço por m³: um número maior que zero (ex.: 480,00).'
}

// Liga o item de concreto às peças. Cada peça tem um preço de concreto só: o último ligado fica; o geral (classe null)
// não tira a peça do preço da classe dela. Devolve o { guid: [ids] } novo.
export function ligarConcreto({ itens, pecas }, item, guids) {
  const outros = new Set(itens.filter((it) => it.concreto && it.id !== item.id).map((it) => it.id))
  const daClasse = new Set(itens.filter((it) => it.concreto?.classe).map((it) => it.id))
  const novo = { ...pecas }
  for (const g of guids) {
    const ids = novo[g] ?? []
    if (!item.concreto.classe && ids.some((id) => daClasse.has(id))) continue
    novo[g] = [...new Set([...ids.filter((id) => !outros.has(id)), item.id])]
  }
  return novo
}

// Ligando à mão ou pela planilha: dos itens de concreto da peça fica só o último ligado (dois contariam em dobro).
export function soUmConcreto(itens, ids) {
  const concreto = new Set(itens.filter((it) => it.concreto).map((it) => it.id))
  const vale = ids.findLast((id) => concreto.has(id))
  return ids.filter((id) => !concreto.has(id) || id === vale)
}

// { porPeca: { guid: { preco, classe } }, tabela } das peças com item de concreto (só o material: é o preço da
// concreteira). tabela: o preço de cada classe e slump. Sem item nenhum: null.
export function precosDoConcreto(orcamento) {
  const itens = (orcamento?.itens ?? []).filter((it) => it.concreto)
  if (!itens.length) return null
  const porId = Object.fromEntries(itens.map((it) => [it.id, { preco: precosDoItem(it).material, classe: it.concreto.classe ?? null }]))
  const porPeca = {}
  for (const [g, ids] of Object.entries(orcamento.pecas)) for (const id of ids) if (porId[id]) porPeca[g] = porId[id]
  return { porPeca, tabela: Object.fromEntries(itens.map((it) => [chaveDoItem(it), porId[it.id].preco])) }
}

// Peças de concreto que já estão em outro item em m³: o concreto pode estar contado nele também.
export function concretoEmDobro({ itens, pecas }, guids) {
  const m3 = new Set(itens.filter((it) => it.unidade === 'm³' && !it.concreto).map((it) => it.id))
  return guids.filter((g) => pecas[g]?.some((id) => m3.has(id))).length
}

// Programado (volume de projeto × preço do item da peça) e lançado (m³ de cada caminhão × o preço do slump da nota dele;
// sem preço para esse slump, o do item da peça). concs: as concretagens que contam. semPreco: peças fora das duas somas.
// porSlump: o lançado aberto por slump e preço.
export function custoDoConcreto(guids, concs, { precos, volumeDe }) {
  const alvo = new Set(guids)
  const t = { programado: 0, lancado: 0, m3Programado: 0, m3Lancado: 0, semPreco: 0, semVolume: 0 }
  for (const g of alvo) {
    const p = precos.porPeca[g]
    if (!p) { t.semPreco++; continue }
    const v = volumeDe(g)
    if (v == null) t.semVolume++
    t.programado += (v ?? 0) * p.preco; t.m3Programado += v ?? 0
  }
  const linhas = {}
  for (const conc of concs) for (const cam of conc.caminhoes ?? []) for (const d of distribuicaoDoCaminhao(cam, conc)) {
    const p = precos.porPeca[d.guid]
    if (!p || !alvo.has(d.guid)) continue
    const slump = classeDoSlump(cam.slump)
    const preco = precos.tabela[chave(p.classe, slump)] ?? p.preco
    t.lancado += d.m3 * preco; t.m3Lancado += d.m3
    const l = (linhas[`${slump}|${preco}`] ??= { slump, preco, m3: 0 })
    l.m3 += d.m3
  }
  const r3 = (n) => Math.round(n * 1000) / 1000
  return {
    ...t, programado: centavos(t.programado), lancado: centavos(t.lancado), m3Programado: r3(t.m3Programado), m3Lancado: r3(t.m3Lancado),
    porSlump: Object.values(linhas).map((l) => ({ ...l, m3: r3(l.m3) })).sort((a, b) => a.preco - b.preco),
  }
}
