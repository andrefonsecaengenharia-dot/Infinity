// Orçamento construído em cima do modelo IFC: itens (serviço, unidade, preço unitário) ligados
// às peças. A quantidade de cada peça sai do IFC, na unidade do item (m³ = volume, m² = área,
// m = comprimento, un = 1 por peça). Puras: sem React, sem banco, sem window.
import { TIPOS } from './orcamento4d.js'

export const UNIDADES_ITEM = ['m³', 'm²', 'm', 'un', 'kg', 'vb']
const MEDIDA = { 'm³': 'volume', 'm²': 'area', m: 'comprimento' }

// Quantidade da peça na unidade do item; null quando o IFC não traz essa medida (kg, verba).
export function quantidadeNaUnidade(elemento, unidade) {
  if (unidade === 'un') return 1
  const m = MEDIDA[unidade]
  return m && Number.isFinite(elemento[m]) ? elemento[m] : null
}

// "1.850,50" e "1.850" (jeito brasileiro, ponto de milhar) ou "1850.5" (o que o campo de número
// entrega). Sem vírgula, ponto seguido de grupos de 3 dígitos é milhar: "1.850" = 1850, não 1,85.
export function lerPreco(v) {
  if (typeof v === 'number') return v
  const s = String(v ?? '').trim()
  if (s === '') return NaN
  if (s.includes(',')) return Number(s.replace(/\./g, '').replace(',', '.'))
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''))
  return Number(s)
}

export function validarItem({ descricao, unidade, preco }) {
  const erros = {}
  if (!descricao?.trim()) erros.descricao = 'Descreva o serviço.'
  if (!UNIDADES_ITEM.includes(unidade)) erros.unidade = 'Escolha a unidade.'
  const p = lerPreco(preco)
  if (!Number.isFinite(p) || p < 0) erros.preco = 'Preço unitário: um número igual ou maior que zero.'
  return erros
}

// Sugestão para o item de uma peça: "Pilares", na unidade e com o preço de exemplo do tipo.
export function sugestaoDeItem(elemento) {
  const t = TIPOS[elemento.tipo]
  return { descricao: t?.nome ?? elemento.tipo, unidade: t?.unidade ?? 'un', preco: t?.preco ?? 0 }
}

// Começo rápido: um item por tipo de peça que existe no modelo, já ligado a todas elas.
export function itensPorTipo(elementos) {
  const tipos = [...new Set(elementos.filter((e) => e.guid && TIPOS[e.tipo]).map((e) => e.tipo))].sort((a, b) => Object.keys(TIPOS).indexOf(a) - Object.keys(TIPOS).indexOf(b))
  const itens = tipos.map((t, i) => ({ id: `it-${t}`, codigo: `${String(i + 1).padStart(2, '0')}`, descricao: TIPOS[t].nome, unidade: TIPOS[t].unidade, preco: TIPOS[t].preco }))
  const pecas = {}
  for (const e of elementos) if (e.guid && TIPOS[e.tipo]) pecas[e.guid] = [`it-${e.tipo}`]
  return { itens, pecas }
}

// O orçamento calculado: quantidade e total de cada item, total geral, quanto custa cada peça
// (para o 5D) e quantas peças ainda não estão em item nenhum.
export function calcularOrcamento({ itens, pecas }, elementos) {
  const porGuid = Object.fromEntries(elementos.filter((e) => e.guid).map((e) => [e.guid, e]))
  const linhas = itens.map((it) => ({ ...it, quantidade: 0, total: 0, nPecas: 0, semQuantidade: 0 }))
  const porItem = Object.fromEntries(linhas.map((l) => [l.id, l]))
  const custoPorPecaId = {}
  for (const [guid, ids] of Object.entries(pecas)) {
    const e = porGuid[guid]
    if (!e) continue
    for (const id of ids) {
      const l = porItem[id]
      if (!l) continue
      l.nPecas++
      const q = quantidadeNaUnidade(e, l.unidade)
      if (q == null) { l.semQuantidade++; continue }
      l.quantidade += q
      custoPorPecaId[e.id] = (custoPorPecaId[e.id] ?? 0) + q * lerPreco(l.preco)
    }
  }
  for (const l of linhas) {
    l.quantidade = Math.round((l.quantidade + (Number(l.quantidadeAvulsa) || 0)) * 1000) / 1000
    l.total = Math.round(l.quantidade * lerPreco(l.preco) * 100) / 100
  }
  const comItem = new Set(Object.entries(pecas).filter(([, ids]) => ids.length).map(([g]) => g))
  return {
    itens: linhas,
    total: Math.round(linhas.reduce((s, l) => s + l.total, 0) * 100) / 100,
    custoPorPecaId,
    pecasSemItem: elementos.filter((e) => e.guid && !comItem.has(e.guid)).length,
  }
}

// Itens de uma peça e quanto ela pesa em cada um.
export function itensDaPeca(orcamento, elemento) {
  const ids = orcamento.pecas[elemento.guid] ?? []
  return orcamento.itens.filter((it) => ids.includes(it.id)).map((it) => {
    const q = quantidadeNaUnidade(elemento, it.unidade)
    return { ...it, quantidadeDaPeca: q, custoDaPeca: q == null ? null : Math.round(q * lerPreco(it.preco) * 100) / 100 }
  })
}
