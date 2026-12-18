// Custo do concreto (pedido do dono, 18/12): o item "concreto" do orçamento tem o preço por m³; com o volume do
// IFC dá o programado e, com o que os caminhões lançaram nas peças, o custo do consumo. Puras: sem React, sem banco.
// O item é um item comum do orçamento (em m³) com a marca concreto: { classe } — classe null = as peças sem preço próprio.
import { lerPreco, precosDoItem } from './orcamentoModelo.js'
import { lancadoPorPeca } from './concretagem.js'

const centavos = (v) => Math.round(v * 100) / 100

export const nomeDoConcreto = (classe) => (classe ? `Concreto ${classe}` : 'Concreto')
export function validarPrecoConcreto(preco) {
  const p = lerPreco(preco)
  return Number.isFinite(p) && p > 0 && p <= 100000 ? null : 'Preço por m³: um número maior que zero (ex.: 480,00).'
}

// Liga o item de concreto às peças. Cada peça tem um preço de concreto só: o da classe ganha do geral, e o geral
// (classe null) só entra nas que ainda não têm. Devolve o { guid: [ids] } novo.
export function ligarConcreto({ itens, pecas }, item, guids) {
  const outros = new Set(itens.filter((it) => it.concreto && it.id !== item.id).map((it) => it.id))
  const novo = { ...pecas }
  for (const g of guids) {
    const ids = novo[g] ?? []
    if (!item.concreto.classe && ids.some((id) => outros.has(id))) continue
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

// { guid: R$/m³ } das peças com item de concreto (só o material: é o preço da concreteira). Sem item nenhum: null.
export function precosDoConcreto(orcamento) {
  const preco = Object.fromEntries((orcamento?.itens ?? []).filter((it) => it.concreto).map((it) => [it.id, precosDoItem(it).material]))
  if (!Object.keys(preco).length) return null
  const out = {}
  for (const [g, ids] of Object.entries(orcamento.pecas)) for (const id of ids) if (preco[id] != null) out[g] = preco[id]
  return out
}

// Peças de concreto que já estão em outro item em m³: o concreto pode estar contado nele também.
export function concretoEmDobro({ itens, pecas }, guids) {
  const m3 = new Set(itens.filter((it) => it.unidade === 'm³' && !it.concreto).map((it) => it.id))
  return guids.filter((g) => pecas[g]?.some((id) => m3.has(id))).length
}

// Programado (volume de projeto × preço) e lançado (m³ dos caminhões nas peças × preço) destas peças.
// concs: as concretagens que contam. semPreco: peças sem preço, que ficam fora das duas somas.
export function custoDoConcreto(guids, concs, { precos, volumeDe }) {
  const lancado = concs.map((c) => lancadoPorPeca(c).porPeca)
  const t = { programado: 0, lancado: 0, m3Programado: 0, m3Lancado: 0, semPreco: 0, semVolume: 0 }
  for (const g of new Set(guids)) {
    const p = precos[g]
    if (p == null) { t.semPreco++; continue }
    const v = volumeDe(g)
    const l = lancado.reduce((s, x) => s + (x[g]?.m3 ?? 0), 0)
    if (v == null) t.semVolume++
    t.programado += (v ?? 0) * p; t.m3Programado += v ?? 0
    t.lancado += l * p; t.m3Lancado += l
  }
  return { ...t, programado: centavos(t.programado), lancado: centavos(t.lancado), m3Programado: Math.round(t.m3Programado * 1000) / 1000, m3Lancado: Math.round(t.m3Lancado * 1000) / 1000 }
}
