// Tamanho das fotos antes de enviar: a foto do celular (3 a 4 MB) vira uns 300 KB,
// e a miniatura das listas uns 30 KB. É o que segura a conta (custos/ESCALA.md).
export const FOTO_LADO_MAX = 1600
export const MINIATURA_LADO_MAX = 320
export const FOTO_QUALIDADE = 0.8

// Nova largura e altura com o lado maior até `ladoMax`, sem esticar foto pequena.
export function medidaEncolhida(largura, altura, ladoMax) {
  const escala = Math.min(1, ladoMax / Math.max(largura, altura))
  return { largura: Math.max(1, Math.round(largura * escala)), altura: Math.max(1, Math.round(altura * escala)) }
}

// "3 fotos · 0,9 MB (eram 10,4 MB)": o que a tela mostra debaixo das miniaturas.
export function resumoFotos(fotos) {
  if (!fotos.length) return ''
  const mb = (bytes) => (bytes / 1024 / 1024).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' MB'
  const agora = fotos.reduce((s, f) => s + (f.tamanho ?? 0), 0)
  const antes = fotos.reduce((s, f) => s + (f.tamanhoOriginal ?? f.tamanho ?? 0), 0)
  const qtd = fotos.length === 1 ? '1 foto' : `${fotos.length} fotos`
  return antes > agora ? `${qtd} · ${mb(agora)} (eram ${mb(antes)})` : `${qtd} · ${mb(agora)}`
}
