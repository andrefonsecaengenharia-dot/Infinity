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

// Foto 3x4 num círculo: o quadrado do rosto. Em foto em pé o rosto fica acima do meio, então sobra mais embaixo do que em
// cima (30% / 70%: o mesmo do object-position em .caro-rosto).
export function quadradoDoRosto(largura, altura) {
  const lado = Math.min(largura, altura)
  return { x: (largura - lado) / 2, y: (altura - lado) * 0.3, lado }
}

// De quem é cada foto, pelo nome do arquivo ("Fulano de Tal 3x4.jpg"). Só quando não há dúvida: o nome é igual, ou uma pessoa só
// tem todas as palavras do arquivo (ou tem o nome inteiro nele). Duas fotos para a mesma pessoa: vale a primeira.
// → [funcionarioId | null], na ordem dos nomes.
export function fotosPorNome(nomes, funcionarios) {
  const palavras = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^a-z0-9]+/).filter((p) => p && !/\d/.test(p) && !['foto', 'fotos', 'img', 'image', 'copia', 'da', 'de', 'do', 'das', 'dos', 'e'].includes(p))
  const gente = funcionarios.map((f) => ({ id: f.id, nome: palavras(f.nome) }))
  const usados = new Set()
  return nomes.map((n) => {
    const doArquivo = palavras(String(n).replace(/\.[^.]*$/, ''))
    if (!doArquivo.length) return null
    const cabe = (a, b) => a.length > 0 && a.every((p) => b.includes(p))
    const igual = gente.filter((g) => cabe(g.nome, doArquivo) && cabe(doArquivo, g.nome))
    const achados = igual.length ? igual : gente.filter((g) => cabe(g.nome, doArquivo) || cabe(doArquivo, g.nome))
    if (achados.length !== 1 || usados.has(achados[0].id)) return null
    usados.add(achados[0].id)
    return achados[0].id
  })
}
