// Formulário do Diário de obra: validação, montagem do registro e confirmação ao fechar.
import { diarioEmBranco, validarDiario, montarDiario, temAlgoPreenchido } from '../src/lib/diario.js'
import { definirUsuarioAtual, definirObraAtual, entrarComoDemo, lancarDiario, listarDiarios } from '../src/lib/dados.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const hoje = '2026-11-27'
const valido = () => ({ ...diarioEmBranco(hoje), efetivo: [{ equipe: 'Pedreiros', qtd: '12', padrao: true }], servicos: 'Alvenaria do 14º\n\n  Reboco do 9º  ' })

// Validação
conferir('formulário em branco pede efetivo e serviço', Object.keys(validarDiario(diarioEmBranco(hoje))).sort(), ['efetivo', 'servicos'])
conferir('formulário preenchido passa', validarDiario(valido()), {})
conferir('data vazia é recusada', validarDiario({ ...valido(), data: '' }).data, 'Escolha a data do diário.')
conferir('dois diários no mesmo dia são recusados', validarDiario(valido(), { diariosDaObra: [{ data: hoje }] }).data, 'Já existe um diário de 27/11 nesta obra.')
conferir('efetivo com letra é recusado', validarDiario({ ...valido(), efetivo: [{ equipe: 'Pedreiros', qtd: '1a' }, { equipe: 'Serventes', qtd: '3' }] }).efetivo_0, 'Só números inteiros.')
conferir('efetivo negativo é recusado', validarDiario({ ...valido(), efetivo: [{ equipe: 'Pedreiros', qtd: '-2' }, { equipe: 'Serventes', qtd: '3' }] }).efetivo_0, 'Só números inteiros.')
conferir('equipe nova com gente precisa de nome', validarDiario({ ...valido(), efetivo: [{ equipe: '', qtd: '4' }] }).efetivo_0, 'Escreva o nome da equipe.')
conferir('efetivo todo zerado é recusado', validarDiario({ ...valido(), efetivo: [{ equipe: 'Pedreiros', qtd: '0' }] }).efetivo, 'Informe quantas pessoas trabalharam em pelo menos uma equipe.')
conferir('temperatura com vírgula passa', validarDiario({ ...valido(), temperatura: '28,5' }).temperatura, undefined)
conferir('temperatura absurda é recusada', validarDiario({ ...valido(), temperatura: '300' }).temperatura, 'Use só números, entre -10 e 50 °C.')

// Montagem do registro
const reg = montarDiario({ ...valido(), clima_tarde: 'Chuva', temperatura: '28,5', ocorrencias: 'Falta de bloco', parou: true,
  efetivo: [{ equipe: 'Pedreiros', qtd: '12' }, { equipe: 'Serventes', qtd: '' }, { equipe: ' Eletricistas ', qtd: '2' }] }, 'Ricardo Alves')
conferir('choveu quando um dos períodos teve chuva', reg.choveu, true)
conferir('temperatura vira número', reg.temperatura, 28.5)
conferir('equipe sem gente fica de fora; nome sem espaço sobrando', reg.efetivo, [{ equipe: 'Pedreiros', qtd: 12 }, { equipe: 'Eletricistas', qtd: 2 }])
conferir('uma linha por serviço, sem linha vazia', reg.servicos.map((s) => s.titulo), ['Alvenaria do 14º', 'Reboco do 9º'])
conferir('ocorrência que parou serviço é crítica', reg.ocorrencias, [{ tipo: 'critico', titulo: 'Falta de bloco', detalhe: '' }])
conferir('a data é a digitada, sem conversão de fuso', reg.data, hoje)

// Confirmação ao fechar
conferir('em branco fecha sem perguntar', temAlgoPreenchido(diarioEmBranco(hoje), hoje), false)
conferir('com algo digitado pergunta antes', temAlgoPreenchido({ ...diarioEmBranco(hoje), servicos: 'x' }, hoje), true)
conferir('equipe nova acrescentada conta como preenchido', temAlgoPreenchido({ ...diarioEmBranco(hoje), efetivo: [...diarioEmBranco(hoje).efetivo, { equipe: '', qtd: '' }] }, hoje), true)

// Camada de dados: obra, autor, permissão e dia repetido
const campo = (await entrarComoDemo('campo')).data
definirUsuarioAtual(campo); definirObraAtual('o1')
const novo = await lancarDiario(montarDiario({ ...valido(), data: '2030-01-15' }, 'ignorado'))
conferir('equipe de campo lança o diário', novo.erro, null)
conferir('o diário nasce na obra escolhida', novo.data.obra_id, 'o1')
conferir('quem lançou é quem está logado', novo.data.lancado_por, campo.nome)
conferir('o diário aparece na lista da obra', (await listarDiarios()).data.some((d) => d.id === novo.data.id), true)
conferir('mesmo dia de novo é recusado pela camada também', (await lancarDiario(montarDiario({ ...valido(), data: '2030-01-15' }, 'x'))).erro, 'Já existe um diário de 15/01 nesta obra.')
definirObraAtual('o2')
conferir('o diário da obra 1 não aparece na obra 2', (await listarDiarios()).data.some((d) => d.id === novo.data.id), false)
const cliente = (await entrarComoDemo('cliente')).data
definirUsuarioAtual(cliente); definirObraAtual('o1')
conferir('cliente não lança diário', (await lancarDiario(montarDiario(valido(), 'x'))).erro, 'Você não pode lançar o diário.')

console.log(`${ok}/${tot} — formulário do diário`)
process.exit(ok === tot ? 0 : 1)
