// Leitor de IFC e orçamento 4D, com o IFC de exemplo e um IFC mínimo escrito à mão.
import fs from 'node:fs'
import { lerIfc, lerArgumentos, escolherQuantidade } from '../src/lib/ifc.js'
import { montarOrcamento4D, precosPadrao, indiceDoTerreo } from '../src/lib/orcamento4d.js'
import { CONJUNTO_APP, chaveParametro, estaVisivel, pavimentosEmOrdem, pavimentosNaVista, fichaDoElemento, formatarParametro, parametrosComEdicoes, parametrosDoElemento, validarParametro } from '../src/lib/modelo3d.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}
function falha(fn) { try { fn(); return null } catch (e) { return e.message } }

// Argumentos: texto com vírgula, parêntese e aspas, acento codificado, lista, vazio, enum, tipado
conferir('lê argumentos difíceis', lerArgumentos("('a, (b)','d''Ávila','\\X2\\00E9\\X0\\',(#1,#2),$,.T.,IFCLABEL('x'),2.5)"),
  ['a, (b)', "d'Ávila", 'é', ['#1', '#2'], null, 'T', 'x', 2.5])

// IFC de exemplo
const modelo = lerIfc(fs.readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'))
const conta = (tipo) => modelo.elementos.filter((e) => e.tipo === tipo).length
conferir('nome do projeto com acento', modelo.projeto, 'Edifício Exemplo (fictício)')
conferir('pavimentos em ordem de altura', modelo.pavimentos.map((p) => p.nome), ['Térreo', '1º Pavimento', '2º Pavimento', '3º Pavimento'])
conferir('conta pilares, paredes e janelas', [conta('pilar'), conta('parede'), conta('janela')], [24, 24, 16])
conferir('escada conta só os lances, não a escada inteira', conta('escada'), 2)
conferir('lances de escada herdam o pavimento da escada', modelo.elementos.filter((e) => e.tipo === 'escada').every((e) => e.pavimentoId === modelo.pavimentos[0].id), true)
conferir('pilar pega o volume líquido (Net), não o bruto', modelo.elementos.find((e) => e.tipo === 'pilar').volume, 0.252)
conferir('parede pega a área lateral líquida', modelo.elementos.find((e) => e.tipo === 'parede').area, 12.4)
conferir('guarda-corpo solto fica sem pavimento', modelo.elementos.find((e) => e.tipo === 'guarda_corpo').pavimentoId, null)

const orc = montarOrcamento4D({ modelo, precos: precosPadrao() })
conferir('total do exemplo com preços padrão', orc.total, 193212)
conferir('pavimento tipo: 45.920', orc.pavimentos.find((p) => p.nome === '1º Pavimento').total, 45920)
conferir('parede sem quantidade não entra no valor e é avisada', orc.semQuantidade, 1)
conferir('elemento sem pavimento vira uma linha própria', orc.pavimentos.at(-1).nome, 'Sem pavimento no IFC')
conferir('preço zero zera aquele tipo', montarOrcamento4D({ modelo, precos: { ...precosPadrao(), janela: 0 } }).total, 193212 - 16 * 1600)
conferir('preço apagado (NaN) conta como zero, sem quebrar a conta', montarOrcamento4D({ modelo, precos: { ...precosPadrao(), porta: NaN } }).total, 193212 - 8 * 1200)

// 4D: o custo cai no mês em que a última frente do pavimento termina
const pavimentosObra = [0, 1, 2, 3].map((o) => ({ id: `p${o}`, ordem: o }))
const frentesObra = [
  { pavimento_id: 'p0', fim_previsto: '2026-12-10' }, { pavimento_id: 'p0', fim_previsto: '2027-01-05' },
  { pavimento_id: 'p1', fim_previsto: '2027-01-20' }, { pavimento_id: 'p2', fim_previsto: '2027-02-15' },
]
const o4d = montarOrcamento4D({ modelo, precos: precosPadrao(), pavimentosObra, frentesObra })
conferir('térreo cai no mês da última frente dele', o4d.pavimentos[0].mes, '2027-01')
conferir('soma por mês e o que não tem data no fim', o4d.porMes.map((m) => [m.mes, m.valor]),
  [['2027-01', 50330 + 45920], ['2027-02', 45920], ['sem_data', 44742 + 6300]])
conferir('a soma por mês bate com o total', o4d.porMes.reduce((s, m) => s + m.valor, 0), o4d.total)

// Arquivos que não servem
conferir('recusa arquivo que não é IFC', falha(() => lerIfc('isto não é um ifc')), 'Este arquivo não parece um IFC (o texto não começa com ISO-10303-21).')
const minimo = "ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\n#1=IFCBUILDINGSTOREY('g',$,'T\\X2\\00E9\\X0\\rreo',$,$,$,$,$,.ELEMENT.,0.);\n#2=IFCDOOR('g',$,'Porta;principal',$,$,$,$,$,$,$,$,$,$);\n#3=IFCRELCONTAINEDINSPATIALSTRUCTURE('g',$,$,$,(#2),#1);\nENDSEC;\nEND-ISO-10303-21;"
const m2 = lerIfc(minimo)
conferir('IFC mínimo: porta no térreo, com ponto e vírgula no nome', [m2.elementos[0].nome, m2.elementos[0].pavimentoId], ['Porta;principal', '#1'])
conferir('porta conta por unidade', montarOrcamento4D({ modelo: m2, precos: precosPadrao() }).total, 1200)

// Modelo 3D: o que aparece e a ficha do elemento clicado
const pavimentoDe = { '#1': 'pA', '#2': 'pB', '#3': 'pA' }
const vis = (op) => ['#1', '#2', '#3'].filter((id) => estaVisivel(id, { pavimentoDe, ...op }))
conferir('sem filtro, tudo aparece', vis({}), ['#1', '#2', '#3'])
conferir('filtro de pavimento', vis({ pavimentoId: 'pA' }), ['#1', '#3'])
conferir('esconder tira só o escondido', vis({ escondidos: new Set(['#3']) }), ['#1', '#2'])
conferir('isolar mostra só o isolado', vis({ isolados: new Set(['#2']) }), ['#2'])
conferir('isolar vazio não esconde nada', vis({ isolados: new Set() }), ['#1', '#2', '#3'])
conferir('isolado em outro pavimento some com o filtro', vis({ isolados: new Set(['#2']), pavimentoId: 'pA' }), [])
const pilar = modelo.elementos.find((e) => e.tipo === 'pilar')
conferir('ficha do pilar com valor', fichaDoElemento(pilar, { precos: precosPadrao(), nomePavimento: 'Térreo', verValores: true }),
  { nome: 'P1', tipo: 'Pilares', classe: 'IFCCOLUMN', pavimento: 'Térreo', quantidade: '0,252 m³', valor: 466 })
conferir('ficha sem permissão de valor', fichaDoElemento(pilar, { precos: precosPadrao(), nomePavimento: 'Térreo', verValores: false }).valor, null)
const paredeSemQtd = modelo.elementos.find((e) => e.tipo === 'parede' && e.area == null)
conferir('ficha de parede sem quantidade', fichaDoElemento(paredeSemQtd, { precos: precosPadrao(), verValores: true }).quantidade, 'Sem quantidade no IFC')
conferir('peça fora do orçamento não tem ficha', fichaDoElemento(null, {}), null)

// Parâmetros do elemento clicado: todas as quantidades e propriedades, da peça e do tipo
const paramPilar = modelo.parametros[pilar.id]
conferir('pilar traz o tipo', paramPilar.tipo, 'Pilar 30x30 C30')
conferir('pilar traz os três conjuntos', paramPilar.conjuntos.map((c) => c.nome), ['Qto_ColumnBaseQuantities', 'Pset_ColumnCommon', 'Dados do concreto (do tipo)'])
conferir('pilar traz as 5 quantidades', paramPilar.conjuntos[0].itens.map((i) => i.nome), ['NetVolume', 'GrossVolume', 'Length', 'CrossSectionArea', 'OuterSurfaceArea'])
conferir('identificação com GlobalId e nome', paramPilar.atributos.map((a) => a.nome), ['GlobalId', 'Nome'])
const telaPilar = parametrosDoElemento(paramPilar)
conferir('quantidade traduzida e com unidade', telaPilar.conjuntos[0].itens[0], { nome: 'Volume líquido', original: 'NetVolume', valor: '0,252 m³' })
conferir('área com unidade', telaPilar.conjuntos[0].itens[3].valor, '0,09 m²')
conferir('verdadeiro vira Sim', telaPilar.conjuntos[1].itens.find((i) => i.original === 'LoadBearing').valor, 'Sim')
conferir('nome fora da lista fica como veio', telaPilar.conjuntos[2].itens[0], { nome: 'Classe', original: null, valor: 'C30' })
conferir('quantidades vêm antes das propriedades', parametrosDoElemento({ tipo: null, atributos: [], conjuntos: [{ nome: 'P', origem: 'propriedades', itens: [] }, { nome: 'Q', origem: 'quantidades', itens: [] }] }).conjuntos.map((c) => c.nome), ['Q', 'P'])
conferir('parede sem Qto ainda tem ficha (só o Pset)', modelo.parametros[paredeSemQtd.id].conjuntos.map((c) => c.nome), ['Pset_WallCommon'])
conferir('valor vazio vira travessão', formatarParametro({ valor: null }), '—')
conferir('peça sem nada no IFC não tem ficha', parametrosDoElemento(undefined), null)
const conjuntoEmLista = lerIfc("ISO-10303-21;\nDATA;\n#1=IFCWALL('g',$,'W',$,$,$,$,$,$);\n#2=IFCPROPERTYSINGLEVALUE('A',$,IFCLABEL('x'),$);\n#3=IFCPROPERTYSET('g',$,'S1',$,(#2));\n#4=IFCPROPERTYSET('g',$,'S2',$,(#2));\n#5=IFCRELDEFINESBYPROPERTIES('g',$,$,$,(#1),(#3,#4));\nENDSEC;")
conferir('IFC4 com lista de conjuntos numa relação só', conjuntoEmLista.parametros['#1'].conjuntos.map((c) => c.nome), ['S1', 'S2'])

// ── Erros de conta achados na revisão de 27/11 ──
const ifc = (linhas) => `ISO-10303-21;\nDATA;\n${linhas.join('\n')}\nENDSEC;`
const qto = (id, classe, nome, valor) => `#${id}=${classe}('${nome}',$,$,${valor},$);`

// 1. Parede cobrada pela área lateral, mesmo com a área em planta vindo antes
const paredeRevit = lerIfc(ifc([
  "#1=IFCWALL('g',$,'Parede',$,$,$,$,$,$);",
  qto(2, 'IFCQUANTITYAREA', 'NetFootprintArea', 0.7), qto(3, 'IFCQUANTITYAREA', 'NetSideArea', 12.4), qto(4, 'IFCQUANTITYAREA', 'GrossSideArea', 14),
  "#5=IFCELEMENTQUANTITY('g',$,'Qto_WallBaseQuantities',$,$,(#2,#3,#4));",
  "#6=IFCRELDEFINESBYPROPERTIES('g',$,$,$,(#1),#5);",
]))
conferir('parede usa a área lateral, não a área em planta', paredeRevit.elementos[0].area, 12.4)
conferir('quantidade com nome próprio vale se for a única', escolherQuantidade([{ nome: 'Volume', medida: 'volume', valor: 2 }], 'volume'), 2)
conferir('duas quantidades com nome próprio: não chuta', escolherQuantidade([{ nome: 'A', medida: 'volume', valor: 2 }, { nome: 'B', medida: 'volume', valor: 3 }], 'volume'), null)
conferir('Width e Height não viram comprimento', escolherQuantidade([{ nome: 'Width', medida: 'comprimento', valor: 0.14 }, { nome: 'Height', medida: 'comprimento', valor: 2.8 }], 'comprimento'), null)

// 2. IFC4 com lista de conjuntos: as quantidades entram no orçamento, não só na ficha
const pilarIfc4 = lerIfc(ifc([
  "#1=IFCCOLUMN('g',$,'P1',$,$,$,$,$,$);",
  qto(2, 'IFCQUANTITYVOLUME', 'NetVolume', 0.252),
  "#3=IFCELEMENTQUANTITY('g',$,'Qto_ColumnBaseQuantities',$,$,(#2));",
  "#4=IFCPROPERTYSET('g',$,'Pset_ColumnCommon',$,());",
  "#5=IFCRELDEFINESBYPROPERTIES('g',$,$,$,(#1),(#4,#3));",
]))
conferir('IFC4 com lista: volume entra no orçamento', pilarIfc4.elementos[0].volume, 0.252)
conferir('IFC4 com lista: e o orçamento soma', montarOrcamento4D({ modelo: pilarIfc4, precos: precosPadrao() }).total, Math.round(0.252 * 1850))

// 3. Unidades: milímetro, pé e unidade própria da quantidade
const emMm = lerIfc(ifc([
  "#90=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);", "#91=IFCUNITASSIGNMENT((#90));",
  "#10=IFCBUILDINGSTOREY('g',$,'1',$,$,$,$,$,.ELEMENT.,3000.);",
  "#1=IFCCOLUMN('g',$,'P1',$,$,$,$,$,$);",
  qto(2, 'IFCQUANTITYVOLUME', 'NetVolume', 252000000), qto(3, 'IFCQUANTITYLENGTH', 'Length', 2760),
  "#4=IFCELEMENTQUANTITY('g',$,'Qto',$,$,(#2,#3));", "#5=IFCRELDEFINESBYPROPERTIES('g',$,$,$,(#1),#4);",
]))
conferir('arquivo em mm: volume vira m³', emMm.elementos[0].volume, 0.252)
conferir('arquivo em mm: a ficha mostra em m', emMm.parametros['#1'].conjuntos[0].itens[1].valor, 2.76)
conferir('arquivo em mm: altura do pavimento em m', emMm.pavimentos[0].elevacao, 3)
const mmComVolumeEmM3 = lerIfc(ifc([
  "#90=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);", "#92=IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.);", "#91=IFCUNITASSIGNMENT((#90,#92));",
  "#1=IFCCOLUMN('g',$,'P1',$,$,$,$,$,$);", qto(2, 'IFCQUANTITYVOLUME', 'NetVolume', 0.252),
  "#4=IFCELEMENTQUANTITY('g',$,'Qto',$,$,(#2));", "#5=IFCRELDEFINESBYPROPERTIES('g',$,$,$,(#1),#4);",
]))
conferir('comprimento em mm mas volume declarado em m³ (como o Revit faz)', mmComVolumeEmM3.elementos[0].volume, 0.252)
const emPes = lerIfc(ifc([
  "#80=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);", "#81=IFCMEASUREWITHUNIT(IFCLENGTHMEASURE(0.3048),#80);",
  "#82=IFCDIMENSIONALEXPONENTS(1,0,0,0,0,0,0);", "#83=IFCCONVERSIONBASEDUNIT(#82,.LENGTHUNIT.,'FOOT',#81);", "#91=IFCUNITASSIGNMENT((#83));",
  "#1=IFCRAILING('g',$,'GC',$,$,$,$,$,$);", qto(2, 'IFCQUANTITYLENGTH', 'Length', 10),
  "#4=IFCELEMENTQUANTITY('g',$,'Qto',$,$,(#2));", "#5=IFCRELDEFINESBYPROPERTIES('g',$,$,$,(#1),#4);",
]))
conferir('arquivo em pés: comprimento vira metro', emPes.elementos[0].comprimento, 3.048)

// 4. Subsolo: os pavimentos são contados a partir do térreo
const comSubsolo = { pavimentos: [{ id: 's', nome: 'Subsolo', elevacao: -3 }, { id: 't', nome: 'Térreo', elevacao: 0 }, { id: 'p1', nome: '1º', elevacao: 3 }], elementos: [] }
conferir('térreo achado pelo nome', indiceDoTerreo(comSubsolo.pavimentos), 1)
conferir('sem o nome, o térreo é o mais perto da altura zero', indiceDoTerreo([{ nome: 'N1', elevacao: -3.2 }, { nome: 'N2', elevacao: 0.1 }, { nome: 'N3', elevacao: 3 }]), 1)
const mesesSubsolo = montarOrcamento4D({ modelo: comSubsolo, precos: precosPadrao(), pavimentosObra: [{ id: 'o0', ordem: 0 }, { id: 'o1', ordem: 1 }],
  frentesObra: [{ pavimento_id: 'o0', fim_previsto: '2027-01-10' }, { pavimento_id: 'o1', fim_previsto: '2027-02-10' }] }).pavimentos.map((p) => [p.nome, p.mes])
conferir('com subsolo, térreo e 1º caem nos meses certos', mesesSubsolo, [['Subsolo', null], ['Térreo', '2027-01'], ['1º', '2027-02']])

// Parâmetros editados e acrescentados no app
const grupos = [{ nome: 'Pset_ColumnCommon', origem: 'propriedades', itens: [{ nome: 'Estrutural', original: 'LoadBearing', valor: 'Sim' }, { nome: 'Marca', original: null, valor: 'P1' }] }]
const editados = parametrosComEdicoes(grupos, { [chaveParametro('Pset_ColumnCommon', 'Marca')]: 'P1-A', [chaveParametro(CONJUNTO_APP, 'Fck')]: '30 MPa', [chaveParametro(CONJUNTO_APP, 'Cobrimento')]: '3 cm' })
conferir('dado do IFC não se altera: correção antiga de parâmetro do IFC é ignorada', editados[0].itens.map((i) => [i.nome, i.valor, i.editado, i.valorIfc]), [['Estrutural', 'Sim', false, 'Sim'], ['Marca', 'P1', false, 'P1']])
conferir('a chave usa o nome original do IFC', editados[0].itens[0].chave, 'Pset_ColumnCommon::LoadBearing')
conferir('acrescentados num grupo próprio, em ordem', [editados[1].nome, editados[1].itens.map((i) => [i.nome, i.valor])], [CONJUNTO_APP, [['Cobrimento', '3 cm'], ['Fck', '30 MPa']]])
conferir('sem edição, sem grupo novo', parametrosComEdicoes(grupos).length, 1)
conferir('parâmetro sem nome ou com "::" é recusado', [validarParametro({ nome: ' ', valor: 'x' }), validarParametro({ nome: 'a::b', valor: '' }), validarParametro({ nome: 'Fck', valor: '30' })], ['Dê um nome ao parâmetro.', 'O nome do parâmetro não pode ter "::".', null])

// Camada de dados: parâmetros e medidas da peça
const dadosP = await import('../src/lib/dados.js')
const pecaP = modelo.elementos.find((e) => e.guid).guid
dadosP.definirUsuarioAtual((await dadosP.entrarComoDemo('engenheiro')).data); dadosP.definirObraAtual('o1')
conferir('medida de peça fora do modelo é recusada', (await dadosP.salvarMedidaPeca(pecaP, 'm²', '1')).erro, 'Peça não encontrada no modelo da obra.')
await dadosP.importarIfc(fs.readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'), 'exemplo.ifc')
dadosP.definirUsuarioAtual((await dadosP.entrarComoDemo('campo')).data)
conferir('equipe de campo não edita parâmetro', (await dadosP.salvarParametroPeca(pecaP, { conjunto: CONJUNTO_APP, nome: 'Fck', valor: '30' })).erro, 'Só o engenheiro edita os dados das peças.')
dadosP.definirUsuarioAtual((await dadosP.entrarComoDemo('engenheiro')).data)
conferir('acrescenta parâmetro na peça', (await dadosP.salvarParametroPeca(pecaP, { conjunto: CONJUNTO_APP, nome: ' Fck ', valor: '30 MPa' })).data[pecaP].parametros, { [`${CONJUNTO_APP}::Fck`]: '30 MPa' })
conferir('parâmetro do IFC não se altera na camada de dados', (await dadosP.salvarParametroPeca(pecaP, { conjunto: 'Pset_ColumnCommon', nome: 'Marca', valor: 'P1-A' })).erro, 'Dado do IFC não pode ser alterado. Acrescente um parâmetro novo, se precisar.')
conferir('parâmetro sem nome é recusado', (await dadosP.salvarParametroPeca(pecaP, { conjunto: CONJUNTO_APP, nome: '', valor: '1' })).erro, 'Dê um nome ao parâmetro.')
conferir('volume do IFC não se altera', (await dadosP.salvarMedidaPeca(pecaP, 'm³', '2,5')).erro, 'Volume vem do IFC e não pode ser alterado.')
conferir('medida que o IFC não traz (área do pilar) fica na peça', (await dadosP.salvarMedidaPeca(pecaP, 'm²', '2,5')).data[pecaP].medidas, { area: 2.5 })
conferir('apagar tudo some com a peça', [(await dadosP.salvarParametroPeca(pecaP, { conjunto: CONJUNTO_APP, nome: 'Fck', valor: null })).data[pecaP].parametros, (await dadosP.salvarMedidaPeca(pecaP, 'm²', '')).data[pecaP]], [{}, undefined])
dadosP.definirObraAtual('o2')
conferir('outra obra não vê as edições', (await dadosP.obterDadosDasPecas()).data, {})
dadosP.definirObraAtual('o1')

// Classes que o Revit exporta: reconhecidas; o que não é obra não conta; o resto aparece em semTipo
const revit = `ISO-10303-21;
DATA;
#1=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);
#2=IFCUNITASSIGNMENT((#1));
#3=IFCPROJECT('aaaaaaaaaaaaaaaaaaaaaa',$,'Revit',$,$,$,$,$,#2);
#4=IFCBUILDINGSTOREY('bbbbbbbbbbbbbbbbbbbbbb',$,'T\\X2\\00E9\\X0\\rreo',$,$,$,$,$,.ELEMENT.,0.);
#5=IFCCOLUMNSTANDARDCASE('cccccccccccccccccccccc',$,'P1',$,$,$,$,$);
#6=IFCBEAMSTANDARDCASE('dddddddddddddddddddddd',$,'V1',$,$,$,$,$);
#7=IFCSLABSTANDARDCASE('eeeeeeeeeeeeeeeeeeeeee',$,'L1',$,$,$,$,$,$);
#8=IFCBUILDINGELEMENTPROXY('ffffffffffffffffffffff',$,'Familia generica',$,$,$,$,$,$);
#9=IFCPILE('gggggggggggggggggggggg',$,'E1',$,$,$,$,$,$,$);
#10=IFCSPACE('hhhhhhhhhhhhhhhhhhhhhh',$,'Sala',$,$,$,$,$,$,$,$);
#11=IFCFLOWTERMINAL('iiiiiiiiiiiiiiiiiiiiii',$,'Tomada',$,$,$,$,$);
#12=IFCRELCONTAINEDINSPATIALSTRUCTURE('jjjjjjjjjjjjjjjjjjjjjj',$,$,$,(#5,#6,#7,#8,#9,#10,#11),#4);
ENDSEC;
END-ISO-10303-21;`
const mRevit = lerIfc(revit)
conferir('Revit: STANDARDCASE, estaca e família genérica viram peças com tipo e pavimento', mRevit.elementos.map((e) => [e.nome, e.tipo, Boolean(e.pavimentoId), Boolean(e.guid)]),
  [['P1', 'pilar', true, true], ['V1', 'viga', true, true], ['L1', 'laje', true, true], ['Familia generica', 'outro', true, true], ['E1', 'fundacao', true, true]])
conferir('o que não é obra (sala) não conta; instalação aparece como sem tipo', mRevit.semTipo, { IFCFLOWTERMINAL: 1 })
conferir('IFC de exemplo: nada sem tipo', modelo.semTipo, {})

conferir('acento em Latin-1 (\\X\\ e \\S\\) nos nomes', lerArgumentos("('PAVIMENTO T\\X\\C9RREO','T\\S\\irreo','\\X2\\00E9\\X0\\')"), ['PAVIMENTO TÉRREO', 'Térreo', 'é'])

// Vista por andar
const pavs = [{ id: 'a', nome: '2º', elevacao: 5.76 }, { id: 'b', nome: 'Térreo', elevacao: 0 }, { id: 'c', nome: '1º', elevacao: 2.88 }, { id: 'd', nome: 'Sem altura' }]
conferir('andares de baixo para cima', pavimentosEmOrdem(pavs).map((p) => p.id), ['b', 'd', 'c', 'a'])
conferir('só o andar / até o andar / prédio inteiro', [[...pavimentosNaVista(pavs, 'c', 'so')], [...pavimentosNaVista(pavs, 'c', 'ate')].sort(), pavimentosNaVista(pavs, '', 'so'), pavimentosNaVista(pavs, 'x', 'so')], [['c'], ['b', 'c'], null, null])

console.log(`${ok}/${tot} — leitor de IFC, orçamento 4D e modelo 3D`)
process.exit(ok === tot ? 0 : 1)
