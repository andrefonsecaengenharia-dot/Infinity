// Plano de concretagem: etapas com peças e partes cortadas; dividir a peça leva as partes para a etapa.
import { readFileSync } from 'node:fs'
import { CHECKLIST_LIBERACAO, avisosDoPlano, classeSugerida, etapaDasPecas, pendenciasDaLiberacao, porNaEtapa, prazosDaEtapa, programacaoDoDia, proximoNome, resumoDaEtapa, situacaoDaEtapa, trocarPecasDivididas, validarChecklist, validarEtapa, validarPos, validarProgramacao } from '../src/lib/planoConcretagem.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const G = 'A'.repeat(22)
const etapas = [{ id: 'e1', nome: 'Etapa 1', pecas: ['a', `${G}~p1`] }, { id: 'e2', nome: 'Etapa 2', pecas: [`${G}~p2`, 'b'] }]
conferir('nome da etapa obrigatório, data válida', [validarEtapa({ nome: ' ' }), validarEtapa({ nome: 'E', data: '08/12' }), validarEtapa({ nome: 'E', data: '2026-12-10' })], ['Dê um nome à etapa (ex.: Etapa 1).', 'Data prevista inválida.', null])
conferir('próximo nome livre', [proximoNome([]), proximoNome(etapas), proximoNome([{ nome: 'Etapa 2' }])], ['Etapa 1', 'Etapa 3', 'Etapa 3'])
conferir('uma peça fica numa etapa só', porNaEtapa(etapas, 'e1', ['b']).map((e) => e.pecas), [['a', `${G}~p1`, 'b'], [`${G}~p2`]])
conferir('cortar de novo: as partes novas entram onde a peça estava', trocarPecasDivididas(etapas, G, [`${G}~p1`, `${G}~p2`, `${G}~p3`]).map((e) => e.pecas), [['a', `${G}~p1`, `${G}~p2`, `${G}~p3`], ['b', `${G}~p1`, `${G}~p2`, `${G}~p3`]])
conferir('voltar a inteira: a peça inteira entra no lugar das partes', trocarPecasDivididas(etapas, G, []).map((e) => e.pecas), [['a', G], ['b', G]])
conferir('cor no 3D: peça → etapa', etapaDasPecas(etapas), { a: 'e1', [`${G}~p1`]: 'e1', [`${G}~p2`]: 'e2', b: 'e2' })
const r = resumoDaEtapa({ pecas: ['a', 'b', 'c'] }, (g) => ({ a: 4, b: 2.5 })[g] ?? null, (g) => ({ a: 'C30', c: 'C40' })[g] ?? null)
conferir('m³ da etapa por classe; peça sem volume contada à parte', [r.volume, r.semVolume, r.porClasse, classeSugerida(r)], [6.5, 1, [{ classe: 'C30', volume: 4 }, { classe: 'Sem classe', volume: 2.5 }], 'C30'])

// Gestão do processo: programação, liberação, prazos e avisos.
const todos = Object.fromEntries(CHECKLIST_LIBERACAO.flatMap((g) => g.itens.map(([id]) => [id, 'ok'])))
conferir('checklist vazio: todos os itens pendentes', pendenciasDaLiberacao({}).length, Object.keys(todos).length)
conferir('"não se aplica" conta como resolvido', pendenciasDaLiberacao({ ...todos, furos: 'na', clima: null }), ['clima'])
conferir('checklist com item desconhecido ou valor errado é recusado', [validarChecklist({ xyz: 'ok' }), validarChecklist({ formas: 'sim' }), validarChecklist({ formas: null })], ['Item do checklist desconhecido.', 'Marque o item como conferido ou não se aplica.', null])
const pd = programacaoDoDia(42, { hora: '07:30', capacidade: 8, ritmo: 20 })
conferir('42 m³ em caminhões de 8: 6 caminhões, 1 a cada 24 min, 2h06 de lançamento, termina 09:36, 48 CPs', [pd.caminhoes, pd.intervaloMin, pd.duracaoMin, pd.fim, pd.cps], [6, 24, 126, '09:36', 48])
conferir('volume exato não ganha caminhão a mais (16 m³ = 2)', programacaoDoDia(16, {}).caminhoes, 2)
conferir('sem volume, sem programação; campo vazio usa o padrão', [programacaoDoDia(0), programacaoDoDia(8, { capacidade: '' }).capacidade], [null, 8])
conferir('lançamento que passa da meia-noite fica sem hora de fim', programacaoDoDia(100, { hora: '22:00', ritmo: 20 }).fim, null)
conferir('programação inválida é recusada', [validarProgramacao({ hora: '25:00' }), validarProgramacao({ capacidade: 20 }), validarProgramacao({ ritmo: 0 }), validarProgramacao({ hora: '06:45', slump: 12 })], ['Hora de início inválida.', 'Capacidade do caminhão: de 1 a 15 m³.', 'Ritmo de lançamento: de 1 a 200 m³ por hora.', null])
const pz = prazosDaEtapa('2026-12-10', { escoras: 28 })
conferir('prazos contados da concretagem (escoras trocadas para 28 dias)', [pz.fimCura, pz.desformaLateral, pz.retiradaEscoras], ['2026-12-17', '2026-12-13', '2027-01-07'])
conferir('pós-concretagem: método fora da lista e escoras antes da cura recusados', [validarPos({ curaMetodo: 'Água' }), validarPos({ curaInicio: '2026-12-10', escorasEm: '2026-12-01' }), validarPos({ curaMetodo: 'Molhagem contínua', curaInicio: '2026-12-10' })], ['Escolha o método de cura da lista.', 'A retirada das escoras não pode ser antes do início da cura.', null])
const conc = { data: '2026-12-10', caminhoes: [{}] }
conferir('fases: planejar → liberar → concretar → curar → aceitar → fim', [
  situacaoDaEtapa({}, null, null).fase, situacaoDaEtapa({ checklist: { formas: 'ok' } }, null, null).fase,
  situacaoDaEtapa({ liberadaEm: '2026-12-09' }, null, null).fase, situacaoDaEtapa({ liberadaEm: '2026-12-09' }, conc, 'aguardando').fase,
  situacaoDaEtapa({ liberadaEm: '2026-12-09', pos: { escorasEm: '2027-01-01' } }, conc, 'aguardando').fase,
  situacaoDaEtapa({ liberadaEm: '2026-12-09', pos: { escorasEm: '2027-01-01' } }, conc, 'aprovado').fase,
], ['planejar', 'liberar', 'concretar', 'curar', 'aceitar', 'fim'])
conferir('concretagem aberta sem caminhão continua em "concretar"; reprovado fica crítico', [situacaoDaEtapa({ liberadaEm: 'x' }, conc, 'sem_caminhao').fase, situacaoDaEtapa({ liberadaEm: 'x' }, conc, 'reprovado').tom], ['concretar', 'critico'])
const av = avisosDoPlano([
  { etapa: { nome: 'E1', data: '2026-12-09' } },
  { etapa: { nome: 'E2', liberadaEm: '2026-12-01', pos: {} }, conc, aceite: 'aguardando', cpsVencidos: 2 },
  { etapa: { nome: 'E3', data: '2027-01-10' } },
  { etapa: { nome: 'E4', liberadaEm: 'x', pos: { curaInicio: '2026-12-10' } }, conc, aceite: 'reprovado' },
], '2026-12-31')
conferir('avisos: vencida sem acontecer cobra a justificativa; já justificada não cobra', avisosDoPlano([{ etapa: { nome: 'E5', data: '2026-12-10' }, conc: { data: '2026-12-10', caminhoes: [] }, aceite: 'sem_caminhao' }, { etapa: { nome: 'E6', data: '2026-12-10' }, conc: { data: '2026-12-10', caminhoes: [], naoRealizadas: [{ data: '2026-12-10' }] }, aceite: 'sem_caminhao' }], '2026-12-31').map((a) => a.texto.slice(0, 58) + a.tom), ['E5: concretagem programada para 10/12/2026 não aconteceu. critico'])
conferir('avisos: não liberada com data chegando e reprovado primeiro; escoras e CP vencido também', av.map((a) => a.texto.slice(0, 3) + a.tom), ['E1:critico', 'E4:critico', 'E2:atencao', 'E2:atencao', 'E2:info', 'E4:info'])

// Na camada de dados.
const dados = await import('../src/lib/dados.js')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data); dados.definirObraAtual('o1')
await dados.importarIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'), 'exemplo.ifc')
const laje = (await dados.obterModeloIfc()).data.elementos.find((e) => e.tipo === 'laje' && e.volume)
const viga = (await dados.obterModeloIfc()).data.elementos.find((e) => e.tipo === 'viga' && e.volume)
const etapasDe = async () => (await dados.listarConcretagens()).data.filter((c) => c.plano)
await dados.salvarEtapaDoPlano({ nome: 'Etapa 1', data: '2026-12-10', pecas: [laje.guid] })
await dados.salvarEtapaDoPlano({ nome: 'Etapa 2', pecas: [viga.guid] })
const [e1, e2] = await etapasDe()
conferir('etapas criadas com as peças', [e1.nome, e1.pecas, e2.pecas], ['Etapa 1', [laje.guid], [viga.guid]])
conferir('peça numa etapa ainda pode ser cortada (o plano não trava)', (await dados.cortarPeca(laje.guid, { eixo: 'x', em: [0.5] }, [70, 30])).erro, null)
conferir('a % da área cortada vale no lugar da posição', (await dados.obterDadosDasPecas()).data[laje.guid].partes, [70, 30])
conferir('as partes entraram na etapa da peça', (await etapasDe())[0].pecas, [`${laje.guid}~p1`, `${laje.guid}~p2`])
await dados.salvarEtapaDoPlano({ id: e2.id, nome: 'Etapa 2', pecas: [`${laje.guid}~p2`] })
conferir('passar a parte 2 para a etapa 2 tira da etapa 1', (await etapasDe()).map((e) => e.pecas), [[`${laje.guid}~p1`], [viga.guid, `${laje.guid}~p2`]])
conferir('% que não soma 100 é ignorada: vale a posição', [(await dados.cortarPeca(viga.guid, { eixo: 'x', em: [0.25] }, [10, 10])).erro, (await dados.obterDadosDasPecas()).data[viga.guid].partes], [null, [25, 75]])
await dados.tirarDaEtapa(e2.id, [`${viga.guid}~p1`])
conferir('tirar uma parte da etapa', (await etapasDe())[1].pecas, [`${viga.guid}~p2`, `${laje.guid}~p2`]) // as partes ficam no lugar da peça cortada
conferir('a etapa não aparece como concretagem do dia', (await import('../src/lib/concretagem.js')).ehConcretagemDoDia((await etapasDe())[0]), false)

const [ea] = await etapasDe()
conferir('programação gravada na etapa', [(await dados.atualizarEtapa(ea.id, { programacao: { hora: '07:30', capacidade: 8 } })).erro, (await etapasDe())[0].programacao], [null, { hora: '07:30', capacidade: 8 }])
conferir('não libera com o checklist incompleto', (await dados.atualizarEtapa(ea.id, { checklist: { formas: 'ok' }, liberar: true })).erro, `Faltam ${Object.keys(todos).length - 1} itens do checklist para liberar.`)
conferir('o checklist recusado não foi gravado', (await etapasDe())[0].checklist, undefined)
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data)
await dados.atualizarEtapa(ea.id, { checklist: todos })
conferir('a equipe de campo confere o checklist, mas não libera', (await dados.atualizarEtapa(ea.id, { liberar: true })).erro, 'Só o engenheiro libera a concretagem.')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
await dados.atualizarEtapa(ea.id, { liberar: true })
conferir('o engenheiro libera com tudo conferido', Boolean((await etapasDe())[0].liberadaEm), true)
await dados.atualizarEtapa(ea.id, { checklist: { clima: null } })
conferir('desmarcar um item antes de concretar tira a liberação', (await etapasDe())[0].liberadaEm, undefined)
conferir('pós-concretagem inválido é recusado', (await dados.atualizarEtapa(ea.id, { pos: { curaInicio: '10/12' } })).erro, 'Data inválida.')
await dados.atualizarEtapa(ea.id, { pos: { curaMetodo: 'Molhagem contínua' } }); await dados.atualizarEtapa(ea.id, { pos: { curaInicio: '2026-12-10' }, prazos: { escoras: 28 } })
conferir('pós e prazos somam campo a campo', [(await etapasDe())[0].pos, (await etapasDe())[0].prazos], [{ curaMetodo: 'Molhagem contínua', curaInicio: '2026-12-10' }, { escoras: 28 }])
dados.definirUsuarioAtual((await dados.entrarComoDemo('cliente')).data)
conferir('o cliente não mexe no plano', [(await dados.salvarEtapaDoPlano({ nome: 'Etapa 9' })).erro, (await dados.atualizarEtapa(e1.id, { liberar: false })).erro].join(' | '), 'Só o engenheiro e a equipe de campo registram a qualidade. | Só o engenheiro e a equipe de campo registram a qualidade.')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
await dados.apagarEtapaDoPlano(e1.id)
conferir('apagar a etapa', (await etapasDe()).length, 1)
{
  // Apagar a etapa reinicia tudo dela: concretagem (caminhões e CPs) e equipe planejada em aberto; o resto fica.
  const r1 = await dados.salvarEtapaDoPlano({ nome: 'Etapa R', data: '2026-12-10', pecas: [laje.guid] })
  const er = r1.data.filter((c) => c.plano).at(-1)
  const rc = await dados.salvarConcretagemDoDia({ data: '2026-12-10', classe: 'C30', pecas: [laje.guid] })
  const cr = rc.data.filter((c) => c.pecas && !c.plano).at(-1)
  await dados.salvarEtapaDoPlano({ id: er.id, nome: er.nome, data: er.data, concretagemId: cr.id })
  await dados.salvarCaminhaoDoDia(cr.id, { nf: '9001', m3: 8, usina: '07:00', chegada: '07:40', saida: '08:20', slump: 10, abatimentos: [10] })
  const outra = (await dados.salvarConcretagemDoDia({ data: '2026-12-10', classe: 'C30', pecas: [viga.guid] })).data.filter((c) => c.pecas && !c.plano).at(-1)
  const f = (await dados.listarFuncionarios()).data.find((x) => x.ativo)
  await dados.registrarExecucao([laje.guid], [f.id], { servico: 'Concretagem', inicio: '2026-12-10' })
  await dados.registrarExecucao([viga.guid], [f.id], { servico: 'Concretagem', inicio: '2026-12-10' })
  await dados.registrarExecucao([laje.guid], [f.id], { servico: 'Armação', inicio: '2026-12-08', fim: '2026-12-09', concluida: true })
  await dados.marcarExecucaoPeca([laje.guid], { inicio: '2026-12-10', fim: '2026-12-10', horaInicio: '07:00', m3: 8 })
  await dados.marcarExecucaoPeca([viga.guid], { inicio: '2026-12-10' })
  const ra = await dados.apagarEtapaDoPlano(er.id)
  const marcas = (await dados.listarExecucaoObra()).data
  conferir('apagar a etapa leva o acompanhamento das peças dela; o da outra peça fica', [marcas.some((x) => x.guid === laje.guid), marcas.some((x) => x.guid === viga.guid)], [false, true])
  const todas = (await dados.listarConcretagens()).data
  const regs = (await dados.listarExecucoes()).data
  conferir('apagar a etapa leva a concretagem dela e toda a equipe/medição das peças; a de outra peça fica', [ra.apagado, todas.some((c) => c.id === cr.id || c.id === er.id), todas.some((c) => c.id === outra.id), regs.some((x) => x.guid === laje.guid), regs.some((x) => x.guid === viga.guid)], [{ concretagens: 1, equipes: 2, marcadas: 1 }, false, true, false, true])
}

{
  const [p1, p2] = (await dados.obterModeloIfc()).data.elementos.filter((e) => ['pilar', 'laje', 'viga'].includes(e.tipo) && e.volume && e.guid !== laje.guid && e.guid !== viga.guid)
  // Concretagem do Plano nasce sem peça; os elementos entram e saem depois, junto com a etapa dela.
  const vazia = await dados.salvarConcretagemDoDia({ data: '2026-12-11', classe: 'C30', pecas: [], semPecas: true })
  const cv = vazia.data.filter((c) => c.pecas && !c.plano).at(-1)
  const ev = (await dados.salvarEtapaDoPlano({ nome: 'Etapa V', data: '2026-12-11', concretagemId: cv.id })).data.filter((c) => c.plano).at(-1)
  conferir('concretagem do Plano sem peça é aceita; a do Controle tecnológico continua exigindo', [cv.pecas, (await dados.salvarConcretagemDoDia({ data: '2026-12-11', classe: 'C30', pecas: [] })).erro], [[], 'Escolha as peças da concretagem no 3D.'])
  const r1 = await dados.pecasDaConcretagem(cv.id, { por: [p1.guid, p2.guid] })
  const depois = (lista) => [lista.find((c) => c.id === cv.id).pecas, lista.find((c) => c.id === ev.id).pecas]
  conferir('alocar os elementos põe na concretagem e na etapa', depois(r1.data), [[p1.guid, p2.guid], [p1.guid, p2.guid]])
  const r2 = await dados.pecasDaConcretagem(cv.id, { tirar: [p2.guid] })
  conferir('tirar o elemento tira dos dois', depois(r2.data), [[p1.guid], [p1.guid]])
  await dados.salvarCaminhaoDoDia(cv.id, { nf: '7001', m3: 8, usina: '07:00', chegada: '07:40', saida: '08:20', slump: 10, abatimentos: [10] })
  conferir('peça que já recebeu caminhão não sai; peça de outra concretagem não entra', [(await dados.pecasDaConcretagem(cv.id, { tirar: [p1.guid] })).erro?.slice(0, 22), (await dados.pecasDaConcretagem((await dados.salvarConcretagemDoDia({ data: '2026-12-11', classe: 'C30', pecas: [], semPecas: true })).data.filter((c) => c.pecas && !c.plano).at(-1).id, { por: [p1.guid] })).erro?.slice(0, 30)], ['Essa peça já recebeu c', 'Uma das peças já está na concr'])
}

console.log(`${ok}/${tot} — plano de concretagem`)
process.exit(ok === tot ? 0 : 1)
