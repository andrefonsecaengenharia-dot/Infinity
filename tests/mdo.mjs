// MDO: quem fez cada peça do modelo, de quando a quando, e o relatório de medição.
import { readFileSync } from 'node:fs'
import {
  equipeDasPecas, htmlRelatorioMedicao, linhasDoRelatorio, pecasIguais, porFuncao, registrosPorPeca, resumoPorFuncionario,
  htmlMedicaoDaPeca, medicaoDeVarias, pagamentoPorFuncionario, pagamentosDaEquipe, servicosDaPeca, servicosDasPecas, situacaoDosServicos, situacaoMdo, textoQuantidades, totalMedido, validarProducao, valorDaMedicao, totaisDoRelatorio, validarExecucao,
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

// Medição de produção: m³ × R$/m³ de mão de obra
conferir('valor a pagar = m³ × R$/m³ (vírgula e ponto)', [valorDaMedicao('14,4', '120,50'), valorDaMedicao(2.5, '1.200'), valorDaMedicao('', '100'), valorDaMedicao('3', '')], [1735.2, 3000, null, null])
conferir('produção inválida é recusada; vazia passa', [validarProducao({ quantidade: '-1', preco: '10' }), validarProducao({ quantidade: '2', preco: 'abc' }), validarProducao({ quantidade: '', preco: '' })],
  ['Quantidade produzida: um número igual ou maior que zero.', 'Mão de obra por m³: um número igual ou maior que zero.', null])
conferir('total medido soma os serviços com valor', totalMedido([{ valor: 100.5 }, { valor: null }, { valor: 50 }]), 150.5)

// Relatório de uma medição, com foto
const regMed = { servico: 'Concretagem', inicio: '2026-11-20', fim: '2026-11-22', concluida: true, quantidade: 15, precoMO: 120, valor: 1800, por: 'André' }
const fotoOk = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
const hMed = htmlMedicaoDaPeca({ obra: 'Obra <X>', peca: { tipo: 'Lajes', nome: 'L4', andar: '3º Pavimento' }, registro: regMed, equipe: [{ nome: 'Ana', funcao: 'Pedreiro', empresa: 'Fictícia' }], foto: fotoOk, geradoEm: '29/11/2026' })
const txtMed = hMed.replace(/\s/g, ' ')
conferir('relatório da peça: foto, equipe, m³, R$/m³, valor, dias e texto escapado', [hMed.includes(`<img src="${fotoOk}"`), txtMed.includes('Ana'), txtMed.includes('15 m³'), txtMed.includes('R$ 120,00'), txtMed.includes('R$ 1.800,00'), txtMed.includes('3 dias'), txtMed.includes('Concretada'), hMed.includes('Obra &lt;X&gt;')],
  [true, true, true, true, true, true, true, true])
conferir('foto que não é imagem do 3D fica de fora', htmlMedicaoDaPeca({ obra: 'X', peca: { tipo: 'T', nome: 'N', andar: 'A' }, registro: regMed, equipe: [], foto: 'javascript:alert(1)', geradoEm: '' }).includes('<img'), false)

// Relatório da tarefa: o mesmo relatório, com título e resumo da tarefa
const hTarefa = htmlRelatorioMedicao({ obra: 'X', de: '2026-11-01', ate: '2026-11-30', linhas: [], geradoEm: '', titulo: 'Relatório da tarefa: Lajes <3º>', resumo: '6 de 6 peças concluídas' })
conferir('relatório da tarefa: título e resumo, escapados', [hTarefa.includes('Relatório da tarefa: Lajes &lt;3º&gt;'), hTarefa.includes('6 de 6 peças concluídas'), hTarefa.includes('Relatório de medição de mão de obra</h1>')], [true, true, false])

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
const comValor = linhasDoRelatorio([{ guid: laje.guid, servico: 'Concretagem', equipe: ['b'], inicio: '2026-11-05', fim: '2026-11-12', concluida: true, quantidade: 14.4, precoMO: 120.5, valor: 1735.2 }], modelo.elementos, funcionarios, nomePav, { de: '2026-11-01', ate: '2026-11-30' })
const htmlValor = htmlRelatorioMedicao({ obra: 'X', de: '2026-11-01', ate: '2026-11-30', linhas: comValor, geradoEm: '' })
conferir('relatório traz m³ medido, valor e total a pagar', [comValor[0].medido, comValor[0].valor, totaisDoRelatorio(comValor).valor, htmlValor.includes('14,4 m³'), htmlValor.includes('Valor total a pagar'), htmlValor.replace(/\s/g, ' ').includes('R$ 1.735,20')], [14.4, 1735.2, 1735.2, true, true, true])
conferir('o PDF tem cabeçalho, elementos, equipe e datas, com o texto escapado', [html.includes('Obra &lt;teste&gt;'), html.includes('Relatório de medição de mão de obra'), html.includes('Concretada'), html.includes('Ana <small>(Pedreiro)</small>'), html.includes('04/11/2026'), html.includes('A4 landscape')], [true, true, true, true, true, true])
conferir('sem peças, o PDF avisa', htmlRelatorioMedicao({ obra: 'X', de: '2026-01-01', ate: '2026-01-31', linhas: [], geradoEm: '' }).includes('Nenhuma peça com medição neste período.'), true)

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
const med = await dados.registrarExecucao([laje.guid], [fs1[2].id], { servico: 'Concretagem', inicio: '2026-11-05', quantidades: { [laje.guid]: '14,4' }, precoMO: '120,50' })
conferir('registra m³ produzido, preço e valor a pagar', med.data.filter((x) => x.guid === laje.guid && x.servico === 'Concretagem').map((x) => [x.quantidade, x.precoMO, x.valor]), [[14.4, 120.5, 1735.2]])
conferir('m³ negativo é recusado', (await dados.registrarExecucao([laje.guid], [fs1[2].id], { servico: 'Concretagem', inicio: '2026-11-05', quantidades: { [laje.guid]: '-2' }, precoMO: '10' })).erro, 'Quantidade produzida: um número igual ou maior que zero.')
conferir('serviço é obrigatório', (await dados.registrarExecucao([pilar.guid], [fs1[0].id], { servico: 'Pintura', inicio: '2026-11-02' })).erro, 'Escolha o serviço (armação, concretagem ou execução).')
const arm = await dados.registrarExecucao([laje.guid], [fs1[1].id], { servico: 'Armação', inicio: '2026-11-03' })
const conc = await dados.registrarExecucao([laje.guid], [fs1[2].id], { servico: 'Concretagem', inicio: '2026-11-05' })
conferir('armação e concretagem da mesma peça ficam separadas', [arm.erro, conc.data.filter((x) => x.guid === laje.guid).map((x) => [x.servico, x.equipe[0]]).sort()], [null, [['Armação', fs1[1].id], ['Concretagem', fs1[2].id]]])
// Pagamento por funcionário (pedido do dono, 08/12): cada um com o seu R$ por m³.
const pg = pagamentosDaEquipe('2,5', [{ id: 'a', nome: 'Ana', funcao: 'Pedreiro', precoM3: 40 }, { id: 'b', nome: 'Bia', funcao: 'Servente', precoM3: 25.5 }, { id: 'c', nome: 'Caio', funcao: 'Armador', precoM3: null }])
conferir('cada um recebe m³ × o preço dele; sem preço fica de fora', [pg.linhas.map((l) => [l.id, l.valor]), pg.total, pg.preco], [[['a', 100], ['b', 63.75]], 163.75, 65.5])
conferir('ninguém com preço: sem pagamento', pagamentosDaEquipe(3, [{ id: 'c', precoM3: null }]), { linhas: [], total: null, preco: null })
conferir('preço por m³ negativo é recusado', (await dados.salvarFuncionario({ nome: 'Zé Teste', funcao: 'Pedreiro', precoM3: '-3' })).erro, 'Valor pago por m³: um número igual ou maior que zero.')
const cad = (await dados.salvarFuncionario({ nome: 'Rui Fictício', funcao: 'Pedreiro', precoM3: '45,50' })).data.find((f) => f.nome === 'Rui Fictício')
conferir('cadastra o funcionário com o R$ por m³', cad.precoM3, 45.5)
const pago = (await dados.registrarExecucao([laje.guid], [cad.id, fs1[2].id], { servico: 'Concretagem', inicio: '2026-11-05', quantidades: { [laje.guid]: '2' }, precoMO: '999' })).data.find((x) => x.guid === laje.guid && x.servico === 'Concretagem')
conferir('medição: paga só quem tem preço, e a equipe vale a soma', [pago.pagamentos.map((x) => [x.nome, x.valor]), pago.valor, pago.precoMO], [[['Rui Fictício', 91]], 91, 45.5])
await dados.salvarFuncionario({ id: cad.id, nome: 'Rui Fictício', funcao: 'Pedreiro', precoM3: '60' })
conferir('mudar o preço depois não muda a medição já feita', (await dados.listarExecucoes()).data.find((x) => x.guid === laje.guid && x.servico === 'Concretagem').valor, 91)
const htmlPago = htmlMedicaoDaPeca({ obra: 'X', peca: { tipo: 'Laje', nome: 'L1', andar: 'Térreo' }, registro: pago, equipe: [{ id: cad.id, nome: 'Rui Fictício', funcao: 'Pedreiro' }], geradoEm: '' })
conferir('o relatório da medição traz quanto pagar a cada um', [htmlPago.includes('A pagar'), htmlPago.replace(/\s/g, ' ').includes('R$ 91,00')], [true, true])
// Várias peças de uma vez: volume de cada uma, total, e o pagamento sobre o total.
const pecasV = [{ id: '1', guid: 'g1', tipo: 'pilar', volume: 1.2 }, { id: '2', guid: 'g2', tipo: 'viga', volume: 0.8 }, { id: '3', guid: 'g3', tipo: 'laje', volume: null }, { id: '4', guid: 'g4', tipo: 'parede', volume: 3 }]
conferir('serviços das peças: os de pelo menos uma, na ordem', servicosDasPecas(pecasV), ['Armação', 'Concretagem', 'Execução'])
const mv = medicaoDeVarias(pecasV, 'Concretagem')
conferir('concretagem: só as de concreto, volume somado, sem volume contado à parte', [mv.pecas.map((p) => p.guid), mv.volume, mv.semVolume, mv.foraDoServico], [['g1', 'g2', 'g3'], 2, 1, 1])
const sapata = [{ id: '9', guid: 'g9', tipo: 'fundacao', volume: 2.4 }]
conferir('fundação: armação e concretagem, as duas pelo m³ do elemento', [servicosDasPecas(sapata), medicaoDeVarias(sapata, 'Armação').volume, medicaoDeVarias(sapata, 'Concretagem').volume], [['Armação', 'Concretagem'], 2.4, 2.4])
conferir('cada funcionário recebe o volume total × o preço dele', pagamentosDaEquipe(mv.volume, [{ id: 'a', nome: 'Ana', funcao: 'Pedreiro', precoM3: 50 }]).linhas.map((l) => l.valor), [100])
const vg = (await dados.registrarExecucao([laje.guid, pilar.guid], [cad.id], { servico: 'Concretagem', inicio: '2026-11-06', quantidades: { [laje.guid]: '1,5', [pilar.guid]: '0,5' } })).data.filter((x) => [laje.guid, pilar.guid].includes(x.guid) && x.servico === 'Concretagem')
conferir('lançar em várias: cada peça com o seu volume e o pagamento dele; a soma é o total', [vg.map((x) => x.valor).sort(), Math.round(vg.reduce((s, x) => s + x.valor, 0) * 100) / 100], [[30, 90], 120])
// Relatório: m³ executado por serviço, total e quanto pagar a cada funcionário (pedido do dono, 08/12).
const relL = [
  { guid: 'g1', servico: 'Armação', medido: 2, valor: 100, pagamentos: [{ id: 'a', nome: 'Ana', funcao: 'Armador', valor: 100 }], equipe: [{ nome: 'Ana', funcao: 'Armador' }], quantidade: 2, unidade: 'm³' },
  { guid: 'g1', servico: 'Concretagem', medido: 2, valor: 140, pagamentos: [{ id: 'a', nome: 'Ana', funcao: 'Armador', valor: 60 }, { id: 'b', nome: 'Bia', funcao: 'Pedreiro', valor: 80 }], equipe: [], quantidade: 2, unidade: 'm³' },
  { guid: 'g2', servico: 'Concretagem', medido: 1.5, valor: 45, pagamentos: [], equipe: [], quantidade: 1.5, unidade: 'm³' },
]
conferir('m³ executado de cada serviço e valor total', [totaisDoRelatorio(relL).m3PorServico, totaisDoRelatorio(relL).valor], [{ 'Armação': 2, 'Concretagem': 3.5 }, 285])
const pf = pagamentoPorFuncionario(relL)
conferir('a pagar por funcionário (soma dos serviços) e o que não foi dividido', [pf.pessoas.map((p) => [p.nome, p.m3, p.valor]), pf.semDivisao, pf.total], [[['Ana', 4, 160], ['Bia', 2, 80]], 45, 285])
const htmlRel = htmlRelatorioMedicao({ obra: 'X', de: '2026-12-01', ate: '2026-12-31', linhas: relL.map((l) => ({ ...l, tipo: 'Pilar', nome: 'P1', andar: 'Térreo', situacao: 'Concretada', inicio: '2026-12-01', fim: null, dias: null })), geradoEm: '' }).replace(/\s/g, ' ')
conferir('o PDF traz m³ executado, total a pagar e a tabela por funcionário', [htmlRel.includes('m³ executado · concretagem'), htmlRel.includes('3,5 m³'), htmlRel.includes('A pagar por funcionário'), htmlRel.includes('R$ 160,00'), htmlRel.includes('R$ 285,00')], [true, true, true, true, true])
conferir('peça estranha é recusada', (await dados.registrarExecucao(['x'], [fs1[0].id], { servico: 'Concretagem', inicio: '2026-11-02' })).erro, 'Peça inválida.')
dados.definirObraAtual('o2')
conferir('obra 2 não vê os funcionários da obra 1', (await dados.listarFuncionarios()).data.some((f) => f.obra_id === 'o1'), false)
conferir('obra 2 não registra funcionário da obra 1', (await dados.registrarExecucao([pilar.guid], [fs1[0].id], { servico: 'Concretagem', inicio: '2026-11-02' })).erro, 'Funcionário não encontrado nesta obra.')
conferir('obra 2 não vê os registros da obra 1', (await dados.listarExecucoes()).data.length, 0)

{
  const m = await import('../src/lib/mdo.js')
  const equipe = [{ id: 'a', nome: 'Ana (fictícia)', funcao: 'Pedreiro', precoM3: 40 }, { id: 'b', nome: 'Beto (fictício)', funcao: 'Servente', precoM3: 20 }, { id: 'c', nome: 'Caio (fictício)', funcao: 'Encarregado', precoM3: null }]
  const p = m.planejamentoDaEquipe([{ guid: 'x', volume: 2.5 }, { guid: 'y', volume: 1.5 }, { guid: 'z', volume: null }], equipe)
  conferir('planejamento: volume de projeto × R$/m³ de cada um', [p.volume, p.linhas.map((l) => [l.nome, l.valor]), p.total, p.semVolume, p.semPreco.map((f) => f.id)], [4, [['Ana (fictícia)', 160], ['Beto (fictício)', 80]], 240, 1, ['c']])
  conferir('finalizar: conclui só os serviços planejados e abertos, início não passa do fim', m.registrosParaFinalizar([
    { servico: 'Armação', equipe: ['a'], inicio: '2026-12-01', concluida: false, quantidade: 2, precoMO: 40 },
    { servico: 'Concretagem', equipe: ['b'], inicio: '2026-12-20', concluida: false, quantidade: 2, precoMO: 20 },
    { servico: 'Execução', equipe: ['a'], inicio: '2026-12-01', concluida: true },
    { servico: 'Execução', equipe: [], inicio: '2026-12-01', concluida: false },
  ], '2026-12-08'), [
    { servico: 'Armação', equipe: ['a'], inicio: '2026-12-01', fim: '2026-12-08', quantidade: 2, precoMO: 40 },
    { servico: 'Concretagem', equipe: ['b'], inicio: '2026-12-08', fim: '2026-12-08', quantidade: 2, precoMO: 20 },
  ])
}
console.log(`${ok}/${tot} — MDO por peça do modelo`)
process.exit(ok === tot ? 0 : 1)
