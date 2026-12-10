// Peça dividida em partes por porcentagem: volume e propriedades na proporção, 3D pela peça inteira.
import { readFileSync } from 'node:fs'
import { lerIfc } from '../src/lib/ifc.js'
import { origemDasPartes, pctsPelaArea, cortarEm, cortesDoModelo, dividirModelo, envolverDesenho, pctsDoCorte, validarCorte, guidValido, idNoDesenho, lerPartes, parteDoToque, partesIguais, partesNoDesenho, validarDivisao } from '../src/lib/divisaoPecas.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

conferir('divisões válidas e inválidas', [validarDivisao([50, 50]), validarDivisao([30, 70]), validarDivisao([33.33, 33.33, 33.34]), Boolean(validarDivisao([100])), Boolean(validarDivisao([50, 40])), Boolean(validarDivisao([0, 100])), Boolean(validarDivisao(Array(1000).fill(0.1))), validarDivisao(Array(20).fill(5))], [null, null, null, true, true, true, true, null])

conferir('lê as porcentagens digitadas', [lerPartes('30 / 70'), lerPartes('33,3; 66,7'), lerPartes('50% 50%'), lerPartes('a/b').every(Number.isNaN)], [[30, 70], [33.3, 66.7], [50, 50], true])
conferir('partes iguais somam 100', [partesIguais(2), partesIguais(3), validarDivisao(partesIguais(7))], [[50, 50], [33.33, 33.33, 33.34], null])

const G = 'ABCDEFGHIJKLMNOPQRSTUV'
const modelo = {
  pavimentos: [],
  elementos: [{ id: '#10', guid: G, tipo: 'laje', nome: 'L1', pavimentoId: '#2', volume: 12, area: 100, comprimento: null }, { id: '#11', guid: 'ZZZZZZZZZZZZZZZZZZZZZZ', tipo: 'pilar', nome: 'P1', volume: 1 }],
  parametros: { '#10': { atributos: [{ nome: 'GlobalId', valor: G }], tipo: null, conjuntos: [
    { nome: 'Qto', origem: 'quantidades', itens: [{ nome: 'NetVolume', valor: 12, unidade: 'm³' }, { nome: 'Depth', valor: 0.12, unidade: 'm' }, { nome: 'Length', valor: 10, unidade: 'm' }] },
    { nome: 'Pset', origem: 'propriedades', itens: [{ nome: 'fck', valor: 40 }] },
  ] } },
}
const d = dividirModelo(modelo, { [G]: [30, 70] })
conferir('a peça inteira sai e entram as partes, com id e GlobalId próprios', d.elementos.map((e) => [e.id, e.guid]), [['#10~p1', `${G}~p1`], ['#10~p2', `${G}~p2`], ['#11', 'ZZZZZZZZZZZZZZZZZZZZZZ']])
conferir('volume e área na proporção; a soma dá a peça', [d.elementos[0].volume, d.elementos[1].volume, d.elementos[0].area, d.elementos[0].volume + d.elementos[1].volume], [3.6, 8.4, 30, 12])
conferir('quantidades do IFC na proporção, propriedades copiadas', [d.parametros['#10~p2'].conjuntos[0].itens[0].valor, d.parametros['#10~p2'].conjuntos[1].itens[0].valor, d.parametros['#10~p2'].atributos.at(-1).nome], [8.4, 40, 'Parte'])
conferir('espessura fica, comprimento se divide', [d.parametros['#10~p1'].conjuntos[0].itens[1].valor, d.parametros['#10~p1'].conjuntos[0].itens[2].valor], [0.12, 3])
conferir('o modelo de origem não muda', [modelo.elementos.length, modelo.parametros['#10'].conjuntos[0].itens[0].valor], [2, 12])
conferir('divisão inválida é ignorada', dividirModelo(modelo, { [G]: [50, 10] }), modelo)
conferir('GlobalId de parte é válido; id da parte no desenho', [guidValido(`${G}~p2`), guidValido(`${G}~p0`), guidValido('x'), idNoDesenho('m2#10~p2'), idNoDesenho('#11')], [true, false, false, 'm2#10', '#11'])

const partes = partesNoDesenho(d.elementos)
conferir('no desenho: a maior parte primeiro', partes, { '#10': ['#10~p2', '#10~p1'] })
conferir('tocar passa de uma parte para a outra', [parteDoToque('#10', null, partes), parteDoToque('#10', '#10~p2', partes), parteDoToque('#10', '#10~p1', partes), parteDoToque('#11', null, partes)], ['#10~p2', '#10~p1', '#10~p2', '#11'])

// O desenho só conhece #10 e #11.
const chamadas = {}
const falso = { pintar: (f) => { chamadas.pintar = ['#10', '#11'].map(f) }, definirVisiveis: (f) => { chamadas.vis = ['#10', '#11'].map(f) }, selecionar: (id) => { chamadas.sel = id }, enquadrar: (ids) => { chamadas.enq = ids }, foto: (id) => id, centroDe: (id) => id, fotoDoConjunto: () => null, canteiro: () => 'ok' }
const v = envolverDesenho(falso, d.elementos)
v.pintar((id) => id)
v.definirVisiveis((id) => id === '#10~p1')
v.selecionar('#10~p1')
v.enquadrar(['#10~p1', '#10~p2', '#11'])
conferir('o desenho recebe a peça inteira: pintura da maior parte, visível se alguma parte for', [chamadas.pintar, chamadas.vis, chamadas.sel, chamadas.enq, v.foto('#10~p2'), v.canteiro()], [['#10~p2', '#11'], [true, false], '#10', ['#10', '#11'], '#10', 'ok'])

// Corte com o mouse (trim): a posição vira a % de cada parte, e o 3D corta o desenho.
// Cada parte é uma caixa de 0 a 1; cortar divide só a caixa onde se clicou, em qualquer direção (pedido do dono, 10/12).
const C = (x, y, z) => ({ x, y, z })
conferir('% pelo tamanho de cada parte (o corte antigo numa direção também vale)', [pctsDoCorte({ eixo: 'x', em: [0.3] }), pctsDoCorte({ eixo: 'x', em: [0.25, 0.5] }), pctsDoCorte({ eixo: 'x', em: [1 / 3] })], [[30, 70], [25, 25, 50], [33.33, 66.67]])
const um = cortarEm(null, 'x', 0.5)
const dois = cortarEm(um, 'z', 0.3, { x: 0.8, y: 1, z: 0.3 }) // clicou na metade da direita: só ela se divide
conferir('cortar de novo em outra direção divide só a parte clicada', [um, dois, pctsDoCorte(dois)],
  [{ regioes: [C([0, 0.5], [0, 1], [0, 1]), C([0.5, 1], [0, 1], [0, 1])] },
    { regioes: [C([0, 0.5], [0, 1], [0, 1]), C([0.5, 1], [0, 1], [0, 0.3]), C([0.5, 1], [0, 1], [0.3, 1])] },
    [50, 15, 35]])
conferir('o corte antigo { eixo, em } continua sendo cortado por parte', cortarEm({ eixo: 'x', em: [0.5] }, 'x', 0.2, { x: 0.2, y: 1, z: 0.5 }).regioes.map((g) => g.x), [[0, 0.2], [0.2, 0.5], [0.5, 1]])
conferir('clique fora de qualquer parte não corta', cortarEm(um, 'z', 0.3, { x: 2, y: 1, z: 0.3 }), null)
conferir('corte na ponta ou colado em outro é recusado', [validarCorte({ eixo: 'x', em: [0.4] }), Boolean(validarCorte({ eixo: 'x', em: [0.9995] })), Boolean(validarCorte({ eixo: 'x', em: [0.5, 0.5005] })), Boolean(validarCorte({ eixo: 'w', em: [0.5] }))], [null, true, true, true])
const dc = dividirModelo(modelo, { [G]: { partes: [30, 70], corte: { eixo: 'x', em: [0.3] } } })
conferir('peça cortada: o 3D recebe a caixa de cada parte', cortesDoModelo(dc.elementos), [{ id: '#10', regioes: [C([0, 0.3], [0, 1], [0, 1]), C([0.3, 1], [0, 1], [0, 1])], partes: ['#10~p1', '#10~p2'] }])
conferir('caixa nova válida e inválida', [validarCorte(dois), Boolean(validarCorte({ regioes: [C([0, 0.5], [0, 1], [0, 1])] })), Boolean(validarCorte({ regioes: [C([0, 0.0005], [0, 1], [0, 1]), C([0.0005, 1], [0, 1], [0, 1])] }))], [null, true, true])
const chamadasC = {}
const vc = envolverDesenho({ ...falso, pintar: (f) => { chamadasC.pintar = ['#10~p1', '#10~p2', '#11'].map(f) }, selecionar: (id) => { chamadasC.sel = id } }, dc.elementos)
vc.pintar((id) => id); vc.selecionar('#10~p1')
conferir('parte cortada vai direto ao 3D, com a sua pintura', [chamadasC.pintar, chamadasC.sel, vc.partes], [['#10~p1', '#10~p2', '#11'], '#10~p1', {}])

// Quantas partes precisar (pedido do dono, 10/12): até 99, e a parte 12 tem GlobalId válido.
conferir('20 partes iguais e a parte 12 vale', [validarDivisao(partesIguais(20)), guidValido(`${G}~p12`), guidValido(`${G}~p1000`), dividirModelo(modelo, { [G]: partesIguais(12) }).elementos.filter((e) => e.parte).length], [null, true, false, 12])

// Volume e área também nas propriedades (Pset) que o Revit exporta, com a unidade lida do IFC.
const ifcPset = `ISO-10303-21;
HEADER;ENDSEC;
DATA;
#1=IFCPROJECT('0000000000000000000001',$,'Obra teste',$,$,$,$,$,$);
#10=IFCSLAB('0000000000000000000010',$,'L1',$,$,$,$,$,$);
#40=IFCPROPERTYSINGLEVALUE('Volume',$,IFCVOLUMEMEASURE(12.),$);
#41=IFCPROPERTYSINGLEVALUE('Área',$,IFCAREAMEASURE(100.),$);
#42=IFCPROPERTYSINGLEVALUE('Espessura',$,IFCLENGTHMEASURE(0.12),$);
#43=IFCPROPERTYSINGLEVALUE('fck',$,IFCPRESSUREMEASURE(30.),$);
#44=IFCPROPERTYSINGLEVALUE('Marca',$,IFCLABEL('L1'),$);
#45=IFCPROPERTYSET('0000000000000000000045',$,'Dimensões',$,(#40,#41,#42,#43,#44));
#46=IFCRELDEFINESBYPROPERTIES('0000000000000000000046',$,$,$,(#10),#45);
ENDSEC;
END-ISO-10303-21;`
const mp = lerIfc(ifcPset)
const pset = (m, id) => Object.fromEntries(m.parametros[id].conjuntos.find((c) => c.nome === 'Dimensões').itens.map((q) => [q.nome, [q.valor, q.unidade]]))
conferir('Pset lido com a unidade de cada medida', pset(mp, '#10'), { Volume: [12, 'm³'], Área: [100, 'm²'], Espessura: [0.12, 'm'], fck: [30, null], Marca: ['L1', null] })
conferir('sem Qto, o volume e a área da peça saem do Pset', [mp.elementos[0].volume, mp.elementos[0].area], [12, 100])
const mpd = dividirModelo(mp, { '0000000000000000000010': [30, 70] })
conferir('dividida: volume e área do Pset na proporção; espessura, fck e marca iguais', [pset(mpd, '#10~p1'), pset(mpd, '#10~p2').Volume, mpd.elementos.map((e) => [e.volume, e.area])], [{ Volume: [3.6, 'm³'], Área: [30, 'm²'], Espessura: [0.12, 'm'], fck: [30, null], Marca: ['L1', null] }, [8.4, 'm³'], [[3.6, 30], [8.4, 70]]])
const semUnidade = dividirModelo({ ...modelo, parametros: { '#10': { ...modelo.parametros['#10'], conjuntos: [{ nome: 'Outro', origem: 'propriedades', itens: [{ nome: 'Volume', valor: 10, unidade: null }, { nome: 'Area', valor: 50, unidade: null }, { nome: 'Altura', valor: 3, unidade: null }] }] } } }, { [G]: [40, 60] })
conferir('propriedade sem unidade: divide pelo nome (volume, área), o resto fica', semUnidade.parametros['#10~p1'].conjuntos[0].itens.map((q) => q.valor), [4, 20, 3])

// Volume pela área cortada: laje em L (quadrado 10×10 sem o canto 5×5 de cima à direita), em planta x × z.
const quad = (x0, z0, x1, z1) => [x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z0, x1, 0, z1, x0, 0, z1]
const L = [...quad(0, 0, 10, 5), ...quad(0, 5, 5, 10)] // 75 m² ao todo
const caixa10 = { min: { x: 0, y: 0, z: 0 }, max: { x: 10, y: 1, z: 10 } }
conferir('laje em L cortada no meio: 50 m² e 25 m², não 50/50', pctsPelaArea(L, caixa10, um.regioes), [66.67, 33.33])
conferir('laje em L: a parte no canto que falta não tem área, então vale a caixa', pctsPelaArea(L, caixa10, cortarEm(um, 'z', 0.5, { x: 0.8, y: 1, z: 0.5 }).regioes), null)
conferir('laje retangular: a área dá o mesmo que a posição', pctsPelaArea(quad(0, 0, 10, 4), { min: { x: 0, y: 0, z: 0 }, max: { x: 10, y: 1, z: 4 } }, cortarEm(null, 'z', 0.25).regioes), [25, 75])
conferir('corte na altura: metade da altura é metade do volume; sem faces fica a caixa', [pctsPelaArea(L, caixa10, cortarEm(null, 'y', 0.5).regioes), pctsPelaArea([], caixa10, um.regioes)], [[50, 50], null])

// Na camada de dados: dividir, herdar ligações, recusar com registro e desfazer.
const dados = await import('../src/lib/dados.js')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data); dados.definirObraAtual('o1')
await dados.importarIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'), 'exemplo.ifc')
const base = (await dados.obterModeloIfc()).data
const laje = base.elementos.find((e) => e.tipo === 'laje' && e.volume)
const pilar = base.elementos.find((e) => e.tipo === 'pilar' && e.volume)
await dados.comecarOrcamentoModelo({ porTipo: true })
conferir('volume do IFC não se altera', (await dados.salvarMedidaPeca(laje.guid, 'm³', '10')).erro, 'Volume vem do IFC e não pode ser alterado.')
await dados.salvarMedidaPeca(laje.guid, 'm', '10')
conferir('divisão inválida volta com o motivo', (await dados.dividirPeca(laje.guid, [60, 60])).erro, 'As partes somam 120%: precisam somar 100%.')
conferir('divide a laje', (await dados.dividirPeca(laje.guid, [40, 60])).erro, null)
const m2 = (await dados.obterModeloIfc()).data
const partesLaje = m2.elementos.filter((e) => e.parte?.guidInteiro === laje.guid)
conferir('o modelo traz as duas partes no lugar da laje', [partesLaje.length, m2.elementos.some((e) => e.guid === laje.guid), m2.elementos.length], [2, false, base.elementos.length + 1])
const pecasApp = (await dados.obterDadosDasPecas()).data
conferir('a medida digitada (10 m, a laje não tem comprimento no IFC) vai para as partes na proporção', [pecasApp[`${laje.guid}~p1`].medidas.comprimento, pecasApp[`${laje.guid}~p2`].medidas.comprimento], [4, 6])
const orc = (await dados.obterOrcamentoModelo()).data
conferir('as partes herdam os itens do orçamento da laje', [orc.pecas[`${laje.guid}~p1`], orc.pecas[laje.guid]], [['it-laje'], undefined])
conferir('uma parte não se divide de novo', (await dados.dividirPeca(`${laje.guid}~p1`, [50, 50])).erro, 'Peça inválida (uma parte não se divide de novo).')
const func = (await dados.listarFuncionarios()).data[0]
conferir('a parte recebe medição sozinha', (await dados.registrarExecucao([`${laje.guid}~p2`], [func.id], { servico: 'Concretagem', inicio: '2026-12-01', quantidades: { [`${laje.guid}~p2`]: 6 } })).erro, null)
conferir('com medição numa parte, desfazer é recusado', (await dados.dividirPeca(laje.guid, null)).erro, 'As partes já têm execução, medição ou concreto lançado: apague esses registros antes de voltar a peça inteira.')
await dados.registrarExecucao([pilar.guid], [func.id], { servico: 'Concretagem', inicio: '2026-12-01' })
conferir('peça com medição não se divide', (await dados.dividirPeca(pilar.guid, [50, 50])).erro, 'Esta peça já tem execução, medição ou concreto lançado. Divida antes de lançar (ou apague os registros).')
const outra = base.elementos.find((e) => e.tipo === 'viga' && e.volume)
await dados.dividirPeca(outra.guid, [50, 50])
conferir('desfazer volta a peça inteira com os itens', [(await dados.dividirPeca(outra.guid, null)).erro, (await dados.obterModeloIfc()).data.elementos.some((e) => e.guid === outra.guid), (await dados.obterOrcamentoModelo()).data.pecas[outra.guid]], [null, true, ['it-viga']])
const terceira = base.elementos.filter((e) => e.tipo === 'viga' && e.volume)[1]
conferir('corte com o mouse: % pela posição e o corte guardado', [(await dados.cortarPeca(terceira.guid, { eixo: 'x', em: [0.25] })).erro, (await dados.obterDadosDasPecas()).data[terceira.guid].partes, (await dados.obterDadosDasPecas()).data[terceira.guid].corte], [null, [25, 75], { regioes: [C([0, 0.25], [0, 1], [0, 1]), C([0.25, 1], [0, 1], [0, 1])] }])
conferir('o modelo traz o corte nas partes', cortesDoModelo((await dados.obterModeloIfc()).data.elementos).find((c) => c.id === terceira.id)?.partes.length, 2)
conferir('dividir de novo só por % tira o corte', [(await dados.dividirPeca(terceira.guid, [50, 50])).erro, (await dados.obterDadosDasPecas()).data[terceira.guid].corte], [null, undefined])
// Dividir de novo não pode desligar as partes do cronograma (antes a 2ª divisão gravava [] em todas).
await dados.importarProject(readFileSync(new URL('../public/exemplo-cronograma.xml', import.meta.url), 'utf8'), 'exemplo-cronograma.xml')
const quarta = base.elementos.filter((e) => e.tipo === 'viga' && e.volume)[2]
await dados.cortarPeca(quarta.guid, { eixo: 'x', em: [0.3] })
await dados.cortarPeca(quarta.guid, { eixo: 'x', em: [0.3, 0.6] })
const ligPartes = (await dados.obterProject()).data.pecas
conferir('cortar 2 vezes: partes sem ligação própria continuam sem (vale o nome), nunca []', [1, 2, 3].map((n) => ligPartes[`${quarta.guid}~p${n}`]), [undefined, undefined, undefined])
const tarefa = (await dados.obterProject()).data.projeto.tarefas.find((t) => !t.resumo)
await dados.ligarPecas([{ guid: `${quarta.guid}~p1`, uids: [tarefa.uid] }])
await dados.cortarPeca(quarta.guid, { eixo: 'x', em: [0.3, 0.6, 0.8] })
conferir('cortar de novo: a parte que ficou mantém a tarefa dela; a que saiu de outra parte, não', await Promise.all([1, 4].map(async (n) => (await dados.obterProject()).data.pecas[`${quarta.guid}~p${n}`])), [[tarefa.uid], undefined])

// Cortar de novo com lançamento numa parte (pedido do dono, 10/12): a parte com lançamento fica a mesma
// (só muda o número), as outras se cortam; cortar a própria parte com lançamento é recusado.
conferir('de onde vem cada parte nova', [
  origemDasPartes({ pcts: [30, 70], corte: { eixo: 'x', em: [0.3] } }, { pcts: [30, 20, 50], corte: { eixo: 'x', em: [0.3, 0.5] } }),
  origemDasPartes({ pcts: [30, 70], corte: { eixo: 'x', em: [0.3] } }, { pcts: [10, 20, 70], corte: { eixo: 'x', em: [0.1, 0.3] } }),
  origemDasPartes({ pcts: [50, 50], corte: um }, { pcts: [50, 15, 35], corte: dois }),
  origemDasPartes({ pcts: [50, 50] }, { pcts: [50, 25, 25] }).iguais,
], [{ origem: [1, 2, 2], iguais: { 1: 1 } }, { origem: [1, 1, 2], iguais: { 2: 3 } }, { origem: [1, 2, 2], iguais: { 1: 1 } }, { 1: 1 }])
const quinta = base.elementos.filter((e) => e.tipo === 'laje' && e.volume)[1]
await dados.cortarPeca(quinta.guid, { eixo: 'x', em: [0.5] })
const p2 = `${quinta.guid}~p2`
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
await dados.salvarConcretagemDoDia({ data: '2026-12-01', classe: 'C30', pecas: [p2] })
await dados.marcarExecucaoPeca([p2], { inicio: '2026-12-01', fim: '2026-12-01', m3: 3 })
await dados.registrarExecucao([p2], [func.id], { servico: 'Concretagem', inicio: '2026-12-01' })
conferir('cortar a parte com lançamento é recusado', (await dados.cortarPeca(quinta.guid, { eixo: 'x', em: [0.5, 0.8] })).erro, 'A parte 2 já tem execução, medição ou concreto lançado e não pode ser cortada. Corte as outras partes.')
conferir('cortar a outra parte pode: a parte com lançamento vira a 3 e leva tudo', [
  (await dados.cortarPeca(quinta.guid, { eixo: 'x', em: [0.2, 0.5] })).erro,
  (await dados.listarConcretagens()).data.find((x) => x.data === '2026-12-01' && x.classe === 'C30' && x.pecas?.some((g) => g.startsWith(quinta.guid)))?.pecas,
  (await dados.listarExecucaoObra()).data.find((x) => x.guid.startsWith(quinta.guid))?.guid,
  (await dados.listarExecucoes()).data.find((x) => x.guid.startsWith(quinta.guid))?.guid,
], [null, [`${quinta.guid}~p3`], `${quinta.guid}~p3`, `${quinta.guid}~p3`])
conferir('a parte com lançamento continua com o mesmo volume', (await dados.obterModeloIfc()).data.elementos.find((e) => e.guid === `${quinta.guid}~p3`).volume, Math.round(quinta.volume * 0.5 * 1e6) / 1e6)
conferir('cortar a peça toda de novo em outra direção, com lançamento, é recusado', Boolean((await dados.cortarPeca(quinta.guid, { eixo: 'z', em: [0.5] })).erro), true)
const corteQuinta = (await dados.obterDadosDasPecas()).data[quinta.guid].corte
conferir('cortar só a parte 1 em outra direção pode: a parte com lançamento vira a 4 e leva tudo', [
  (await dados.cortarPeca(quinta.guid, cortarEm(corteQuinta, 'z', 0.5, { x: 0.1, y: 1, z: 0.5 }))).erro,
  (await dados.listarExecucaoObra()).data.find((x) => x.guid.startsWith(quinta.guid))?.guid,
], [null, `${quinta.guid}~p4`])
conferir('corte inválido volta com o motivo', (await dados.cortarPeca(terceira.guid, { eixo: 'x', em: [0.9995] })).erro, 'Corte muito perto da ponta da peça ou de outro corte.')
// Pedido do dono (10/12): cortar quantas vezes conseguir. O 3D mandava o clique da beira para 2% da
// ponta: o 2º clique ali (ou na altura, vendo de cima) caía em cima do 1º corte e dava erro.
{
  const beira = { x: 0.5, y: 1, z: 0.5 }
  const um = cortarEm(null, 'y', 1, beira)
  const naParteDeBaixo = cortarEm(um, 'y', 0.999, { ...beira, y: 0.999 })
  conferir('clicar na beira corta logo ao lado; clicar de novo em cima do corte corta a outra parte, sem parte de nada',
    [um.regioes.map((g) => g.y), naParteDeBaixo.regioes.map((g) => g.y), validarCorte(naParteDeBaixo)], [[[0, 0.999], [0.999, 1]], [[0, 0.998], [0.998, 0.999], [0.999, 1]], null])
}
conferir('parte fina demais não se corta mais (null, sem erro)', cortarEm({ regioes: [C([0, 0.0015], [0, 1], [0, 1]), C([0.0015, 1], [0, 1], [0, 1])] }, 'x', 0.001, { x: 0.001, y: 0.5, z: 0.5 }), null)
conferir('parte minúscula fica com 0,01% e a soma dá 100', (() => { const p = pctsDoCorte({ regioes: [C([0, 0.001], [0, 0.001], [0, 0.001]), C([0.001, 1], [0, 1], [0, 1]), C([0, 0.001], [0.001, 1], [0, 1]), C([0, 0.001], [0, 0.001], [0.001, 1])] }); return [p[0], Math.round(p.reduce((s, x) => s + x, 0) * 100) / 100, validarDivisao(p)] })(), [0.01, 100, null])
{
  // 200 cortes seguidos em qualquer direção, clicando em qualquer lugar (inclusive na beira): nenhum dá erro.
  const peca = (await dados.obterModeloIfc()).data.elementos.find((e) => e.tipo === 'laje' && !e.parte && ![terceira, quarta, quinta, outra].some((x) => x?.guid === e.guid))
  let semente = 7
  const sorte = () => { semente = (semente * 16807) % 2147483647; return semente / 2147483647 }
  const erros = []
  let atual = null
  for (let i = 0; i < 200; i++) {
    const eixo = ['x', 'y', 'z'][i % 3]
    const ponto = { x: sorte(), y: sorte(), z: sorte() }
    if (i % 10 === 0) ponto[eixo] = i % 20 ? 1 : 0 // na beira
    const corte = cortarEm(atual, eixo, ponto[eixo], ponto)
    if (!corte) continue
    const r = await dados.cortarPeca(peca.guid, corte)
    if (r.erro) erros.push(r.erro)
    else atual = corte
  }
  if (erros.length) console.log(erros.slice(0, 3), peca)
  conferir('200 cortes seguidos sem erro, até 201 partes', [erros, (await dados.obterDadosDasPecas()).data[peca.guid].partes.length > 150, guidValido(`${peca.guid}~p201`)], [[], true, true])
}
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data)
conferir('a equipe de campo não divide', (await dados.dividirPeca(outra.guid, [50, 50])).erro, 'Só o engenheiro edita os dados das peças.')

console.log(`${ok}/${tot} — divisão de peças`)
process.exit(ok === tot ? 0 : 1)
