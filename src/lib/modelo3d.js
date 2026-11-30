// Regras da tela Modelo 3D: o que aparece, a cor de cada tipo e o que o painel mostra
// do elemento clicado. Puras: o desenho em si fica em components/visualizador3d.js.
import { TIPOS, quantidadeDoElemento } from './orcamento4d.js'

export const CORES_TIPO = {
  fundacao: '#8C9499', pilar: '#9AA3A8', viga: '#A9B1B5', laje: '#C3C9CC', escada: '#B0B7BA',
  parede: '#E3DDD3', cobertura: '#9C6B4E', revestimento: '#D8D2C6', guarda_corpo: '#5D6A72',
  porta: '#8A5A3B', janela: '#7FB8D6', outro: '#A79BB5',
}
export const COR_SEM_TIPO = '#BFC5C8'
export const COR_SELECAO = '#00A3B4'

// Visível = do pavimento escolhido (ou todos), não escondido, e dentro do isolamento se houver.
// Vista por andar: os pavimentos que aparecem quando se escolhe um andar. "so" = só ele;
// "ate" = ele e os de baixo (o prédio cortado acima do andar). null = prédio inteiro.
export function pavimentosNaVista(pavimentos, escolhidoId, modo = 'so') {
  if (!escolhidoId) return null
  const escolhido = pavimentos.find((p) => p.id === escolhidoId)
  if (!escolhido) return null
  if (modo !== 'ate' || !Number.isFinite(escolhido.elevacao)) return new Set([escolhidoId])
  return new Set(pavimentos.filter((p) => p.id === escolhidoId || (Number.isFinite(p.elevacao) && p.elevacao <= escolhido.elevacao)).map((p) => p.id))
}

// Pavimentos de baixo para cima (para a lista do seletor seguir o prédio).
export const pavimentosEmOrdem = (pavimentos) => [...pavimentos].sort((a, b) => (a.elevacao ?? 0) - (b.elevacao ?? 0))

export function estaVisivel(id, { pavimentoDe, pavimentoId = null, escondidos = new Set(), isolados = null }) {
  if (escondidos.has(id)) return false
  if (isolados && isolados.size > 0 && !isolados.has(id)) return false
  if (pavimentoId && pavimentoDe[id] !== pavimentoId) return false
  return true
}

// Nomes padrão do IFC (em inglês) com tradução; o que não está aqui aparece como veio.
const NOMES_PT = {
  NetVolume: 'Volume líquido', GrossVolume: 'Volume bruto', NetArea: 'Área líquida', GrossArea: 'Área bruta',
  NetSideArea: 'Área lateral líquida', GrossSideArea: 'Área lateral bruta', NetFootprintArea: 'Área de projeção líquida',
  GrossFootprintArea: 'Área de projeção bruta', CrossSectionArea: 'Área da seção', OuterSurfaceArea: 'Área da superfície externa',
  Length: 'Comprimento', Height: 'Altura', Width: 'Largura', Depth: 'Profundidade', Perimeter: 'Perímetro',
  NetWeight: 'Peso líquido', GrossWeight: 'Peso bruto', Count: 'Quantidade',
  LoadBearing: 'Estrutural', IsExternal: 'Externo', Reference: 'Referência', FireRating: 'Resistência ao fogo',
  Status: 'Situação', AcousticRating: 'Isolamento acústico', ThermalTransmittance: 'Transmitância térmica',
}

export function formatarParametro({ valor, unidade }) {
  if (valor == null || valor === '') return '—'
  if (valor === 'T') return 'Sim'
  if (valor === 'F') return 'Não'
  if (typeof valor === 'number') return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 3 })}${unidade ? ` ${unidade}` : ''}`
  return String(valor)
}

// Todos os parâmetros da peça, prontos para a tela: identificação, tipo e cada conjunto
// (quantidades primeiro). null quando o IFC não traz nada sobre a peça.
export function parametrosDoElemento(ficha) {
  if (!ficha) return null
  const conjuntos = [...ficha.conjuntos]
    .sort((a, b) => (a.origem === b.origem ? 0 : a.origem === 'quantidades' ? -1 : 1))
    .map((c) => ({
      nome: c.nome,
      origem: c.origem,
      itens: c.itens.map((it) => ({ nome: NOMES_PT[it.nome] ?? it.nome, original: NOMES_PT[it.nome] ? it.nome : null, valor: formatarParametro(it) })),
    }))
  return { tipo: ficha.tipo, atributos: ficha.atributos, conjuntos }
}

// ── Parâmetros editados no app ──
// O IFC não muda (a forma fica no Revit): o que o engenheiro corrige ou acrescenta fica guardado
// por peça, como { "Conjunto::Nome": "valor" }. O conjunto CONJUNTO_APP guarda os parâmetros novos.
export const CONJUNTO_APP = 'Acrescentados no app'
export const chaveParametro = (conjunto, nome) => `${conjunto}::${nome}`

export function validarParametro({ nome, valor }) {
  const n = String(nome ?? '').trim()
  if (!n) return 'Dê um nome ao parâmetro.'
  if (n.length > 80) return 'Nome do parâmetro: até 80 letras.'
  if (n.includes('::')) return 'O nome do parâmetro não pode ter "::".'
  if (String(valor ?? '').length > 500) return 'Valor: até 500 letras.'
  return null
}

// Os grupos de parâmetros (como o painel mostra) com as edições por cima. Cada item ganha
// { chave, editado, valorIfc }; os acrescentados vêm num grupo próprio, no fim.
export function parametrosComEdicoes(grupos, edicoes = {}) {
  const usadas = new Set()
  const comEdicao = grupos.map((g) => ({
    ...g,
    itens: g.itens.map((it) => {
      const chave = chaveParametro(g.nome, it.original ?? it.nome)
      if (!(chave in edicoes)) return { ...it, chave, editado: false, valorIfc: it.valor }
      usadas.add(chave)
      return { ...it, chave, editado: true, valorIfc: it.valor, valor: edicoes[chave] }
    }),
  }))
  const novos = Object.entries(edicoes)
    .filter(([k]) => k.startsWith(`${CONJUNTO_APP}::`) && !usadas.has(k))
    .map(([k, v]) => ({ nome: k.slice(CONJUNTO_APP.length + 2), original: null, valor: v, chave: k, editado: true, valorIfc: null }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return novos.length ? [...comEdicao, { nome: CONJUNTO_APP, origem: 'app', itens: novos }] : comEdicao
}

// O que o painel mostra do elemento clicado. `elemento` vem do lerIfc; null quando o
// IFC tem a peça, mas ela não entra no orçamento (móvel, espaço, peça de outro tipo).
export function fichaDoElemento(elemento, { precos, nomePavimento, verValores }) {
  if (!elemento) return null
  const tipo = TIPOS[elemento.tipo]
  const qtd = quantidadeDoElemento(elemento)
  const preco = precos?.[elemento.tipo]
  return {
    nome: elemento.nome || 'Sem nome no IFC',
    tipo: tipo?.nome ?? elemento.tipo,
    classe: elemento.classe,
    pavimento: nomePavimento ?? 'Sem pavimento no IFC',
    quantidade: qtd == null ? 'Sem quantidade no IFC' : formatarParametro({ valor: qtd, unidade: tipo.unidade }),
    valor: !verValores || qtd == null ? null : Math.round(qtd * (Number.isFinite(preco) ? preco : 0)),
  }
}
