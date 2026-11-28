// Quem vê o quê, e uma obra nunca mostrando dado da outra (pela camada de dados).
import { pode, podeAbrir, relatorioVisivelPara, TELAS_POR_PERFIL } from '../src/lib/permissoes.js'
import {
  definirUsuarioAtual, definirObraAtual, entrarComoDemo, listarMinhasObras, listarFrentes, listarContratos,
  listarMedicoes, listarOrcamento, listarMateriais, listarTarefas, listarRelatorios, alterarVisibilidadeRelatorio, marcarTarefa,
  importarIfc, obterModeloIfc, salvarPreco,
} from '../src/lib/dados.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// Matriz de permissões
conferir('equipe de campo não vê valores', pode('campo', 'ver_valores'), false)
conferir('cliente não vê valores', pode('cliente', 'ver_valores'), false)
conferir('só o engenheiro apaga', ['engenheiro', 'campo', 'cliente'].map((p) => pode(p, 'apagar')), [true, false, false])
conferir('equipe de campo não abre contratos', podeAbrir('campo', 'contratos'), false)
conferir('cliente só abre relatórios e a conta', TELAS_POR_PERFIL.cliente, ['relatorios', 'conta'])
conferir('relatório não liberado some para o cliente', relatorioVisivelPara({ visivel_cliente: false }, 'cliente'), false)
conferir('perfil desconhecido não vê nada', relatorioVisivelPara({ visivel_cliente: true, visivel_campo: true }, 'xpto'), false)

// Sem login, nada sai
definirUsuarioAtual(null); definirObraAtual(null)
conferir('sem login a camada recusa', (await listarFrentes()).erro !== null, true)

// Engenheiro: duas obras, e trocar de obra troca tudo
const eng = (await entrarComoDemo('engenheiro')).data
definirUsuarioAtual(eng)
const obrasEng = (await listarMinhasObras()).data.map((o) => o.id)
conferir('engenheiro tem as duas obras', obrasEng, ['o1', 'o2'])
for (const obra of ['o1', 'o2']) {
  definirObraAtual(obra)
  const listas = await Promise.all([listarFrentes(), listarContratos(), listarMateriais(), listarTarefas(), listarRelatorios()])
  const outra = listas.flatMap((r) => r.data).filter((x) => x.obra_id !== obra).length
  conferir(`obra ${obra}: nenhuma linha da outra obra`, outra, 0)
}
definirObraAtual('o2')
conferir('obra 2 começa sem estoque (estado vazio)', (await listarMateriais()).data.length, 0)
definirObraAtual('o1')
conferir('engenheiro vê o valor das frentes', 'valor_orcado' in (await listarFrentes()).data[0], true)
const ifcMinimo = "ISO-10303-21;\nDATA;\n#1=IFCBUILDINGSTOREY('g',$,'T',$,$,$,$,$,$,0.);\n#2=IFCDOOR('g',$,'P',$,$,$,$,$,$,$,$,$,$);\n#3=IFCRELCONTAINEDINSPATIALSTRUCTURE('g',$,$,$,(#2),#1);\nENDSEC;"
conferir('engenheiro importa IFC na obra 1', (await importarIfc(ifcMinimo, 'a.ifc')).erro, null)
definirObraAtual('o2')
conferir('o IFC da obra 1 não aparece na obra 2', (await obterModeloIfc()).data, null)
conferir('preço negativo é recusado', (await salvarPreco('porta', -1)).erro !== null, true)
definirObraAtual('o1')

// Equipe de campo: só a obra 1, sem valores, só as próprias tarefas
const campo = (await entrarComoDemo('campo')).data
definirUsuarioAtual(campo); definirObraAtual('o1')
conferir('equipe de campo só tem a obra 1', (await listarMinhasObras()).data.map((o) => o.id), ['o1'])
conferir('equipe de campo recebe frentes sem valor', (await listarFrentes()).data.some((f) => 'valor_orcado' in f), false)
conferir('equipe de campo é recusada em contratos', (await listarContratos()).erro !== null, true)
conferir('equipe de campo é recusada em medições', (await listarMedicoes()).erro !== null, true)
conferir('equipe de campo é recusada no orçamento', (await listarOrcamento()).erro !== null, true)
conferir('equipe de campo não vê o IFC orçado', (await obterModeloIfc()).erro !== null, true)
conferir('equipe de campo não importa IFC', (await importarIfc(ifcMinimo, 'a.ifc')).erro !== null, true)
conferir('equipe de campo vê só as próprias tarefas', (await listarTarefas()).data.every((t) => t.responsavel_id === campo.id), true)
conferir('equipe de campo não marca tarefa de outro', (await marcarTarefa('t1', true)).erro !== null, true)
conferir('equipe de campo não libera relatório', (await alterarVisibilidadeRelatorio('r3', 'visivel_cliente', true)).erro !== null, true)
conferir('equipe de campo não vê o relatório de medições', (await listarRelatorios()).data.some((r) => r.id === 'r3'), false)

// Cliente: só relatórios liberados
const cliente = (await entrarComoDemo('cliente')).data
definirUsuarioAtual(cliente); definirObraAtual('o1')
conferir('cliente vê só relatórios liberados', (await listarRelatorios()).data.map((r) => r.id).sort(), ['r1', 'r2'])
conferir('cliente é recusado em contratos', (await listarContratos()).erro !== null, true)

console.log(`${ok}/${tot} — quem vê o quê e separação das obras`)
process.exit(ok === tot ? 0 : 1)
