// Interoperabilidade com a planilha orçamentária da empresa: lê o CSV (ou o que se cola do
// Excel), acha as colunas sozinho, transforma as linhas em itens do orçamento pelo modelo e
// sugere a quais peças do IFC cada item se liga (pelo tipo e pelo pavimento na descrição).
// Puras: sem React, sem banco, sem window.
import { lerPreco, UNIDADES_ITEM } from './orcamentoModelo.js'

const sem = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

// Separa as linhas e as células. Aceita ; , ou tabulação (o que vem do Excel colado) e aspas.
export function lerPlanilha(texto) {
  // Tira a marca (BOM) que o Excel põe no começo do CSV.
  const limpo = String(texto ?? '')
  const linhasBrutas = (limpo.charCodeAt(0) === 0xfeff ? limpo.slice(1) : limpo).split(/\r?\n/).filter((l) => l.trim() !== '')
  if (!linhasBrutas.length) return []
  const amostra = linhasBrutas.slice(0, 20).join('\n')
  const contar = (c) => amostra.split(c).length - 1
  const sep = contar('\t') >= Math.max(contar(';'), 1) ? '\t' : contar(';') >= contar(',') ? ';' : ','
  return linhasBrutas.map((linha) => {
    const celulas = []
    let atual = ''
    let aspas = false
    for (let i = 0; i < linha.length; i++) {
      const ch = linha[i]
      if (ch === '"') {
        if (aspas && linha[i + 1] === '"') { atual += '"'; i++ } else aspas = !aspas
      } else if (ch === sep && !aspas) { celulas.push(atual.trim()); atual = '' } else atual += ch
    }
    celulas.push(atual.trim())
    return celulas
  })
}

const PADROES = {
  codigo: /^(cod|codigo|item|ref|referencia)\b/,
  descricao: /(descri|servico|discrimina|especifica)/,
  unidade: /^(un|und|unid|unidade)\.?$/,
  quantidade: /(quant|qtd|qtde)/,
  material: /material/,
  maoDeObra: /(mao.?de.?obra|^m\.?o\.?$|^mo\b)/,
  precoUnitario: /(unitario|unit\b|preco|p\.?\s?unit)/,
}

// Acha a linha do cabeçalho (nas primeiras 15) e o número de cada coluna.
export function detectarColunas(linhas) {
  for (let i = 0; i < Math.min(linhas.length, 15); i++) {
    const cab = linhas[i].map(sem)
    const col = {}
    for (const [campo, re] of Object.entries(PADROES)) {
      const j = cab.findIndex((c, k) => re.test(c) && !Object.values(col).includes(k) && !(campo === 'precoUnitario' && /total/.test(c)))
      if (j >= 0) col[campo] = j
    }
    if (col.descricao != null && col.unidade != null) return { linhaCabecalho: i, colunas: col }
  }
  return null
}

// m3, M3, m³ → m³; m2 → m²; ml → m; und, pç → un; verba → vb.
export function normalizarUnidade(u) {
  const s = sem(u).replace(/\s/g, '').replace('³', '3').replace('²', '2')
  if (/^m3$/.test(s)) return 'm³'
  if (/^m2$/.test(s)) return 'm²'
  if (/^(m|ml|metro|metros)$/.test(s)) return 'm'
  if (/^(un|und|unid|unidade|pc|peca|pcs)$/.test(s)) return 'un'
  if (/^kg$/.test(s)) return 'kg'
  if (/^(vb|verba|cj|conj|gl|global)$/.test(s)) return 'vb'
  return null
}

const numero = (v, ler) => (String(v ?? '').trim() === '' ? null : ler(String(v).replace(/^R\$\s*/i, '')))

// As linhas viram itens. Linha sem descrição ou sem unidade (título de etapa) fica de fora;
// unidade que o app não usa entra como "fora", para a pessoa ver o que não veio.
export function itensDaPlanilha(linhas, { linhaCabecalho, colunas }) {
  const itens = []
  const fora = []
  for (const l of linhas.slice(linhaCabecalho + 1)) {
    const descricao = String(l[colunas.descricao] ?? '').trim()
    const unBruta = String(l[colunas.unidade] ?? '').trim()
    if (!descricao || !unBruta) continue
    const unidade = normalizarUnidade(unBruta)
    if (!unidade || !UNIDADES_ITEM.includes(unidade)) { fora.push({ descricao, unidade: unBruta }); continue }
    const material = colunas.material != null ? numero(l[colunas.material], lerPreco) : null
    const maoDeObra = colunas.maoDeObra != null ? numero(l[colunas.maoDeObra], lerPreco) : null
    const unitario = colunas.precoUnitario != null ? numero(l[colunas.precoUnitario], lerPreco) : null
    const ok = (v) => v != null && Number.isFinite(v) && v >= 0
    itens.push({
      codigo: colunas.codigo != null ? String(l[colunas.codigo] ?? '').trim() : '',
      descricao,
      unidade,
      // Sem colunas separadas, o preço unitário entra como material.
      material: ok(material) ? material : !ok(maoDeObra) && ok(unitario) ? unitario : 0,
      maoDeObra: ok(maoDeObra) ? maoDeObra : 0,
      // Quantidade da planilha no jeito brasileiro: "4.500" kg é quatro mil e quinhentos.
      quantidadePlanilha: colunas.quantidade != null && ok(numero(l[colunas.quantidade], lerPreco)) ? numero(l[colunas.quantidade], lerPreco) : null,
    })
  }
  return { itens, fora }
}

// Palavras da descrição → tipo de peça do IFC. A ordem importa: "forma de laje" é laje.
const PALAVRAS = [
  ['guarda_corpo', /guarda.?corpo|parapeito/],
  ['escada', /escada/],
  ['laje', /laje/],
  ['viga', /viga/],
  ['pilar', /pilar/],
  ['fundacao', /sapata|baldrame|bloco de fund|fundac|estaca/],
  ['parede', /alvenaria|parede|bloco ceram|tijolo/],
  ['cobertura', /cobertura|telhado|telha/],
  ['revestimento', /reboco|revestim|emboco|ceramica|porcelanato|piso/],
  ['porta', /porta/],
  ['janela', /janela|esquadria|caixilho/],
]
export const tipoDaDescricao = (descricao) => PALAVRAS.find(([, re]) => re.test(sem(descricao)))?.[0] ?? null

// Pavimento citado na descrição ("Lajes do 2º pavimento", "térreo") → id do pavimento do IFC.
function pavimentoDaDescricao(descricao, pavimentos) {
  const d = sem(descricao)
  return pavimentos.find((p) => {
    const n = sem(p.nome)
    if (d.includes(n)) return true
    const num = n.match(/^(\d+)/)?.[1]
    return num ? new RegExp(`\\b${num}\\s*(o|º|°)?\\s*(pav|andar)`).test(d.replace(/º|°/g, 'o')) : false
  })?.id ?? null
}

// Peças sugeridas para cada item: do tipo da descrição (e do pavimento, se a descrição disser).
// Item em kg ou verba não liga sozinho (o modelo não tem essa medida). { índice: [guid] }.
export function sugerirLigacoes(itens, modelo) {
  const r = {}
  itens.forEach((it, i) => {
    const tipo = tipoDaDescricao(it.descricao)
    if (!tipo || it.unidade === 'kg' || it.unidade === 'vb') { r[i] = []; return }
    const pav = pavimentoDaDescricao(it.descricao, modelo.pavimentos)
    r[i] = modelo.elementos.filter((e) => e.guid && e.tipo === tipo && (!pav || e.pavimentoId === pav)).map((e) => e.guid)
  })
  return r
}

// O item do orçamento mais provável para a peça tocada: o primeiro cuja descrição fala do tipo
// dela e do pavimento dela; senão, do tipo sem andar na descrição. null quando nenhum combina.
export function sugerirItemParaPeca(itens, elemento, pavimentos = []) {
  const doTipo = itens.filter((it) => tipoDaDescricao(it.descricao) === elemento.tipo && it.unidade !== 'kg' && it.unidade !== 'vb')
  const doAndar = doTipo.find((it) => pavimentoDaDescricao(it.descricao, pavimentos) === elemento.pavimentoId)
  // Item de outro andar não é sugerido: "pilares do térreo" não serve para um pilar do 2º.
  return (doAndar ?? doTipo.find((it) => !pavimentoDaDescricao(it.descricao, pavimentos)))?.id ?? null
}
