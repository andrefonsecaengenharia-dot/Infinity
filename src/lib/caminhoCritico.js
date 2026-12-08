// Caminho crítico do cronograma, como o MS Project: tarefa crítica é a que tem folga total zero,
// isto é, qualquer dia de atraso nela atrasa o fim da obra. Folga contada em dias úteis (seg a sex)
// pelas predecessoras (término → início). Puras: sem React, sem banco.
// shortcut: não lê o tipo do vínculo (II, TT, IT) nem o atraso/adiantamento (lag) nem o calendário
// do Project; quando o cronograma usar isso, ler <Type>/<LinkLag> no lerProjectXml.

const DATA = /^\d{4}-\d{2}-\d{2}$/
const DIA = 86400000
const utc = (iso) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))

// Dias úteis depois de `a` e antes de `b` (sem contar os dois). a >= b → 0 ou negativo (sobreposição).
export function diasUteisEntre(a, b) {
  const ini = utc(a)
  const fim = utc(b)
  if (fim <= ini) return -Math.round((ini - fim) / DIA) // começa antes de a anterior terminar: sem folga
  let n = 0
  for (let t = ini + DIA; t < fim; t += DIA) {
    const d = new Date(t).getUTCDay()
    if (d !== 0 && d !== 6) n++
  }
  return n
}

// tarefas: as do cronograma (uid, inicio, fim, resumo, estrutura "1.2.3", predecessoras [uid]).
// → { criticas: Set(uid) (tarefas e resumos com tarefa crítica dentro), folga: { uid: dias úteis },
//     semVinculos: nenhuma tarefa tem predecessora (aí só o que termina no fim da obra sai crítico) }
export function caminhoCritico(tarefas) {
  const comData = tarefas.filter((t) => DATA.test(t.inicio ?? '') && DATA.test(t.fim ?? ''))
  const porUid = Object.fromEntries(comData.map((t) => [t.uid, t]))
  const porEstrutura = Object.fromEntries(comData.filter((t) => t.estrutura).map((t) => [t.estrutura, t]))
  const fimObra = comData.reduce((m, t) => (t.fim > m ? t.fim : m), '')
  const sucessoras = {}
  for (const t of comData) for (const p of t.predecessoras ?? []) if (porUid[p] && p !== t.uid) (sucessoras[p] ??= []).push(t.uid)
  // Vínculo num resumo vale para as tarefas dentro dele (como no Project).
  const acima = (t) => {
    const partes = (t.estrutura ?? '').split('.').filter(Boolean)
    return partes.slice(0, -1).map((_, i) => porEstrutura[partes.slice(0, i + 1).join('.')]).filter(Boolean)
  }
  const folga = {}
  const visitando = new Set()
  function folgaDe(uid) {
    if (folga[uid] != null) return folga[uid]
    if (visitando.has(uid)) return Infinity // vínculo em círculo: não trava a conta
    visitando.add(uid)
    const t = porUid[uid]
    const seguintes = new Set([...(sucessoras[uid] ?? []), ...acima(t).flatMap((r) => sucessoras[r.uid] ?? [])])
    // Sem sucessora: a folga é até o fim da obra (dias úteis depois do término, o último dia incluído).
    const ultimoUtil = t.fim < fimObra && ![0, 6].includes(new Date(utc(fimObra)).getUTCDay()) ? 1 : 0
    let f = seguintes.size ? Infinity : Math.max(0, diasUteisEntre(t.fim, fimObra)) + ultimoUtil
    for (const s of seguintes) f = Math.min(f, diasUteisEntre(t.fim, porUid[s].inicio) + folgaDe(s))
    visitando.delete(uid)
    folga[uid] = f
    return f
  }
  const criticas = new Set()
  for (const t of comData) {
    if (t.resumo) continue
    if (folgaDe(t.uid) <= 0) {
      criticas.add(t.uid)
      for (const r of acima(t)) criticas.add(r.uid)
    }
  }
  return { criticas, folga, semVinculos: !Object.keys(sucessoras).length }
}
