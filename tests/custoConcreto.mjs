// Custo do concreto: item por m³ no orçamento, programado pelo IFC e lançado pelos caminhões.
import * as m from '../src/lib/custoConcreto.js'
import { calcularOrcamento } from '../src/lib/orcamentoModelo.js'
import * as dados from '../src/lib/dados.js'

let ok = 0
let tot = 0
function conferir(nome, veio, esperado) {
  tot++
  if (JSON.stringify(veio) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${nome}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(veio)}`)
}

conferir('preço: aceita vírgula e milhar; recusa vazio, zero e texto', ['480,50', '1.200', '', '0', 'abc'].map((x) => m.validarPrecoConcreto(x) === null), [true, true, false, false, false])

const geral = { id: 'g', unidade: 'm³', material: 400, maoDeObra: 0, concreto: { classe: null } }
const c50 = { id: 'c', unidade: 'm³', material: 600, maoDeObra: 0, concreto: { classe: 'C50' } }
const forma = { id: 'f', unidade: 'm²', material: 80, maoDeObra: 0 }
conferir('o preço da classe tira a peça do geral e mantém os outros itens', m.ligarConcreto({ itens: [geral, c50, forma], pecas: { A: ['f', 'g'], B: ['g'] } }, c50, ['A']), { A: ['f', 'c'], B: ['g'] })
conferir('o geral não mexe na peça que já tem preço da classe', m.ligarConcreto({ itens: [geral, c50], pecas: { A: ['c'] } }, geral, ['A', 'B']), { A: ['c'], B: ['g'] })
const orc = { itens: [geral, c50, forma], pecas: { A: ['f', 'c'], B: ['g'], C: ['f'] } }
conferir('preço de cada peça; sem item de concreto é null', [m.precosDoConcreto(orc), m.precosDoConcreto({ itens: [forma], pecas: {} }), m.precosDoConcreto(null)], [{ A: 600, B: 400 }, null, null])
conferir('avisa a peça que já está em outro item em m³', m.concretoEmDobro({ itens: [geral, forma, { id: 'x', unidade: 'm³' }], pecas: { A: ['x'], B: ['g'], C: ['f'] } }, ['A', 'B', 'C']), 1)

const precos = m.precosDoConcreto(orc)
const volumeDe = (g) => ({ A: 10, B: 2.5, C: 3, D: null })[g] ?? null
const conc = { pecas: ['A', 'B'], caminhoes: [{ nf: '1', m3: 8, distribuicao: [{ guid: 'A', m3: 8 }] }, { nf: '2', m3: 8, distribuicao: [{ guid: 'A', m3: 3 }, { guid: 'B', m3: 2 }] }] }
conferir('programado = projeto × preço; lançado = caminhões × preço; a sobra do caminhão não entra', m.custoDoConcreto(['A', 'B', 'C'], [conc], { precos, volumeDe }), { programado: 7000, lancado: 7400, m3Programado: 12.5, m3Lancado: 13, semPreco: 1, semVolume: 0 })
conferir('peça sem volume no IFC é contada à parte', m.custoDoConcreto(['D'], [], { precos: { D: 500 }, volumeDe }), { programado: 0, lancado: 0, m3Programado: 0, m3Lancado: 0, semPreco: 0, semVolume: 1 })
conferir('o programado bate com o total do item no orçamento', calcularOrcamento({ itens: [geral], pecas: { A: ['g'], B: ['g'] } }, [{ id: 1, guid: 'A', volume: 10 }, { id: 2, guid: 'B', volume: 2.5 }]).total, m.custoDoConcreto(['A', 'B'], [], { precos: { A: 400, B: 400 }, volumeDe }).programado)

// gravação
const guids = ['aaaaaaaaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbbbbbbbb']
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data); dados.definirObraAtual('o1')
conferir('recusa sem preço e sem peça', [(await dados.salvarConcreto({ preco: '', guids })).erro?.slice(0, 12), (await dados.salvarConcreto({ preco: '400', guids: [] })).erro?.slice(0, 12)], ['Preço por m³', 'Nenhuma peça'])
const a = (await dados.salvarConcreto({ preco: '400', guids })).data
const b = (await dados.salvarConcreto({ classe: 'C50', preco: '600,50', guids: [guids[0]] })).data
const c = (await dados.salvarConcreto({ preco: '450', guids })).data
conferir('cria, dá preço próprio à classe e incluir de novo só troca o preço', [a.itens.length, b.itens.length, c.itens.map((x) => [x.descricao, x.unidade, x.material]), m.precosDoConcreto(c)], [1, 2, [['Concreto', 'm³', 450], ['Concreto C50', 'm³', 600.5]], { [guids[0]]: 600.5, [guids[1]]: 450 }])
conferir('a unidade do concreto não muda', (await dados.salvarItemOrcamento(c.itens[0].id, { ...c.itens[0], unidade: 'm²' })).erro?.slice(0, 22), 'O item concreto é em m')
conferir('editar pelo item mantém a marca', m.precosDoConcreto((await dados.salvarItemOrcamento(c.itens[0].id, { ...c.itens[0], material: '500' })).data.orcamento)[guids[1]], 500)
{
  const [ger, esp] = c.itens.map((x) => x.id)
  const lig = async (p) => (await p).data.pecas[guids[1]]
  conferir('ligar outro concreto à mesma peça troca, não soma', [await lig(dados.adicionarItemAsPecas(esp, [guids[1]])), await lig(dados.ligarPecaOrcamento(guids[1], [esp, ger]))], [[esp], [ger]])
  const imp = await dados.importarPlanilhaOrcamento([{ descricao: 'Concreto C50', unidade: 'm³', material: '700', maoDeObra: '0' }], { ligacoes: { 0: [guids[1]] } })
  conferir('a planilha também não deixa dois concretos na peça', imp.data.orcamento.pecas[guids[1]], [esp])
}
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data); dados.definirObraAtual('o1')
conferir('equipe de campo não grava preço', Boolean((await dados.salvarConcreto({ preco: '400', guids })).erro), true)

console.log(`${ok}/${tot} — custo do concreto`)
process.exit(ok === tot ? 0 : 1)
