import assert from 'node:assert/strict'
import { anguloDe, aproximar, ehTouchpad, eixos, encaixar, enquadrarCaixa, enquadrarRegiao, focar, girar, interpolar, mesmaVista, pontoEm, pontoSolto, profundidade, forcaDoContorno } from '../src/lib/navegacao3d.js'

let n = 0
const ok = (c, m) => { assert.ok(c, m); n++ }
const perto = (a, b, m, tol = 1e-9) => { a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < tol, `${m}: ${a} x ${b}`)); n++ }
const e = { pos: [3, 4, 20], yaw: 0.4, pitch: -0.3, dist: 18 }
const persp = { tan: 0.414, aspecto: 1.7, orto: false }, orto = { ...persp, orto: true }
// Onde um ponto do mundo aparece na tela.
const naTela = (s, l, p) => {
  const x = eixos(s), v = p.map((c, i) => c - s.pos[i]), d = (a) => a.reduce((t, c, i) => t + c * v[i], 0)
  const meia = l.tan * (l.orto ? s.dist : d(x.frente))
  return [d(x.direita) / meia / l.aspecto, d(x.cima) / meia]
}

for (const [nome, l] of [['perspectiva', persp], ['ortogonal', orto]]) {
  const p = pontoEm(e, l, [0.5, -0.3], 12)
  perto(naTela(e, l, p), [0.5, -0.3], `${nome}: ida e volta`)
  perto(naTela(encaixar(e, l, p, [-0.2, 0.6], 12), l, p), [-0.2, 0.6], `${nome}: arraste grudado no ponto`)
  const z = aproximar(e, l, p, [0.5, -0.3], 0.5)
  perto(naTela(z, l, p), [0.5, -0.3], `${nome}: zoom mantém o ponto no cursor`)
  if (!l.orto) perto([profundidade(z, p)], [6], 'aproximou à metade da distância, sem atravessar')
  else perto([z.dist], [9], 'ortogonal: a vista fica com metade do tamanho')
  const f = focar(e, l, p)
  perto(naTela(f, l, p), [0.5, -0.3], `${nome}: focar não muda a vista`)
  perto([profundidade(f, p)], [f.dist], `${nome}: o foco fica na profundidade do ponto`)
  const g = girar(e, p, 0.7, 0.2)
  perto(naTela(g, l, p), [0.5, -0.3], `${nome}: girar mantém o pivô parado`)
  const caixa = { min: [-5, 0, -3], max: [9, 12, 4] }
  const q = enquadrarCaixa({ yaw: 0.7, pitch: -0.5 }, l, caixa)
  const cantos = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => naTela(q, l, [0, 1, 2].map((k) => (i & (1 << k) ? caixa.max[k] : caixa.min[k]))).map(Math.abs))
  ok(cantos.flat().every((v) => v <= 1) && Math.max(...cantos.flat()) > 0.75, `${nome}: caber tudo, sem sobrar demais`)
  const alturas = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => naTela(q, l, [0, 1, 2].map((k) => (i & (1 << k) ? caixa.max[k] : caixa.min[k])))[1])
  ok(Math.abs(Math.max(...alturas) + Math.min(...alturas)) < 0.06, `${nome}: caber tudo fica no meio da tela`)
  const r = enquadrarRegiao(e, l, [0.2, 0.2], [0.6, 0.4], 12)
  perto(naTela(r, l, pontoEm(e, l, [0.4, 0.3], 12)), [0, 0], `${nome}: região vai para o meio`)
  perto([Math.abs(naTela(r, l, pontoEm(e, l, [0.6, 0.3], 12))[0])], [1], `${nome}: região enche a largura`)
}

ok(girar(e, [0, 0, 0], 0, 9).pitch === Math.PI / 2, 'não passa de olhar reto para cima')
ok(girar(e, [0, 0, 0], 0, 1, 0).pos[1] >= 0, 'com terreno, não desce do chão')
ok(girar(e, [0, 0, 0], 0, 1).pos[1] < 0, 'sem terreno, pode')
perto(eixos(anguloDe([1, 0, 0])).frente, [-1, 0, 0], 'cubo: da direita olha para a esquerda')
perto(eixos(anguloDe([0, 1, 0])).frente, [0, -1, 0], 'cubo: topo olha para baixo')
perto(eixos(anguloDe([0, 1, 0])).cima, [0, 0, -1], 'topo: norte para cima')
perto(eixos(anguloDe([1, 1, 1])).frente, [-1, -1, -1].map((v) => v / Math.sqrt(3)), 'cubo: vértice')

const b = { pos: [10, 8, -4], yaw: 6.2, pitch: -1, dist: 5 }
ok(mesmaVista(interpolar(e, b, 1), b), 'animação termina na vista pedida')
perto(interpolar(e, b, 0).pos, e.pos, 'e começa na atual')
ok(interpolar(e, b, 0.5).yaw < e.yaw, 'gira pelo lado mais curto')

ok(!ehTouchpad({ deltaY: 100, wheelDeltaY: -120 }), 'rodinha comum')
ok(!ehTouchpad({ deltaY: 4, wheelDeltaY: -5 }), 'rodinha de alta resolução: só vertical, na dúvida é mouse')
ok(ehTouchpad({ deltaY: 4, deltaX: 1, wheelDeltaY: -12, wheelDeltaX: -3 }), 'dois dedos')
ok(ehTouchpad({ deltaY: 4, wheelDeltaY: -12 }, true), 'continua touchpad')
ok(!ehTouchpad({ deltaY: 100, wheelDeltaY: -120 }, true), 'degrau de rodinha volta a mouse')
ok(!ehTouchpad({ deltaX: 100, wheelDeltaX: -120, shiftKey: true }), 'Shift + rodinha não é touchpad')

// soltar fora das peças: câmera a 10 m de altura e 40 m da obra, olhando para a frente (-Z)
const obra = { centro: [0, 5, 0], tamanho: 30, chaoY: 0 }, olho = [0, 10, 40], reto = [0, 0, -1]
const uni = (v) => v.map((c) => c / Math.hypot(...v))
perto(pontoSolto(olho, uni([0, -10, -20]), reto, obra), [0, 0, 20], 'chão na frente da obra')
perto(pontoSolto(olho, uni([10, 20, -40]), reto, obra), [10, 30, 0], 'céu: na profundidade da obra')
perto(pontoSolto(olho, uni([10, -2, -40]), reto, obra), [10, 8, 0], 'ao lado: na profundidade da obra, não no chão lá atrás')
ok(pontoSolto([0, 10, -20], uni([0, 1, -5]), reto, obra)[2] < -20, 'câmera depois da obra: à frente dela, nunca atrás')
ok(pontoSolto([0, 10, 200], uni([0, -10, -20]), reto, obra)[1] >= -1e-9, 'nunca embaixo do chão')
ok(forcaDoContorno(0.03) === 1 && forcaDoContorno(0) === 1, 'contorno cheio de perto')
ok(forcaDoContorno(0.08) === 0.5 && forcaDoContorno(1) === 0.25, 'contorno suave de longe, sem sumir')
console.log(`${n}/${n} — câmera do 3D`)
