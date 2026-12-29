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
conferir('preço de cada peça; sem item de concreto é null', [m.precosDoConcreto(orc), m.precosDoConcreto({ itens: [forma], pecas: {} }), m.precosDoConcreto(null)], [{ porPeca: { A: { preco: 600, classe: 'C50', slump: null }, B: { preco: 400, classe: null, slump: null } }, tabela: { '|': 400, 'C50|': 600 } }, null, null])
conferir('avisa a peça que já está em outro item em m³', m.concretoEmDobro({ itens: [geral, forma, { id: 'x', unidade: 'm³' }], pecas: { A: ['x'], B: ['g'], C: ['f'] } }, ['A', 'B', 'C']), 1)

const precos = m.precosDoConcreto(orc)
const volumeDe = (g) => ({ A: 10, B: 2.5, C: 3, D: null })[g] ?? null
const conc = { pecas: ['A', 'B'], caminhoes: [{ nf: '1', m3: 8, distribuicao: [{ guid: 'A', m3: 8 }] }, { nf: '2', m3: 8, distribuicao: [{ guid: 'A', m3: 3 }, { guid: 'B', m3: 2 }] }] }
conferir('programado = projeto × preço; lançado = caminhões × preço; a sobra do caminhão é perda e entra no valor a pagar', m.custoDoConcreto(['A', 'B', 'C'], [conc], { precos, volumeDe }), { programado: 7000, lancado: 7400, m3Programado: 12.5, m3Lancado: 13, perda: 1800, m3Perda: 3, m3SemPreco: 0, semPreco: 1, semVolume: 0, pagar: 9200, porClasse: [{ classe: null, slump: null, preco: 400, m3: 2, m3Perda: 0, custo: 800 }, { classe: null, slump: null, preco: 600, m3: 11, m3Perda: 3, custo: 8400 }] })
conferir('numa peça só da concretagem a perda não entra', [m.custoDoConcreto(['A'], [conc], { precos, volumeDe })].map((x) => [x.lancado, x.perda, x.pagar])[0], [6600, 0, 6600])
conferir('o valor a pagar é o mesmo do gasto do plano', m.gastoDoPlano([conc], { precos, volumeDe }).total.gasto, 9200)
conferir('peça sem volume no IFC é contada à parte', m.custoDoConcreto(['D'], [], { precos: { porPeca: { D: { preco: 500, classe: null } }, tabela: {} }, volumeDe }), { programado: 0, lancado: 0, m3Programado: 0, m3Lancado: 0, perda: 0, m3Perda: 0, m3SemPreco: 0, semPreco: 0, semVolume: 1, pagar: 0, porClasse: [] })
conferir('o programado bate com o total do item no orçamento', calcularOrcamento({ itens: [geral], pecas: { A: ['g'], B: ['g'] } }, [{ id: 1, guid: 'A', volume: 10 }, { id: 2, guid: 'B', volume: 2.5 }]).total, m.custoDoConcreto(['A', 'B'], [], { precos: { porPeca: { A: { preco: 400 }, B: { preco: 400 } }, tabela: {} }, volumeDe }).programado)

// S100 e S160 com preços diferentes
conferir('slump da nota em cm → classe da norma', [4, 9.5, 10, 14, 15.9, 16, 21, 22, null].map(m.classeDoSlump), ['S10', 'S50', 'S100', 'S100', 'S100', 'S160', 'S160', 'S220', null])
{
  const s100 = { id: 'a', unidade: 'm³', material: 480, maoDeObra: 0, concreto: { classe: 'C35', slump: 'S100' } }
  const s160 = { id: 'b', unidade: 'm³', material: 520, maoDeObra: 0, concreto: { classe: 'C35', slump: 'S160' } }
  const ps = m.precosDoConcreto({ itens: [s100, s160], pecas: { A: ['a'] } })
  const c = { pecas: ['A'], caminhoes: [{ slump: 14, m3: 6, distribuicao: [{ guid: 'A', m3: 6 }] }, { slump: 18, m3: 4, distribuicao: [{ guid: 'A', m3: 4 }] }, { slump: 23, m3: 1, distribuicao: [{ guid: 'A', m3: 1 }] }] }
  const r = m.custoDoConcreto(['A'], [c], { precos: ps, volumeDe })
  conferir('programado pelo slump do projeto; lançado pelo slump de cada nota; slump sem preço usa o da peça', [r.programado, r.lancado, r.porClasse.map((l) => `${l.slump} ${l.m3}×${l.preco}`)], [4800, 5440, ['S100 6×480', 'S220 1×480', 'S160 4×520']])
  conferir('marcar a peça no outro slump da mesma classe troca', m.ligarConcreto({ itens: [s100, s160], pecas: { A: ['a'] } }, s160, ['A']), { A: ['b'] })
}

conferir('já há preço da classe, também o salvo antes de existir o slump', [m.temPrecoDaClasse([{ id: 'x', concreto: { classe: 'C30' } }], 'C30'), m.temPrecoDaClasse([{ id: 'x', concreto: { classe: 'C30' } }], null), m.temPrecoDaClasse(undefined, null)], [true, false, false])

// o lançado segue a classe da nota, não a da peça (caso real: nota C50 em peça C35 sem preço dava R$ 0)
{
  const item = (id, classe, slump, material) => ({ id, unidade: 'm³', material, maoDeObra: 0, concreto: { classe, slump } })
  const cam = (classeNota, slump, m3) => ({ classe: 'C35', classeNota, slump, m3, distribuicao: [{ guid: 'A', m3 }] })
  const c = { classe: 'C35', pecas: ['A'], caminhoes: [cam('C50', 14, 6), cam('C50', 18, 2), cam('C40', 14, 1), cam(null, 14, 3)] }
  const custo = (itens, pecas = {}) => { const r = m.custoDoConcreto(['A'], [c], { precos: m.precosDoConcreto({ itens, pecas }), volumeDe }); return [r.lancado, r.m3Lancado, r.m3SemPreco, r.porClasse.map((l) => `${l.classe} ${l.slump} ${l.m3}×${l.preco}`)] }
  conferir('nota C50 em peça C35 sem preço: usa o C50; as outras classes ficam sem preço', custo([item('a', 'C50', 'S100', 600)]), [4800, 12, 4, ['C35 S100 3×null', 'C40 S100 1×null', 'C50 S100 6×600', 'C50 S160 2×600']])
  conferir('incluir outra classe mantém a anterior e soma a nova', custo([item('a', 'C50', 'S100', 600), item('b', 'C50', 'S160', 620), item('c', 'C40', 'S100', 500), item('d', 'C35', 'S100', 450)], { A: ['d'] }), [6690, 12, 0, ['C35 S100 3×450', 'C40 S100 1×500', 'C50 S100 6×600', 'C50 S160 2×620']])
  conferir('sem classe na nota, vale a classe acrescentada no caminhão', m.custoDoConcreto(['A'], [{ ...c, caminhoes: [{ ...cam(null, 14, 2), classeExtra: 'C50' }] }], { precos: m.precosDoConcreto({ itens: [item('a', 'C50', 'S100', 600)], pecas: {} }), volumeDe }).lancado, 1200)
  conferir('sem classe na nota, vale o fck do concreto pedido do caminhão (vários concretos, 22/12)', m.custoDoConcreto(['A'], [{ ...c, caminhoes: [{ ...cam(null, 14, 2), fckPedido: 50 }] }], { precos: m.precosDoConcreto({ itens: [item('a', 'C50', 'S100', 600)], pecas: {} }), volumeDe }).lancado, 1200)
  conferir('preço geral vale para a classe sem preço próprio', custo([item('a', 'C50', null, 600), item('g', null, null, 400)], { A: ['g'] })[0], 8 * 600 + 4 * 400)
}

// quanto se gastou, pelo plano: solicitado × preço e nota × preço (com a sobra do caminhão)
{
  const item = (id, classe, material, slump = null) => ({ id, unidade: 'm³', material, maoDeObra: 0, concreto: { classe, slump } })
  const c = { id: 'k', numero: '4', data: '2026-12-11', classe: 'C35', fckSolicitado: 40, pedidoM3: 26, pedidos: [{ fck: 40, m3: 8 }, { fck: 50, m3: 18 }], pecas: ['A', 'B'], caminhoes: [
    { nf: '1', m3: 8, slump: 14, fckPedido: 40, fckNota: 40, distribuicao: [{ guid: 'A', m3: 7.5 }] }, { nf: '2', m3: 9, slump: 14, fckPedido: 40, fckNota: 50, distribuicao: [{ guid: 'B', m3: 9 }] }, { nf: '3', m3: 8.5, slump: 14, fckPedido: 50 }] }
  const g = (itens, concs = [c]) => m.gastoDoPlano(concs, { precos: m.precosDoConcreto({ itens, pecas: {} }), volumeDe })
  const r = g([item('a', 'C40', 500), item('b', 'C50', 600)])
  conferir('gasto por classe: previsto pelo solicitado, gasto pela nota (fck da nota), sobra dentro do gasto', r.porClasse.map((l) => [l.classe, l.preco, l.solicitado, l.previsto, l.entregue, l.gasto, l.sobraM3, l.sobra]), [['C40', 500, 8, 4000, 8, 4000, 0.5, 250], ['C50', 600, 18, 10800, 17.5, 10500, 8.5, 5100]])
  {
    const doisSlumps = { ...c, caminhoes: [c.caminhoes[1], { ...c.caminhoes[2], slump: 18 }] }
    const q = g([item('b', 'C50', 600, 'S100'), item('d', 'C50', 620, 'S160')], [doisSlumps]).porClasse.at(-1)
    conferir('cada slump da classe com o preço e o gasto dele; a soma é a da classe', [q.slumps.map((x) => [x.slump, x.preco, x.entregue, x.gasto]), q.entregue, q.gasto], [[['S100', 600, 9, 5400], ['S160', 620, 8.5, 5270]], 17.5, 10670])
    const pj = m.custoPorClasse([{ guid: 'A', classe: 'C50', volume: 10 }, { guid: 'B', classe: 'C35', volume: 2 }], m.precosDoConcreto({ itens: [item('b', 'C50', 600, 'S100'), item('d', 'C50', 620, 'S160'), item('e', 'C40', 500)], pecas: { A: ['d'] } }))
    conferir('projeto: os dois slumps aparecem; só o das peças tem custo no total', pj.map((l) => [l.classe, l.slump, l.preco, l.pecas, l.custo, l.classeToda]), [['C35', null, null, 1, null, null], ['C50', 'S100', 600, 0, null, 6000], ['C50', 'S160', 620, 1, 6200, 6200]])
  }
  {
    const L = await import('../src/lib/concretagem.js')
    const limpo = (h) => h.replace(/\u00a0/g, ' ')
    const rel = (gasto) => limpo(L.htmlRelatorioConcretagem({ obra: 'Obra (fictícia)', conc: c, pecas: [], resumo: L.resumoDaConcretagem(c, () => null), hoje: '2026-12-11', geradoEm: '', gasto }))
    const todas = (gasto) => limpo(L.htmlResumoDasConcretagens({ obra: 'Obra (fictícia)', resumo: L.resumoDasConcretagens([c]), geradoEm: '', gasto }))
    conferir('relatório da concretagem com o gasto no quadro e na tabela', ['Concreto a pagar (com a perda)<b>R$ 14.500,00</b><small>previsto R$ 14.800,00 · perda R$ 5.350,00', '<h2>Gasto com concreto</h2>', '<b>R$ 10.500,00</b>'].map((x) => rel(r).includes(x)), [true, true, true])
    conferir('relatório de todas com o gasto de cada uma e o total', todas(r).split('<td class="n">R$ 14.500,00').length - 1, 2)
    conferir('com mais de um concreto, o custo de cada um embaixo', todas(r).includes('<small>C40 S100: 8,000 m³ · R$ 4.000,00</small><br><small>C50 S100: 17,500 m³ · R$ 10.500,00</small>'), true)
    conferir('cada concretagem com os tipos usados; um concreto só não abre', [r.porConcretagem[0].tipos.map((t) => [t.classe, t.gasto]), r.porConcretagem[0].variosTipos, g([item('a', 'C50', 600)], [{ ...c, pedidos: null, fckSolicitado: 50, caminhoes: [c.caminhoes[1]] }]).porConcretagem[0].variosTipos], [[['C40', 4000], ['C50', 10500]], true, false])
    conferir('classe sem preço é avisada; sem preço nenhum o relatório sai sem valores', [rel(g([item('a', 'C40', 500)])).includes('Falta o preço por m³ de C50'), rel(null).includes('pagar'), todas(null).includes('pagar')], [true, false, false])
  }
  conferir('o total e a concretagem fecham com as classes', [r.total.previsto, r.total.gasto, r.porConcretagem.map((l) => [l.numero, l.previsto, l.gasto])], [14800, 14500, [['4', 14800, 14500]]])
  const s = g([item('a', 'C40', 500)])
  conferir('classe sem preço fica fora do custo e é apontada', s.porClasse.map((l) => [l.classe, l.preco, l.gasto, l.semPrecoPrevisto, l.semPrecoEntregue]), [['C40', 500, 4000, 0, 0], ['C50', null, 0, 18, 17.5]])
  conferir('sem volume solicitado vale o de projeto; o fck solicitado manda no preço, não a classe do IFC', g([item('a', 'C35', 450), item('b', 'C40', 500)], [{ classe: 'C35', fckSolicitado: 40, pecas: ['A', 'B'], caminhoes: [{ nf: '1', m3: 2, distribuicao: [{ guid: 'A', m3: 2 }] }] }]).porClasse.map((l) => [l.classe, l.solicitado, l.previsto, l.gasto]), [['C40', 12.5, 6250, 1000]])
  conferir('nenhuma concretagem: tudo zero', [g([item('a', 'C40', 500)], []).total.gasto, g([item('a', 'C40', 500)], []).porClasse], [0, []])
}

// tabelas: por classe e por etapa do cronograma
{
  const ps = [{ guid: 'A', classe: 'C50', volume: 10 }, { guid: 'B', classe: 'C30', volume: 2.5 }, { guid: 'C', classe: null, volume: 3 }, { guid: 'E', classe: 'C50', volume: 1 }]
  const com = m.incluirConcreto(m.incluirConcreto(null, { preco: '400', guids: ['A', 'B'] }, 'g'), { classe: 'C50', slump: 'S160', preco: '600', guids: ['A', 'E'] }, 'c')
  const pr = m.precosDoConcreto(com)
  conferir('por classe: m³ e custo de cada classe, slump e preço; sem preço no fim', m.custoPorClasse(ps, pr).map((l) => [l.classe, l.slump, l.preco, l.pecas, l.m3, l.custo]), [['C30', null, 400, 1, 2.5, 1000], ['C50', 'S160', 600, 2, 11, 6600], [null, null, null, 1, 3, null]])
  const et = [{ uid: 2, nome: 'Concretagem da laje', inicio: '2026-12-10', fim: '2026-12-11', guids: ['A'] }, { uid: 1, nome: 'Forma da laje', inicio: '2026-12-01', fim: '2026-12-05', guids: ['A', 'B', 'E'] }, { uid: 3, nome: 'Armação', inicio: '2026-12-06', fim: '2026-12-09', guids: ['B'] }]
  const pe = m.custoPorEtapa(ps, pr, et)
  conferir('por etapa: vale a tarefa de concretagem; sem ela divide; sem tarefa no fim', pe.map((l) => [l.uid, l.m3, l.custo, l.semPreco]), [[1, 2.25, 1100, 0], [3, 1.25, 500, 0], [2, 10, 6000, 0], [null, 3, 0, 1]])
  conferir('as duas tabelas fecham no mesmo total', [pe.reduce((v, l) => v + l.custo, 0), pe.reduce((v, l) => v + l.m3, 0)], [7600, 16.5])
  conferir('o total é um só, arredondado uma vez', m.totalDoConcreto(ps, pr), { m3: 16.5, custo: 7600 })
  const grupo = [{ uid: 1, nome: 'Estrutura de Concreto › Forma', inicio: '2026-12-01', fim: '2026-12-02', guids: ['A'] }, { uid: 2, nome: 'Concretagem › Laje', inicio: '2026-12-03', fim: '2026-12-04', guids: ['A'] }]
  conferir('"Concreto" no nome do grupo não faz da forma uma concretagem', m.custoPorEtapa([ps[0]], pr, grupo).map((l) => [l.uid, l.m3]), [[2, 10]])
  const antes = JSON.stringify(com)
  m.incluirConcreto(com, { preco: '999', guids: ['A', 'B'] }, 'x')
  conferir('a prévia não mexe no orçamento salvo', JSON.stringify(com), antes)
}

// gravação
const guids = ['aaaaaaaaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbbbbbbbb']
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data); dados.definirObraAtual('o1')
conferir('recusa sem preço e sem peça', [(await dados.salvarConcreto({ preco: '', guids })).erro?.slice(0, 12), (await dados.salvarConcreto({ preco: '400', guids: [] })).erro?.slice(0, 12)], ['Preço por m³', 'Nenhuma peça'])
const a = (await dados.salvarConcreto({ preco: '400', guids })).data
const b = (await dados.salvarConcreto({ classe: 'C50', preco: '600,50', guids: [guids[0]] })).data
const c = (await dados.salvarConcreto({ preco: '450', guids })).data
conferir('cria, dá preço próprio à classe e incluir de novo só troca o preço', [a.itens.length, b.itens.length, c.itens.map((x) => [x.descricao, x.unidade, x.material]), Object.fromEntries(Object.entries(m.precosDoConcreto(c).porPeca).map(([g, p]) => [g, p.preco]))], [1, 2, [['Concreto', 'm³', 450], ['Concreto C50', 'm³', 600.5]], { [guids[0]]: 600.5, [guids[1]]: 450 }])
conferir('a unidade do concreto não muda', (await dados.salvarItemOrcamento(c.itens[0].id, { ...c.itens[0], unidade: 'm²' })).erro?.slice(0, 22), 'O item concreto é em m')
conferir('editar pelo item mantém a marca', m.precosDoConcreto((await dados.salvarItemOrcamento(c.itens[0].id, { ...c.itens[0], material: '500' })).data.orcamento).porPeca[guids[1]].preco, 500)
{
  const [ger, esp] = c.itens.map((x) => x.id)
  const lig = async (p) => (await p).data.pecas[guids[1]]
  conferir('ligar outro concreto à mesma peça troca, não soma', [await lig(dados.adicionarItemAsPecas(esp, [guids[1]])), await lig(dados.ligarPecaOrcamento(guids[1], [esp, ger]))], [[esp], [ger]])
  const imp = await dados.importarPlanilhaOrcamento([{ descricao: 'Concreto C50', unidade: 'm³', material: '700', maoDeObra: '0' }], { ligacoes: { 0: [guids[1]] } })
  conferir('a planilha também não deixa dois concretos na peça', imp.data.orcamento.pecas[guids[1]], [esp])
}
{
  const r = (await dados.salvarConcreto({ classe: 'C50', slump: 'S160', preco: '720' })).data
  conferir('slump novo sem peça entra como tabela e não mexe no outro', [r.itens.map((x) => x.descricao), r.pecas[guids[0]].length], [['Concreto', 'Concreto C50', 'Concreto C50 S160'], 1])
  conferir('classe só do plano, sem peça no IFC, entra como tabela', (await dados.salvarConcreto({ classe: 'C40', preco: '510' })).data?.itens.at(-1).descricao, 'Concreto C40')
  conferir('slump fora da lista é recusado', Boolean((await dados.salvarConcreto({ slump: 'S999', preco: '1', guids })).erro), true)
}
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data); dados.definirObraAtual('o1')
conferir('equipe de campo não grava preço', Boolean((await dados.salvarConcreto({ preco: '400', guids })).erro), true)

console.log(`${ok}/${tot} — custo do concreto`)
process.exit(ok === tot ? 0 : 1)
