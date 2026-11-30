// Qualidade do concreto na peça: caminhões da concretagem e rompimentos.
import { aceitaConcreto, dataDoRompimento, IDADES_CP, lerNumero, resultadoDaIdade, situacaoDoCP, situacaoQualidade, tempoNaObra, validarCaminhao, validarRompimento } from '../src/lib/qualidadeConcreto.js'
import * as dados from '../src/lib/dados.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const cam = { data: '2026-11-30', chegada: '08:10', saida: '09:30', slump: 10 }
conferir('caminhão completo passa', validarCaminhao(cam), null)
conferir('sem saída passa', validarCaminhao({ ...cam, saida: '' }), null)
conferir('sem dia', validarCaminhao({ ...cam, data: '' }), 'Escolha o dia da concretagem.')
conferir('sem chegada', validarCaminhao({ ...cam, chegada: '' }), 'Informe a hora de chegada do caminhão.')
conferir('saída antes da chegada', validarCaminhao({ ...cam, saida: '07:00' }), 'A saída não pode ser antes da chegada.')
conferir('slump vazio', validarCaminhao({ ...cam, slump: lerNumero('') }), 'Informe o slump em cm (maior que 0 e até 30).')
conferir('slump absurdo', validarCaminhao({ ...cam, slump: 45 }), 'Informe o slump em cm (maior que 0 e até 30).')
conferir('slump com vírgula', lerNumero('10,5'), 10.5)

conferir('idades de controle', IDADES_CP, [7, 14, 28, 62])
conferir('dois CPs ok', validarRompimento({ idade: 28, mpa: [31.2, 30.4] }), null)
conferir('só o CP2 ok', validarRompimento({ idade: 28, mpa: [null, 30.4] }), null)
conferir('idade fora da lista', validarRompimento({ idade: 10, mpa: [30, null] }), 'Idade do corpo de prova inválida.')
conferir('nenhum CP', validarRompimento({ idade: 7, mpa: [null, null] }), 'Informe a resistência em MPa de pelo menos um corpo de prova.')
conferir('MPa absurdo', validarRompimento({ idade: 7, mpa: [20, 900] }), 'MPa inválido: use um número entre 0 e 200.')
conferir('resultado é o maior', resultadoDaIdade([31.2, 30.4]), 31.2)
conferir('resultado com um só', resultadoDaIdade([null, 30.4]), 30.4)
conferir('resultado sem nenhum', resultadoDaIdade([null, null]), null)
conferir('data aos 7 dias atravessa o mês', dataDoRompimento('2026-11-30', 7), '2026-12-07')
conferir('data aos 62 dias', dataDoRompimento('2026-11-30', 62), '2027-01-31')
conferir('CP rompido', situacaoDoCP({ dataConcretagem: '2026-11-01', idade: 7, mpa: 20, hoje: '2026-11-30' }), 'rompido')
conferir('CP vencido sem MPa', situacaoDoCP({ dataConcretagem: '2026-11-01', idade: 7, mpa: null, hoje: '2026-11-30' }), 'vencido')
conferir('CP vence hoje', situacaoDoCP({ dataConcretagem: '2026-11-23', idade: 7, mpa: null, hoje: '2026-11-30' }), 'hoje')
conferir('CP ainda vem', situacaoDoCP({ dataConcretagem: '2026-11-30', idade: 28, mpa: null, hoje: '2026-11-30' }), 'aguardando')

conferir('tempo 1h20', tempoNaObra('08:10', '09:30'), '1h20')
conferir('tempo 45 min', tempoNaObra('08:10', '08:55'), '45 min')
conferir('tempo sem saída', tempoNaObra('08:10', ''), null)

conferir('sem caminhão', situacaoQualidade([]), 'sem')
conferir('concretada', situacaoQualidade([{ rompimentos: [] }]), 'concretada')
conferir('rompida', situacaoQualidade([{ rompimentos: [] }, { rompimentos: [{ mpa: 30 }] }]), 'rompida')

conferir('pilar aceita concreto', aceitaConcreto({ tipo: 'pilar' }), true)
conferir('parede não aceita concreto', aceitaConcreto({ tipo: 'parede' }), false)

// Camada de dados: quem pode, guarda certo e cada obra vê a sua.
const G = '1abcdefghijklmnopqrstu'
dados.definirUsuarioAtual((await dados.entrarComoDemo('cliente')).data); dados.definirObraAtual('o1')
conferir('cliente não registra', (await dados.salvarCaminhao(G, cam)).erro, 'Só o engenheiro e a equipe de campo registram a qualidade.')
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data)
const r1 = await dados.salvarCaminhao(G, { ...cam, slump: 12 })
conferir('campo registra caminhão', r1.erro, null)
const id = r1.data.find((c) => c.guid === G).id
conferir('caminhão inválido recusado', (await dados.salvarCaminhao(G, { ...cam, chegada: '' })).erro, 'Informe a hora de chegada do caminhão.')
conferir('idade inválida recusada', (await dados.registrarRompimento(id, { idade: 3, mpa: [30, null] })).erro, 'Idade do corpo de prova inválida.')
await dados.registrarRompimento(id, { idade: 28, mpa: [30, 31] })
await dados.registrarRompimento(id, { idade: 7, mpa: [20, null] })
const r2 = await dados.registrarRompimento(id, { idade: 7, mpa: [20, 22.5] })
conferir('dois CPs por idade, em ordem, sem duplicar', r2.data.find((c) => c.id === id).rompimentos.map((x) => [x.idade, x.mpa]), [[7, [20, 22.5]], [28, [30, 31]]])
const r3 = await dados.salvarCaminhao(G, { ...cam, id, slump: 11 })
conferir('editar o caminhão mantém os rompimentos', [r3.data.find((c) => c.id === id).slump, r3.data.find((c) => c.id === id).rompimentos.length], [11, 2])
const romp = r3.data.find((c) => c.id === id).rompimentos[0].id
conferir('apagar rompimento', (await dados.apagarRegistroConcreto(id, romp)).data.find((c) => c.id === id).rompimentos.map((x) => x.idade), [28])
conferir('apagar caminhão', (await dados.apagarRegistroConcreto(id)).data.length, 0)
await dados.salvarCaminhao(G, cam)
dados.definirObraAtual('o2')
conferir('outra obra não vê', (await dados.listarConcretagens()).data.length, 0)

console.log(`${ok}/${tot} — qualidade do concreto na peça`)
process.exit(ok === tot ? 0 : 1)
