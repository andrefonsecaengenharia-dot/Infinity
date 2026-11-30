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
