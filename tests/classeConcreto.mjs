// Classe do concreto (C40, C50…) lida do IFC e o volume de concreto por classe.
import { lerIfc } from '../src/lib/ifc.js'
import { classeDaPeca, classeDoValor, htmlConcretoPorClasse, SEM_CLASSE, volumePorClasse, volumePorClasseEAndar } from '../src/lib/classeConcreto.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

conferir('lê a classe no texto', ['C40', 'Concreto C 50', 'C30/37', 'Concreto Estrutural C-25', 'Aço CA50', 'PVC100', 'Concreto'].map((v) => classeDoValor(v)), ['C40', 'C50', 'C30', 'C25', null, null, null])
conferir('fck em número, em MPa e em Pa', [classeDoValor(40, 'fck'), classeDoValor('35 MPa', 'Resistência'), classeDoValor(50000000, 'CompressiveStrength'), classeDoValor(40, 'Altura')], ['C40', 'C35', 'C50', null])

// Um IFC mínimo (fictício): pilar com material "Concreto C40", viga com fck no Pset, laje
// com material do tipo (C50 com as propriedades do material), parede de concreto C40 (não entra) e pilar sem nada.
const ifc = `ISO-10303-21;
HEADER;ENDSEC;
DATA;
#1=IFCPROJECT('0000000000000000000001',$,'Obra teste',$,$,$,$,$,$);
#2=IFCBUILDINGSTOREY('0000000000000000000002',$,'Térreo',$,$,$,$,$,.ELEMENT.,0.);
#10=IFCCOLUMN('0000000000000000000010',$,'P1',$,$,$,$,$,$);
#11=IFCBEAM('0000000000000000000011',$,'V1',$,$,$,$,$,$);
#12=IFCSLAB('0000000000000000000012',$,'L1',$,$,$,$,$,$);
#13=IFCWALL('0000000000000000000013',$,'PAR1',$,$,$,$,$,$);
#14=IFCCOLUMN('0000000000000000000014',$,'P2',$,$,$,$,$,$);
#20=IFCRELCONTAINEDINSPATIALSTRUCTURE('0000000000000000000020',$,$,$,(#10,#11,#12,#13,#14),#2);
#30=IFCMATERIAL('Concreto C40',$,'Concrete');
#31=IFCRELASSOCIATESMATERIAL('0000000000000000000031',$,$,$,(#10,#13),#30);
#40=IFCPROPERTYSINGLEVALUE('fck',$,IFCPRESSUREMEASURE(30.),$);
#41=IFCPROPERTYSET('0000000000000000000041',$,'Dados TQS',$,(#40));
#42=IFCRELDEFINESBYPROPERTIES('0000000000000000000042',$,$,$,(#11),#41);
#50=IFCSLABTYPE('0000000000000000000050',$,'Laje 12',$,$,$,$,$,$,.FLOOR.);
#51=IFCRELDEFINESBYTYPE('0000000000000000000051',$,$,$,(#12),#50);
#52=IFCMATERIAL('Concreto estrutural',$,$);
#53=IFCMATERIALLAYER(#52,0.12,$,$,$,$,$);
#54=IFCMATERIALLAYERSET((#53),'Laje',$);
#55=IFCRELASSOCIATESMATERIAL('0000000000000000000055',$,$,$,(#50),#54);
#56=IFCPROPERTYSINGLEVALUE('CompressiveStrength',$,IFCPRESSUREMEASURE(50000000.),$);
#57=IFCMATERIALPROPERTIES('Pset_MaterialConcrete',$,(#56),#52);
#60=IFCQUANTITYVOLUME('NetVolume',$,$,1.2,$);
#61=IFCELEMENTQUANTITY('0000000000000000000061',$,'Qto',$,$,(#60));
#62=IFCRELDEFINESBYPROPERTIES('0000000000000000000062',$,$,$,(#10),#61);
#63=IFCQUANTITYVOLUME('NetVolume',$,$,0.8,$);
#64=IFCELEMENTQUANTITY('0000000000000000000064',$,'Qto',$,$,(#63));
#65=IFCRELDEFINESBYPROPERTIES('0000000000000000000065',$,$,$,(#11),#64);
#66=IFCQUANTITYVOLUME('NetVolume',$,$,3.5,$);
#67=IFCELEMENTQUANTITY('0000000000000000000067',$,'Qto',$,$,(#66));
#68=IFCRELDEFINESBYPROPERTIES('0000000000000000000068',$,$,$,(#12,#14),#67);
ENDSEC;
END-ISO-10303-21;`
const m = lerIfc(ifc)
const por = Object.fromEntries(m.elementos.map((e) => [e.nome, e]))
const classe = (e) => classeDaPeca(e, m.parametros[e.id])
conferir('material da peça e do tipo vira atributo "Material"', [por.P1.materiais.map((x) => x.nome), por.L1.materiais.map((x) => x.nome), m.parametros[por.P1.id].atributos.find((a) => a.nome === 'Material')?.valor], [['Concreto C40'], ['Concreto estrutural'], 'Concreto C40'])
conferir('classe pelo material, pelo fck do Pset e pela propriedade do material', ['P1', 'V1', 'L1', 'P2'].map((n) => classe(por[n])), ['C40', 'C30', 'C50', null])
conferir('a classe do IFC não se altera: o digitado só vale sem classe no IFC', [classeDaPeca(por.P1, m.parametros[por.P1.id], { 'Concreto::Classe do concreto': 'C45' }), classeDaPeca(por.P2, m.parametros[por.P2.id], { 'Concreto::Classe do concreto': 'C45' })], ['C40', 'C45'])
const v = volumePorClasse(m.elementos, classe)
conferir('m³ por classe, só peças de concreto, sem classe no fim', [v.classes.map((g) => [g.classe, g.volume, g.pecas]), v.total], [[['C30', 0.8, 1], ['C40', 1.2, 1], ['C50', 3.5, 1], [SEM_CLASSE, 3.5, 1]], 9])
conferir('peça sem volume é contada à parte', volumePorClasse([{ tipo: 'pilar', volume: null }], () => 'C40').classes[0], { classe: 'C40', volume: 0, pecas: 1, semVolume: 1 })

const pa = volumePorClasseEAndar(m.elementos, m.pavimentos, classe)
conferir('por andar: o térreo com as quatro', pa.map((a) => [a.andar, a.classes.length, a.total]), [['Térreo', 4, 9]])
const h = htmlConcretoPorClasse({ obra: 'Obra <X>', geral: v, porAndar: pa, geradoEm: '' })
conferir('o relatório traz cada classe e o total, com o texto escapado', [h.includes('Obra &lt;X&gt;'), h.includes('C50'), h.includes('9,000 m³'), h.includes(SEM_CLASSE)], [true, true, true, true])
console.log(`${ok}/${tot} — classe do concreto`)
process.exit(ok === tot ? 0 : 1)
