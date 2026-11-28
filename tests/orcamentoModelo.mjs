// Orçamento construído pelo modelo: itens ligados às peças, quantidade do IFC.
import { readFileSync } from 'node:fs'
import { calcularOrcamento, itensDaPeca, itensPorTipo, lerPreco, quantidadeNaUnidade, sugestaoDeItem, validarItem } from '../src/lib/orcamentoModelo.js'
import { custoAteData, custoPorTarefa } from '../src/lib/project.js'
import { lerIfc } from '../src/lib/ifc.js'
import { montarOrcamento4D, precosPadrao } from '../src/lib/orcamento4d.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const modelo = lerIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'))
const terreo = modelo.pavimentos.find((p) => p.nome === 'Térreo').id
const pilar = modelo.elementos.find((e) => e.tipo === 'pilar' && e.pavimentoId === terreo)
const laje = modelo.elementos.find((e) => e.tipo === 'laje' && e.pavimentoId === terreo)

conferir('quantidade na unidade do item', [quantidadeNaUnidade(pilar, 'm³'), quantidadeNaUnidade(pilar, 'un'), quantidadeNaUnidade(pilar, 'kg')], [pilar.volume, 1, null])
conferir('preço no jeito brasileiro e no do campo de número', [lerPreco('1.850,50'), lerPreco('1850.5'), lerPreco(''), lerPreco(12)], [1850.5, 1850.5, NaN, 12])
conferir('ponto de milhar sem vírgula não vira centavo (achado da revisão)', [lerPreco('1.850'), lerPreco('12.500.000'), lerPreco('1.85'), lerPreco('0.5')], [1850, 12500000, 1.85, 0.5])
conferir('item válido', validarItem({ descricao: 'Concreto', unidade: 'm³', preco: '450' }), {})
conferir('item sem descrição, unidade errada, preço negativo', Object.keys(validarItem({ descricao: '', unidade: 'xx', preco: '-1' })).sort(), ['descricao', 'preco', 'unidade'])
conferir('sugestão para a peça', sugestaoDeItem(pilar), { descricao: 'Pilares', unidade: 'm³', preco: 1850 })

// Começo rápido: um item por tipo
const base = itensPorTipo(modelo.elementos)
conferir('um item por tipo, na ordem do orçamento', base.itens.map((i) => i.descricao), ['Pilares', 'Vigas', 'Lajes', 'Escadas', 'Paredes (alvenaria)', 'Guarda-corpos', 'Portas', 'Janelas'])
const c = calcularOrcamento(base, modelo.elementos)
const antigo = montarOrcamento4D({ modelo, precos: precosPadrao(), pavimentosObra: [], frentesObra: [] })
conferir('por tipo, o total bate com o orçamento por preço do tipo (menos a parede sem área)', Math.abs(c.total - antigo.total) < 1, true)
conferir('todas as peças do modelo entram', c.pecasSemItem, 0)

// Construir à mão: concreto e forma na mesma laje
const orc = {
  itens: [
    { id: 'c', codigo: '01', descricao: 'Concreto fck 30', unidade: 'm³', preco: 450 },
    { id: 'f', codigo: '02', descricao: 'Forma da laje', unidade: 'm²', preco: '80' },
    { id: 'v', codigo: '03', descricao: 'Verba de canteiro', unidade: 'vb', preco: 1000, quantidadeAvulsa: 1 },
    { id: 'a', codigo: '04', descricao: 'Aço CA-50', unidade: 'kg', preco: 9 },
  ],
  pecas: { [laje.guid]: ['c', 'f', 'a'], [pilar.guid]: ['c'], AAAAAAAAAAAAAAAAAAAAAA: ['c'] },
}
const r = calcularOrcamento(orc, modelo.elementos)
const concreto = r.itens.find((i) => i.id === 'c')
conferir('concreto soma o volume da laje e do pilar; peça fora do modelo não conta', [concreto.nPecas, concreto.quantidade], [2, Math.round((laje.volume + pilar.volume) * 1000) / 1000])
conferir('forma em m² pela área da laje no IFC', r.itens.find((i) => i.id === 'f').total, Math.round(laje.area * 80 * 100) / 100)
conferir('aço em kg: o IFC não traz peso, fica "sem quantidade"', [r.itens.find((i) => i.id === 'a').semQuantidade, r.itens.find((i) => i.id === 'a').total], [1, 0])
conferir('verba sem peça vale a quantidade avulsa', r.itens.find((i) => i.id === 'v').total, 1000)
conferir('custo de cada peça para o 5D: concreto + forma', Math.round(r.custoPorPecaId[laje.id]), Math.round(laje.volume * 450 + laje.area * 80))
conferir('itens da peça com o quanto ela pesa', itensDaPeca(orc, laje).map((i) => [i.descricao, i.custoDaPeca]), [['Concreto fck 30', Math.round(laje.volume * 450 * 100) / 100], ['Forma da laje', Math.round(laje.area * 80 * 100) / 100], ['Aço CA-50', null]])

// 5D usa o custo do orçamento pelo modelo quando ele existe
const lig = [{ uid: '1', pecas: [laje.id, pilar.id] }]
conferir('custo da tarefa pelo orçamento do modelo', custoPorTarefa(lig, modelo.elementos, precosPadrao(), r.custoPorPecaId).tarefas['1'], Math.round(r.custoPorPecaId[laje.id] + r.custoPorPecaId[pilar.id]))
conferir('sem orçamento do modelo, continua pelo preço do tipo', custoPorTarefa(lig, modelo.elementos, precosPadrao()).tarefas['1'], Math.round(laje.volume * 1700 + pilar.volume * 1850))
conferir('custo até a data pelo orçamento do modelo', custoAteData(modelo.elementos, { [laje.id]: { fim: '2026-01-10' } }, precosPadrao(), '2026-02-01', r.custoPorPecaId), Math.round(r.custoPorPecaId[laje.id]))

// Camada de dados
const dados = await import('../src/lib/dados.js')
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data); dados.definirObraAtual('o1')
conferir('equipe de campo não vê o orçamento', (await dados.obterOrcamentoModelo()).erro, 'Só o engenheiro vê o orçamento.')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
conferir('por tipo sem IFC avisa', (await dados.comecarOrcamentoModelo({ porTipo: true })).erro, 'Carregue o IFC antes.')
await dados.importarIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'), 'exemplo.ifc')
conferir('começa com um item por tipo', (await dados.comecarOrcamentoModelo({ porTipo: true })).data.itens.length, 8)
conferir('não começa dois', (await dados.comecarOrcamentoModelo()).erro, 'Esta obra já tem um orçamento pelo modelo.')
const novo = await dados.salvarItemOrcamento(null, { descricao: 'Concreto fck 30', unidade: 'm³', preco: '450' }, { guids: [laje.guid] })
conferir('item novo entra na peça sem tirar o item que ela já tinha', novo.data.orcamento.pecas[laje.guid], ['it-laje', novo.data.id])
conferir('criar o mesmo item de novo (clique duplo) é recusado', (await dados.salvarItemOrcamento(null, { descricao: ' concreto FCK 30 ', unidade: 'm³', preco: '450' }, { guids: [laje.guid] })).erro, 'Já existe o item "Concreto fck 30" em m³. Use "Pôr num item que já existe".')
conferir('mesmo nome em outra unidade é outro item', (await dados.salvarItemOrcamento(null, { descricao: 'Concreto fck 30', unidade: 'm²', preco: '10' })).erro, null)
conferir('item inválido volta com o motivo', (await dados.salvarItemOrcamento(null, { descricao: 'X', unidade: 'm³', preco: 'abc' })).erro, 'Preço unitário: um número igual ou maior que zero.')
conferir('editar o preço do item', (await dados.salvarItemOrcamento(novo.data.id, { descricao: 'Concreto fck 30', unidade: 'm³', preco: '480,00' })).data.orcamento.itens.find((i) => i.id === novo.data.id).preco, 480)
conferir('tirar a peça dos itens', (await dados.ligarPecaOrcamento(laje.guid, [])).data.pecas[laje.guid], [])
conferir('apagar o item tira das peças', (await dados.apagarItemOrcamento('it-pilar')).data.pecas[pilar.guid], [])
dados.definirObraAtual('o2')
conferir('a outra obra não vê este orçamento', (await dados.obterOrcamentoModelo()).data, null)
dados.definirObraAtual('o1')
await dados.removerOrcamentoModelo()

console.log(`${ok}/${tot} — orçamento construído pelo modelo`)
process.exit(ok === tot ? 0 : 1)
