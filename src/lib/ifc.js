// Leitor de IFC (formato texto STEP, IFC2x3 e IFC4), sem biblioteca. Lê só o que o
// orçamento usa: pavimentos, elementos, em que pavimento cada um está e as quantidades.
// A geometria é ignorada.
// As quantidades e as alturas dos pavimentos são convertidas para m, m², m³ e kg.
// shortcut: não lê .ifczip nem IFC-XML, e os valores de propriedades (Pset) aparecem na
// unidade do arquivo; se o dono precisar deles convertidos, aplicar o mesmo fator.

// Classes do IFC → tipo de peça. As *STANDARDCASE, membros, estacas e as "famílias genéricas"
// (IFCBUILDINGELEMENTPROXY) vêm muito do Revit: sem elas, a peça aparecia no 3D mas não podia
// ser ligada ao cronograma nem ao orçamento (achado de 29/11/2026).
const CLASSES_IFC = {
  IFCCOLUMN: 'pilar', IFCCOLUMNSTANDARDCASE: 'pilar',
  IFCBEAM: 'viga', IFCBEAMSTANDARDCASE: 'viga', IFCMEMBER: 'viga', IFCMEMBERSTANDARDCASE: 'viga',
  IFCSLAB: 'laje', IFCSLABSTANDARDCASE: 'laje', IFCSLABELEMENTEDCASE: 'laje',
  IFCFOOTING: 'fundacao', IFCPILE: 'fundacao',
  IFCSTAIR: 'escada', IFCSTAIRFLIGHT: 'escada', IFCRAMP: 'escada', IFCRAMPFLIGHT: 'escada',
  IFCWALL: 'parede', IFCWALLSTANDARDCASE: 'parede', IFCWALLELEMENTEDCASE: 'parede',
  IFCDOOR: 'porta', IFCDOORSTANDARDCASE: 'porta',
  IFCWINDOW: 'janela', IFCWINDOWSTANDARDCASE: 'janela', IFCCURTAINWALL: 'janela',
  IFCROOF: 'cobertura', IFCRAILING: 'guarda_corpo', IFCCOVERING: 'revestimento',
  IFCBUILDINGELEMENTPROXY: 'outro', IFCPLATE: 'outro',
}
export const tipoDaClasse = (classe) => CLASSES_IFC[String(classe).toUpperCase()] ?? null
// Coisas do IFC que não são obra (espaços, aberturas, eixos, anotações, mobília): não contam
// como "peça sem tipo".
const NAO_E_OBRA = /^IFC(SPACE|OPENINGELEMENT|GRID|ANNOTATION|FURNISHINGELEMENT|FURNITURE|VIRTUALELEMENT|SITE|BUILDING|BUILDINGSTOREY|DISTRIBUTIONPORT|SYSTEMFURNITUREELEMENT)$/

// Texto do IFC: '' é aspas, \X2\00E9\X0\ é "é" (UTF-16 em hexadecimal); \X\E9 e \S\i são o "é" de arquivos do Revit e TQS (Latin-1).
function decodificar(s) {
  return s.replace(/''/g, "'").replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, hex) =>
    String.fromCharCode(...hex.match(/.{4}/g).map((h) => parseInt(h, 16))))
    .replace(/\\X\\([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\S\\([ -~])/g, (_, c) => String.fromCharCode(c.charCodeAt(0) + 128))
}

// Lê os argumentos de uma entidade: textos, números, referências (#12), listas e $ (vazio).
export function lerArgumentos(texto) {
  let i = 0
  const pular = () => { while (/\s/.test(texto[i])) i++ }
  function valor() {
    pular()
    const c = texto[i]
    if (c === "'") {
      let s = ''
      i++
      while (i < texto.length) {
        if (texto[i] === "'" && texto[i + 1] === "'") { s += "''"; i += 2; continue }
        if (texto[i] === "'") { i++; break }
        s += texto[i++]
      }
      return decodificar(s)
    }
    if (c === '(') return lista()
    if (c === '$' || c === '*') { i++; return null }
    if (c === '#') { const m = /^#\d+/.exec(texto.slice(i)); i += m[0].length; return m[0] }
    if (c === '.') { const fim = texto.indexOf('.', i + 1); const s = texto.slice(i + 1, fim); i = fim + 1; return s }
    const m = /^[A-Z0-9_]+(?=\s*\()/i.exec(texto.slice(i)) // valor tipado: IFCLABEL('x')
    if (m) {
      i += m[0].length; pular()
      const v = lista()[0] ?? null
      // Medida de volume/área/comprimento/massa numa propriedade: guarda o tipo para converter e dividir.
      const tipo = MEDIDA_TIPADA[m[0].toUpperCase()]
      return tipo && typeof v === 'number' ? { medida: tipo, v } : v
    }
    const n = /^[^,)]+/.exec(texto.slice(i))
    i += n[0].length
    const num = Number(n[0].trim())
    return Number.isNaN(num) ? n[0].trim() : num
  }
  function lista() {
    const itens = []
    i++ // (
    pular()
    if (texto[i] === ')') { i++; return itens }
    while (i < texto.length) {
      itens.push(valor())
      pular()
      if (texto[i] === ',') { i++; continue }
      if (texto[i] === ')') { i++; break }
      throw new Error(`IFC com formato inesperado perto de: ${texto.slice(i, i + 30)}`)
    }
    return itens
  }
  return lista()
}

// Valor tipado de propriedade (IFCVOLUMEMEASURE(12.5)) que vira { medida, v }: o lerIfc converte para
// m³/m²/m/kg e mostra a unidade; o resto dos valores tipados continua só o valor.
const MEDIDA_TIPADA = {
  IFCVOLUMEMEASURE: { unidade: 'm³', fator: 'VOLUMEUNIT' }, IFCAREAMEASURE: { unidade: 'm²', fator: 'AREAUNIT' },
  IFCLENGTHMEASURE: { unidade: 'm', fator: 'LENGTHUNIT' }, IFCPOSITIVELENGTHMEASURE: { unidade: 'm', fator: 'LENGTHUNIT' },
  IFCMASSMEASURE: { unidade: 'kg', fator: 'MASSUNIT' },
}
const semMedida = (x) => (x && typeof x === 'object' && 'medida' in x ? x.v : x)

// Todas as quantidades que o IFC pode trazer: a unidade para mostrar na tela, a medida que
// o orçamento usa (volume, área, comprimento) e a unidade do arquivo que converte o valor.
const QTD = {
  IFCQUANTITYVOLUME: { unidade: 'm³', medida: 'volume', fator: 'VOLUMEUNIT' },
  IFCQUANTITYAREA: { unidade: 'm²', medida: 'area', fator: 'AREAUNIT' },
  IFCQUANTITYLENGTH: { unidade: 'm', medida: 'comprimento', fator: 'LENGTHUNIT' },
  IFCQUANTITYWEIGHT: { unidade: 'kg', medida: null, fator: 'MASSUNIT' },
  IFCQUANTITYCOUNT: { unidade: 'un', medida: null, fator: null },
  IFCQUANTITYTIME: { unidade: 's', medida: null, fator: null },
}

// Qual quantidade vale para o orçamento, pelo nome, nesta ordem. Pegar "a primeira Net"
// cobrava parede pela área em planta (NetFootprintArea) em vez da lateral.
const PRIORIDADE = {
  volume: ['NetVolume', 'GrossVolume'],
  area: ['NetSideArea', 'GrossSideArea', 'NetArea', 'GrossArea'],
  comprimento: ['Length', 'NetLength', 'GrossLength'],
}
// Fora da lista, só vale se for a única daquela medida (nome próprio de quem exportou).
export function escolherQuantidade(itens, medida) {
  const daMedida = itens.filter((q) => q.medida === medida && typeof q.valor === 'number')
  for (const nome of PRIORIDADE[medida]) {
    const q = daMedida.find((x) => x.nome === nome)
    if (q) return q.valor
  }
  return daMedida.length === 1 ? daMedida[0].valor : null
}

// Unidades: o IFC diz em IFCUNITASSIGNMENT se está em metro, milímetro, pé...
// Tudo vira m, m², m³ e kg.
const PREFIXO = { KILO: 1e3, HECTO: 1e2, DECA: 1e1, DECI: 1e-1, CENTI: 1e-2, MILLI: 1e-3, MICRO: 1e-6 }
const EXPOENTE = { METRE: 1, SQUARE_METRE: 2, CUBIC_METRE: 3 }

// Versão do que o lerIfc devolve. O computador guarda o modelo já lido ao lado do IFC (22/12, para o celular abrir
// rápido); quem mudar o formato da saída do lerIfc sobe este número, e o modelo guardado antigo deixa de valer (o
// aparelho volta a ler o IFC e o computador grava de novo).
export const VERSAO_LEITOR = 1

export function lerIfc(conteudo) {
  if (!/ISO-10303-21/.test(conteudo.slice(0, 200))) throw new Error('Este arquivo não parece um IFC (o texto não começa com ISO-10303-21).')
  const inicio = conteudo.indexOf('DATA;')
  if (inicio < 0) throw new Error('IFC sem a seção DATA.')
  const ent = new Map()
  for (const bloco of conteudo.slice(inicio + 5).split(/;\s*(?=#\d+\s*=|ENDSEC)/)) {
    const m = /^\s*(#\d+)\s*=\s*([A-Z0-9_]+)\s*\(([\s\S]*)\)\s*$/i.exec(bloco)
    if (m) ent.set(m[1], { classe: m[2].toUpperCase(), bruto: m[3] })
  }
  const args = (e) => (e.args ??= lerArgumentos(`(${e.bruto})`))

  // Fator para levar um valor da unidade do arquivo para m, m², m³ ou kg.
  const fatorDe = (ref) => {
    const u = ent.get(ref)
    if (!u) return null
    const a = args(u)
    if (u.classe === 'IFCSIUNIT') {
      const p = PREFIXO[a[2]] ?? 1
      if (a[3] === 'GRAM') return p / 1000
      return p ** (EXPOENTE[a[3]] ?? 1)
    }
    if (u.classe === 'IFCCONVERSIONBASEDUNIT') { // pé, polegada: o fator vem escrito no arquivo
      const medida = ent.get(a[3])
      if (!medida) return null
      const [tipado, base] = args(medida)
      const valor = semMedida(tipado)
      return typeof valor === 'number' ? valor * (fatorDe(base) ?? 1) : null
    }
    return null
  }
  const unidade = { LENGTHUNIT: 1, AREAUNIT: null, VOLUMEUNIT: null, MASSUNIT: 1 }
  for (const e of ent.values()) {
    if (e.classe !== 'IFCUNITASSIGNMENT') continue
    for (const ref of args(e)[0] ?? []) {
      const tipo = ent.get(ref) && args(ent.get(ref))[1]
      const f = fatorDe(ref)
      if (tipo in unidade && f != null) unidade[tipo] = f
    }
  }
  unidade.AREAUNIT ??= unidade.LENGTHUNIT ** 2
  unidade.VOLUMEUNIT ??= unidade.LENGTHUNIT ** 3
  const converter = (q) => {
    const valor = args(q)[3]
    const base = QTD[q.classe].fator
    if (typeof valor !== 'number' || !base) return valor ?? null
    const f = (args(q)[2] && fatorDe(args(q)[2])) ?? unidade[base]
    return Math.round(valor * f * 1e6) / 1e6
  }

  let projeto = null
  const pavimentos = []
  const elementos = new Map()
  for (const [id, e] of ent) {
    if (e.classe === 'IFCPROJECT') projeto = args(e)[2]
    if (e.classe === 'IFCBUILDINGSTOREY') { const a = args(e); pavimentos.push({ id, nome: a[2] ?? a[7] ?? id, elevacao: (a[9] ?? 0) * unidade.LENGTHUNIT }) }
    if (CLASSES_IFC[e.classe]) {
      const a = args(e)
      elementos.set(id, { id, guid: typeof a[0] === 'string' && a[0] ? a[0] : null, classe: e.classe, tipo: CLASSES_IFC[e.classe], nome: a[2] ?? '', pavimentoId: null, volume: null, area: null, comprimento: null })
    }
  }

  // Todos os parâmetros de cada peça: conjuntos de quantidades (Qto) e de propriedades
  // (Pset), da própria peça e do tipo dela. Guardados por id, para qualquer peça clicada.
  const parametros = {}
  const fichaDe = (ref) => {
    if (!parametros[ref]) {
      const e = ent.get(ref)
      const a = e ? args(e) : []
      parametros[ref] = {
        atributos: [['GlobalId', a[0]], ['Nome', a[2]], ['Descrição', a[3]], ['Tipo de objeto', a[4]], ['Tag', a[7]]]
          .filter(([, v]) => typeof v === 'string' && v !== '').map(([nome, valor]) => ({ nome, valor })),
        tipo: null,
        conjuntos: [],
      }
    }
    return parametros[ref]
  }
  const lerConjunto = (ref, sufixo = '') => {
    const def = ent.get(ref)
    if (!def) return null
    if (def.classe === 'IFCELEMENTQUANTITY') {
      const itens = (args(def)[5] ?? []).map((q) => ent.get(q)).filter((q) => q && QTD[q.classe])
        .map((q) => ({ nome: args(q)[0] ?? '', valor: converter(q), unidade: QTD[q.classe].unidade, medida: QTD[q.classe].medida }))
      return { nome: (args(def)[2] ?? 'Quantidades') + sufixo, origem: 'quantidades', doTipo: sufixo !== '', itens }
    }
    if (def.classe === 'IFCPROPERTYSET') {
      const itens = (args(def)[4] ?? []).map((p) => ent.get(p)).filter(Boolean).map((p) => {
        const a = args(p)
        if (p.classe === 'IFCPROPERTYSINGLEVALUE') {
          const x = a[2] ?? null
          if (x && typeof x === 'object' && 'medida' in x) return { nome: a[0] ?? '', valor: Math.round(x.v * unidade[x.medida.fator] * 1e6) / 1e6, unidade: x.medida.unidade }
          return { nome: a[0] ?? '', valor: x, unidade: null }
        }
        if (p.classe === 'IFCPROPERTYENUMERATEDVALUE') return { nome: a[0] ?? '', valor: (a[2] ?? []).join(', '), unidade: null }
        return null // listas, tabelas e referências: ficam de fora por enquanto
      }).filter(Boolean)
      return { nome: (args(def)[2] ?? 'Propriedades') + sufixo, origem: 'propriedades', doTipo: sufixo !== '', itens }
    }
    return null
  }

  const outrasPecas = {} // peça que o app não reconhece (tubo, eletroduto…) → pavimento; modelo guardado antigo não traz
  const semTipo = {} // classe → quantas peças dos pavimentos o app ainda não reconhece
  const tipoDaPeca = {} // ref da peça → ref do tipo (para herdar o material do tipo)
  for (const e of ent.values()) {
    if (e.classe === 'IFCRELDEFINESBYPROPERTIES') {
      const [, , , , objetos, definicao] = args(e)
      for (const def of [definicao].flat()) { // no IFC4 pode vir uma lista de conjuntos
        const conjunto = lerConjunto(def)
        if (conjunto) for (const ref of objetos ?? []) fichaDe(ref).conjuntos.push(conjunto)
      }
    }
    if (e.classe === 'IFCRELDEFINESBYTYPE') {
      const [, , , , objetos, tipoRef] = args(e)
      const tipo = ent.get(tipoRef)
      if (!tipo) continue
      const conjuntos = (args(tipo)[5] ?? []).map((ref) => lerConjunto(ref, ' (do tipo)')).filter(Boolean)
      for (const ref of objetos ?? []) { const f = fichaDe(ref); f.tipo = args(tipo)[2] ?? null; f.conjuntos.push(...conjuntos); tipoDaPeca[ref] = tipoRef }
    }
  }

  for (const e of ent.values()) {
    if (e.classe === 'IFCRELCONTAINEDINSPATIALSTRUCTURE') {
      const [, , , , contidos, estrutura] = args(e)
      if (!ent.get(estrutura) || ent.get(estrutura).classe !== 'IFCBUILDINGSTOREY') continue
      for (const ref of contidos ?? []) {
        if (elementos.has(ref)) elementos.get(ref).pavimentoId = estrutura
        else if (ent.get(ref) && !NAO_E_OBRA.test(ent.get(ref).classe)) { semTipo[ent.get(ref).classe] = (semTipo[ent.get(ref).classe] ?? 0) + 1; outrasPecas[ref] = estrutura }
      }
    }
  }

  // A quantidade do orçamento sai das mesmas quantidades que a ficha mostra (da própria
  // peça, não do tipo): uma leitura só, que já trata a lista de conjuntos do IFC4.
  for (const el of elementos.values()) {
    const itens = (parametros[el.id]?.conjuntos ?? []).filter((c) => c.origem === 'quantidades' && !c.doTipo).flatMap((c) => c.itens)
    for (const medida of Object.keys(PRIORIDADE)) el[medida] = escolherQuantidade(itens, medida)
    // Sem Qto (Revit sem "exportar quantidades"): o "Volume" e a "Área" das propriedades da peça, já em m³/m².
    const props = (parametros[el.id]?.conjuntos ?? []).filter((c) => c.origem === 'propriedades' && !c.doTipo).flatMap((c) => c.itens)
    const daProp = (unidade, nome) => props.find((q) => q.unidade === unidade && typeof q.valor === 'number' && nome.test(String(q.nome).trim()))?.valor ?? null
    el.volume ??= daProp('m³', /^volume$/i)
    el.area ??= daProp('m²', /^(área|area)$/i)
  }

  // Material de cada peça (ou do tipo dela): o nome e as propriedades do material (IFC4
  // IfcMaterialProperties, onde pode vir a resistência). É daí que sai a classe do concreto (C40…).
  const propsDoMaterial = {}
  for (const e of ent.values()) {
    if (e.classe !== 'IFCMATERIALPROPERTIES') continue
    const [, , props, material] = args(e)
    const itens = (props ?? []).map((p) => ent.get(p)).filter((p) => p?.classe === 'IFCPROPERTYSINGLEVALUE').map((p) => ({ nome: args(p)[0] ?? '', valor: semMedida(args(p)[2]) ?? null }))
    ;(propsDoMaterial[material] ??= []).push(...itens)
  }
  const materiaisDe = (ref, visto = new Set()) => {
    const m = ent.get(ref)
    if (!m || visto.has(ref)) return []
    visto.add(ref)
    const a = args(m)
    const filhos = (lista) => (lista ?? []).flatMap((r) => materiaisDe(r, visto))
    switch (m.classe) {
      case 'IFCMATERIAL': return [{ nome: a[0] ?? '', props: propsDoMaterial[ref] ?? [] }]
      case 'IFCMATERIALLAYERSETUSAGE': case 'IFCMATERIALPROFILESETUSAGE': return materiaisDe(a[0], visto)
      case 'IFCMATERIALLAYERSET': case 'IFCMATERIALLIST': return filhos(a[0])
      case 'IFCMATERIALLAYER': return materiaisDe(a[0], visto)
      case 'IFCMATERIALCONSTITUENTSET': case 'IFCMATERIALPROFILESET': return filhos(a[2])
      case 'IFCMATERIALCONSTITUENT': case 'IFCMATERIALPROFILE': return materiaisDe(a[2], visto)
      default: return []
    }
  }
  const materialDaRef = {}
  for (const e of ent.values()) {
    if (e.classe !== 'IFCRELASSOCIATESMATERIAL') continue
    const [, , , , objetos, material] = args(e)
    const lista = materiaisDe(material)
    if (lista.length) for (const ref of objetos ?? []) materialDaRef[ref] = [...(materialDaRef[ref] ?? []), ...lista]
  }
  for (const el of elementos.values()) {
    const lista = materialDaRef[el.id] ?? materialDaRef[tipoDaPeca[el.id]] ?? []
    if (!lista.length) continue
    el.materiais = lista
    fichaDe(el.id).atributos.push({ nome: 'Material', valor: [...new Set(lista.map((x) => x.nome))].join(' · ') })
  }

  // Elemento dentro de outro (lance de escada dentro da escada) herda o pavimento do pai.
  for (const e of ent.values()) {
    if (e.classe !== 'IFCRELAGGREGATES') continue
    const [, , , , pai, filhos] = args(e)
    const pav = elementos.get(pai)?.pavimentoId ?? (ent.get(pai)?.classe === 'IFCBUILDINGSTOREY' ? pai : null)
    let temParte = false
    for (const ref of filhos ?? []) {
      if (!elementos.has(ref)) continue
      temParte = true
      if (!elementos.get(ref).pavimentoId) elementos.get(ref).pavimentoId = pav
    }
    // O pai é só a soma das partes: fica de fora para não contar duas vezes.
    if (temParte && elementos.has(pai)) elementos.get(pai).agrupa = true
  }

  pavimentos.sort((a, b) => a.elevacao - b.elevacao)
  for (const id of elementos.keys()) fichaDe(id) // toda peça do orçamento tem ficha, mesmo sem Pset
  return { projeto, pavimentos, elementos: [...elementos.values()].filter((e) => !e.agrupa), parametros, semTipo, outrasPecas }
}
