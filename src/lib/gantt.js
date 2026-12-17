// Gantt do planejado × real: para cada tarefa do executadoXProjetado, a barra do plano e a do
// real em % da largura (do primeiro dia ao último, contando plano, real e hoje), a evolução
// (executado) e o atraso (pontos que faltam para o previsto até hoje). Puras, sem React.
import { diasEntre, somarDias } from './datas.js'

// Atraso em pontos: o quanto o executado está abaixo do previsto até hoje (adiantada = 0).
export const atrasoPct = (projetado, executado) => (executado == null ? null : Math.max(0, Math.round((projetado - executado) * 10) / 10))

// tarefas: as de executadoXProjetado (uid, nome, acima, inicio, fim, projetado, executado,
// situacao, inicioReal, fimReal, pecas, feitas). Real vai do início real ao término real ou,
// sem término, até hoje.
export function linhasDoGantt(tarefas, hoje) {
  const reais = tarefas.map((x) => ({ inicio: x.inicioReal ?? null, fim: x.inicioReal ? x.fimReal ?? hoje : null }))
  const datas = [hoje, ...tarefas.flatMap((x) => [x.inicio, x.fim]), ...reais.flatMap((r) => [r.inicio, r.fim])].filter(Boolean).sort()
  if (tarefas.length === 0) return { de: hoje, ate: hoje, hojePct: 0, linhas: [], meses: [] }
  const de = datas[0]
  const ate = datas.at(-1)
  const total = diasEntre(de, ate) + 1
  const pos = (d) => Math.round((diasEntre(de, d) / total) * 10000) / 100
  const larg = (a, b) => Math.max(0.4, Math.round(((diasEntre(a, b) + 1) / total) * 10000) / 100)
  const linhas = tarefas.map((x, i) => {
    const r = reais[i]
    return {
      uid: x.uid, nome: x.nome, acima: x.acima ?? [], inicio: x.inicio, fim: x.fim, inicioReal: r.inicio, fimReal: x.fimReal ?? null,
      plano: { esq: pos(x.inicio), larg: larg(x.inicio, x.fim) },
      real: r.inicio ? { esq: pos(r.inicio), larg: larg(r.inicio, r.fim) } : null,
      evolucao: x.executado, previsto: x.projetado, atraso: atrasoPct(x.projetado, x.executado), situacao: x.situacao,
      pecas: x.pecas, feitas: x.feitas,
    }
  })
  // Marcas de mês para a régua de cima: o dia 1 de cada mês dentro do intervalo.
  const meses = []
  for (let d = `${de.slice(0, 7)}-01`; d <= ate; d = somarDias(`${d.slice(0, 7)}-28`, 4).slice(0, 7) + '-01') if (d >= de) meses.push({ data: d, esq: pos(d) })
  return { de, ate, hojePct: pos(hoje), linhas, meses }
}

// Resumo da obra para o topo: evolução, previsto até hoje e atraso (pontos).
export const resumoDoGantt = (obra) => ({ evolucao: obra.executado, previsto: obra.projetado, atraso: atrasoPct(obra.projetado, obra.executado) ?? 0, situacao: obra.situacao })

// ── Gantt da atividade (peça tocada na aba Cronograma) ──
// As tarefas do mesmo grupo da atividade escolhida (no máximo maxLinhas, com ela no meio), numa
// régua de dias (semanas acima de 21 dias, meses acima de 14 semanas), para ver a sequência e tocar a simulação.
// Executado em verde forte (o mesmo do 4D), em execução amarelo: no fundo escuro do 3D os dois aparecem bem.
export const CORES_ATIVIDADE = { planejada: '#BFC6C2', execucao: '#F5C518', concluida: '#3BDC6C' }
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

// Tarefas integradas (com peça no 3D) e as que ainda faltam integrar (pedido do dono, 17/12). Resumo não se liga a
// peça; marco também não, então não conta como pendência, mas sai junto quando se ocultam as não integradas.
export function separarPelaIntegracao(tarefas, ligacoes) {
  const comPeca = new Set(ligacoes.filter((l) => l.pecas.length > 0).map((l) => l.uid))
  const folhas = tarefas.filter((t) => !t.resumo && DATA_ISO.test(t.inicio ?? '') && DATA_ISO.test(t.fim ?? ''))
  return {
    integradas: folhas.filter((t) => comPeca.has(t.uid)),
    naoIntegradas: new Set(folhas.filter((t) => !t.marco && !comPeca.has(t.uid)).map((t) => t.uid)),
  }
}

// todas: o cronograma inteiro (todas as tarefas com data), com ou sem atividade escolhida.
export function ganttDaAtividade({ tarefas, uid, maxLinhas = 8, todas = false }) {
  const sel = tarefas.find((t) => t.uid === uid)
  if (!sel && !todas) return null
  const grupo = (t) => (t.acima ?? []).join('›')
  let linhas = tarefas
    .filter((t) => !t.resumo && DATA_ISO.test(t.inicio ?? '') && DATA_ISO.test(t.fim ?? '') && (todas || grupo(t) === grupo(sel)))
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.fim.localeCompare(b.fim))
  if (!todas && linhas.length > maxLinhas) {
    const i = linhas.findIndex((t) => t.uid === uid)
    const de = Math.min(Math.max(0, i - Math.floor(maxLinhas / 2)), linhas.length - maxLinhas)
    linhas = linhas.slice(de, de + maxLinhas)
  }
  if (!linhas.length) return null
  const inicio = linhas.map((t) => t.inicio).sort()[0]
  const fim = linhas.map((t) => t.fim).sort().at(-1)
  const dias = diasEntre(inicio, fim) + 1
  const passo = dias <= 21 ? 1 : dias <= 98 ? 7 : 30 // dias; até 14 semanas, semanas; depois, meses (cabe na tela)
  const colunas = []
  for (let d = 0; d < dias; d += passo) {
    const de = somarDias(inicio, d)
    colunas.push({ rotulo: passo === 1 ? `Dia ${d + 1}` : passo === 7 ? `Sem ${d / 7 + 1}` : `Mês ${d / 30 + 1}`, data: ddmm(de), largura: (Math.min(passo, dias - d) / dias) * 100 })
  }
  return {
    inicio, fim, dias, colunas, grupo: todas ? null : sel.acima?.at(-1) ?? null,
    linhas: linhas.map((t) => ({
      uid: t.uid, nome: t.nome, acima: t.acima ?? [], codigo: t.eap || t.id || String(t.uid), inicio: t.inicio, fim: t.fim, pct: t.pct ?? 0,
      esquerda: (diasEntre(inicio, t.inicio) / dias) * 100, largura: ((diasEntre(t.inicio, t.fim) + 1) / dias) * 100,
    })),
  }
}

// Situação da atividade num dia: planejada (ainda não começou), em execução ou concluída.
export const situacaoDaAtividade = (t, data) => (data < t.inicio ? 'planejada' : data > t.fim ? 'concluida' : 'execucao')

// Onde fica o traço do dia na régua (0 a 100): no meio do dia.
export const posicaoNaRegua = (g, data) => Math.min(100, Math.max(0, ((diasEntre(g.inicio, data) + 0.5) / g.dias) * 100))
