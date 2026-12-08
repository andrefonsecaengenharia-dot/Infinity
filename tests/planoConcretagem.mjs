// Plano de concretagem: etapas com peças e partes cortadas; dividir a peça leva as partes para a etapa.
import { readFileSync } from 'node:fs'
import { classeSugerida, etapaDasPecas, porNaEtapa, proximoNome, resumoDaEtapa, trocarPecasDivididas, validarEtapa } from '../src/lib/planoConcretagem.js'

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
conferir('tirar uma parte da etapa', (await etapasDe())[1].pecas, [`${laje.guid}~p2`, `${viga.guid}~p2`])
conferir('a etapa não aparece como concretagem do dia', (await import('../src/lib/concretagem.js')).ehConcretagemDoDia((await etapasDe())[0]), false)
dados.definirUsuarioAtual((await dados.entrarComoDemo('cliente')).data)
conferir('o cliente não mexe no plano', (await dados.salvarEtapaDoPlano({ nome: 'Etapa 9' })).erro, 'Só o engenheiro e a equipe de campo registram a qualidade.')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
await dados.apagarEtapaDoPlano(e1.id)
conferir('apagar a etapa', (await etapasDe()).length, 1)

console.log(`${ok}/${tot} — plano de concretagem`)
process.exit(ok === tot ? 0 : 1)
