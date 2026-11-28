// Datas sempre como texto 'AAAA-MM-DD' no fuso do Brasil (local), nunca via toISOString(),
// que converte para UTC e pode pular um dia à noite.

const DOIS = (n) => String(n).padStart(2, '0')

export function hojeISO(base = new Date()) {
  return `${base.getFullYear()}-${DOIS(base.getMonth() + 1)}-${DOIS(base.getDate())}`
}

function partes(iso) {
  const [a, m, d] = iso.split('-').map(Number)
  return [a, m, d]
}

export function somarDias(iso, n) {
  const [a, m, d] = partes(iso)
  return hojeISO(new Date(a, m - 1, d + n))
}

// Quantos dias de `de` até `ate` (positivo se `ate` for depois).
export function diasEntre(de, ate) {
  const [a1, m1, d1] = partes(de)
  const [a2, m2, d2] = partes(ate)
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000)
}

export function formatarData(iso) {
  if (!iso) return '—'
  const [, m, d] = partes(iso)
  return `${DOIS(d)}/${DOIS(m)}`
}

export function formatarDataCompleta(iso) {
  if (!iso) return '—'
  const [a, m, d] = partes(iso)
  return `${DOIS(d)}/${DOIS(m)}/${a}`
}

export function formatarDataLonga(iso) {
  const [a, m, d] = partes(iso)
  const texto = new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

// '2026-12' → 'dez/2026'
export function formatarMes(anoMes) {
  const [a, m] = anoMes.split('-').map(Number)
  return `${new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}/${a}`
}

export function nomeDoDia(iso) {
  const [a, m, d] = partes(iso)
  const texto = new Date(a, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '')
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}
