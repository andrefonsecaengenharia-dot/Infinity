// Regras da tela Modelo 3D: o que aparece, a cor de cada tipo e o que o painel mostra
// do elemento clicado. Puras: o desenho em si fica em components/visualizador3d.js.
import { TIPOS, quantidadeDoElemento } from './orcamento4d.js'

export const CORES_TIPO = {
  fundacao: '#8C9499', pilar: '#9AA3A8', viga: '#A9B1B5', laje: '#C3C9CC', escada: '#B0B7BA',
  parede: '#E3DDD3', cobertura: '#9C6B4E', revestimento: '#D8D2C6', guarda_corpo: '#5D6A72',
  porta: '#8A5A3B', janela: '#7FB8D6',
}
export const COR_SEM_TIPO = '#BFC5C8'
export const COR_SELECAO = '#00A3B4'

// Visível = do pavimento escolhido (ou todos), não escondido, e dentro do isolamento se houver.
export function estaVisivel(id, { pavimentoDe, pavimentoId = null, escondidos = new Set(), isolados = null }) {
  if (escondidos.has(id)) return false
  if (isolados && isolados.size > 0 && !isolados.has(id)) return false
  if (pavimentoId && pavimentoDe[id] !== pavimentoId) return false
  return true
}

// Nomes padrão do IFC (em inglês) com tradução; o que não está aqui aparece como veio.
export const NOMES_PT = {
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
    quantidade: qtd == null ? 'Sem quantidade no IFC' : `${qtd.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${tipo.unidade}`,
    valor: !verValores || qtd == null ? null : Math.round(qtd * (Number.isFinite(preco) ? preco : 0)),
  }
}
