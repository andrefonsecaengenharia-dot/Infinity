// Carômetro (pedido do dono, 22/12): onde cada funcionário está trabalhando na obra, no 3D. Cada um (ou uma equipe)
// recebe uma região (as peças, que acendem na cor dele) e um alfinete com a foto ou as iniciais num ponto do 3D.
// Puro: sem React, sem 3D, sem banco.
// Também entra sozinho quem foi alocado na equipe de uma concretagem (pedido do dono, 22/12): aparece nas peças dela
// no dia, até a concretagem ser finalizada. O alocado à mão ganha da concretagem; "tirar do lugar" quem veio da
// concretagem só o esconde do carômetro (a equipe da concretagem não muda).
import { ehConcretagemDoDia, situacaoProgramada } from './concretagem.js'
// Alocação: { funcionarioId, guids: [], ponto: { x, y, z } | null, atividade, desde: 'AAAA-MM-DD', por }.
// Um lugar por funcionário: alocar de novo troca o lugar.

// Cores dos funcionários: fortes e longe do branco (peça escolhida), do laranja (integrada) e do cinza (o resto).
export const CORES_CAROMETRO = ['#3DA5FF', '#2EE668', '#FF5C8A', '#B36BFF', '#FFE14D', '#00D1C1', '#FF8A3D', '#8BC34A', '#E040FB', '#5C7CFF']

// A cor fica a mesma enquanto a pessoa existir: sai do id, não da posição na lista.
export function corDoFuncionario(id) {
  let h = 0
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return CORES_CAROMETRO[h % CORES_CAROMETRO.length]
}

// "João da Silva Souza" → "JS" (primeiro e último nome; "da", "de" não contam). Um nome só: as duas primeiras letras.
export function iniciais(nome) {
  const partes = String(nome ?? '').trim().split(/\s+/).filter((p) => p && !/^(d[aeo]s?|e)$/i.test(p))
  if (!partes.length) return '?'
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase()
  return (partes[0][0] + partes.at(-1)[0]).toUpperCase()
}

const numero = (v) => typeof v === 'number' && Number.isFinite(v)
const pontoValido = (p) => p == null || (numero(p.x) && numero(p.y) && numero(p.z))

// Antes de gravar: quem (ativos da obra) e onde (região e/ou ponto).
export function validarAlocacao({ funcionarioIds, guids = [], ponto = null }, funcionarios) {
  if (!funcionarioIds?.length) return 'Escolha pelo menos um funcionário.'
  const ativos = new Set(funcionarios.filter((f) => f.ativo !== false).map((f) => f.id))
  if (funcionarioIds.some((id) => !ativos.has(id))) return 'Esse funcionário não está mais na obra.'
  if (!Array.isArray(guids) || guids.some((g) => typeof g !== 'string' || !g)) return 'Peças inválidas.'
  if (!pontoValido(ponto)) return 'Ponto inválido no 3D.'
  if (!guids.length && !ponto) return 'Escolha a região (peças no 3D) ou marque o ponto onde ele está.'
  return null
}

// Põe os funcionários no lugar (troca o lugar de quem já estava). → nova lista
export function alocar(lista, { funcionarioIds, guids = [], ponto = null, atividade = '' }, { hoje, por }) {
  const novos = funcionarioIds.map((funcionarioId) => ({
    funcionarioId, guids: [...new Set(guids)], ponto: ponto ? { x: ponto.x, y: ponto.y, z: ponto.z } : null,
    atividade: String(atividade ?? '').trim(), desde: hoje, por,
  }))
  return [...(lista ?? []).filter((a) => !funcionarioIds.includes(a.funcionarioId)), ...novos]
}

export const tirarDoLugar = (lista, funcionarioIds) => (lista ?? []).filter((a) => !funcionarioIds.includes(a.funcionarioId))

// Concretagem que põe gente no carômetro: a de hoje, ou a de antes que começou e ainda não foi finalizada
// (não realizada e a que passou sem acontecer ficam de fora).
export const concretagemAtiva = (c, hoje) => ehConcretagemDoDia(c) && !c.finalizada && Boolean(c.data) && c.data <= hoje
  && !['nao_realizada', 'sem_justificativa'].includes(situacaoProgramada(c, hoje))

// Quem está na equipe das concretagens ativas: as peças dela onde a pessoa tem registro de equipe (MDO) em aberto.
// execucoes: registros { guid, servico, equipe, concluida }. → alocações com origem = id da concretagem.
export function alocacoesDasConcretagens(concretagens, execucoes, hoje) {
  const porGuid = {}
  for (const x of execucoes ?? []) if (!x.concluida && x.equipe?.length) (porGuid[x.guid] ??= []).push(x)
  const porPessoa = new Map()
  for (const c of (concretagens ?? []).filter((x) => concretagemAtiva(x, hoje))) {
    for (const g of c.pecas) for (const x of porGuid[g] ?? []) for (const id of x.equipe) {
      if (!porPessoa.has(id)) porPessoa.set(id, { funcionarioId: id, guids: [], ponto: null, atividade: `${x.servico} · concretagem${c.numero ? ` nº ${c.numero}` : ''}`, desde: c.data, origem: c.id })
      const a = porPessoa.get(id)
      if (a.origem === c.id && !a.guids.includes(g)) a.guids.push(g) // a pessoa em duas concretagens fica na primeira
    }
  }
  return [...porPessoa.values()]
}

// A equipe anda de bloco em bloco (pedido do dono, 22/12): quem veio da concretagem fica no 1º bloco dela (na ordem da
// concretagem) que ainda não recebeu todo o concreto; acabou o bloco, passa para o próximo; todos prontos, fica no último.
// prontas: Set de guids com o lançamento concluído (pecasComLancamentoConcluido). A alocada à mão não anda.
export function noBlocoAtual(alocacoes, prontas) {
  return alocacoes.map((a) => {
    if (!a.origem || !a.guids.length) return a
    const atual = a.guids.find((g) => !prontas.has(g)) ?? a.guids.at(-1)
    return { ...a, guids: [atual], bloco: { n: a.guids.indexOf(atual) + 1, de: a.guids.length } }
  })
}

// O que quem só acompanha recebe para ver a equipe (pedido do dono, 22/12): nome e função de quem aparece no carômetro e a
// equipe de cada peça com serviço em aberto, com a foto 3x4 (pedido do dono, 29/12). Sem preço, valor, quantidade nem empresa.
// funcionarios: os da obra; execucoes: registros da MDO; alocacoes: as feitas à mão.
export function publicoDoCarometro(funcionarios, execucoes, alocacoes = []) {
  const abertos = (execucoes ?? []).filter((x) => !x.concluida && x.equipe?.length).map((x) => ({ guid: x.guid, servico: x.servico, equipe: [...x.equipe] }))
  const ids = new Set([...abertos.flatMap((x) => x.equipe), ...alocacoes.map((a) => a.funcionarioId)])
  const pessoas = funcionarios.filter((f) => f.ativo !== false && ids.has(f.id)).map((f) => ({ id: f.id, nome: f.nome, funcao: f.funcao, ...(f.foto && { foto: f.foto }) }))
  return { pessoas, abertos }
}

// O que o carômetro mostra: as alocações à mão e, para quem não tem, a da concretagem (menos as escondidas).
// ocultos: [{ funcionarioId, origem }].
export function juntarAlocacoes(manuais, daConcretagem, ocultos = []) {
  const comLugar = new Set((manuais ?? []).map((a) => a.funcionarioId))
  const escondida = (a) => ocultos.some((o) => o.funcionarioId === a.funcionarioId && o.origem === a.origem)
  return [...(manuais ?? []), ...daConcretagem.filter((a) => !comLugar.has(a.funcionarioId) && !escondida(a))]
}

// Tirar do lugar: a alocação à mão sai; a da concretagem fica escondida (só essa concretagem: a próxima aparece).
// estado: { alocacoes, ocultos }; daConcretagem: alocacoesDasConcretagens(). → novo estado
export function tirarDoCarometro(estado, funcionarioIds, daConcretagem) {
  const ocultos = [...(estado?.ocultos ?? [])]
  for (const a of daConcretagem) {
    if (funcionarioIds.includes(a.funcionarioId) && !ocultos.some((o) => o.funcionarioId === a.funcionarioId && o.origem === a.origem)) ocultos.push({ funcionarioId: a.funcionarioId, origem: a.origem })
  }
  return { alocacoes: tirarDoLugar(estado?.alocacoes, funcionarioIds), ocultos }
}

// As alocações que valem: só de funcionário ativo (quem saiu da obra some do carômetro, a alocação fica guardada).
export function alocacoesValidas(lista, funcionarios) {
  const porId = Object.fromEntries(funcionarios.filter((f) => f.ativo !== false).map((f) => [f.id, f]))
  return (lista ?? []).filter((a) => porId[a.funcionarioId]).map((a) => ({ ...a, funcionario: porId[a.funcionarioId], cor: corDoFuncionario(a.funcionarioId) }))
}

// Pintura do 3D: peça → { cor, nomes } (a peça de duas pessoas fica na cor da primeira e mostra os dois nomes).
export function pecasDoCarometro(validas) {
  const m = {}
  for (const a of validas) for (const g of a.guids) {
    if (!m[g]) m[g] = { cor: a.cor, nomes: [] }
    m[g].nomes.push(a.funcionario.nome)
  }
  return m
}

// Os alfinetes: no ponto marcado; sem ponto, em cima da região (centro das peças, no alto da mais alta).
// centroDe(guid) → { x, y, z, topo? } | null. Os que ficariam um em cima do outro o 3D afasta na tela (afastarRostos).
// borda: a cor da situação da pessoa (atividadesEquipe.js); sem ela, a borda é da cor da pessoa.
export function alfinetes(validas, centroDe) {
  const lista = []
  for (const a of validas) {
    let p = a.ponto
    if (!p) {
      const cs = a.guids.map(centroDe).filter(Boolean)
      if (!cs.length) continue
      p = { x: cs.reduce((s, c) => s + c.x, 0) / cs.length, y: Math.max(...cs.map((c) => c.topo ?? c.y)), z: cs.reduce((s, c) => s + c.z, 0) / cs.length }
    }
    lista.push({ id: a.funcionarioId, x: p.x, y: p.y, z: p.z, cor: a.borda ?? a.cor, fundo: a.cor, texto: iniciais(a.funcionario.nome), nome: a.funcionario.nome.split(/\s+/)[0], foto: a.funcionario.foto ?? null })
  }
  return lista
}

// Resumo: quantos trabalhando em cada andar (pela região; só ponto vai em "marcado só no ponto") e quem está sem lugar.
// andarDe(guid) → nome do andar | null.
export function resumoDoCarometro(validas, funcionarios, andarDe) {
  const porAndar = {}
  for (const a of validas) {
    const andares = [...new Set(a.guids.map(andarDe).filter(Boolean))]
    for (const n of andares.length ? andares : ['Marcado só no ponto']) (porAndar[n] ??= []).push(a.funcionario.nome)
  }
  const comLugar = new Set(validas.map((a) => a.funcionarioId))
  return {
    trabalhando: validas.length,
    semLugar: funcionarios.filter((f) => f.ativo !== false && !comLugar.has(f.id)),
    porAndar: Object.entries(porAndar).map(([andar, nomes]) => ({ andar, nomes })),
  }
}
