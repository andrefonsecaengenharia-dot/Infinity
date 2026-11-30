// Vários IFCs na mesma obra: ids sem colisão, pavimentos juntos, estrutura sem contar em dobro.
import { readFileSync } from 'node:fs'
import { adivinharDisciplina, juntarModelos, modeloDaPeca, prefixoDo } from '../src/lib/federacao.js'
import { lerIfc } from '../src/lib/ifc.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const exemplo = lerIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'))
// "TQS" fictício: só estrutura, pavimentos com nomes escritos de outro jeito e um pavimento novo
const tqs = lerIfc(`ISO-10303-21;
DATA;
#1=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);
#2=IFCUNITASSIGNMENT((#1));
#3=IFCPROJECT('aaaaaaaaaaaaaaaaaaaaaa',$,'Estrutura (ficticia)',$,$,$,$,$,#2);
#4=IFCBUILDINGSTOREY('bbbbbbbbbbbbbbbbbbbbbb',$,'TERREO',$,$,$,$,$,.ELEMENT.,0.);
#5=IFCBUILDINGSTOREY('cccccccccccccccccccccc',$,'Fundacao',$,$,$,$,$,.ELEMENT.,-1.5);
#6=IFCCOLUMN('dddddddddddddddddddddd',$,'P1',$,$,$,$,$,$);
#7=IFCSLAB('eeeeeeeeeeeeeeeeeeeeee',$,'L1',$,$,$,$,$,$);
#8=IFCFOOTING('ffffffffffffffffffffff',$,'S1',$,$,$,$,$,$);
#9=IFCRELCONTAINEDINSPATIALSTRUCTURE('gggggggggggggggggggggg',$,$,$,(#6,#7),#4);
#10=IFCRELCONTAINEDINSPATIALSTRUCTURE('hhhhhhhhhhhhhhhhhhhhhh',$,$,$,(#8),#5);
ENDSEC;
END-ISO-10303-21;`)

conferir('prefixo: o primeiro arquivo mantém os ids; os outros ganham o do arquivo', [prefixoDo('m1'), prefixoDo('m2'), modeloDaPeca('#12'), modeloDaPeca('m2#12')], ['', 'm2', 'm1', 'm2'])
conferir('disciplina pelo nome e pelo conteúdo', [adivinharDisciplina('Infinity_TQS.ifc', exemplo), adivinharDisciplina('ARQ-torre.ifc', tqs), adivinharDisciplina('modelo.ifc', tqs), adivinharDisciplina('modelo.ifc', exemplo)], ['estrutura', 'arquitetura', 'estrutura', 'arquitetura'])

const so = juntarModelos([{ id: 'm1', arquivo: 'arq.ifc', disciplina: 'arquitetura', modelo: exemplo }])
conferir('um arquivo só: nada muda', [so.elementos.length, so.elementos[0].id, so.pavimentos.length, so.soDesenho.length], [exemplo.elementos.length, exemplo.elementos[0].id, exemplo.pavimentos.length, 0])

const j = juntarModelos([
  { id: 'm1', arquivo: 'arq.ifc', disciplina: 'arquitetura', modelo: exemplo },
  { id: 'm2', arquivo: 'tqs.ifc', disciplina: 'estrutura', modelo: tqs },
])
const estruturaisArq = exemplo.elementos.filter((e) => ['pilar', 'viga', 'laje', 'fundacao', 'escada'].includes(e.tipo)).length
conferir('estrutura da arquitetura fica só no desenho; a do TQS conta', [j.soDesenho.length, j.elementos.filter((e) => e.modeloId === 'm2').map((e) => [e.id, e.tipo])], [estruturaisArq, [['m2#6', 'pilar'], ['m2#7', 'laje'], ['m2#8', 'fundacao']]])
const terreo = j.pavimentos.find((p) => p.nome === 'Térreo')
conferir('"TERREO" do TQS é o mesmo "Térreo"; "Fundacao" vira pavimento novo', [j.elementos.find((e) => e.id === 'm2#6').pavimentoId === terreo.id, j.pavimentos.length, j.pavimentos.at(-1).id, j.elementos.find((e) => e.id === 'm2#8').pavimentoId], [true, exemplo.pavimentos.length + 1, 'm2#5', 'm2#5'])
conferir('resumo de cada arquivo', j.modelos.map((m) => [m.id, m.disciplina, m.prefixo, m.pecas, m.desenho]), [['m1', 'arquitetura', '', exemplo.elementos.length - estruturaisArq, estruturaisArq], ['m2', 'estrutura', 'm2', 3, 0]])
const semEstrutura = juntarModelos([{ id: 'm1', arquivo: 'a.ifc', disciplina: 'arquitetura', modelo: exemplo }, { id: 'm2', arquivo: 'b.ifc', disciplina: 'outra', modelo: tqs }])
conferir('sem arquivo de Estrutura, nada fica só no desenho', semEstrutura.soDesenho.length, 0)
conferir('nenhum arquivo, nenhum modelo', juntarModelos([]), null)

// Camada de dados
const dados = await import('../src/lib/dados.js')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data); dados.definirObraAtual('o2')
const textoExemplo = readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8')
await dados.importarIfc(textoExemplo, 'arquitetura.ifc')
const textoTqs = `ISO-10303-21;\nDATA;\n#1=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);\n#2=IFCUNITASSIGNMENT((#1));\n#3=IFCPROJECT('aaaaaaaaaaaaaaaaaaaaaa',$,'E',$,$,$,$,$,#2);\n#4=IFCBUILDINGSTOREY('bbbbbbbbbbbbbbbbbbbbbb',$,'TERREO',$,$,$,$,$,.ELEMENT.,0.);\n#6=IFCCOLUMN('dddddddddddddddddddddd',$,'P1',$,$,$,$,$,$);\n#9=IFCRELCONTAINEDINSPATIALSTRUCTURE('gggggggggggggggggggggg',$,$,$,(#6),#4);\nENDSEC;\nEND-ISO-10303-21;`
const r2 = await dados.importarIfc(textoTqs, 'Infinity-TQS.ifc', { acrescentar: true })
conferir('acrescentar um IFC junta os dois e adivinha a disciplina', [r2.erro, r2.data.modelos.map((m) => [m.id, m.disciplina])], [null, [['m1', 'arquitetura'], ['m2', 'estrutura']]])
conferir('o 3D recebe os dois textos com o prefixo de cada um', (await dados.obterArquivoIfc()).data.map((a) => a.prefixo), ['', 'm2'])
conferir('mudar a disciplina refaz a junção', (await dados.definirDisciplinaIfc('m2', 'outra')).data.soDesenho.length, 0)
conferir('remover um arquivo deixa o outro', (await dados.removerIfc('m1')).data.modelos.map((m) => m.id), ['m2'])
conferir('disciplina inválida é recusada', (await dados.definirDisciplinaIfc('m2', 'x')).erro, 'Escolha Arquitetura, Estrutura ou Outra.')
conferir('carregar sem acrescentar troca todos', (await dados.importarIfc(textoExemplo, 'novo.ifc')).data.modelos.map((m) => [m.id, m.arquivo]), [['m1', 'novo.ifc']])
dados.definirObraAtual('o1')

console.log(`${ok}/${tot} — vários IFCs na mesma obra`)
process.exit(ok === tot ? 0 : 1)
