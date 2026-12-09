// Orçamento construído pelo modelo: itens ligados às peças, quantidade do IFC.
import { readFileSync } from 'node:fs'
import { calcularOrcamento, comMedidas, itensDaPeca, itensPorTipo, lerMedida, lerPreco, medidaDaUnidade, precosDoItem, precoUnitario, quantidadeNaUnidade, sugestaoDeItem, validarItem } from '../src/lib/orcamentoModelo.js'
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
conferir('zero à esquerda não é ponto de milhar (achado da revisão)', [lerPreco('0.125'), lerPreco('0.500'), lerPreco('2.500')], [0.125, 0.5, 2500])
conferir('medida da peça: ponto e vírgula são decimal (1.250 m³ não vira 1250)', [lerMedida('1.250'), lerMedida('1,25'), lerMedida('0.125'), lerMedida('1.000,5'), lerMedida('')], [1.25, 1.25, 0.125, 1000.5, NaN])
const { formatarPreco } = await import('../src/lib/formato.js')
conferir('preço unitário com centavos', [formatarPreco(1200.5).replace(/\s/g, ' '), formatarPreco(null), formatarPreco(NaN)], ['R$ 1.200,50', '—', '—'])
conferir('item válido com material e mão de obra', validarItem({ descricao: 'Concreto', unidade: 'm³', material: '450', maoDeObra: '120,50' }), {})
conferir('só material (mão de obra vazia vale zero)', [validarItem({ descricao: 'Concreto', unidade: 'm³', material: '450', maoDeObra: '' }), precoUnitario({ material: '450', maoDeObra: '' })], [{}, 450])
conferir('item sem descrição, unidade errada, preços negativos, quantidade errada', Object.keys(validarItem({ descricao: '', unidade: 'xx', material: '-1', maoDeObra: 'abc', quantidadeAvulsa: '-2' })).sort(), ['descricao', 'maoDeObra', 'material', 'quantidadeAvulsa', 'unidade'])
conferir('item antigo, de preço único, conta como material', precosDoItem({ preco: 1850 }), { material: 1850, maoDeObra: 0 })
conferir('preço unitário = material + mão de obra', precoUnitario({ material: '1.200', maoDeObra: '350,50' }), 1550.5)
conferir('sugestão para a peça: o preço de exemplo entra como material', sugestaoDeItem(pilar), { descricao: 'Pilares', unidade: 'm³', material: 1850, maoDeObra: 0 })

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
    { id: 'c', codigo: '01', descricao: 'Concreto fck 30', unidade: 'm³', material: 400, maoDeObra: '50' },
    { id: 'f', codigo: '02', descricao: 'Forma da laje', unidade: 'm²', material: '30', maoDeObra: '50' },
    { id: 'v', codigo: '03', descricao: 'Verba de canteiro', unidade: 'vb', preco: 1000, quantidadeAvulsa: 1 },
    { id: 'a', codigo: '04', descricao: 'Aço CA-50', unidade: 'kg', material: 7, maoDeObra: 2 },
  ],
  pecas: { [laje.guid]: ['c', 'f', 'a'], [pilar.guid]: ['c'], AAAAAAAAAAAAAAAAAAAAAA: ['c'] },
}
const r = calcularOrcamento(orc, modelo.elementos)
const concreto = r.itens.find((i) => i.id === 'c')
conferir('concreto soma o volume da laje e do pilar; peça fora do modelo não conta', [concreto.nPecas, concreto.quantidade], [2, Math.round((laje.volume + pilar.volume) * 1000) / 1000])
conferir('forma em m² pela área da laje no IFC', r.itens.find((i) => i.id === 'f').total, Math.round(laje.area * 80 * 100) / 100)
conferir('aço em kg: o IFC não traz peso, fica "sem quantidade"', [r.itens.find((i) => i.id === 'a').semQuantidade, r.itens.find((i) => i.id === 'a').total], [1, 0])
conferir('verba sem peça vale a quantidade fora do modelo (item antigo de preço único)', r.itens.find((i) => i.id === 'v').total, 1000)
conferir('concreto separa material e mão de obra', [concreto.totalMaterial, concreto.totalMaoDeObra, concreto.total], [Math.round(concreto.quantidade * 400 * 100) / 100, Math.round(concreto.quantidade * 50 * 100) / 100, Math.round(concreto.quantidade * 450 * 100) / 100])
conferir('totais da obra: material + mão de obra = total', Math.abs(r.totalMaterial + r.totalMaoDeObra - r.total) < 0.02, true)
const comAco = calcularOrcamento({ ...orc, itens: orc.itens.map((i) => (i.id === 'a' ? { ...i, quantidadeAvulsa: '1.200' } : i)) }, modelo.elementos).itens.find((i) => i.id === 'a')
conferir('aço em kg com quantidade fora do modelo', [comAco.quantidadeModelo, comAco.quantidade, comAco.totalMaterial, comAco.totalMaoDeObra], [0, 1200, 8400, 2400])
conferir('custo de cada peça para o 5D: concreto + forma', Math.round(r.custoPorPecaId[laje.id]), Math.round(laje.volume * 450 + laje.area * 80))
conferir('itens da peça com o quanto ela pesa', itensDaPeca(orc, laje).map((i) => [i.descricao, i.custoDaPeca]), [['Concreto fck 30', Math.round(laje.volume * 450 * 100) / 100], ['Forma da laje', Math.round(laje.area * 80 * 100) / 100], ['Aço CA-50', null]])

// Volume digitado à mão por cima do IFC
const comVolume = { ...orc, medidas: { [laje.guid]: { volume: 10 } } }
const rv = calcularOrcamento(comVolume, modelo.elementos)
conferir('volume do IFC não se altera: o digitado é ignorado', rv.itens.find((i) => i.id === 'c').quantidade, Math.round((laje.volume + pilar.volume) * 1000) / 1000)
conferir('volume à mão não mexe na área (forma continua pelo IFC)', rv.itens.find((i) => i.id === 'f').total, Math.round(laje.area * 80 * 100) / 100)
conferir('custo da peça pelo volume do IFC', Math.round(rv.custoPorPecaId[laje.id]), Math.round(laje.volume * 450 + laje.area * 80))
conferir('itens da peça pelo volume do IFC', itensDaPeca(comVolume, laje)[0].custoDaPeca, laje.volume * 450)
conferir('medida digitada só vale onde o IFC não tem', comMedidas({ guid: 'x', volume: null, area: 3 }, { x: { volume: 2, area: 9 } }), { guid: 'x', volume: 2, area: 3 })
conferir('sem medida à mão a peça fica como veio', comMedidas(pilar, comVolume.medidas), pilar)
conferir('medida de cada unidade', [medidaDaUnidade('m³'), medidaDaUnidade('m²'), medidaDaUnidade('m'), medidaDaUnidade('kg')], ['volume', 'area', 'comprimento', null])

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
const primeiro = await dados.salvarItemOrcamento(null, { descricao: 'Primeiro', unidade: 'un', material: '1' })
conferir('o primeiro item, sem orçamento, começa um vazio', [primeiro.erro, primeiro.data?.orcamento.itens.length], [null, 1])
conferir('editar item sem orçamento é recusado', (await dados.removerOrcamentoModelo(), (await dados.salvarItemOrcamento('x', { descricao: 'X', unidade: 'un', material: '1' })).erro), 'Item não encontrado no orçamento.')
conferir('por tipo sem IFC avisa', (await dados.comecarOrcamentoModelo({ porTipo: true })).erro, 'Carregue o IFC antes.')
await dados.importarIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'), 'exemplo.ifc')
conferir('começa com um item por tipo', (await dados.comecarOrcamentoModelo({ porTipo: true })).data.itens.length, 8)
conferir('não começa dois', (await dados.comecarOrcamentoModelo()).erro, 'Esta obra já tem um orçamento pelo modelo.')
const novo = await dados.salvarItemOrcamento(null, { descricao: 'Concreto fck 30', unidade: 'm³', material: '400', maoDeObra: '50' }, { guids: [laje.guid] })
conferir('item novo entra na peça sem tirar o item que ela já tinha', novo.data.orcamento.pecas[laje.guid], ['it-laje', novo.data.id])
conferir('criar o mesmo item de novo (clique duplo) é recusado', (await dados.salvarItemOrcamento(null, { descricao: ' concreto FCK 30 ', unidade: 'm³', material: '450' }, { guids: [laje.guid] })).erro, 'Já existe o item "Concreto fck 30" em m³. Use "Pôr num item que já existe".')
conferir('mesmo nome em outra unidade é outro item', (await dados.salvarItemOrcamento(null, { descricao: 'Concreto fck 30', unidade: 'm²', material: '10' })).erro, null)
conferir('item inválido volta com o motivo', (await dados.salvarItemOrcamento(null, { descricao: 'X', unidade: 'm³', material: 'abc' })).erro, 'Material: um número igual ou maior que zero.')
const editado = (await dados.salvarItemOrcamento(novo.data.id, { descricao: 'Concreto fck 30', unidade: 'm³', material: '420,00', maoDeObra: '60', quantidadeAvulsa: '2,5' })).data.orcamento.itens.find((i) => i.id === novo.data.id)
conferir('editar material, mão de obra e quantidade fora do modelo', [editado.material, editado.maoDeObra, editado.quantidadeAvulsa], [420, 60, 2.5])
const porTipoEditado = (await dados.salvarItemOrcamento('it-laje', { descricao: 'Lajes', unidade: 'm³', material: '1.500', maoDeObra: '200' })).data.orcamento.itens.find((i) => i.id === 'it-laje')
conferir('editar um item do começo rápido', [porTipoEditado.material, porTipoEditado.maoDeObra, porTipoEditado.preco], [1500, 200, undefined])
conferir('volume do IFC não se altera na camada de dados', (await dados.salvarMedidaPeca(laje.guid, 'm³', '12,5')).erro, 'Volume vem do IFC e não pode ser alterado.')
conferir('medida que o IFC não traz (comprimento da laje) fica na peça', (await dados.salvarMedidaPeca(laje.guid, 'm', '12,5')).data[laje.guid].medidas, { comprimento: 12.5 })
conferir('o orçamento enxerga a medida à mão', (await dados.obterOrcamentoModelo()).data.medidas[laje.guid], { comprimento: 12.5 })
conferir('"1.250" é 1,25 (achado da revisão)', (await dados.salvarMedidaPeca(laje.guid, 'm', '1.250')).data[laje.guid].medidas.comprimento, 1.25)
conferir('medida inválida é recusada', (await dados.salvarMedidaPeca(laje.guid, 'm', '-1')).erro, 'Comprimento: um número igual ou maior que zero.')
conferir('kg não tem medida no modelo', (await dados.salvarMedidaPeca(laje.guid, 'kg', '10')).erro, 'Essa unidade não tem medida no modelo.')
conferir('campo vazio volta para o volume do IFC', (await dados.obterOrcamentoModelo(), await dados.salvarMedidaPeca(laje.guid, 'm', ''), (await dados.obterOrcamentoModelo()).data.medidas[laje.guid]), undefined)
conferir('tirar a peça dos itens', (await dados.ligarPecaOrcamento(laje.guid, [])).data.pecas[laje.guid], [])
conferir('apagar o item tira das peças', (await dados.apagarItemOrcamento('it-pilar')).data.pecas[pilar.guid], [])
dados.definirObraAtual('o2')
conferir('a outra obra não vê este orçamento', (await dados.obterOrcamentoModelo()).data, null)
dados.definirObraAtual('o1')
await dados.removerOrcamentoModelo()

console.log(`${ok}/${tot} — orçamento construído pelo modelo`)
process.exit(ok === tot ? 0 : 1)
