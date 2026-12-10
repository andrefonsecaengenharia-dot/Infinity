// Peça do IFC dividida em partes por porcentagem (ex.: laje concretada em duas etapas: 50/50 ou
// 30/70). Cada parte vira uma peça do app, com GlobalId e id próprios ("<guid>~p1", "<id>~p1"),
// o volume, a área e o comprimento na proporção e as propriedades do IFC copiadas (as quantidades
// também na proporção). Cada parte se marca, se mede e se liga ao cronograma sozinha.
// Dividida só em porcentagem, no 3D a peça continua inteira e leva a pintura da maior parte.
// Cortada com a ferramenta de corte (trim), a peça leva `corte: { eixo, em }`: o 3D corta o desenho
// nesses planos e cada parte aparece sozinha, com a sua cor; a % de cada parte vem da posição do corte.
// Puras: sem React, sem banco.

const SEP = '~p'
const GUID = /^[0-9A-Za-z_$]{22}(~p[1-9])?$/
export const MAX_PARTES = 9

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
const SE_DIVIDE = (q) => q.unidade === 'm³' || q.unidade === 'm²' || q.unidade === 'kg' || (q.unidade === 'm' && /^(net|gross)?length$|^comprimento/i.test(q.nome))
// Corte (trim): eixo 'x' | 'y' | 'z' do desenho e em = posições dos cortes ao longo da peça, de 0 a 1.
export const EIXOS = ['x', 'y', 'z']
const FOLGA_CORTE = 0.02 // corte a menos de 2% da ponta ou de outro corte não vale (parte de nada)

export function validarCorte(corte) {
  if (!corte || !EIXOS.includes(corte.eixo) || !Array.isArray(corte.em) || !corte.em.length) return 'Corte inválido.'
  if (corte.em.length > MAX_PARTES - 1) return `No máximo ${MAX_PARTES} partes.`
  const pontos = [0, ...corte.em, 1]
  for (let i = 1; i < pontos.length; i++) if (!(pontos[i] - pontos[i - 1] >= FOLGA_CORTE)) return 'Corte muito perto da ponta da peça ou de outro corte.'
  return null
}

// % de cada parte pela posição dos cortes: [0.3] → [30, 70]. Vale para peça de seção constante ao
// longo do eixo (laje, viga, pilar, parede); a última parte leva a sobra do arredondamento.
export function pctsDoCorte(em) {
  const pontos = [0, ...em, 1]
  const pcts = pontos.slice(1).map((p, i) => Math.round((p - pontos[i]) * 10000) / 100)
  pcts[pcts.length - 1] = Math.round((100 - pcts.slice(0, -1).reduce((s, p) => s + p, 0)) * 100) / 100
  return pcts
}

// % de cada parte pela ÁREA cortada (laje em L, recorte, viga com mísula): triangulos = [x1,y1,z1, x2,…]
// das faces de cima/baixo da peça no desenho; eixo 'x' ou 'z'; limites = posições reais dos planos
// [min, corte1, …, max]. Soma a área em planta de cada faixa entre dois planos. Sem área → null
// (fica a % pela posição). Para corte na altura (eixo 'y') a seção é a mesma: vale a posição.
export function pctsPelaArea(triangulos, eixo, limites) {
  if (eixo === 'y' || !triangulos?.length) return null
  const k = eixo === 'x' ? 0 : 2 // a outra coordenada em planta
  const o = eixo === 'x' ? 2 : 0
  const areas = limites.slice(1).map(() => 0)
  for (let t = 0; t + 8 < triangulos.length; t += 9) {
    const poli = [0, 3, 6].map((i) => [triangulos[t + i + k], triangulos[t + i + o]])
    for (let f = 0; f < areas.length; f++) areas[f] += areaDoPoligono(recortar(recortar(poli, limites[f], true), limites[f + 1], false))
  }
  const total = areas.reduce((s, a) => s + a, 0)
  if (!(total > 1e-9)) return null
  const pcts = areas.map((a) => Math.round((a / total) * 10000) / 100)
  pcts[pcts.length - 1] = Math.round((100 - pcts.slice(0, -1).reduce((s, p) => s + p, 0)) * 100) / 100
  return pcts.every((p) => p > 0) ? pcts : null
}
// Polígono [[u, v]…] cortado pela reta u = valor, ficando com u ≥ valor (acima) ou u ≤ valor.
function recortar(poli, valor, acima) {
  const dentro = (p) => (acima ? p[0] >= valor : p[0] <= valor)
  const saida = []
  for (let i = 0; i < poli.length; i++) {
    const a = poli[i], b = poli[(i + 1) % poli.length]
    if (dentro(a)) saida.push(a)
    if (dentro(a) !== dentro(b)) { const f = (valor - a[0]) / (b[0] - a[0]); saida.push([valor, a[1] + f * (b[1] - a[1])]) }
  }
  return saida
}
const areaDoPoligono = (p) => (p.length < 3 ? 0 : Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1] }, 0)) / 2)

// Dividir de novo: de que parte antiga veio cada parte nova. antes/depois = { pcts, corte }. Cada parte é
// um pedaço [de, até] de 0 a 1 da peça (pela posição do corte; sem corte, pela % acumulada). Devolve, por
// parte nova, o nº da parte antiga que a contém (null se não couber numa só, ex.: corte em outra direção)
// e `iguais`: as partes antigas que ficaram inteiras { nº antigo: nº novo } (os lançamentos vão junto).
export function origemDasPartes(antes, depois) {
  const vazio = { origem: depois.pcts.map(() => null), iguais: {} }
  if (Boolean(antes.corte) !== Boolean(depois.corte) || (antes.corte && antes.corte.eixo !== depois.corte.eixo)) return vazio
  const pedacos = ({ pcts, corte }) => {
    const pontos = corte ? [0, ...corte.em, 1] : pcts.reduce((a, p) => [...a, a.at(-1) + p / 100], [0])
    return pontos.slice(1).map((b, i) => [pontos[i], b])
  }
  const a = pedacos(antes), d = pedacos(depois)
  const eps = 1e-4
  const origem = d.map(([u, v]) => { const i = a.findIndex(([x, y]) => u >= x - eps && v <= y + eps); return i >= 0 ? i + 1 : null })
  const iguais = {}
  a.forEach(([x, y], i) => { const j = d.findIndex(([u, v]) => Math.abs(u - x) < eps && Math.abs(v - y) < eps); if (j >= 0) iguais[i + 1] = j + 1 })
  return { origem, iguais }
}

// Mais um corte na peça: no mesmo eixo, entra junto com os que já tem; em outro eixo, recomeça.
export function cortarEm(atual, eixo, posicao) {
  const p = Math.round(posicao * 10000) / 10000
  const em = atual?.eixo === eixo ? [...atual.em, p].sort((a, b) => a - b) : [p]
  return { eixo, em }
}

// As peças cortadas do modelo, para o 3D: [{ id (da peça inteira), eixo, em, partes: [ids das partes] }].
export function cortesDoModelo(elementos) {
  const m = {}
  for (const e of elementos) {
    if (!e.parte?.corte) continue
    const c = (m[e.parte.idInteiro] ??= { id: e.parte.idInteiro, eixo: e.parte.corte.eixo, em: e.parte.corte.em, partes: [] })
    c.partes[e.parte.n - 1] = e.id
  }
  return Object.values(m)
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
          conjuntos: ficha.conjuntos.map((c) => (c.origem === 'quantidades' ? { ...c, itens: c.itens.map((q) => (SE_DIVIDE(q) ? { ...q, valor: proporcao(q.valor, f) } : q)) } : c)),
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
    enquadrar: (ids) => v.enquadrar(ids ? [...new Set(ids.map(paraDesenho))] : ids),
    // O retângulo devolve peças do desenho: a dividida só por % vira todas as partes dela.
    modoRetangulo: (fn) => v.modoRetangulo?.(fn && ((ids) => fn(ids.flatMap((id) => partes[id] ?? [id])))),
  }
}
