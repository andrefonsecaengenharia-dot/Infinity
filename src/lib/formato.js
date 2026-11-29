const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const NUMERO = new Intl.NumberFormat('pt-BR')

// Preço unitário: com centavos (R$ 1.200,50), porque arredondar o unitário engana a conta.
const PRECO = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const formatarPreco = (valor) => (valor == null || !Number.isFinite(valor) ? '—' : PRECO.format(valor))

export function formatarReais(valor) {
  if (valor == null) return '—'
  return REAIS.format(valor)
}

// R$ 1,84 mi · R$ 312 mil · R$ 950
export function formatarReaisCurto(valor) {
  if (valor == null) return '—'
  const abs = Math.abs(valor)
  if (abs >= 1_000_000) return `R$ ${(valor / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`
  if (abs >= 1_000) return `R$ ${Math.round(valor / 1_000).toLocaleString('pt-BR')} mil`
  return REAIS.format(valor)
}

export function formatarNumero(valor) {
  if (valor == null) return '—'
  return NUMERO.format(valor)
}
