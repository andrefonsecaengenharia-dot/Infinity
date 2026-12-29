// Incompatibilidades entre disciplinas (pedido do dono, 29/12): que peça de uma cruza peça da outra (tubo na viga,
// parede no pilar…). Vale a forma da peça, não a caixa em volta. Pura: sem three, sem React.
// Medidas em metros. Peça: { id, caixa: { min: [x, y, z], max }, malha() → [{ pos, idx, matriz }] } (matriz de 16, por colunas).
import { tipoDaClasse } from './ifc.js'

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const pontoP = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const EIXOS = [0, 1, 2]
const COS_LISA = Math.cos(Math.PI / 180) // abaixo disso as duas faces fazem quina
const COS_QUINA = Math.cos((50 * Math.PI) / 180) // quina de verdade, não o facetado de um tubo

// Junta os vértices repetidos e acha as quinas. Só elas precisam ser testadas contra as faces da outra peça:
// onde duas superfícies se cruzam há sempre uma quina de uma atravessando uma face da outra.
export function prepararMalha(partes) {
  const v = [], tris = [], indice = new Map()
  for (const { pos, idx, matriz: m } of partes) {
    const novo = new Int32Array(pos.length / 3)
    for (let i = 0; i < novo.length; i++) {
      const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]
      const p = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]
      const chave = `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)},${Math.round(p[2] * 1e4)}`
      let k = indice.get(chave)
      if (k === undefined) { k = v.length; v.push(p); indice.set(chave, k) }
      novo[i] = k
    }
    for (let i = 0; i < idx.length; i += 3) {
      const [a, b, c] = [novo[idx[i]], novo[idx[i + 1]], novo[idx[i + 2]]]
      if (a === b || b === c || a === c) continue
      const n = cruz(sub(v[b], v[a]), sub(v[c], v[a])), dobro = Math.hypot(...n)
      if (dobro < 1e-10) continue
      const min = EIXOS.map((e) => Math.min(v[a][e], v[b][e], v[c][e])), max = EIXOS.map((e) => Math.max(v[a][e], v[b][e], v[c][e]))
      tris.push({ i: [a, b, c], n: n.map((x) => x / dobro), area: dobro / 2, min, max, quina: [false, false, false] })
    }
  }
  const lados = new Map() // aresta → [[triângulo, lado]]
  tris.forEach((t) => {
    for (const l of EIXOS) {
      const a = t.i[l], b = t.i[(l + 1) % 3], chave = a < b ? a * v.length + b : b * v.length + a
      if (!lados.has(chave)) lados.set(chave, [])
      lados.get(chave).push([t, l])
    }
  })
  const arestas = []
  for (const faces of lados.values()) {
    const cos = faces.length === 2 ? Math.abs(pontoP(faces[0][0].n, faces[1][0].n)) : 0
    if (cos > COS_LISA) continue // meio de uma face plana
    if (cos < COS_QUINA) for (const [t, l] of faces) t.quina[l] = true
    const [t, l] = faces[0], p = v[t.i[l]], q = v[t.i[(l + 1) % 3]]
    arestas.push({ p, q, min: EIXOS.map((e) => Math.min(p[e], q[e])), max: EIXOS.map((e) => Math.max(p[e], q[e])) })
  }
  const o = v[0] ?? [0, 0, 0] // volume e área medidos dali: dá a espessura
  let volume = 0, area = 0
  for (const t of tris) { area += t.area; volume += (pontoP(sub(v[t.i[0]], o), t.n) * t.area) / 3 }
  return { v, tris, arestas, espessura: area ? (2 * Math.abs(volume)) / area : 0 }
}

const encosta = (a, min, max) => EIXOS.every((e) => a.max[e] >= min[e] && a.min[e] <= max[e])

// Onde uma quina de A atravessa uma face de B, passando `folga` para os dois lados e longe da beira da face.
function quinaNaFace(A, B, min, max, folga) {
  const faces = B.tris.filter((t) => encosta(t, min, max))
  if (!faces.length) return null
  for (const { p, q, min: amin, max: amax } of A.arestas) {
    if (!encosta({ min: amin, max: amax }, min, max)) continue
    for (const t of faces) {
      if (!encosta(t, amin, amax)) continue
      const a = B.v[t.i[0]], dp = pontoP(sub(p, a), t.n), dq = pontoP(sub(q, a), t.n)
      if (dp * dq >= 0) continue
      const k = dp / (dp - dq), x = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]
      const dentro = EIXOS.every((l) => {
        const u = B.v[t.i[l]], lado = sub(B.v[t.i[(l + 1) % 3]], u)
        return pontoP(cruz(lado, sub(x, u)), t.n) / Math.hypot(...lado) >= (t.quina[l] ? folga : -1e-9)
      })
      if (!dentro) continue
      // quina curta (curva de tubo): vale até onde a peça vai para cada lado da face
      let mais = Math.max(dp, dq), menos = -Math.min(dp, dq)
      if (Math.min(mais, menos) <= folga) {
        let [maisAqui, menosAqui] = [mais, menos]
        for (const w of A.v) {
          const d = pontoP(sub(w, a), t.n)
          mais = Math.max(mais, d); menos = Math.max(menos, -d)
          if (EIXOS.every((e) => w[e] >= min[e] && w[e] <= max[e])) { maisAqui = Math.max(maisAqui, d); menosAqui = Math.max(menosAqui, -d) }
        }
        if (!((maisAqui > folga && menos > folga) || (menosAqui > folga && mais > folga))) continue
      }
      return x
    }
  }
  return null
}

const RAIO = [0.5298, 0.6127, 0.5865]
function estaDentro(p, M) {
  let vezes = 0
  for (const t of M.tris) {
    const a = M.v[t.i[0]], inclina = pontoP(RAIO, t.n)
    if (Math.abs(inclina) < 1e-12) continue
    const k = pontoP(sub(a, p), t.n) / inclina
    if (k <= 0) continue
    const x = [p[0] + RAIO[0] * k, p[1] + RAIO[1] * k, p[2] + RAIO[2] * k]
    if (EIXOS.every((l) => { const u = M.v[t.i[l]]; return pontoP(cruz(sub(M.v[t.i[(l + 1) % 3]], u), sub(x, u)), t.n) >= 0 })) vezes++
  }
  return vezes % 2 === 1
}
const meio = (v) => EIXOS.map((e) => v.reduce((s, p) => s + p[e], 0) / v.length)

// Um ponto do cruzamento, ou null. folga: encosto até esse tanto não conta (em peça fina, um quinto da espessura dela).
export function cruzamento(A, B, caixaA, caixaB, folga) {
  if (!A.tris.length || !B.tris.length) return null
  const f = Math.max(0.001, Math.min(folga, 0.2 * A.espessura, 0.2 * B.espessura))
  const min = EIXOS.map((e) => Math.max(caixaA.min[e], caixaB.min[e])), max = EIXOS.map((e) => Math.min(caixaA.max[e], caixaB.max[e]))
  if (EIXOS.some((e) => max[e] - min[e] <= f)) return null
  // uma dentro da outra, ou com as faces alinhadas (pilar na espessura da parede): nenhuma quina atravessa
  const centro = EIXOS.map((e) => (min[e] + max[e]) / 2)
  if (estaDentro(centro, A) && estaDentro(centro, B)) return centro
  const x = quinaNaFace(A, B, min, max, f) ?? quinaNaFace(B, A, min, max, f)
  if (x) return x
  for (const [M, N] of [[A, B], [B, A]]) { const c = meio(M.v); if (estaDentro(c, M) && estaDentro(c, N)) return c }
  return null
}

// Compara cada peça de `as` com cada uma de `bs`. Gerador: cada yield é uma pausa, com o tanto feito (0 a 1), para a tela
// não travar. No fim devolve { lista: [{ a, b, ponto }], longe }; longe = os dois modelos nem se encontram no espaço.
export function* procurar(as, bs, { folga = 0.02 } = {}) {
  const lista = []
  const total = (l) => l.reduce((c, p) => ({ min: EIXOS.map((e) => Math.min(c.min[e], p.caixa.min[e])), max: EIXOS.map((e) => Math.max(c.max[e], p.caixa.max[e])) }), { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] })
  const ta = total(as), tb = total(bs)
  if (!as.length || !bs.length || !encosta(ta, tb.min, tb.max)) return { lista, longe: Boolean(as.length && bs.length) }
  const eixo = EIXOS.reduce((m, e) => (ta.max[e] - ta.min[e] > ta.max[m] - ta.min[m] ? e : m), 0) // varre pelo lado mais comprido
  const porInicio = (l) => [...l].sort((p, q) => p.caixa.min[eixo] - q.caixa.min[eixo])
  const fila = porInicio(as), outros = porInicio(bs)
  const malhas = new Map()
  const malhaDe = (p) => { if (!malhas.has(p)) malhas.set(p, prepararMalha(p.malha())); return malhas.get(p) }
  let ativos = [], j = 0
  for (let i = 0; i < fila.length; i++) {
    const a = fila[i], comeco = a.caixa.min[eixo]
    while (j < outros.length && outros[j].caixa.min[eixo] <= a.caixa.max[eixo]) ativos.push(outros[j++])
    ativos = ativos.filter((b) => b.caixa.max[eixo] >= comeco || (malhas.delete(b), false)) // já passou: solta a memória
    for (const b of ativos) {
      if (!EIXOS.every((e) => Math.min(a.caixa.max[e], b.caixa.max[e]) - Math.max(a.caixa.min[e], b.caixa.min[e]) > 0.001)) continue
      const ponto = cruzamento(malhaDe(a), malhaDe(b), a.caixa, b.caixa, folga)
      if (ponto) lista.push({ a: a.id, b: b.id, ponto })
      yield i / fila.length
    }
    malhas.delete(a)
    yield i / fila.length
  }
  return { lista, longe: false }
}

const NOMES = { // instalações: o app não conta, mas a lista precisa dizer o que é
  PIPE: 'Tubos', DUCT: 'Dutos', CABLECARRIER: 'Eletrocalhas e eletrodutos', CABLE: 'Cabos', FLOWSEGMENT: 'Tubos e eletrodutos', FLOWFITTING: 'Conexões',
  FLOWTERMINAL: 'Aparelhos e pontos', SANITARYTERMINAL: 'Louças', FLOWCONTROLLER: 'Registros e quadros', VALVE: 'Registros', JUNCTIONBOX: 'Caixas de passagem',
  OUTLET: 'Tomadas', LIGHTFIXTURE: 'Luminárias', REINFORCING: 'Armaduras', FURNI: 'Mobiliário', TANK: 'Reservatórios',
}
export function grupoDaClasse(classe, tipos) {
  const tipo = tipoDaClasse(classe)
  if (tipo) return tipos[tipo]?.nome ?? tipo
  const c = String(classe).replace(/^IFC/i, '').toUpperCase()
  return NOMES[Object.keys(NOMES).find((k) => c.startsWith(k))] ?? (c ? c[0] + c.slice(1).toLowerCase() : 'Sem tipo')
}

const ESTRUTURA = new Set(['pilar', 'viga', 'laje', 'fundacao', 'escada'])
// Pilar com pilar, viga com viga…: costuma ser a mesma peça desenhada nos dois projetos, não um erro.
export function mesmaPeca(classeA, classeB) {
  const t = tipoDaClasse(classeA)
  return ESTRUTURA.has(t) && t === tipoDaClasse(classeB)
}

// Quantas de cada par ("Tubos × Vigas"), da que tem mais para a que tem menos. itens: [{ par }]
export function contarPares(itens) {
  const n = new Map()
  for (const { par } of itens) n.set(par, (n.get(par) ?? 0) + 1)
  return [...n].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'pt-BR'))
}
