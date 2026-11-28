// Regras da obra: status de frente, contrato, material, pavimento e a Matriz de Eisenhower.
import { seloFrente, situacaoContrato, seloContrato, statusPavimento, resumoPavimento, montarPainel, seloMaterial } from '../src/lib/regras.js'
import { diasEntre, somarDias } from '../src/lib/datas.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const hoje = '2026-11-27'

// Datas: virada de mês e de ano sem pular dia
conferir('somar dias vira o mês', somarDias('2026-11-28', 3), '2026-12-01')
conferir('somar dias vira o ano', somarDias('2026-12-31', 1), '2027-01-01')
conferir('dias entre datas', diasEntre('2026-11-21', hoje), 6)

// Frentes
conferir('frente parada há 6 dias', seloFrente({ status: 'parada', parada_desde: '2026-11-21', fim_previsto: '2026-12-06' }, hoje), { tipo: 'critico', texto: 'Parada há 6 dias' })
conferir('frente atrasada vira crítica', seloFrente({ status: 'em_andamento', fim_previsto: '2026-11-25' }, hoje), { tipo: 'critico', texto: '2 dias de atraso' })
conferir('frente terminando hoje é atenção', seloFrente({ status: 'em_andamento', fim_previsto: hoje }, hoje), { tipo: 'atencao', texto: 'Termina hoje' })
conferir('frente no prazo', seloFrente({ status: 'em_andamento', fim_previsto: '2026-12-20' }, hoje), { tipo: 'andamento', texto: 'Em andamento' })
conferir('frente concluída atrasada não acusa atraso', seloFrente({ status: 'concluida', fim_previsto: '2026-01-01' }, hoje).tipo, 'ok')

// Contratos
conferir('contrato encerrado não vence', situacaoContrato({ encerrado: true, vencimento: '2020-01-01' }, hoje), 'encerrado')
conferir('contrato vencido', situacaoContrato({ encerrado: false, vencimento: '2026-11-20' }, hoje), 'vencido')
conferir('contrato vence em 30 dias entra no aviso', situacaoContrato({ encerrado: false, vencimento: '2026-12-27' }, hoje), 'vence_em_breve')
conferir('contrato vence em 31 dias ainda é vigente', situacaoContrato({ encerrado: false, vencimento: '2026-12-28' }, hoje), 'vigente')
conferir('contrato vencendo em 3 dias é crítico', seloContrato({ encerrado: false, vencimento: '2026-11-30' }, hoje).tipo, 'critico')
conferir('contrato vencendo em 18 dias é atenção', seloContrato({ encerrado: false, vencimento: '2026-12-15' }, hoje).tipo, 'atencao')

// Material
conferir('material abaixo do mínimo é crítico', seloMaterial({ saldo: 320, minimo: 2000 }).tipo, 'critico')
conferir('material perto do mínimo é atenção', seloMaterial({ saldo: 9, minimo: 8 }).tipo, 'atencao')

// Pavimento
conferir('pavimento sem frente não foi iniciado', statusPavimento([]), 'nao_iniciado')
conferir('uma frente parada para o pavimento', statusPavimento([{ status: 'concluida' }, { status: 'parada' }]), 'parado')
conferir('tudo concluído', statusPavimento([{ status: 'concluida' }, { status: 'concluida' }]), 'concluido')
conferir('concluída + não iniciada = em andamento', statusPavimento([{ status: 'concluida' }, { status: 'nao_iniciada' }]), 'andamento')
conferir('avanço ponderado pelo valor', resumoPavimento([{ valor_orcado: 300, percentual: 100 }, { valor_orcado: 100, percentual: 0 }]), { orcado: 400, executado: 300, fisico: 75 })
conferir('avanço sem valores (equipe de campo) usa a média', resumoPavimento([{ percentual: 100 }, { percentual: 50 }]).fisico, 75)

// Matriz de Eisenhower
const painel = montarPainel({
  hoje,
  pavimentos: [{ id: 'p14', nome: '14º' }],
  frentes: [{ id: 'f1', pavimento_id: 'p14', servico: 'Alvenaria', status: 'parada', parada_desde: '2026-11-21', fim_previsto: '2026-12-10' }],
  contratos: [
    { id: 'c1', fornecedor: 'A', objeto: 'x', encerrado: false, vencimento: '2026-11-30' },
    { id: 'c2', fornecedor: 'B', objeto: 'y', encerrado: false, vencimento: '2026-12-15' },
    { id: 'c3', fornecedor: 'C', objeto: 'z', encerrado: false, vencimento: '2027-06-01' },
  ],
  materiais: [{ id: 'm1', nome: 'Bloco', unidade: 'un', saldo: 10, minimo: 100 }, { id: 'm2', nome: 'Areia', unidade: 'm³', saldo: 50, minimo: 8 }],
  tarefas: [
    { id: 't1', titulo: 'Arquivar', quadrante: 'eliminar', responsavel: 'P', prazo: null, concluida: false },
    { id: 't2', titulo: 'Feita', quadrante: 'fazer_agora', responsavel: 'P', prazo: hoje, concluida: true },
  ],
})
conferir('frente parada vai para Fazer agora', painel.fazer_agora.some((i) => i.id === 'frente-f1'), true)
conferir('contrato em 3 dias vai para Fazer agora', painel.fazer_agora.some((i) => i.id === 'contrato-c1'), true)
conferir('contrato em 18 dias vai para Agendar', painel.agendar.map((i) => i.id), ['contrato-c2'])
conferir('contrato longe não aparece', JSON.stringify(painel).includes('contrato-c3'), false)
conferir('só material abaixo do mínimo vai para Delegar', painel.delegar.map((i) => i.id), ['material-m1'])
conferir('tarefa concluída não aparece', JSON.stringify(painel).includes('tarefa-t2'), false)
conferir('tarefa fica no quadro escolhido', painel.eliminar.map((i) => i.id), ['tarefa-t1'])

console.log(`${ok}/${tot} — regras da obra`)
process.exit(ok === tot ? 0 : 1)
