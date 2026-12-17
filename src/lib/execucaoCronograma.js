// Execução da obra pelo % concluído que o próprio cronograma traz (MS Project, PDF ou CSV):
// assim que o cronograma é ligado ao 3D, a obra já mostra quanto está feito, sem precisar marcar
// peça por peça. Dentro de cada tarefa, as peças contam como feitas na ordem da obra (andar mais
// baixo primeiro) até o % da tarefa. Puras: sem React, sem 3D, sem banco.
import { diaNum, emOrdemDeObra } from './simulacao.js'
import { recalcularResumos } from './cronogramaEdicao.js'
import { CORES_4D } from './project.js'

const DATA = /^\d{4}-\d{2}-\d{2}$/
const um = (x) => Math.round(x * 10) / 10

// Peso de cada peça pelo custo. Peça sem custo onde outras têm vale a média delas (senão ela
// nunca contaria); sem custo nenhum, todas valem 1 (conta por peça). → { peso(id), temCusto }
function pesosDasPecas(ids, pesoDe) {
  const custo = (id) => Math.max(0, Number(pesoDe(id)) || 0)
  const comCusto = ids.filter((id) => custo(id) > 0)
  if (!comCusto.length) return { peso: () => 1, temCusto: false }
  const media = comCusto.reduce((s, id) => s + custo(id), 0) / comCusto.length
  return { peso: (id) => custo(id) || media, temCusto: true }
}

// tarefas: as do cronograma; ligacoes: [{ uid, pecas: [ids] }]; elevacaoDe(id): altura do andar
// da peça; pesoDe(id): custo da peça (0 sem orçamento: aí conta por peça); andarDe(id): id do andar;
// feita(id): peça com término marcado na obra (entra primeiro na conta da tarefa, antes da ordem);
// andamento(id): peça começada na obra (início marcado) e ainda sem término.
// soMarcadas: só as peças com término marcado contam como feitas (o % de cada tarefa vem delas,
// pesado pelo custo; o "% concluída" do arquivo é ignorado). Pedido do dono, 07/12.
// → { obra: { pelasTarefas, faltaTarefas, pelasPecas, andamentoPecas, faltaPecas, base, valorTotal, valorFeito },
//     tarefas: [{ …, pct, pctAndamento, falta }], porAndar: [...], executadas: Set, emAndamento: Set }
export function execucaoPeloCronograma({ tarefas, ligacoes, elevacaoDe = () => 0, pesoDe = () => 0, andarDe = () => null, feita = () => false, andamento = () => false, soMarcadas = false }) {
  const folhas = tarefas.filter((t) => !t.resumo && DATA.test(t.inicio ?? '') && DATA.test(t.fim ?? ''))
  const pecasDe = {}
  for (const l of ligacoes) pecasDe[l.uid] = [...(pecasDe[l.uid] ?? []), ...l.pecas]
  const executadas = new Set()
  const emAndamento = new Set()
  let somaDur = 0
  let somaFeito = 0
  const linhas = folhas.map((t) => {
    const ordem = emOrdemDeObra([...new Set(pecasDe[t.uid] ?? [])], elevacaoDe)
    const ids = [...ordem.filter(feita), ...ordem.filter((id) => !feita(id))] // as marcadas na obra contam primeiro
    const pct = soMarcadas ? (pctDasTarefasPelasPecas({ ligacoes, uids: [t.uid], feita, pesoDe })[t.uid] ?? 0) : Math.min(100, Math.max(0, Number(t.pct) || 0))
    const feitas = soMarcadas ? ids.filter(feita).length : Math.round((ids.length * pct) / 100)
    ids.slice(0, feitas).forEach((id) => executadas.add(id))
    const comecadas = ids.slice(feitas).filter(andamento) // começadas na obra e ainda não contadas como feitas
    comecadas.forEach((id) => emAndamento.add(id))
    const pctAndamento = ids.length ? Math.min(100 - pct, Math.round((comecadas.length / ids.length) * 100)) : 0
    const dur = Math.abs(diaNum(t.fim) - diaNum(t.inicio)) + 1
    somaDur += dur
    somaFeito += dur * pct
    return { uid: t.uid, nome: t.nome, acima: t.acima ?? [], inicio: t.inicio, fim: t.fim, pct, pctAndamento, falta: 100 - pct, pecas: ids.length, feitas, andamento: comecadas.length, dur, ids }
  })
  // Peça em mais de uma tarefa entra uma vez só no total; conta como feita se alguma parte dela já foi.
  const todas = [...new Set(ligacoes.flatMap((l) => l.pecas))]
  const { peso, temCusto } = pesosDasPecas(todas, pesoDe)
  const pesoTotal = todas.reduce((s, id) => s + peso(id), 0)
  const pesoFeito = todas.filter((id) => executadas.has(id)).reduce((s, id) => s + peso(id), 0)
  for (const id of executadas) emAndamento.delete(id) // peça feita numa tarefa não fica "em andamento" por outra
  const pesoAndamento = [...emAndamento].reduce((s, id) => s + peso(id), 0)
  for (const l of linhas) {
    l.pesoObra = somaDur ? um((l.dur / somaDur) * 100) : 0 // quanto a tarefa vale no % da obra (pelo prazo)
    l.valor = temCusto ? Math.round(l.ids.reduce((s, id) => s + peso(id), 0) * 100) / 100 : null
    delete l.ids
    delete l.dur
  }
  const andares = {}
  for (const id of todas) {
    const a = (andares[andarDe(id) ?? ''] ??= { andar: andarDe(id) ?? null, pecas: 0, feitas: 0 })
    a.pecas++
    if (executadas.has(id)) a.feitas++
  }
  return {
    obra: {
      pelasTarefas: somaDur ? um(somaFeito / somaDur) : 0, // como o Project: % de cada tarefa pesado pelo prazo dela
      faltaTarefas: somaDur ? um(100 - somaFeito / somaDur) : 0, // o acumulado que falta para terminar
      pelasPecas: pesoTotal ? um((pesoFeito / pesoTotal) * 100) : 0, // o que o 3D mostra feito, pesado pelo custo (ou por peça)
      andamentoPecas: pesoTotal ? um((pesoAndamento / pesoTotal) * 100) : 0, // começado e ainda não terminado
      faltaPecas: pesoTotal ? um(((pesoTotal - pesoFeito) / pesoTotal) * 100) : 0,
      base: temCusto ? 'custo' : 'pecas',
      valorTotal: temCusto ? Math.round(pesoTotal * 100) / 100 : null, // 5D: quanto vale o que está ligado ao 3D
      valorFeito: temCusto ? Math.round(pesoFeito * 100) / 100 : null, // e quanto disso já foi executado
      pecas: todas.length,
      feitas: todas.filter((id) => executadas.has(id)).length,
    },
    tarefas: linhas,
    porAndar: Object.values(andares).map((a) => ({ ...a, pct: a.pecas ? um((a.feitas / a.pecas) * 100) : 0 })),
    executadas,
    emAndamento,
  }
}

// % de cada tarefa pelas peças dela marcadas como feitas na obra, pesado pelo custo de cada peça
// (sem custo, por peça; peça sem custo vale a média). Inteiro, como o cronograma guarda; 100 só com todas. → { uid: pct } das tarefas com peça.
export function pctDasTarefasPelasPecas({ ligacoes, uids, feita, pesoDe = () => 0 }) {
  const r = {}
  for (const uid of new Set(uids)) {
    const ids = [...new Set(ligacoes.filter((l) => l.uid === uid).flatMap((l) => l.pecas))]
    if (!ids.length) continue
    const { peso } = pesosDasPecas(ids, pesoDe)
    const total = ids.reduce((s, id) => s + peso(id), 0)
    const feitas = ids.filter(feita)
    const pct = Math.round((feitas.reduce((s, id) => s + peso(id), 0) / total) * 100)
    r[uid] = feitas.length === ids.length ? 100 : Math.min(99, pct) // 100% só com todas feitas
  }
  return r
}

// Aba Execução % no 3D (pedido do dono, 17/12): executada ou concretada em verde; o resto transparente, tipo fantasma.
export const estiloDaExecucao = (pronta) => (pronta ? { cor: CORES_4D.concluida, opacidade: 1 } : { cor: '#8FA39A', opacidade: 0.1 })

// O cronograma como a obra marcou: o % de cada tarefa vem só das peças com término marcado
// (tarefa sem peça marcada fica 0; o "% concluída" do arquivo não conta) e os resumos, das filhas.
export function projetoPeloMarcado(projeto, { ligacoes, feita, pesoDe = () => 0 }) {
  const pct = pctDasTarefasPelasPecas({ ligacoes, uids: projeto.tarefas.filter((t) => !t.resumo).map((t) => t.uid), feita, pesoDe })
  return recalcularResumos({ ...projeto, tarefas: projeto.tarefas.map((t) => (t.resumo ? t : { ...t, pct: pct[t.uid] ?? 0 })) })
}
