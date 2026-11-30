// Editar o cronograma dentro do app: criar, mudar e apagar tarefas, inclusive começando do
// zero, em cima do modelo 3D. Cada função devolve um cronograma NOVO (não mexe no que recebeu),
// com as tarefas-resumo recalculadas pelas filhas. Puras: sem React, sem banco, sem window.

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/

export function validarTarefa({ nome, inicio, fim, pct }) {
  const erros = {}
  if (!nome?.trim()) erros.nome = 'Dê um nome para a tarefa.'
  if (!DATA_ISO.test(inicio ?? '')) erros.inicio = 'Escolha a data de início.'
  if (!DATA_ISO.test(fim ?? '')) erros.fim = 'Escolha a data de término.'
  if (!erros.inicio && !erros.fim && fim < inicio) erros.fim = 'O término não pode ser antes do início.'
  const p = Number(String(pct ?? 0).replace(',', '.'))
  if (!Number.isFinite(p) || p < 0 || p > 100) erros.pct = 'Use um número de 0 a 100.'
  return erros
}

export function cronogramaVazio(nomeObra) {
  return { nome: `Cronograma ${nomeObra ?? 'da obra'}`, inicio: null, fim: null, tarefas: [], fonte: 'app' }
}

const proximoUid = (p) => String(p.tarefas.reduce((m, t) => Math.max(m, Number(t.uid) || 0), 0) + 1)
const ehDescendente = (t, estrutura) => t.estrutura.startsWith(`${estrutura}.`)

// Resumo = tarefa com filhas. Datas e % do resumo saem das filhas; o caminho "acima" de cada
// tarefa sai dos resumos; o cronograma inteiro vai do primeiro início ao último término.
export function recalcularResumos(projeto) {
  const tarefas = projeto.tarefas.map((t) => ({ ...t }))
  const porEstrutura = Object.fromEntries(tarefas.map((t) => [t.estrutura, t]))
  for (const t of tarefas) {
    const partes = t.estrutura.split('.')
    t.nivel = partes.length
    t.acima = partes.slice(0, -1).map((_, i) => porEstrutura[partes.slice(0, i + 1).join('.')]?.nome).filter(Boolean)
    t.resumo = tarefas.some((x) => ehDescendente(x, t.estrutura))
  }
  for (const t of [...tarefas].sort((a, b) => b.nivel - a.nivel)) {
    if (!t.resumo) continue
    const folhas = tarefas.filter((x) => ehDescendente(x, t.estrutura) && !x.resumo && x.inicio && x.fim)
    if (!folhas.length) continue
    t.inicio = folhas.map((x) => x.inicio).sort()[0]
    t.fim = folhas.map((x) => x.fim).sort().at(-1)
    t.pct = Math.round(folhas.reduce((s, x) => s + x.pct, 0) / folhas.length)
  }
  const comData = tarefas.filter((t) => t.inicio && t.fim)
  return { ...projeto, tarefas, inicio: comData.map((t) => t.inicio).sort()[0] ?? null, fim: comData.map((t) => t.fim).sort().at(-1) ?? null }
}

// Tarefa nova no fim do grupo escolhido (paiUid = um resumo) ou no fim do cronograma.
// Grupo novo: paiUid nulo e `grupo: true` cria um resumo vazio, para receber tarefas.
export function criarTarefa(projeto, { nome, inicio = null, fim = null, pct = 0, paiUid = null, grupo = false }) {
  const pai = paiUid ? projeto.tarefas.find((t) => t.uid === paiUid) : null
  if (paiUid && !pai) throw new Error('Grupo não encontrado no cronograma.')
  const irmas = projeto.tarefas.filter((t) => (pai ? t.estrutura.startsWith(`${pai.estrutura}.`) && t.nivel === pai.nivel + 1 : t.nivel === 1))
  const n = irmas.reduce((m, t) => Math.max(m, Number(t.estrutura.split('.').at(-1)) || 0), 0) + 1
  const estrutura = pai ? `${pai.estrutura}.${n}` : String(n)
  const uid = proximoUid(projeto)
  const nova = {
    uid, id: uid, nome: nome.trim(), eap: estrutura, estrutura, nivel: estrutura.split('.').length,
    inicio: grupo ? null : inicio, fim: grupo ? null : fim, pct: grupo ? 0 : Math.round(Number(String(pct).replace(',', '.')) || 0),
    resumo: false, marco: false, predecessoras: [], acima: [], baseInicio: null, baseFim: null, criadaNoApp: true,
  }
  // Entra logo depois da última tarefa do grupo (ou no fim), para a lista seguir a EAP.
  const ultima = pai ? projeto.tarefas.findLastIndex((t) => t.uid === pai.uid || ehDescendente(t, pai.estrutura)) : projeto.tarefas.length - 1
  const tarefas = [...projeto.tarefas.slice(0, ultima + 1), nova, ...projeto.tarefas.slice(ultima + 1)]
  return { projeto: recalcularResumos({ ...projeto, tarefas }), uid }
}

// Muda nome, datas e % de uma tarefa. No resumo só o nome muda (as datas vêm das filhas).
export function editarTarefa(projeto, uid, { nome, inicio, fim, pct }) {
  const alvo = projeto.tarefas.find((t) => t.uid === uid)
  if (!alvo) throw new Error('Tarefa não encontrada no cronograma.')
  const tarefas = projeto.tarefas.map((t) => {
    if (t.uid !== uid) return t
    const mudada = { ...t, nome: nome?.trim() || t.nome, editadaNoApp: true }
    if (!t.resumo) Object.assign(mudada, { inicio: inicio ?? t.inicio, fim: fim ?? t.fim, pct: pct == null ? t.pct : Math.round(Number(String(pct).replace(',', '.'))) })
    return mudada
  })
  return recalcularResumos({ ...projeto, tarefas })
}

// Apaga uma tarefa. Um grupo só sai vazio, para não sumir com tarefas sem querer.
export function apagarTarefa(projeto, uid) {
  const alvo = projeto.tarefas.find((t) => t.uid === uid)
  if (!alvo) throw new Error('Tarefa não encontrada no cronograma.')
  if (alvo.resumo) throw new Error('Este grupo tem tarefas dentro. Apague ou mova as tarefas antes.')
  return recalcularResumos({ ...projeto, tarefas: projeto.tarefas.filter((t) => t.uid !== uid) })
}

// Nome sugerido para a tarefa de uma peça: "Pilares · 2º Pavimento".
export const nomeSugerido = (nomeDoTipo, nomeDoPavimento) => [nomeDoTipo, nomeDoPavimento].filter(Boolean).join(' · ')

// Prazo dado à peça no orçamento: vira a tarefa "Serviço · Pavimento" dentro do grupo do
// pavimento (nível 1). Se a tarefa já existe nesse grupo (mesmo nome), as datas dela passam a
// ser as novas; senão ela nasce (e o grupo também, se faltar). Assim o cronograma vai sendo
// construído peça a peça. Devolve { projeto, uid, criada }.
export function agendarTarefa(projeto, { grupo = null, nome, inicio, fim }) {
  const igual = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const ehGrupo = (x) => x.resumo || (x.criadaNoApp && !x.inicio)
  let p = projeto
  let pai = grupo ? p.tarefas.find((x) => x.nivel === 1 && ehGrupo(x) && igual(x.nome, grupo)) : null
  if (grupo && !pai) {
    const r = criarTarefa(p, { nome: grupo, grupo: true })
    p = r.projeto
    pai = p.tarefas.find((x) => x.uid === r.uid)
  }
  const existente = p.tarefas.find((x) => !ehGrupo(x) && igual(x.nome, nome) && (pai ? ehDescendente(x, pai.estrutura) : x.nivel === 1))
  if (existente) return { projeto: editarTarefa(p, existente.uid, { inicio, fim }), uid: existente.uid, criada: false }
  const r = criarTarefa(p, { nome, inicio, fim, pct: 0, paiUid: pai?.uid ?? null })
  return { projeto: r.projeto, uid: r.uid, criada: true }
}
