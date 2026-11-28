// Regras de negócio da obra. Puras: sem React, sem banco, sem window.
// Se mudar o vocabulário de status aqui, mude o CHECK do banco junto (Etapa 7).
import { diasEntre } from './datas.js'

export const STATUS_FRENTE = {
  nao_iniciada: 'Não iniciada',
  em_andamento: 'Em andamento',
  parada: 'Parada',
  concluida: 'Concluída',
}

export const QUADRANTES = [
  { id: 'fazer_agora', nome: 'Fazer agora', dica: 'Urgente e importante' },
  { id: 'agendar', nome: 'Agendar', dica: 'Importante, sem pressa' },
  { id: 'delegar', nome: 'Delegar', dica: 'Urgente, outra pessoa resolve' },
  { id: 'eliminar', nome: 'Eliminar', dica: 'Nem urgente, nem importante' },
]

export const STATUS_MEDICAO = {
  rascunho: 'Rascunho',
  enviada: 'Enviada',
  aprovada: 'Aprovada',
}

export const STATUS_PAVIMENTO = {
  concluido: 'Concluído',
  andamento: 'Em andamento',
  parado: 'Parado',
  nao_iniciado: 'Não iniciado',
}

// Limites que decidem urgência. Um lugar só, para o painel e as listas concordarem.
export const LIMITES = {
  contratoVenceEmDias: 30,
  contratoUrgenteEmDias: 7,
  frenteTerminaEmDias: 3,
}

export function diasParada(frente, hoje) {
  if (frente.status !== 'parada' || !frente.parada_desde) return 0
  return Math.max(0, diasEntre(frente.parada_desde, hoje))
}

export function diasDeAtraso(frente, hoje) {
  if (frente.status === 'concluida' || !frente.fim_previsto) return 0
  return Math.max(0, diasEntre(frente.fim_previsto, hoje))
}

// Selo de status de uma frente: { tipo: ok | andamento | atencao | critico | neutro, texto }
export function seloFrente(frente, hoje) {
  if (frente.status === 'concluida') return { tipo: 'ok', texto: 'Concluída' }
  if (frente.status === 'nao_iniciada') return { tipo: 'neutro', texto: 'Não iniciada' }
  if (frente.status === 'parada') {
    const d = diasParada(frente, hoje)
    return { tipo: 'critico', texto: d === 0 ? 'Parada hoje' : `Parada há ${d} ${d === 1 ? 'dia' : 'dias'}` }
  }
  const atraso = diasDeAtraso(frente, hoje)
  if (atraso > 0) return { tipo: 'critico', texto: `${atraso} ${atraso === 1 ? 'dia' : 'dias'} de atraso` }
  const faltam = diasEntre(hoje, frente.fim_previsto)
  if (faltam <= LIMITES.frenteTerminaEmDias) return { tipo: 'atencao', texto: faltam === 0 ? 'Termina hoje' : `Termina em ${faltam} ${faltam === 1 ? 'dia' : 'dias'}` }
  return { tipo: 'andamento', texto: 'Em andamento' }
}

// Situação de um contrato pela data de vencimento.
export function situacaoContrato(contrato, hoje) {
  if (contrato.encerrado) return 'encerrado'
  const faltam = diasEntre(hoje, contrato.vencimento)
  if (faltam < 0) return 'vencido'
  if (faltam <= LIMITES.contratoVenceEmDias) return 'vence_em_breve'
  return 'vigente'
}

export function seloContrato(contrato, hoje) {
  const s = situacaoContrato(contrato, hoje)
  const faltam = diasEntre(hoje, contrato.vencimento)
  if (s === 'encerrado') return { tipo: 'neutro', texto: 'Encerrado' }
  if (s === 'vencido') return { tipo: 'critico', texto: `Vencido há ${-faltam} ${faltam === -1 ? 'dia' : 'dias'}` }
  if (s === 'vence_em_breve') {
    const tipo = faltam <= LIMITES.contratoUrgenteEmDias ? 'critico' : 'atencao'
    return { tipo, texto: faltam === 0 ? 'Vence hoje' : `Vence em ${faltam} ${faltam === 1 ? 'dia' : 'dias'}` }
  }
  return { tipo: 'ok', texto: 'Vigente' }
}

export function abaixoDoMinimo(material) {
  return material.saldo < material.minimo
}

export function seloMaterial(material) {
  if (material.saldo <= 0) return { tipo: 'critico', texto: 'Zerado' }
  if (abaixoDoMinimo(material)) return { tipo: 'critico', texto: 'Abaixo do mínimo' }
  if (material.saldo < material.minimo * 1.25) return { tipo: 'atencao', texto: 'Perto do mínimo' }
  return { tipo: 'ok', texto: 'Saldo ok' }
}

export function seloMedicao(medicao) {
  if (medicao.status === 'aprovada') return { tipo: 'ok', texto: 'Aprovada' }
  if (medicao.status === 'enviada') return { tipo: 'atencao', texto: 'Aguardando aprovação' }
  return { tipo: 'neutro', texto: 'Rascunho' }
}

// Situação do pavimento a partir das frentes dele.
export function statusPavimento(frentesDoPavimento) {
  if (frentesDoPavimento.length === 0) return 'nao_iniciado'
  if (frentesDoPavimento.some((f) => f.status === 'parada')) return 'parado'
  if (frentesDoPavimento.every((f) => f.status === 'concluida')) return 'concluido'
  if (frentesDoPavimento.some((f) => f.status !== 'nao_iniciada')) return 'andamento'
  return 'nao_iniciado'
}

// Avanço físico e financeiro de um pavimento, ponderado pelo valor de cada frente.
export function resumoPavimento(frentesDoPavimento) {
  const orcado = frentesDoPavimento.reduce((s, f) => s + (f.valor_orcado || 0), 0)
  const executado = frentesDoPavimento.reduce((s, f) => s + (f.valor_orcado || 0) * (f.percentual / 100), 0)
  const fisico = orcado > 0
    ? Math.round((executado / orcado) * 100)
    : frentesDoPavimento.length
      ? Math.round(frentesDoPavimento.reduce((s, f) => s + f.percentual, 0) / frentesDoPavimento.length)
      : 0
  return { orcado, executado: Math.round(executado), fisico }
}

export function percentual(parte, todo) {
  if (!todo) return 0
  return Math.round((parte / todo) * 100)
}

// Monta a Matriz de Eisenhower do Painel do dia.
// Tarefas entram no quadro que alguém escolheu; os alertas entram por regra:
// frente parada ou atrasada e contrato vencendo em até 7 dias → Fazer agora;
// contrato vencendo em até 30 dias → Agendar; material abaixo do mínimo → Delegar.
export function montarPainel({ frentes = [], tarefas = [], contratos = [], materiais = [], pavimentos = [], hoje }) {
  const quadros = { fazer_agora: [], agendar: [], delegar: [], eliminar: [] }
  const nomePav = Object.fromEntries(pavimentos.map((p) => [p.id, p.nome]))

  for (const f of frentes) {
    const selo = seloFrente(f, hoje)
    if (selo.tipo !== 'critico') continue
    quadros.fazer_agora.push({
      id: `frente-${f.id}`,
      titulo: `${f.servico} — ${nomePav[f.pavimento_id] ?? ''}`.trim(),
      meta: f.motivo_parada || f.responsavel || '',
      selo,
      peso: diasParada(f, hoje) + diasDeAtraso(f, hoje) + 100,
      alvo: { tela: 'frentes', params: { pavimentoId: f.pavimento_id } },
    })
  }

  for (const c of contratos) {
    const s = situacaoContrato(c, hoje)
    if (s !== 'vencido' && s !== 'vence_em_breve') continue
    const selo = seloContrato(c, hoje)
    const urgente = selo.tipo === 'critico'
    quadros[urgente ? 'fazer_agora' : 'agendar'].push({
      id: `contrato-${c.id}`,
      titulo: `Renovar contrato: ${c.fornecedor}`,
      meta: c.objeto,
      selo,
      peso: 50 - diasEntre(hoje, c.vencimento),
      alvo: { tela: 'contratos', params: {} },
    })
  }

  for (const m of materiais) {
    if (!abaixoDoMinimo(m)) continue
    quadros.delegar.push({
      id: `material-${m.id}`,
      titulo: `Comprar ${m.nome}`,
      meta: `Saldo ${m.saldo.toLocaleString('pt-BR')} ${m.unidade} · mínimo ${m.minimo.toLocaleString('pt-BR')}`,
      selo: seloMaterial(m),
      peso: 1 - m.saldo / Math.max(1, m.minimo),
      alvo: { tela: 'estoque', params: {} },
    })
  }

  for (const t of tarefas) {
    if (t.concluida || !quadros[t.quadrante]) continue
    const atraso = t.prazo ? diasEntre(t.prazo, hoje) : -999
    const selo = !t.prazo
      ? { tipo: 'neutro', texto: 'Sem prazo' }
      : atraso > 0
        ? { tipo: 'critico', texto: `${atraso} ${atraso === 1 ? 'dia' : 'dias'} de atraso` }
        : atraso === 0
          ? { tipo: 'atencao', texto: 'Hoje' }
          : { tipo: 'neutro', texto: `Em ${-atraso} ${atraso === -1 ? 'dia' : 'dias'}` }
    quadros[t.quadrante].push({
      id: `tarefa-${t.id}`,
      titulo: t.titulo,
      meta: t.responsavel,
      selo,
      peso: atraso,
      alvo: { tela: 'tarefas', params: {} },
    })
  }

  for (const q of Object.keys(quadros)) quadros[q].sort((a, b) => b.peso - a.peso)
  return quadros
}
