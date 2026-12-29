// Contas da câmera do 3D (navegação do Revit, pedido do dono em 12/12), sem three nem tela.
// estado: { pos: [x, y, z], yaw, pitch, dist } — dist = distância do que se está olhando (o foco).
// lente: { tan, aspecto, orto } — tan = tangente de meio campo de visão na vertical.
// n: ponto da tela, de -1 a 1 em cada eixo (0,0 = meio). O Y é a vertical: a câmera nunca rola.

const soma = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const escalar = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const entre = (v, min, max) => Math.min(max, Math.max(min, v))
const DE_PE = Math.PI / 2

export function eixos({ yaw, pitch }) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
  return { frente: [-sy * cp, sp, -cy * cp], direita: [cy, 0, -sy], cima: [sy * sp, cp, cy * sp] }
}
export const profundidade = (e, ponto) => escalar(soma(ponto, e.pos, -1), eixos(e).frente)

// O ponto do mundo que aparece em n, à profundidade prof.
export function pontoEm(e, lente, n, prof) {
  const { frente, direita, cima } = eixos(e)
  const meia = lente.tan * (lente.orto ? e.dist : prof)
  return soma(soma(soma(e.pos, frente, prof), direita, n[0] * meia * lente.aspecto), cima, n[1] * meia)
}
// Leva a câmera (sem girar) para o ponto aparecer exatamente em n: é o arraste "grudado".
export const encaixar = (e, lente, ponto, n, prof) => ({ ...e, pos: soma(e.pos, soma(ponto, pontoEm(e, lente, n, prof), -1)) })

// O foco passa a ser a profundidade do ponto, sem mudar o que se vê (na ortogonal a câmera desliza).
export function focar(e, lente, ponto) {
  const prof = profundidade(e, ponto)
  if (lente.orto) return { ...e, pos: soma(e.pos, eixos(e).frente, prof - e.dist) }
  return prof > 0 ? { ...e, dist: prof } : e
}
// Zoom com o ponto parado debaixo do cursor. fator < 1 aproxima.
export function aproximar(e, lente, ponto, n, fator) {
  const prof = profundidade(e, ponto)
  if (lente.orto) return focar(encaixar({ ...e, dist: e.dist * fator }, lente, ponto, n, prof), lente, ponto)
  return { ...encaixar(e, lente, ponto, n, prof * fator), dist: prof * fator }
}

// Gira em volta do pivô (mesa giratória): o pivô fica no mesmo lugar da tela. piso: a câmera não
// desce abaixo dele (null = sem terreno).
export function girar(e, pivo, dYaw, dPitch, piso = null) {
  const virar = (yaw, pitch) => {
    const a = eixos(e), v = soma(pivo, e.pos, -1)
    const novo = { ...e, yaw, pitch }
    const b = eixos(novo)
    const p = ['direita', 'cima', 'frente'].reduce((s, k) => soma(s, b[k], escalar(v, a[k])), [0, 0, 0])
    return { ...novo, pos: soma(pivo, p, -1) }
  }
  const novo = virar(e.yaw + dYaw, entre(e.pitch + dPitch, -DE_PE, DE_PE))
  if (piso !== null && novo.pos[1] < piso && novo.pos[1] < e.pos[1]) return virar(e.yaw + dYaw, e.pitch)
  return novo
}

// A caixa { min, max } inteira na tela, olhando na direção do estado.
export function enquadrarCaixa({ yaw, pitch }, lente, { min, max }, folga = 1.08) {
  const { frente, direita, cima } = eixos({ yaw, pitch })
  const cantos = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [0, 1, 2].map((k) => (i & (1 << k) ? max[k] : min[k])))
  let centro = min.map((v, i) => (v + max[i]) / 2), dist
  for (let volta = 0; ; volta++) {
    const vistos = cantos.map((c) => { const v = soma(c, centro, -1); return [escalar(v, direita), escalar(v, cima), escalar(v, frente)] })
    dist = Math.max(0.1, ...vistos.map(([x, y, z]) => {
      const meia = (Math.max(Math.abs(x) / lente.aspecto, Math.abs(y)) / lente.tan) * folga
      return lente.orto ? meia : meia - z
    }))
    if (lente.orto || volta === 4) break
    // Na perspectiva o que está perto parece maior: recentra pelo que aparece na tela.
    const meio = [0, 1].map((k) => { const n = vistos.map((v) => v[k] / (dist + v[2])); return ((Math.min(...n) + Math.max(...n)) / 2) * dist })
    centro = soma(soma(centro, direita, meio[0]), cima, meio[1])
  }
  return { pos: soma(centro, frente, -dist), yaw, pitch, dist }
}

// Zoom por região: o retângulo (dois cantos em n) passa a ocupar a tela.
export function enquadrarRegiao(e, lente, a, b, prof) {
  const meio = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const fator = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), 0.01) / 2
  const ponto = pontoEm(e, lente, meio, prof)
  const dist = (lente.orto ? e.dist : prof) * fator
  return { ...e, dist, pos: soma(ponto, eixos(e).frente, -dist) }
}

// Da direção de onde se olha (cubo de vistas) para os ângulos. Topo e base: com a frente embaixo.
export function anguloDe([x, y, z]) {
  return { yaw: x || z ? Math.atan2(x, z) : 0, pitch: -Math.asin(entre(y / Math.hypot(x, y, z), -1, 1)) }
}

export const suave = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)
// Caminho entre duas vistas (t de 0 a 1): o foco vai em linha e a câmera gira pelo lado mais curto.
export function interpolar(a, b, t) {
  if (t >= 1) return b
  const volta = 2 * Math.PI
  const dYaw = ((((b.yaw - a.yaw + Math.PI) % volta) + volta) % volta) - Math.PI
  const n = { yaw: a.yaw + dYaw * t, pitch: a.pitch + (b.pitch - a.pitch) * t, dist: Math.exp(Math.log(a.dist) * (1 - t) + Math.log(b.dist) * t) }
  const foco = (e) => soma(e.pos, eixos(e).frente, e.dist)
  const f = soma(foco(a), soma(foco(b), foco(a), -1), t)
  return { ...n, pos: soma(f, eixos(n).frente, -n.dist) }
}
// Força do contorno das peças (0 a 1): cheio de perto; de longe, com muitas linhas no mesmo pixel, bem suave.
export const forcaDoContorno = (metrosPorPixel) => Math.min(1, Math.max(0.25, 0.04 / Math.max(metrosPorPixel, 1e-6)))
export const mesmaVista = (a, b) => Math.hypot(...soma(a.pos, b.pos, -1)) < 1e-4 && Math.abs(a.yaw - b.yaw) + Math.abs(a.pitch - b.pitch) < 1e-5 && Math.abs(a.dist - b.dist) < 1e-4

// Rolagem de mouse ou de touchpad? O navegador não diz. A rodinha anda em degraus de 120; dois dedos
// andam miúdo e, quase sempre, um pouco de lado. Na dúvida é mouse (zoom): rodinha de alta resolução também
// anda miúdo, mas só na vertical. Depois de reconhecido, vale até aparecer um degrau de rodinha.
export function ehTouchpad({ deltaX = 0, deltaY = 0, deltaMode = 0, wheelDeltaY = 0, wheelDeltaX = 0, shiftKey = false }, era = false) {
  if (deltaMode !== 0) return false
  const degrau = [wheelDeltaX, wheelDeltaY].some((v) => v !== 0 && v % 120 === 0)
  if (degrau && Math.max(Math.abs(deltaX), Math.abs(deltaY)) >= 50) return false
  return era || (!shiftKey && deltaX !== 0 && Math.abs(deltaX) < 50)
}

// O que se solta fora das peças (carômetro): o ponto debaixo do dedo na profundidade do centro da obra; dali o 3D leva ao
// lugar mais próximo do desenho. origem e dir: o raio do toque; frente: para onde a câmera olha; vetores [x, y, z],
// dir e frente unitários.
export function pontoSolto(origem, dir, frente, { centro, tamanho, chaoY }) {
  const em = (t) => soma(origem, dir, t)
  const tChao = dir[1] ? (chaoY - origem[1]) / dir[1] : -1
  const fundo = escalar(soma(centro, origem, -1), frente)
  const tAr = (fundo > 1 ? fundo : tamanho / 4) / Math.max(escalar(dir, frente), 0.05) // centro atrás da câmera (dentro da obra): um pouco à frente
  return em(tChao > 0 ? Math.min(tAr, tChao) : tAr) // nunca embaixo do chão
}
