// Peça do IFC dividida em partes por porcentagem (ex.: laje concretada em duas etapas: 50/50 ou
// 30/70). Cada parte vira uma peça do app, com GlobalId e id próprios ("<guid>~p1", "<id>~p1"),
// o volume, a área e o comprimento na proporção e as propriedades do IFC copiadas (as quantidades
// também na proporção). Cada parte se marca, se mede e se liga ao cronograma sozinha.
// Dividida só em porcentagem, no 3D a peça continua inteira e leva a pintura da maior parte.
// Cortada com a ferramenta de corte (trim), a peça leva `corte: { eixo, em }`: o 3D corta o desenho
// nesses planos e cada parte aparece sozinha, com a sua cor; a % de cada parte vem da posição do corte.
// Puras: sem React, sem banco.

const SEP = '~p'
const GUID = /^[0-9A-Za-z_$]{22}(~p[1-9]\d{0,2})?$/
export const MAX_PARTES = 999 // pedido do dono (10/12): quantas partes conseguir cortar

export const guidValido = (g) => GUID.test(String(g))
// O id da peça no desenho 3D (a parte "#123~p2" é desenhada pela peça "#123").
export const idNoDesenho = (id) => (id == null ? id : String(id).split(SEP)[0])
export const guidDaPeca = (guid) => String(guid).split(SEP)[0]

// pcts: [50, 50] → null se valer, senão o motivo.
export function validarDivisao(pcts) {
  if (!Array.isArray(pcts) || pcts.length < 2) return 'Divida em pelo menos 2 partes.'
  if (pcts.length > MAX_PARTES) return `No máximo ${MAX_PARTES} partes.`
  if (pcts.some((p) => typeof p !== 'number' || !Number.isFinite(p) || p <= 0)) return 'Cada parte precisa de uma porcentagem maior que zero.'
  const soma = pcts.reduce((s, p) => s + p, 0)
  if (Math.abs(soma - 100) > 0.01) return `As partes somam ${Math.round(soma * 100) / 100}%: precisam somar 100%.`
  return null
}

// "30 / 70" ou "33,3; 66,7" → [30, 70]. Vírgula é a casa decimal; as partes se separam por / ; ou espaço.
export function lerPartes(texto) {
  const pedacos = String(texto ?? '').split(/[/;\s]+/).map((x) => x.replace('%', '').trim()).filter(Boolean)
  return pedacos.map((x) => (/^\d+([.,]\d+)?$/.test(x) ? Number(x.replace(',', '.')) : NaN))
}

// n partes iguais que somam 100 (a última leva a sobra do arredondamento): 3 → [33.33, 33.33, 33.34].
export function partesIguais(n) {
  const p = Math.floor(10000 / n) / 100
  return Array.from({ length: n }, (_, i) => (i < n - 1 ? p : Math.round((100 - p * (n - 1)) * 100) / 100))
}

// O que se divide com a peça: volume, área, peso e o comprimento ao longo dela. Espessura, altura,
// largura e perímetro ficam como estão (metade de uma laje tem a mesma espessura).
// Vale para as quantidades (Qto) e para as propriedades (Pset, ex.: "Volume" e "Área" que o Revit põe em
// Dimensões): pela unidade lida do IFC ou, sem unidade, pelo nome.
const SE_DIVIDE = (q) => typeof q.valor === 'number' && (q.unidade === 'm³' || q.unidade === 'm²' || q.unidade === 'kg' ||
  (q.unidade === 'm' && /^(net|gross)?length$|^comprimento/i.test(q.nome)) ||
  (!q.unidade && /^(net|gross)?\s*(volume|area|área)$|^(volume|área|area) (líquid|brut)|^(peso|massa|weight|mass)$/i.test(String(q.nome).trim())))
// Corte (trim): cada parte é uma caixa { x: [de, até], y: [...], z: [...] } de 0 a 1 dentro da caixa da
// peça no desenho (y = altura). Cortar divide só a caixa onde se clicou, em qualquer direção: dá para
// recortar a laje em retângulos (pedido do dono, 10/12). O corte antigo { eixo, em } (cortes paralelos
// numa direção só) continua sendo lido.
export const EIXOS = ['x', 'y', 'z']
const FOLGA_CORTE = 0.001 // parte mais fina que 0,1% da peça (em cada direção) não vale: é parte de nada
const CHEIA = { x: [0, 1], y: [0, 1], z: [0, 1] }

export function regioesDoCorte(corte) {
  if (!corte) return [CHEIA]
  if (Array.isArray(corte.regioes)) return corte.regioes
  const pontos = [0, ...(corte.em ?? []), 1]
  return pontos.slice(1).map((b, i) => ({ ...CHEIA, [corte.eixo]: [pontos[i], b] }))
}

export function validarCorte(corte) {
  if (!corte || (!Array.isArray(corte.regioes) && (!EIXOS.includes(corte.eixo) || !Array.isArray(corte.em) || !corte.em.length))) return 'Corte inválido.'
  const regioes = regioesDoCorte(corte)
  if (regioes.length < 2) return 'Corte inválido.'
  if (regioes.length > MAX_PARTES) return `No máximo ${MAX_PARTES} partes.`
  for (const g of regioes) {
    for (const k of EIXOS) {
      const [a, b] = g?.[k] ?? []
      if (!(a >= 0 && b <= 1 && b - a >= FOLGA_CORTE - 1e-9)) return 'Corte muito perto da ponta da peça ou de outro corte.'
    }
  }
  return null
}

// Arredonda para 0,01% somando 100; parte muito pequena fica com 0,01% (zero seria parte de nada) e a
// diferença sai da maior.
const arred = (pcts) => {
  const r = pcts.map((p) => Math.max(0.01, Math.round(p * 100) / 100))
  const maior = r.indexOf(Math.max(...r))
  r[maior] = Math.round((100 - r.reduce((s, p, i) => (i === maior ? s : s + p), 0)) * 100) / 100
  return r
}
// % de cada parte pelo tamanho da caixa dela (peça de seção constante: laje, viga, pilar, parede).
export function pctsDoCorte(corte) {
  const vols = regioesDoCorte(corte).map((g) => EIXOS.reduce((v, k) => v * (g[k][1] - g[k][0]), 1))
  const total = vols.reduce((s, v) => s + v, 0)
  return arred(vols.map((v) => (v / total) * 100))
}

// % de cada parte pela ÁREA em planta (laje em L, recorte, viga com mísula) vezes a fração da altura:
// triangulos = [x1,y1,z1, x2,…] das faces de cima/baixo da peça no desenho; caixa = { min, max } reais.
// Sem área → null (fica a % pelo tamanho da caixa).
export function pctsPelaArea(triangulos, caixa, regioes) {
  if (!triangulos?.length) return null
  const real = (k, f) => caixa.min[k] + f * (caixa.max[k] - caixa.min[k])
  const areas = regioes.map(() => 0)
  for (let t = 0; t + 8 < triangulos.length; t += 9) {
    const poli = [0, 3, 6].map((i) => [triangulos[t + i], triangulos[t + i + 2]]) // planta: x, z
    regioes.forEach((g, r) => {
      let p = recortar(poli, 0, real('x', g.x[0]), true)
      p = recortar(p, 0, real('x', g.x[1]), false)
      p = recortar(p, 1, real('z', g.z[0]), true)
      p = recortar(p, 1, real('z', g.z[1]), false)
      areas[r] += areaDoPoligono(p) * (g.y[1] - g.y[0])
    })
  }
  const total = areas.reduce((s, a) => s + a, 0)
  if (!(total > 1e-9) || areas.some((a) => !(a > 1e-12))) return null // parte sem área: vale a caixa
  return arred(areas.map((a) => (a / total) * 100))
}
// Polígono [[u, v]…] cortado pela reta (coordenada k) = valor, ficando do lado ≥ (acima) ou ≤.
function recortar(poli, k, valor, acima) {
  const dentro = (p) => (acima ? p[k] >= valor - 1e-9 : p[k] <= valor + 1e-9)
  const saida = []
  for (let i = 0; i < poli.length; i++) {
    const a = poli[i], b = poli[(i + 1) % poli.length]
    if (dentro(a)) saida.push(a)
    if (dentro(a) !== dentro(b)) {
      const f = (valor - a[k]) / (b[k] - a[k])
      const q = [a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]
      q[k] = valor
      saida.push(q)
    }
  }
  return saida
}
const areaDoPoligono = (p) => (p.length < 3 ? 0 : Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0)) / 2)

// A parte (caixa) onde está o ponto { x, y, z } de 0 a 1; sem ponto, a que tem a posição no eixo.
export function regiaoNoPonto(regioes, eixo, posicao, ponto = null) {
  const dentro = (g, k, v) => v >= g[k][0] - 1e-6 && v <= g[k][1] + 1e-6
  return regioes.findIndex((g) => dentro(g, eixo, posicao) && (!ponto || EIXOS.every((k) => k === eixo || ponto[k] == null || dentro(g, k, ponto[k]))))
}

// Mais um corte: divide em duas só a parte onde se clicou (as outras ficam como estão). null se o
// clique não caiu em nenhuma parte.
export function cortarEm(atual, eixo, posicao, ponto = null) {
  const regioes = regioesDoCorte(atual)
  const i = regiaoNoPonto(regioes, eixo, Math.min(1, Math.max(0, posicao)), ponto)
  if (i < 0) return null
  const g = regioes[i]
  // O clique na beira da parte (ou em cima de um corte) corta logo ao lado, sem criar parte de nada.
  if (g[eixo][1] - g[eixo][0] < 2 * FOLGA_CORTE) return null
  const p = Math.min(g[eixo][1] - FOLGA_CORTE, Math.max(g[eixo][0] + FOLGA_CORTE, Math.round(posicao * 10000) / 10000))
  return { regioes: [...regioes.slice(0, i), { ...g, [eixo]: [g[eixo][0], p] }, { ...g, [eixo]: [p, g[eixo][1]] }, ...regioes.slice(i + 1)] }
}

// As peças cortadas do modelo, para o 3D: [{ id (da peça inteira), regioes, partes: [ids das partes] }].
export function cortesDoModelo(elementos) {
  const m = {}
  for (const e of elementos) {
    if (!e.parte?.corte) continue
    const c = (m[e.parte.idInteiro] ??= { id: e.parte.idInteiro, regioes: regioesDoCorte(e.parte.corte), partes: [] })
    c.partes[e.parte.n - 1] = e.id
  }
  return Object.values(m)
}

// Dividir de novo: de que parte antiga veio cada parte nova. antes/depois = { pcts, corte }. Com corte,
// cada parte é a caixa dela; só por %, um pedaço de 0 a 1 pela % acumulada. Devolve, por parte nova, o nº
// da parte antiga que a contém (null se não couber numa só) e `iguais`: as partes antigas que ficaram
// inteiras { nº antigo: nº novo } (os lançamentos vão junto).
export function origemDasPartes(antes, depois) {
  if (Boolean(antes.corte) !== Boolean(depois.corte)) return { origem: depois.pcts.map(() => null), iguais: {} }
  const caixas = ({ pcts, corte }) => {
    if (corte) return regioesDoCorte(corte)
    const pontos = pcts.reduce((a, p) => [...a, a.at(-1) + p / 100], [0])
    return pontos.slice(1).map((b, i) => ({ ...CHEIA, x: [pontos[i], b] }))
  }
  const a = caixas(antes), d = caixas(depois)
  const eps = 1e-4
  const contem = (g, h) => EIXOS.every((k) => h[k][0] >= g[k][0] - eps && h[k][1] <= g[k][1] + eps)
  const igual = (g, h) => EIXOS.every((k) => Math.abs(h[k][0] - g[k][0]) < eps && Math.abs(h[k][1] - g[k][1]) < eps)
  const origem = d.map((h) => { const i = a.findIndex((g) => contem(g, h)); return i >= 0 ? i + 1 : null })
  const iguais = {}
  a.forEach((g, i) => { const j = d.findIndex((h) => igual(g, h)); if (j >= 0) iguais[i + 1] = j + 1 })
  return { origem, iguais }
}

const proporcao = (v, f) => (typeof v === 'number' ? Math.round(v * f * 1e6) / 1e6 : v)

// modelo: o do lerIfc/juntarModelos; divisoes: { guid: [pct, ...] }. Devolve um modelo novo com cada
// peça dividida trocada pelas partes (a peça inteira sai, para não contar duas vezes).
export function dividirModelo(modelo, divisoes) {
  if (!modelo) return modelo
  // divisoes[guid]: [pcts] (só porcentagem) ou { partes: [pcts], corte } (cortada no 3D)
  const validas = Object.entries(divisoes ?? {}).map(([g, d]) => [g, Array.isArray(d) ? { partes: d } : d])
    .filter(([, d]) => !validarDivisao(d.partes) && (!d.corte || !validarCorte(d.corte)))
  if (!validas.length) return modelo
  const porGuid = Object.fromEntries(validas)
  const parametros = { ...modelo.parametros }
  const elementos = modelo.elementos.flatMap((e) => {
    const div = e.guid && porGuid[e.guid]
    if (!div) return [e]
    const pcts = div.partes
    const ficha = modelo.parametros?.[e.id]
    return pcts.map((pct, i) => {
      const n = i + 1
      const f = pct / 100
      const id = `${e.id}${SEP}${n}`
      if (ficha) {
        parametros[id] = {
          ...ficha,
          atributos: [...ficha.atributos.map((a) => (a.nome === 'GlobalId' ? { ...a, valor: `${e.guid}${SEP}${n}` } : a)), { nome: 'Parte', valor: `${n} de ${pcts.length} (${String(pct).replace('.', ',')}% da peça ${e.guid})` }],
          conjuntos: ficha.conjuntos.map((c) => ({ ...c, itens: c.itens.map((q) => (SE_DIVIDE(q) ? { ...q, valor: proporcao(q.valor, f) } : q)) })),
        }
      }
      return {
        ...e, id, guid: `${e.guid}${SEP}${n}`, nome: `${e.nome || 'Peça'} · parte ${n}/${pcts.length} (${String(pct).replace('.', ',')}%)`,
        volume: proporcao(e.volume, f), area: proporcao(e.area, f), comprimento: proporcao(e.comprimento, f),
        parte: { n, de: pcts.length, pct, guidInteiro: e.guid, idInteiro: e.id, ...(div.corte ? { corte: div.corte } : {}) },
      }
    })
  })
  return { ...modelo, elementos, parametros }
}

// Partes de cada peça do desenho: { idDoDesenho: [idDaParte...] } (a maior primeiro).
export function partesNoDesenho(elementos) {
  const m = {}
  for (const e of elementos) if (e.parte && !e.parte.corte) (m[e.parte.idInteiro] ??= []).push(e) // a cortada o 3D já conhece
  for (const k of Object.keys(m)) m[k] = m[k].sort((a, b) => b.parte.pct - a.parte.pct || a.parte.n - b.parte.n).map((e) => e.id)
  return m
}

// Toque no 3D numa peça dividida: a primeira parte; tocar de novo passa para a próxima.
export function parteDoToque(id3d, atual, partes) {
  const lista = partes[id3d]
  if (!lista) return id3d
  const i = lista.indexOf(atual)
  return lista[(i + 1) % lista.length]
}

// O visualizador conhece só as peças do IFC. Este envoltório traduz: a parte vira a peça do desenho
// e a pintura/visibilidade da peça dividida vem da maior parte (visível se alguma parte for).
export function envolverDesenho(v, elementos) {
  const partes = partesNoDesenho(elementos)
  const principal = (id) => partes[id]?.[0] ?? id
  const nativas = new Set(cortesDoModelo(elementos).flatMap((c) => c.partes)) // partes cortadas: o 3D desenha cada uma
  const paraDesenho = (id) => (nativas.has(id) ? id : idNoDesenho(id))
  return {
    ...v,
    partes,
    pintar: (estiloDe) => v.pintar((id) => estiloDe(principal(id))),
    definirVisiveis: (visivel) => v.definirVisiveis((id) => (partes[id] ? partes[id].some(visivel) : visivel(id))),
    fotoDoConjunto: (visivel, estiloDe) => v.fotoDoConjunto((id) => (partes[id] ? partes[id].some(visivel) : visivel(id)), (id) => estiloDe(principal(id))),
    selecionar: (id) => v.selecionar(paraDesenho(id)),
    foto: (id) => v.foto(paraDesenho(id)),
    centroDe: (id) => v.centroDe(paraDesenho(id)),
    enquadrar: (ids, direcao) => v.enquadrar(ids ? [...new Set(ids.map(paraDesenho))] : ids, direcao),
    definirPivo: (ids) => v.definirPivo?.([...new Set(ids.map(paraDesenho))]),
    // A janela e o laço devolvem peças do desenho: a dividida só por % vira todas as partes dela.
    modoJanela: (fn) => v.modoJanela?.(fn && ((ids, mods) => fn(ids.flatMap((id) => partes[id] ?? [id]), mods))),
    modoLivre: (fn) => v.modoLivre?.(fn && ((ids, mods) => fn(ids.flatMap((id) => partes[id] ?? [id]), mods))),
  }
}
