// Orçamento construído em cima do modelo IFC: itens (serviço, unidade, preço de MATERIAL e de
// MÃO DE OBRA) ligados às peças. A quantidade de cada peça sai do IFC, na unidade do item
// (m³ = volume, m² = área, m = comprimento, un = 1 por peça); o que o modelo não traz (aço em
// kg, verba) entra como "quantidade fora do modelo". Puras: sem React, sem banco, sem window.
import { TIPOS } from './orcamento4d.js'

export const UNIDADES_ITEM = ['m³', 'm²', 'm', 'un', 'kg', 'vb']
const MEDIDA = { 'm³': 'volume', 'm²': 'area', m: 'comprimento' }
export const NOME_MEDIDA = { volume: 'Volume', area: 'Área', comprimento: 'Comprimento' }
export const UNIDADE_DA_MEDIDA = { volume: 'm³', area: 'm²', comprimento: 'm' }
export const UNIDADES_COM_MEDIDA = Object.keys(MEDIDA)

// Medida da peça (volume, área, comprimento): "1,25" e "1.25" são 1,25. Sem ponto de milhar,
// porque uma peça não tem milhares de m³ e "1.250" digitado quer dizer 1,25 (achado da revisão).
export function lerMedida(v) {
  const s = String(v ?? '').trim()
  if (s === '') return NaN
  return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
}
// Qual medida da peça a unidade usa (m³ → volume); null para un, kg e verba.
export const medidaDaUnidade = (unidade) => MEDIDA[unidade] ?? null

// A peça com as medidas digitadas à mão pelo engenheiro por cima das do IFC
// (modelo sem volume, ou volume que ele mediu diferente).
// Dado do IFC não se altera (pedido do dono, 09/12): a medida digitada só vale onde o IFC não traz essa medida.
export function comMedidas(elemento, medidas) {
  const m = medidas?.[elemento.guid]
  if (!m) return elemento
  const faltam = Object.entries(m).filter(([k]) => !Number.isFinite(elemento[k]))
  return faltam.length ? { ...elemento, ...Object.fromEntries(faltam) } : elemento
}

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
  // "0.125" não é milhar: ninguém escreve assim querendo cento e vinte e cinco.
  if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''))
  return Number(s)
}
// Campo de preço vazio vale zero (item só de material ou só de mão de obra).
const valor = (v) => (v == null || String(v).trim() === '' ? 0 : lerPreco(v))

// Material e mão de obra do item. Item antigo, com um preço só, conta tudo como material.
export function precosDoItem(it) {
  if (it.material === undefined && it.maoDeObra === undefined) return { material: valor(it.preco), maoDeObra: 0 }
  return { material: valor(it.material), maoDeObra: valor(it.maoDeObra) }
}
export const precoUnitario = (it) => { const p = precosDoItem(it); return p.material + p.maoDeObra }

export function validarItem(it) {
  const erros = {}
  if (!it.descricao?.trim()) erros.descricao = 'Descreva o serviço.'
  if (!UNIDADES_ITEM.includes(it.unidade)) erros.unidade = 'Escolha a unidade.'
  const p = precosDoItem(it)
  if (!Number.isFinite(p.material) || p.material < 0) erros.material = 'Material: um número igual ou maior que zero.'
  if (!Number.isFinite(p.maoDeObra) || p.maoDeObra < 0) erros.maoDeObra = 'Mão de obra: um número igual ou maior que zero.'
  const q = valor(it.quantidadeAvulsa)
  if (!Number.isFinite(q) || q < 0) erros.quantidadeAvulsa = 'Quantidade fora do modelo: um número igual ou maior que zero.'
  return erros
}

// Sugestão para o item de uma peça: "Pilares", na unidade do tipo; o preço de exemplo entra
// como material e a mão de obra fica para o engenheiro preencher.
export function sugestaoDeItem(elemento) {
  const t = TIPOS[elemento.tipo]
  return { descricao: t?.nome ?? elemento.tipo, unidade: t?.unidade ?? 'un', material: t?.preco ?? 0, maoDeObra: 0 }
}

// Começo rápido: um item por tipo de peça que existe no modelo, já ligado a todas elas.
export function itensPorTipo(elementos) {
  const tipos = [...new Set(elementos.filter((e) => e.guid && TIPOS[e.tipo]).map((e) => e.tipo))].sort((a, b) => Object.keys(TIPOS).indexOf(a) - Object.keys(TIPOS).indexOf(b))
  const itens = tipos.map((t, i) => ({ id: `it-${t}`, codigo: `${String(i + 1).padStart(2, '0')}`, descricao: TIPOS[t].nome, unidade: TIPOS[t].unidade, material: TIPOS[t].preco, maoDeObra: 0 }))
  const pecas = {}
  for (const e of elementos) if (e.guid && TIPOS[e.tipo]) pecas[e.guid] = [`it-${e.tipo}`]
  return { itens, pecas }
}

const centavos = (v) => Math.round(v * 100) / 100

// O orçamento calculado: quantidade e totais (material, mão de obra e geral) de cada item,
// os totais da obra, quanto custa cada peça (para o 5D) e quantas peças ainda estão sem item.
export function calcularOrcamento({ itens, pecas, medidas }, elementos) {
  const porGuid = Object.fromEntries(elementos.filter((e) => e.guid).map((e) => [e.guid, e]))
  const linhas = itens.map((it) => ({ ...it, ...precosDoItem(it), quantidadeModelo: 0, quantidade: 0, nPecas: 0, semQuantidade: 0 }))
  const porItem = Object.fromEntries(linhas.map((l) => [l.id, l]))
  const custoPorPecaId = {}
  for (const [guid, ids] of Object.entries(pecas)) {
    if (!porGuid[guid]) continue
    const e = comMedidas(porGuid[guid], medidas)
    for (const id of ids) {
      const l = porItem[id]
      if (!l) continue
      l.nPecas++
      const q = quantidadeNaUnidade(e, l.unidade)
      if (q == null) { l.semQuantidade++; continue }
      l.quantidadeModelo += q
      custoPorPecaId[e.id] = (custoPorPecaId[e.id] ?? 0) + q * (l.material + l.maoDeObra)
    }
  }
  for (const l of linhas) {
    l.quantidadeModelo = Math.round(l.quantidadeModelo * 1000) / 1000
    l.quantidade = Math.round((l.quantidadeModelo + valor(l.quantidadeAvulsa)) * 1000) / 1000
    l.totalMaterial = centavos(l.quantidade * l.material)
    l.totalMaoDeObra = centavos(l.quantidade * l.maoDeObra)
    l.total = centavos(l.totalMaterial + l.totalMaoDeObra)
  }
  const soma = (campo) => centavos(linhas.reduce((s, l) => s + l[campo], 0))
  const comItem = new Set(Object.entries(pecas).filter(([, ids]) => ids.length).map(([g]) => g))
  return {
    itens: linhas,
    totalMaterial: soma('totalMaterial'),
    totalMaoDeObra: soma('totalMaoDeObra'),
    total: soma('total'),
    custoPorPecaId,
    pecasSemItem: elementos.filter((e) => e.guid && !comItem.has(e.guid)).length,
  }
}

// Itens de uma peça e quanto ela pesa em cada um.
export function itensDaPeca(orcamento, elemento) {
  const ids = orcamento.pecas[elemento.guid] ?? []
  return orcamento.itens.filter((it) => ids.includes(it.id)).map((it) => {
    const q = quantidadeNaUnidade(comMedidas(elemento, orcamento.medidas), it.unidade)
    return { ...it, quantidadeDaPeca: q, custoDaPeca: q == null ? null : centavos(q * precoUnitario(it)) }
  })
}

// Custo de uma peça separado em material e mão de obra (soma dos itens dela).
export function custosDaPeca(orcamento, elemento) {
  let material = 0
  let maoDeObra = 0
  for (const it of itensDaPeca(orcamento, elemento)) {
    if (it.quantidadeDaPeca == null) continue
    const p = precosDoItem(it)
    material += it.quantidadeDaPeca * p.material
    maoDeObra += it.quantidadeDaPeca * p.maoDeObra
  }
  return { material: centavos(material), maoDeObra: centavos(maoDeObra), total: centavos(material + maoDeObra) }
}
