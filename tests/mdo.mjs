// MDO: quem fez cada peça do modelo, de quando a quando, e o relatório de medição.
import { readFileSync } from 'node:fs'
import {
  equipeDasPecas, htmlRelatorioMedicao, linhasDoRelatorio, pecasIguais, porFuncao, registrosPorPeca, resumoPorFuncionario,
  servicosDaPeca, situacaoDosServicos, situacaoMdo, textoQuantidades, totaisDoRelatorio, validarExecucao,
} from '../src/lib/mdo.js'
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
const nomePav = Object.fromEntries(modelo.pavimentos.map((p) => [p.id, p.nome]))
const pilar = modelo.elementos.find((e) => e.tipo === 'pilar' && e.pavimentoId === terreo)
const laje = modelo.elementos.find((e) => e.tipo === 'laje' && e.pavimentoId === terreo)
const parede = modelo.elementos.find((e) => e.tipo === 'parede' && e.pavimentoId === terreo)
const funcionarios = [
  { id: 'a', nome: 'Zé', funcao: 'Servente' }, { id: 'b', nome: 'Ana', funcao: 'Pedreiro' },
  { id: 'c', nome: 'Beto', funcao: 'Pedreiro' }, { id: 'd', nome: 'Caio', funcao: 'Topógrafo' },
]

conferir('funções na ordem da obra, nomes em ordem', porFuncao(funcionarios).map((g) => [g.funcao, g.funcionarios.map((f) => f.nome)]), [['Pedreiro', ['Ana', 'Beto']], ['Servente', ['Zé']], ['Topógrafo', ['Caio']]])
conferir('peças iguais do mesmo pavimento', pecasIguais(modelo.elementos, pilar).length, 6)

// Validação do registro
conferir('início é obrigatório', validarExecucao({ inicio: '' }), 'Escolha a data de início.')
conferir('término antes do início', validarExecucao({ inicio: '2026-11-10', fim: '2026-11-01' }), 'O término não pode ser antes do início.')
conferir('concluída precisa de término', validarExecucao({ inicio: '2026-11-10', concluida: true }), 'Para marcar a peça como concluída, informe o término.')
conferir('registro certo passa', validarExecucao({ inicio: '2026-11-10', fim: '2026-11-12', concluida: true }), null)

const ex = [
  { guid: pilar.guid, equipe: ['b', 'c'], inicio: '2026-11-02', fim: '2026-11-04', concluida: true },
  { guid: laje.guid, equipe: ['b', 'a'], inicio: '2026-11-05', fim: '2026-11-12', concluida: true },
  { guid: parede.guid, equipe: ['c'], inicio: '2026-11-20', fim: null, concluida: false },
  { guid: 'AAAAAAAAAAAAAAAAAAAAAA', equipe: ['a'], inicio: '2026-11-01', fim: '2026-11-02', concluida: true },
]
conferir('equipe de cada peça', equipeDasPecas(ex)[pilar.guid], ['b', 'c'])
const r = resumoPorFuncionario(ex, modelo.elementos, funcionarios)
conferir('resumo: quem tem mais peças primeiro; peça fora do modelo não conta', r.map((x) => [x.nome, x.pecas]), [['Ana', 2], ['Beto', 2], ['Zé', 1]])
conferir('texto das quantidades', [textoQuantidades({ 'm³': 1.5, 'm²': 12 }), textoQuantidades({})], ['1,5 m³ · 12 m²', '—'])

// Serviços: armação e concretagem na mesma peça
conferir('serviços de cada peça', [servicosDaPeca(laje), servicosDaPeca(parede)], [['Armação', 'Concretagem'], ['Execução']])
const comArmacao = [...ex, { guid: laje.guid, servico: 'Armação', equipe: ['d'], inicio: '2026-11-03', fim: '2026-11-04', concluida: true }]
conferir('equipe da peça soma os serviços', equipeDasPecas(comArmacao)[laje.guid], ['b', 'a', 'd'])
conferir('mesma pessoa em dois serviços da peça conta uma peça', resumoPorFuncionario([...comArmacao, { guid: laje.guid, servico: 'Armação', equipe: ['b'], inicio: '2026-11-03' }], modelo.elementos, funcionarios).find((x) => x.nome === 'Ana').pecas, 2)
const lajeSoArmada = [{ guid: laje.guid, servico: 'Armação', equipe: ['d'], inicio: '2026-11-03', fim: '2026-11-04', concluida: true }]
conferir('laje só armada ainda está em execução; concretada, concluída', [situacaoMdo(lajeSoArmada, laje), situacaoMdo(registrosPorPeca(comArmacao)[laje.guid], laje), situacaoMdo([], laje)], ['execucao', 'concluida', null])
conferir('controle de obra: armação concluída, concretagem pendente', situacaoDosServicos(lajeSoArmada, laje).map((s) => [s.servico, s.estado, s.pessoas]), [['Armação', 'concluido', 1], ['Concretagem', 'pendente', 0]])
conferir('parede sem registro: execução pendente', situacaoDosServicos([], parede).map((s) => s.estado), ['pendente'])
const linhasArm = linhasDoRelatorio(comArmacao, modelo.elementos, funcionarios, nomePav, { de: '2026-11-01', ate: '2026-11-30' })
conferir('relatório: armação e concretagem viram duas linhas', linhasArm.map((l) => [l.tipo, l.servico, l.situacao]), [['Lajes', 'Armação', 'Armada'], ['Pilares', 'Concretagem', 'Concretada'], ['Lajes', 'Concretagem', 'Concretada']])
conferir('totais: a laje das duas linhas conta uma vez', [totaisDoRelatorio(linhasArm).pecas, totaisDoRelatorio(linhasArm).quantidades['m³']], [2, Math.round((pilar.volume + laje.volume) * 1000) / 1000])

// Relatório
const linhas = linhasDoRelatorio(ex, modelo.elementos, funcionarios, nomePav, { de: '2026-11-01', ate: '2026-11-30' })
conferir('relatório: só as concluídas, em ordem de término', linhas.map((l) => [l.tipo, l.situacao, l.fim]), [['Pilares', 'Concretada', '2026-11-04'], ['Lajes', 'Concretada', '2026-11-12']])
conferir('equipe com função e os dias de trabalho', [linhas[0].equipe, linhas[0].dias, linhas[1].dias], [[{ nome: 'Ana', funcao: 'Pedreiro' }, { nome: 'Beto', funcao: 'Pedreiro' }], 3, 8])
conferir('período corta pelo término', linhasDoRelatorio(ex, modelo.elementos, funcionarios, nomePav, { de: '2026-11-05', ate: '2026-11-30' }).length, 1)
const todas = linhasDoRelatorio(ex, modelo.elementos, funcionarios, nomePav, { de: '2026-11-01', ate: '2026-11-30', soConcluidas: false })
conferir('com as em execução: a parede entra como "Em execução"', todas.map((l) => l.situacao), ['Concretada', 'Concretada', 'Em execução'])
const totais = totaisDoRelatorio(linhas)
conferir('totais: peças, m³ e pessoas diferentes', [totais.pecas, totais.quantidades['m³'], totais.pessoas], [2, Math.round((pilar.volume + laje.volume) * 1000) / 1000, 3])
const html = htmlRelatorioMedicao({ obra: 'Obra <teste>', de: '2026-11-01', ate: '2026-11-30', linhas, geradoEm: '28/11/2026 10:00', responsavel: 'André' })
conferir('o PDF tem cabeçalho, elementos, equipe e datas, com o texto escapado', [html.includes('Obra &lt;teste&gt;'), html.includes('Relatório de medição de mão de obra'), html.includes('Concretada'), html.includes('Ana <small>(Pedreiro)</small>'), html.includes('04/11/2026'), html.includes('A4 landscape')], [true, true, true, true, true, true])
conferir('sem peças, o PDF avisa', htmlRelatorioMedicao({ obra: 'X', de: '2026-01-01', ate: '2026-01-31', linhas: [], geradoEm: '' }).includes('Nenhuma peça concluída neste período.'), true)

// Camada de dados
const dados = await import('../src/lib/dados.js')
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data); dados.definirObraAtual('o1')
conferir('equipe de campo não registra', (await dados.listarFuncionarios()).erro, 'Só o engenheiro aloca a mão de obra.')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
const fs1 = (await dados.listarFuncionarios()).data
conferir('obra 1 tem os seus funcionários', [fs1.length, fs1.every((f) => f.obra_id === 'o1')], [10, true])
const r1 = await dados.registrarExecucao([pilar.guid], [fs1[0].id, fs1[1].id, fs1[0].id], { servico: 'Concretagem', inicio: '2026-11-02' })
conferir('registra a equipe sem repetir funcionário', r1.data[0].equipe, [fs1[0].id, fs1[1].id])
const iguais = pecasIguais(modelo.elementos, pilar).map((e) => e.guid)
const r2 = await dados.registrarExecucao(iguais, [fs1[3].id], { servico: 'Concretagem', inicio: '2026-11-02', fim: '2026-11-04', concluida: true })
conferir('registrar de novo troca o registro das peças (não soma)', [r2.data.length, r2.data.every((x) => x.equipe[0] === fs1[3].id && x.concluida)], [6, true])
conferir('concluída sem término é recusada', (await dados.registrarExecucao([pilar.guid], [fs1[0].id], { servico: 'Concretagem', inicio: '2026-11-02', concluida: true })).erro, 'Para marcar a peça como concluída, informe o término.')
conferir('equipe vazia e sem término apaga o registro', (await dados.registrarExecucao([pilar.guid], [], { servico: 'Concretagem', inicio: '2026-11-02' })).data.length, 5)
conferir('serviço é obrigatório', (await dados.registrarExecucao([pilar.guid], [fs1[0].id], { servico: 'Pintura', inicio: '2026-11-02' })).erro, 'Escolha o serviço (armação, concretagem ou execução).')
const arm = await dados.registrarExecucao([laje.guid], [fs1[1].id], { servico: 'Armação', inicio: '2026-11-03' })
const conc = await dados.registrarExecucao([laje.guid], [fs1[2].id], { servico: 'Concretagem', inicio: '2026-11-05' })
conferir('armação e concretagem da mesma peça ficam separadas', [arm.erro, conc.data.filter((x) => x.guid === laje.guid).map((x) => [x.servico, x.equipe[0]])], [null, [['Armação', fs1[1].id], ['Concretagem', fs1[2].id]]])
conferir('peça estranha é recusada', (await dados.registrarExecucao(['x'], [fs1[0].id], { servico: 'Concretagem', inicio: '2026-11-02' })).erro, 'Peça inválida.')
dados.definirObraAtual('o2')
conferir('obra 2 não vê os funcionários da obra 1', (await dados.listarFuncionarios()).data.some((f) => f.obra_id === 'o1'), false)
conferir('obra 2 não registra funcionário da obra 1', (await dados.registrarExecucao([pilar.guid], [fs1[0].id], { servico: 'Concretagem', inicio: '2026-11-02' })).erro, 'Funcionário não encontrado nesta obra.')
conferir('obra 2 não vê os registros da obra 1', (await dados.listarExecucoes()).data.length, 0)

console.log(`${ok}/${tot} — MDO por peça do modelo`)
process.exit(ok === tot ? 0 : 1)
