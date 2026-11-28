// Qualidade — aba Pendências: indicadores, filtros, numeração, fluxo de status e o log de observações.
import {
  estaVencida, kpisPendencias, pendentesPorResponsavel, filtrarPendencias, ordenarPendencias, proximoNumero,
  carimbo, acrescentarObservacao, conferirMudancaStatus, validarPendencia, pendenciaEmBranco, temAlgoNaPendencia,
} from '../src/lib/qualidade.js'
import { criarMock } from '../src/lib/mockData.js'
import {
  definirUsuarioAtual, definirObraAtual, entrarComoDemo, listarPendencias, criarPendencia, mudarStatusPendencia, anotarPendencia, excluirPendencia,
} from '../src/lib/dados.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const hoje = '2026-11-27'
const lista = criarMock(hoje).pendencias.filter((p) => p.obra_id === 'o1')

conferir('indicadores do exemplo', kpisPendencias(lista), { total: 6, pendentes: 3, andamento: 2, resolvidos: 1 })
conferir('só a fissura está vencida', lista.filter((p) => estaVencida(p, hoje)).map((p) => p.numero_registro), [1])
conferir('resolvida com prazo passado não conta como vencida', estaVencida({ status: 'resolvido', prazo: '2020-01-01' }, hoje), false)
conferir('prazo hoje ainda não está vencido', estaVencida({ status: 'pendente', prazo: hoje }, hoje), false)
conferir('pendentes por responsável, maior primeiro', pendentesPorResponsavel(lista), [
  { responsavel: 'Juliana Prado', total: 2 }, { responsavel: 'Ricardo Alves', total: 2 }, { responsavel: 'Marcos Dias', total: 1 }])

const nums = (f) => filtrarPendencias(lista, f, hoje).map((p) => p.numero_registro)
conferir('filtro por situação', nums({ status: 'em_andamento' }), [2, 5])
conferir('filtro por responsável', nums({ responsavel: 'Marcos Dias' }), [4])
conferir('filtro atrasados', nums({ prazo: 'atrasados' }), [1])
conferir('filtro hoje', nums({ prazo: 'hoje' }), [5])
conferir('filtro esta semana (hoje até 6 dias, sem resolvidas)', nums({ prazo: 'semana' }), [2, 4, 5])
conferir('busca sem acento acha com acento', nums({ busca: 'eletroduto' }), [2])
conferir('busca pelo local', nums({ busca: 'shaft' }), [5])
conferir('busca pelo número', nums({ busca: '#3' }), [3])
conferir('filtros combinados', nums({ status: 'pendente', responsavel: 'Ricardo Alves' }), [1, 6])
conferir('mais recentes primeiro', ordenarPendencias(lista).map((p) => p.numero_registro), [6, 5, 4, 3, 2, 1])
conferir('próximo número', proximoNumero(lista), 7)
conferir('primeiro número de uma obra sem pendências', proximoNumero([]), 1)

const agora = new Date(2026, 10, 27, 9, 5)
conferir('carimbo no fuso local', carimbo(agora), '[27/11/2026 09:05]')
conferir('nota nova vai para cima do histórico', acrescentarObservacao('[26/11/2026 10:00] antiga', '  nova  ', agora), '[27/11/2026 09:05] nova\n[26/11/2026 10:00] antiga')
conferir('primeira nota sem histórico', acrescentarObservacao('', 'primeira', agora), '[27/11/2026 09:05] primeira')

conferir('pendente → em andamento pode', conferirMudancaStatus({ status: 'pendente' }, 'em_andamento'), null)
conferir('pendente → resolvido direto não pode', conferirMudancaStatus({ status: 'pendente' }, 'resolvido', { foto_evidencia: 'x' }), 'Essa mudança de situação não é permitida.')
conferir('resolver sem foto de evidência não pode', conferirMudancaStatus({ status: 'em_andamento' }, 'resolvido'), 'Para resolver, anexe a foto da correção.')
conferir('resolvido não volta', conferirMudancaStatus({ status: 'resolvido' }, 'pendente'), 'Essa mudança de situação não é permitida.')

conferir('formulário vazio pede os obrigatórios', Object.keys(validarPendencia({ ...pendenciaEmBranco(hoje), prazo: '' })).sort(), ['descricao', 'empresa', 'local', 'prazo', 'responsavel'])
conferir('prazo nasce com hoje', pendenciaEmBranco(hoje).prazo, hoje)
conferir('em branco fecha sem perguntar', temAlgoNaPendencia(pendenciaEmBranco(hoje), hoje), false)
conferir('com foto pergunta antes de fechar', temAlgoNaPendencia({ ...pendenciaEmBranco(hoje), foto: { nome: 'a', url: 'b' } }, hoje), true)

// Camada de dados
const campo = (await entrarComoDemo('campo')).data
definirUsuarioAtual(campo); definirObraAtual('o1')
conferir('equipe de campo lê as pendências da obra', (await listarPendencias()).data.length, 6)
const nova = await criarPendencia({ descricao: 'Teste', local: 'Apto 101', pavimento: '', empresa: 'Hidrotec (fictícia)', responsavel: 'Ricardo Alves', prazo: '2026-12-01', foto: null })
conferir('cria com número, obra, autor e situação', [nova.erro, nova.data.numero_registro, nova.data.obra_id, nova.data.vistoriado_por, nova.data.status], [null, 7, 'o1', campo.nome, 'pendente'])
conferir('camada recusa pendência sem descrição', (await criarPendencia({ descricao: '', local: 'x', empresa: 'x', responsavel: 'x', prazo: hoje })).erro, 'Descreva o problema.')
conferir('camada recusa resolver sem foto', (await mudarStatusPendencia(nova.data.id, 'resolvido')).erro, 'Essa mudança de situação não é permitida.')
await mudarStatusPendencia(nova.data.id, 'em_andamento')
const resolvida = await mudarStatusPendencia(nova.data.id, 'resolvido', { foto_evidencia: { nome: 'f.jpg', url: 'blob:x' } })
conferir('resolver grava evidência, data e nota no histórico', [resolvida.data.status, !!resolvida.data.data_resolucao, resolvida.data.observacoes.includes('Resolvida por Ricardo Alves')], ['resolvido', true, true])
conferir('observação entra no topo do histórico, com quem escreveu', (await anotarPendencia(nova.data.id, 'conferido no local')).data.observacoes.split('\n')[0].endsWith('conferido no local (Ricardo Alves)'), true)
conferir('observação vazia é recusada', (await anotarPendencia(nova.data.id, '   ')).erro, 'Escreva a observação.')
conferir('equipe de campo não exclui', (await excluirPendencia(nova.data.id)).erro, 'Só o engenheiro exclui pendências.')
definirObraAtual('o2')
conferir('a obra 2 tem só a dela', (await listarPendencias()).data.map((p) => p.id), ['pe7'])
const eng = (await entrarComoDemo('engenheiro')).data
definirUsuarioAtual(eng); definirObraAtual('o1')
conferir('engenheiro exclui', (await excluirPendencia(nova.data.id)).erro, null)
conferir('excluída some da lista', (await listarPendencias()).data.some((p) => p.id === nova.data.id), false)
const cliente = (await entrarComoDemo('cliente')).data
definirUsuarioAtual(cliente)
conferir('cliente não vê pendências', (await listarPendencias()).erro, 'Você não tem acesso à Qualidade.')

console.log(`${ok}/${tot} — qualidade: pendências`)
process.exit(ok === tot ? 0 : 1)
