// Interoperabilidade com a planilha orçamentária: ler, achar colunas, itens e ligação às peças.
import { readFileSync } from 'node:fs'
import { detectarColunas, itensDaPlanilha, lerPlanilha, normalizarUnidade, sugerirItemParaPeca, sugerirLigacoes, tipoDaDescricao } from '../src/lib/planilhaOrcamento.js'
import { lerIfc } from '../src/lib/ifc.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const modelo = lerIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'))
const terreo = modelo.pavimentos.find((p) => p.nome === 'Térreo').id

// Planilha fictícia, como sai do Excel em CSV brasileiro (; e vírgula decimal)
const csv = `Orçamento sintético - Obra fictícia
;;;;;
Item;Descrição;Und;Quant.;Material (R$);Mão de obra (R$)
1;ESTRUTURA;;;;
1.1;"Concreto fck 30 MPa para lajes";m3;57,6;450,00;120,50
1.2;Concreto para pilares do térreo;M3;1,5;"1.200,00";150
1.3;Aço CA-50;kg;4.500;8,20;2,10
2;Alvenaria de bloco cerâmico 14x19x29;m2;285,2;45;50
3;Administração local;mês;12;10000;0`
const linhas = lerPlanilha(csv)
conferir('lê ; e aspas', [linhas.length, linhas[4][1], linhas[5][4]], [9, 'Concreto fck 30 MPa para lajes', '1.200,00'])
const det = detectarColunas(linhas)
conferir('acha o cabeçalho e as colunas', det, { linhaCabecalho: 2, colunas: { codigo: 0, descricao: 1, unidade: 2, quantidade: 3, material: 4, maoDeObra: 5 } })
const { itens, fora } = itensDaPlanilha(linhas, det)
conferir('títulos de etapa ficam de fora; unidades viram as do app', itens.map((i) => [i.codigo, i.unidade]), [['1.1', 'm³'], ['1.2', 'm³'], ['1.3', 'kg'], ['2', 'm²']])
conferir('preços e quantidade no jeito brasileiro', itens.map((i) => [i.material, i.maoDeObra, i.quantidadePlanilha]), [[450, 120.5, 57.6], [1200, 150, 1.5], [8.2, 2.1, 4500], [45, 50, 285.2]])
conferir('unidade que o app não usa é avisada', fora, [{ descricao: 'Administração local', unidade: 'mês' }])

// Colado do Excel (tabulação) com um preço unitário só
const colado = 'Código\tServiço\tUnidade\tPreço unitário\tTotal\n03.01\tForma de laje\tm²\t80,00\t1000\n03.02\tGuarda-corpo metálico\tml\t350\t700'
const l2 = lerPlanilha(colado)
const d2 = detectarColunas(l2)
const i2 = itensDaPlanilha(l2, d2).itens
conferir('colado do Excel: preço unitário entra como material; "Total" não é preço', [d2.colunas.precoUnitario, i2.map((i) => [i.unidade, i.material, i.maoDeObra])], [3, [['m²', 80, 0], ['m', 350, 0]]])
conferir('planilha sem descrição ou unidade não tem cabeçalho', detectarColunas(lerPlanilha('a;b\n1;2')), null)
conferir('unidades', ['m3', 'M²', 'ML', 'und', 'Verba', 'h'].map(normalizarUnidade), ['m³', 'm²', 'm', 'un', 'vb', null])

// Ligação às peças pela descrição
conferir('tipo pela descrição', ['Forma de laje', 'Concreto para pilares', 'Alvenaria de bloco', 'Sapata isolada', 'Esquadria de alumínio', 'Pintura'].map(tipoDaDescricao), ['laje', 'pilar', 'parede', 'fundacao', 'janela', null])
const sug = sugerirLigacoes(itens, modelo)
const lajes = modelo.elementos.filter((e) => e.guid && e.tipo === 'laje').length
const paredes = modelo.elementos.filter((e) => e.guid && e.tipo === 'parede').length
const pilaresTerreo = modelo.elementos.filter((e) => e.guid && e.tipo === 'pilar' && e.pavimentoId === terreo).length
conferir('lajes: todas; pilares "do térreo": só os do térreo; aço em kg não liga sozinho', [sug[0].length, sug[1].length, sug[2].length], [lajes, pilaresTerreo, 0])

// Item sugerido para a peça tocada
const comId = [
  { id: 'a', descricao: 'Concreto para pilares do 1º pavimento', unidade: 'm³' },
  { id: 'b', descricao: 'Concreto para pilares do térreo', unidade: 'm³' },
  { id: 'c', descricao: 'Forma de laje', unidade: 'm²' },
  { id: 'd', descricao: 'Aço para lajes', unidade: 'kg' },
]
const pilarT = modelo.elementos.find((e) => e.tipo === 'pilar' && e.pavimentoId === terreo)
const lajeT = modelo.elementos.find((e) => e.tipo === 'laje')
conferir('sugestão: o item do tipo e do andar da peça; kg não entra; sem combinação, nada', [sugerirItemParaPeca(comId, pilarT, modelo.pavimentos), sugerirItemParaPeca(comId, lajeT, modelo.pavimentos), sugerirItemParaPeca(comId, { tipo: 'porta' }, modelo.pavimentos), sugerirItemParaPeca(comId, modelo.elementos.find((e) => e.tipo === 'pilar' && e.pavimentoId === modelo.pavimentos.find((p) => p.nome === '2º Pavimento').id), modelo.pavimentos)], ['b', 'c', null, null])

// Camada de dados
const dados = await import('../src/lib/dados.js')
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data); dados.definirObraAtual('o1')
conferir('campo não importa orçamento', (await dados.importarPlanilhaOrcamento(itens)).erro, 'Só o engenheiro vê o orçamento.')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
const r1 = await dados.importarPlanilhaOrcamento(itens, { ligacoes: sug })
conferir('importa, começa o orçamento e liga as peças', [r1.erro, r1.data.criados, r1.data.atualizados, r1.data.pecasLigadas, r1.data.orcamento.itens.length], [null, 4, 0, lajes + pilaresTerreo + paredes, 4])
const aco = r1.data.orcamento.itens.find((i) => i.codigo === '1.3')
conferir('aço em kg: a quantidade da planilha entra como fora do modelo', [aco.quantidadeAvulsa, aco.quantidadePlanilha], [4500, 4500])
const r2 = await dados.importarPlanilhaOrcamento([{ ...itens[0], material: 500 }])
conferir('reimportar atualiza o preço sem duplicar', [r2.data.criados, r2.data.atualizados, r2.data.orcamento.itens.find((i) => i.codigo === '1.1').material, r2.data.orcamento.itens.length], [0, 1, 500, 4])
conferir('item inválido volta com o nome dele', (await dados.importarPlanilhaOrcamento([{ descricao: 'Ruim', unidade: 'm³', material: -1 }])).erro, 'Ruim: Material: um número igual ou maior que zero.')
conferir('planilha vazia avisa', (await dados.importarPlanilhaOrcamento([])).erro, 'A planilha não tem itens para importar.')
const itemLaje = r2.data.orcamento.itens.find((i) => i.codigo === '1.1')
const guidsPilares = modelo.elementos.filter((e) => e.tipo === 'pilar' && e.pavimentoId === terreo).map((e) => e.guid)
const add = await dados.adicionarItemAsPecas(itemLaje.id, guidsPilares.slice(0, 2))
conferir('liga um item às peças sem tirar os itens que elas já tinham', add.data.pecas[guidsPilares[0]].length, 2)
conferir('ligar de novo não repete', (await dados.adicionarItemAsPecas(itemLaje.id, guidsPilares.slice(0, 2))).data.pecas[guidsPilares[0]].length, 2)
conferir('item que não existe é recusado', (await dados.adicionarItemAsPecas('nada', guidsPilares.slice(0, 1))).erro, 'Item não encontrado no orçamento.')
await dados.removerOrcamentoModelo()

console.log(`${ok}/${tot} — planilha orçamentária ligada ao modelo`)
process.exit(ok === tot ? 0 : 1)
