// Operação do 3D igual à do Revit (pedido do dono, 12/12): as regras, sem tela nem three.

// As 12 arestas de uma caixa, com os cantos numerados pelos bits x (1), y (2) e z (4).
const ARESTAS = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((i) => [1, 2, 4].filter((b) => !(i & b)).map((b) => [i, i | b]))

// cantos: os 8 cantos da peça já na tela, [x, y]; ret: { x0, y0, x1, y1 } na ordem em que foi arrastado.
// Da esquerda para a direita = janela (só a peça inteira dentro); da direita para a esquerda =
// cruzamento (basta encostar).
export const ehCruzamento = (ret) => ret.x1 < ret.x0
export function pegaNaJanela(cantos, ret) {
  const [a, b] = [Math.min(ret.x0, ret.x1), Math.max(ret.x0, ret.x1)]
  const [c, d] = [Math.min(ret.y0, ret.y1), Math.max(ret.y0, ret.y1)]
  if (!ehCruzamento(ret)) return cantos.every(([x, y]) => x >= a && x <= b && y >= c && y <= d)
  // Duas figuras convexas não se tocam só se existe uma direção que separa as duas.
  const quadro = [[a, c], [b, c], [b, d], [a, d]]
  const eixos = [[1, 0], [0, 1], ...ARESTAS.map(([i, j]) => [cantos[i][1] - cantos[j][1], cantos[j][0] - cantos[i][0]])]
  return eixos.every(([ex, ey]) => {
    if (Math.hypot(ex, ey) < 1e-9) return true
    const faixa = (pts) => { const v = pts.map(([x, y]) => x * ex + y * ey); return [Math.min(...v), Math.max(...v)] }
    const [p0, p1] = faixa(cantos), [q0, q1] = faixa(quadro)
    return p1 >= q0 && q1 >= p0
  })
}

// Seleção depois de um clique ou de uma janela: sozinho troca, Ctrl junta, Shift tira.
export function novaSelecao(atuais, ids, { somar = false, tirar = false } = {}) {
  if (tirar) { const fora = new Set(ids); return atuais.filter((id) => !fora.has(id)) }
  return [...new Set(somar ? [...atuais, ...ids] : ids)]
}

// Atalhos de duas letras do Revit, mais o G do grupo de integração. Devolve { comando, antes }: antes = a letra guardada para a próxima tecla.
export const ATALHOS = { ZF: 'tudo', ZE: 'tudo', ZS: 'selecao', ZR: 'regiao', ZP: 'anterior', HH: 'ocultar', HI: 'isolar', HC: 'ocultarTipo', IC: 'isolarTipo', HR: 'restaurar', SA: 'iguais', G: 'grupo' }
export function lerAtalho(antes, tecla) {
  const t = /^[a-z]$/i.test(tecla) ? tecla.toUpperCase() : ''
  const comando = ATALHOS[antes + t] ?? ATALHOS[t] ?? null
  return { comando, antes: comando ? '' : t }
}

export const DE_NAVEGAR = ['tudo', 'selecao', 'regiao', 'anterior'] // movem só a câmera

// Ocultar/isolar temporário: { ocultas, isoladas } (listas; isoladas null = nada isolado).
export const VISTA_LIMPA = { ocultas: [], isoladas: null }
export const ocultar = (vista, ids) => ({ ...vista, ocultas: [...new Set([...vista.ocultas, ...ids])] })
export const isolar = (vista, ids) => ({ ...vista, isoladas: [...ids] })
export const vistaAlterada = (vista) => vista.ocultas.length > 0 || vista.isoladas !== null
