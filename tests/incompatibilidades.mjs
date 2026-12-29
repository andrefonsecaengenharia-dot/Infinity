// Incompatibilidades: peças de uma disciplina que cruzam as da outra.
import { contarPares, grupoDaClasse, mesmaPeca, procurar } from '../src/lib/incompatibilidades.js'
import { TIPOS } from '../src/lib/orcamento4d.js'

let ok = 0, tot = 0
function conferir(nome, veio, esperado) {
  tot++
  if (JSON.stringify(veio) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${nome}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(veio)}`)
}
// gira em volta do Y e desloca
const matriz = (g = 0, [x, y, z] = [0, 0, 0]) => { const c = Math.cos(g), s = Math.sin(g); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, x, y, z, 1] }
function peca(id, pos, idx, m = matriz()) {
  const caixa = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }
  for (let i = 0; i < pos.length; i += 3) for (const e of [0, 1, 2]) {
    const v = m[e] * pos[i] + m[4 + e] * pos[i + 1] + m[8 + e] * pos[i + 2] + m[12 + e]
    caixa.min[e] = Math.min(caixa.min[e], v); caixa.max[e] = Math.max(caixa.max[e], v)
  }
  return { id, caixa, malha: () => [{ pos, idx, matriz: m }] }
}
function bloco(id, [x0, y0, z0], [x1, y1, z1], m) {
  const pos = [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]
  return peca(id, pos, [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5], m)
}
// tubo deitado no X, de x0 a x1, cortado em `aneis` pedaços
function tubo(id, x0, x1, y, z, r, { lados = 16, aneis = 1, m } = {}) {
  const pos = [], idx = []
  for (let a = 0; a <= aneis; a++) for (let l = 0; l < lados; l++) { const g = (2 * Math.PI * l) / lados; pos.push(x0 + ((x1 - x0) * a) / aneis, y + r * Math.cos(g), z + r * Math.sin(g)) }
  for (let a = 0; a < aneis; a++) for (let l = 0; l < lados; l++) { const p = a * lados + l, q = a * lados + (l + 1) % lados; idx.push(p, q, p + lados, q, q + lados, p + lados) }
  for (const [c, inv] of [[0, 1], [aneis * lados, 0]]) for (let l = 1; l < lados - 1; l++) idx.push(c, c + l + inv, c + l + 1 - inv)
  return peca(id, pos, idx, m)
}
function achar(as, bs, folga = 0.02) { const g = procurar(as, bs, { folga }); let r = g.next(); while (!r.done) r = g.next(); return r.value }
const pares = (as, bs, folga) => achar(as, bs, folga).lista.map((x) => `${x.a}-${x.b}`).sort()

const viga = bloco('viga', [0, 2.4, 0], [6, 2.9, 0.2])
const giro = (g) => (id, a, b) => bloco(id, a, b, matriz(g))
conferir('tubo atravessa a viga', pares([viga], [bloco('t', [2, 2.6, -1], [2.05, 2.65, 1])]), ['viga-t'])
const furo = achar([viga], [bloco('t', [2, 2.6, -1], [2.05, 2.65, 1])]).lista[0].ponto
conferir('o ponto cai no cruzamento', furo.map((v) => Math.round(v * 10) / 10), [2, 2.6, 0.1])
conferir('tubo por baixo da viga não cruza', pares([viga], [bloco('t', [2, 2.3, -1], [2.05, 2.35, 1])]), [])
conferir('tubo redondo entra só por um lado', pares([bloco('par', [0, 0, 0], [0.15, 3, 5])], [tubo('t', 0.1, 3, 1, 2, 0.025)]), ['par-t'])
conferir('tubo redondo que só encosta não cruza', pares([bloco('par', [0, 0, 0], [0.15, 3, 5])], [tubo('t', 0.15, 3, 1, 2, 0.025)]), [])
conferir('tubo picado em pedaços de 3 mm também é achado', pares([bloco('par', [0, 0, 0], [0.15, 3, 5])], [tubo('t', -0.3, 0.3, 1, 2, 0.05, { aneis: 200 })]), ['par-t'])
conferir('eletroduto inteiro dentro da laje', pares([bloco('laje', [0, 0, 0], [6, 0.12, 6])], [tubo('e', 1, 4, 0.06, 3, 0.0125)]), ['laje-e'])
conferir('tubo fino com tubo fino', pares([tubo('a', 0, 3, 1, 1, 0.01)], [tubo('b', -1.5, 1.5, 1, 0, 0.01, { m: matriz(Math.PI / 2, [1, 0, 1]) })]), ['a-b'])
conferir('viga apoiada no pilar: só encosta', pares([viga], [bloco('p', [0, 0, 0], [0.2, 2.4, 0.2])]), [])
conferir('pilar na mesma espessura da parede: faces alinhadas, mas é cruzamento', pares([bloco('par', [0, 0, 0], [5, 3, 0.14])], [bloco('p', [2, 0, 0], [2.4, 3, 0.14])]), ['par-p'])
conferir('folga: entra 1 cm, com folga de 2 cm não conta; com 5 mm conta', [pares([viga], [bloco('p', [5.99, 0, 0], [6.4, 4, 0.2])]), pares([viga], [bloco('p', [5.99, 0, 0], [6.4, 4, 0.2])], 0.005)], [[], ['viga-p']])
const G = giro(0.6)
conferir('prédio girado: encosto de 1 mm não conta, mesmo com as caixas se cruzando', pares([G('v', [0, 2.4, 0], [6, 2.9, 0.4])], [G('p', [5.999, 0, 0.1], [6.4, 4, 0.3]), G('q', [2, 0, 0.399], [2.3, 4, 0.8])]), [])
conferir('prédio girado: o cruzamento de verdade conta', pares([G('v', [0, 2.4, 0], [6, 2.9, 0.4])], [G('t', [2, 2.6, -1], [2.05, 2.65, 1])]), ['v-t'])
conferir('peça em L: o vão do L não é cruzamento', pares([peca('L', [0, 0, 0, 3, 0, 0, 3, 0, 1, 1, 0, 1, 1, 0, 3, 0, 0, 3, 0, 1, 0, 3, 1, 0, 3, 1, 1, 1, 1, 1, 1, 1, 3, 0, 1, 3],
  [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 6, 8, 7, 6, 9, 8, 6, 10, 9, 6, 11, 10, ...[0, 1, 2, 3, 4, 5].flatMap((i) => { const j = (i + 1) % 6; return [i, i + 6, j + 6, i, j + 6, j] })])], [bloco('vao', [1.5, 0.2, 1.5], [2.5, 0.8, 2.5]), bloco('no', [2, 0.2, 0.5], [2.5, 0.8, 2.5])]), ['L-no'])
conferir('modelos em lugares diferentes: avisa', [achar([viga], [bloco('t', [1000, 0, 0], [1001, 1, 1])]), achar([viga], [])], [{ lista: [], longe: true }, { lista: [], longe: false }])

const grade = [], tubos = []
for (let a = 0; a < 30; a++) for (let i = 0; i < 20; i++) { grade.push(bloco(`v${a}-${i}`, [0, a * 3 + 2.4, i * 1.5], [30, a * 3 + 2.9, i * 1.5 + 0.2])); tubos.push(tubo(`t${a}-${i}`, 0.5, 29, a * 3 + (i % 2 ? 1 : 2.6), i * 1.5 + 0.1, 0.05)) }
const t0 = performance.now(), muitos = pares(grade, tubos)
conferir('600 vigas × 600 tubos: metade cruza', muitos.length, 300)
conferir('e a conta não demora', performance.now() - t0 < 5000, true)

conferir('nomes: do app, de instalação e o desconhecido', ['IFCBEAM', 'IFCPIPESEGMENT', 'IFCFLOWSEGMENT', 'IFCCABLECARRIERSEGMENT', 'IFCALARM'].map((c) => grupoDaClasse(c, TIPOS)), ['Vigas', 'Tubos', 'Tubos e eletrodutos', 'Eletrocalhas e eletrodutos', 'Alarm'])
conferir('a mesma peça nos dois projetos', [mesmaPeca('IFCCOLUMN', 'IFCCOLUMN'), mesmaPeca('IFCCOLUMN', 'IFCBEAM'), mesmaPeca('IFCWALL', 'IFCWALL')], [true, false, false])
conferir('contagem por par, da maior para a menor', contarPares([{ par: 'B' }, { par: 'A' }, { par: 'B' }]), [['B', 2], ['A', 1]])

console.log(`${ok}/${tot} — incompatibilidades`)
process.exit(ok === tot ? 0 : 1)
