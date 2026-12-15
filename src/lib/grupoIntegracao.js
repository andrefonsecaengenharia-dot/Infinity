// Grupo de integração: as peças ligadas à mesma tarefa, e as mudanças em massa sobre elas
// (datas, mover, desvincular, duplicar). `planejarMudanca` só calcula: devolve o cronograma como
// ficaria e o resumo para a pessoa confirmar; quem grava é o dados.js, com o mesmo plano.
// Puras: sem React, sem banco, sem window.
import { criarTarefa, recalcularResumos } from './cronogramaEdicao.js'
import { diasEntre, formatarDataCompleta, somarDias } from './datas.js'
import { tarefasDaPeca } from './project.js'

const DATA = /^\d{4}-\d{2}-\d{2}$/
const diaDaSemana = (iso) => new Date(`${iso}T12:00:00`).getDay()
const ehFimDeSemana = (iso) => [0, 6].includes(diaDaSemana(iso))
const proximoUtil = (iso) => { let d = iso; while (ehFimDeSemana(d)) d = somarDias(d, 1); return d }

// Trecho da peça: o parâmetro Trecho, Setor, Zona ou Lote, do IFC ou acrescentado no app. null = não tem.
export function trechoDaPeca(parametros, acrescentados = {}) {
  const ehTrecho = (nome) => /^(trecho|setor|zona|lote)\b/i.test(String(nome).trim())
  const doApp = Object.entries(acrescentados ?? {}).find(([k, v]) => ehTrecho(k.split('::').at(-1)) && String(v ?? '').trim())
  if (doApp) return String(doApp[1]).trim()
  const doIfc = (parametros?.conjuntos ?? []).flatMap((c) => c.itens).find((it) => ehTrecho(it.nome) && it.valor != null && String(it.valor).trim())
  return doIfc ? String(doIfc.valor).trim() : null
}

// A mesma duração a partir de outro início: em dias úteis; tarefa que usa fim de semana, em dias corridos.
function mesmaDuracao({ inicio, fim }, novoInicio) {
  if (ehFimDeSemana(inicio) || ehFimDeSemana(fim)) return somarDias(novoInicio, diasEntre(inicio, fim))
  let faltam = 0
  for (let d = inicio; d < fim; d = somarDias(d, 1)) if (!ehFimDeSemana(somarDias(d, 1))) faltam++
  let d = novoInicio
  while (faltam > 0) { d = somarDias(d, 1); if (!ehFimDeSemana(d)) faltam-- }
  return d
}

// Sucessoras que precisam andar quando as tarefas de `mudadas` passam a terminar mais tarde.
// Anda só o necessário (folga existente absorve o atraso), com a mesma duração; tarefa concluída
// não anda e adiantar não puxa ninguém. Vínculo em resumo vale para as tarefas dentro dele.
// shortcut: todo vínculo é término → início, sem defasagem, como em caminhoCritico.js.
// → { uid: { inicio, fim } } ou null se as predecessoras formam um círculo.
export function moverSucessoras(tarefas, mudadas, antesDe = {}, concluida = (t) => t.pct >= 100) {
  const folhas = tarefas.filter((t) => !t.resumo && t.inicio && t.fim)
  const porUid = Object.fromEntries(tarefas.map((t) => [t.uid, t]))
  const dentro = (r) => folhas.filter((x) => x.estrutura.startsWith(`${r.estrutura}.`)).map((x) => x.uid)
  const folhasDe = (uid) => (!porUid[uid] ? [] : porUid[uid].resumo ? dentro(porUid[uid]) : [uid])
  const seguintes = {}
  for (const t of tarefas) {
    const antes = (t.predecessoras ?? []).flatMap(folhasDe)
    if (antes.length) for (const s of folhasDe(t.uid)) for (const p of antes) if (p !== s) (seguintes[p] ??= new Set()).add(s)
  }
  const antes = (uid) => antesDe[uid] ?? porUid[uid]
  const novas = { ...mudadas }
  const vezes = {}
  const fila = Object.keys(mudadas)
  while (fila.length) {
    const p = fila.shift()
    if (novas[p].fim <= antes(p).fim) continue
    for (const s of seguintes[p] ?? []) {
      const t = porUid[s]
      if (mudadas[s] || !t?.inicio || !t.fim || concluida(t)) continue
      let inicio = t.inicio > antes(p).fim ? somarDias(novas[p].fim, 1) : somarDias(t.inicio, diasEntre(antes(p).fim, novas[p].fim)) // já se sobrepunham: continua igual
      if (!ehFimDeSemana(t.inicio)) inicio = proximoUtil(inicio)
      if (inicio <= (novas[s]?.inicio ?? t.inicio)) continue
      if ((vezes[s] = (vezes[s] ?? 0) + 1) > folhas.length) return null
      novas[s] = { inicio, fim: mesmaDuracao(t, inicio) }
      fila.push(s)
    }
  }
  for (const uid of Object.keys(mudadas)) delete novas[uid]
  return novas
}

// "Pilares térreo" → "Pilares térreo – parte 2" (ou 3, 4… se já houver).
export function nomeDaParte(tarefas, t) {
  const raiz = t.nome.replace(/ – parte \d+$/, '')
  const usados = tarefas.map((x) => (x.nome === raiz ? 1 : x.nome.startsWith(`${raiz} – parte `) ? Number(x.nome.slice(raiz.length + 9)) || 0 : 0))
  return `${raiz} – parte ${Math.max(1, ...usados) + 1}`
}

const periodo = ({ inicio, fim }) => `${formatarDataCompleta(inicio)} a ${fim ? formatarDataCompleta(fim) : 'em aberto'}`

function datasNovas(acao, atual) {
  if (acao.dias != null) {
    const n = Number(acao.dias)
    if (!Number.isInteger(n) || n === 0 || Math.abs(n) > 3650) return { erro: 'Informe quantos dias deslocar (ex.: 5 ou -3).' }
    return { inicio: somarDias(atual.inicio, n), fim: atual.fim ? somarDias(atual.fim, n) : null }
  }
  if (!DATA.test(acao.inicio ?? '')) return { erro: 'Escolha a data de início.' }
  if (!DATA.test(acao.fim ?? '') && !(acao.real && !acao.fim)) return { erro: 'Escolha a data de término.' }
  if (acao.fim && acao.fim < acao.inicio) return { erro: 'O término não pode ser antes do início.' }
  return { inicio: acao.inicio, fim: acao.fim || null }
}

// acao: { tipo: 'datas' | 'mover' | 'duplicar' | 'desvincular', uid, guids, e conforme o tipo:
//   datas: dias (desloca) ou inicio/fim (exatas); real: true = datas marcadas na obra; nome (da parte nova);
//          sucessoras: false = não empurrar as seguintes
//   mover: tirar e por (uids das tarefas de onde saem e onde entram); duplicar: por }
// execucao: { guid: { inicio, fim } } marcado na obra; feitas: { id: data do término real } → { erro } ou
// { projeto, ajustes, pecas, marcas (guid → datas reais novas), uids (tarefas mexidas), destaque, resumo }
export function planejarMudanca({ cronograma, elementos, ligacoes, acao, execucao = {}, feitas = {}, hoje }) {
  const { projeto, ajustes, pecas } = cronograma
  const tarefa = projeto.tarefas.find((t) => t.uid === acao.uid && !t.resumo)
  if (!tarefa) return { erro: 'Tarefa não encontrada no cronograma.' }
  const porId = Object.fromEntries(elementos.map((e) => [e.id, e]))
  const idsDoGrupo = (ligacoes.find((l) => l.uid === acao.uid)?.pecas ?? []).filter((id) => porId[id]?.guid)
  const pedidos = new Set(acao.guids)
  const marcadas = idsDoGrupo.filter((id) => pedidos.has(porId[id].guid))
  if (!marcadas.length) return { erro: 'Marque pelo menos um elemento.' }
  if (marcadas.length !== pedidos.size) return { erro: 'A lista mudou: algum elemento já não está nesta tarefa. Abra o grupo de novo.' }
  const todas = marcadas.length === idsDoGrupo.length
  const resumo = { n: marcadas.length, total: idsDoGrupo.length, tarefa: tarefa.nome, para: null, antes: null, depois: null, criada: null, sucessoras: [], avisos: [] }
  const plano = { projeto, ajustes, pecas, marcas: null, uids: [acao.uid], destaque: acao.uid, resumo }
  const religar = (mudar) => ({ ...pecas, ...Object.fromEntries(marcadas.map((id) => [porId[id].guid, mudar(tarefasDaPeca(ligacoes, id))])) })

  if (['mover', 'duplicar', 'desvincular'].includes(acao.tipo)) {
    // Trocar as tarefas das peças: saem das desmarcadas (`tirar`) e entram nas marcadas (`por`).
    const tirar = acao.tipo === 'duplicar' ? [] : [...new Set(acao.tirar ?? [acao.uid])]
    const por = acao.tipo === 'desvincular' ? [] : [...new Set(acao.por ?? [])].filter((u) => !tirar.includes(u))
    const achar = (u) => projeto.tarefas.find((t) => t.uid === u && !t.resumo && !t.marco)
    if ([...tirar, ...por].some((u) => !achar(u))) return { erro: 'Tarefa não encontrada no cronograma.' }
    if (acao.tipo === 'duplicar' && !por.length) return { erro: 'Escolha a tarefa de destino.' }
    const atuaisDe = Object.fromEntries(marcadas.map((id) => [id, tarefasDaPeca(ligacoes, id)]))
    const novasDe = (atuais) => [...new Set([...atuais.filter((u) => !tirar.includes(u)), ...por])]
    if (marcadas.every((id) => novasDe(atuaisDe[id]).length === atuaisDe[id].length && novasDe(atuaisDe[id]).every((u) => atuaisDe[id].includes(u)))) {
      return { erro: acao.tipo === 'duplicar' ? 'Esses elementos já estão nessa tarefa.' : 'Desmarque a tarefa errada e marque a certa.' }
    }
    const envolvidas = [...new Set([acao.uid, ...tirar, ...por])].map(achar)
    const repetido = new Set(envolvidas.map((t) => t.nome)).size < envolvidas.length // "Pilares" se repete em cada laje: o grupo diz qual é qual
    const nomes = (uids) => uids.map((u) => (repetido ? [achar(u).acima?.at(-1), achar(u).nome].filter(Boolean).join(' › ') : achar(u).nome)).join(' + ')
    resumo.tarefa = nomes(tirar.length ? tirar : [acao.uid]); resumo.para = por.length ? nomes(por) : null
    resumo.sai = tirar.length > 0
    if (tirar.length === 1 && por.length === 1) { resumo.antes = periodo(achar(tirar[0])); resumo.depois = periodo(achar(por[0])) }
    const soltos = marcadas.filter((id) => !novasDe(atuaisDe[id]).length).length
    if (soltos) resumo.avisos.push(`${soltos} ${soltos === 1 ? 'elemento fica não vinculado' : 'elementos ficam não vinculados'} a nenhuma tarefa.`)
    const daAcao = new Set(marcadas)
    for (const u of tirar) if ((ligacoes.find((l) => l.uid === u)?.pecas ?? []).every((id) => daAcao.has(id))) resumo.avisos.push(`"${nomes([u])}" fica no cronograma, sem elementos.`)
    return { ...plano, uids: envolvidas.map((t) => t.uid), destaque: por[0] ?? acao.uid, pecas: religar(novasDe) }
  }
  if (acao.tipo !== 'datas') return { erro: 'Ação desconhecida.' }

  if (acao.real) {
    const marcas = {}
    let semMarca = 0
    for (const id of marcadas) {
      const guid = porId[id].guid
      const atual = execucao[guid]
      if (acao.dias != null && !atual?.inicio) { semMarca++; continue }
      const n = datasNovas(acao, atual)
      if (n.erro) return n
      if (n.inicio > hoje || n.fim > hoje) return { erro: 'Data real não pode ficar no futuro: é o que já aconteceu na obra.' }
      marcas[guid] = n
    }
    const datas = Object.values(marcas)
    if (!datas.length) return { erro: 'Nenhum elemento marcado tem data real para deslocar. Use "Datas exatas".' }
    if (semMarca) resumo.avisos.push(`${semMarca} ${semMarca === 1 ? 'elemento sem data real fica' : 'elementos sem data real ficam'} de fora.`)
    const faixa = (lista) => periodo({ inicio: lista.map((x) => x.inicio).sort()[0], fim: lista.some((x) => !x.fim) ? null : lista.map((x) => x.fim).sort().at(-1) })
    const velhas = Object.keys(marcas).map((g) => execucao[g]).filter((x) => x?.inicio)
    return { ...plano, marcas, resumo: { ...resumo, n: datas.length, real: true, antes: velhas.length ? faixa(velhas) : 'sem data real', depois: faixa(datas) } }
  }

  if (!tarefa.inicio || !tarefa.fim) return { erro: 'Esta tarefa não tem datas no cronograma.' }
  const novas = datasNovas(acao, tarefa)
  if (novas.erro) return novas
  resumo.antes = periodo(tarefa); resumo.depois = periodo(novas)
  if (novas.inicio === tarefa.inicio && novas.fim === tarefa.fim) return { erro: 'As datas são as mesmas de agora.' }
  let p = projeto
  let uid = acao.uid
  let ajustesNovos = ajustes
  let pecasNovas = pecas
  if (!todas) {
    // Só parte dos elementos: eles vão para uma tarefa nova, ao lado da original e com os mesmos vínculos.
    // Não fica dentro dela: no cronograma, tarefa com filhas vira resumo e resumo não tem peça.
    const nome = String(acao.nome ?? '').trim() || nomeDaParte(projeto.tarefas, tarefa)
    const acima = tarefa.estrutura.split('.').slice(0, -1).join('.')
    const pai = acima ? projeto.tarefas.find((t) => t.estrutura === acima) : null
    const r = criarTarefa(projeto, { nome, ...novas, pct: tarefa.pctAntesDasMarcas ?? tarefa.pct ?? 0, paiUid: pai?.uid ?? null })
    uid = r.uid
    p = { ...r.projeto, tarefas: r.projeto.tarefas.map((t) => (t.uid === uid ? { ...t, predecessoras: [...(tarefa.predecessoras ?? [])] }
      : t.predecessoras?.includes(acao.uid) ? { ...t, predecessoras: [...t.predecessoras, uid] } : t)) }
    ajustesNovos = { ...ajustes, [uid]: { pavimentoId: null, tipos: [] } } // só as peças escolhidas: o nome parecido não pode puxar as outras
    pecasNovas = religar((atuais) => [...atuais.filter((u) => u !== acao.uid), uid])
    resumo.criada = nome; resumo.para = nome
  }
  let empurradas = {}
  if (acao.sucessoras !== false) {
    // Concluída é a que tem todas as peças marcadas na obra, como no Cronograma; sem peça, vale o % do arquivo.
    const pecasDe = Object.fromEntries(ligacoes.map((l) => [l.uid, l.pecas]))
    const concluida = (t) => (pecasDe[t.uid]?.length ? pecasDe[t.uid].every((id) => feitas[id]) : t.pct >= 100)
    empurradas = moverSucessoras(p.tarefas, { [uid]: novas }, { [uid]: tarefa }, concluida)
    if (!empurradas) return { erro: 'As predecessoras deste cronograma formam um círculo. Desmarque "Empurrar as sucessoras" para mudar só esta tarefa.' }
  }
  const porUid = Object.fromEntries(p.tarefas.map((t) => [t.uid, t]))
  resumo.sucessoras = Object.entries(empurradas).map(([u, d]) => ({ uid: u, nome: porUid[u].nome, antes: periodo(porUid[u]), depois: periodo(d) }))
  for (const u of tarefa.predecessoras ?? []) if (porUid[u]?.fim && porUid[u].fim >= novas.inicio && porUid[u].fim < tarefa.inicio) resumo.avisos.push(`Passa a começar antes do fim da predecessora "${porUid[u].nome}" (${formatarDataCompleta(porUid[u].fim)}).`)
  const mudadas = { ...empurradas, [uid]: novas }
  p = recalcularResumos({ ...p, tarefas: p.tarefas.map((t) => (mudadas[t.uid] ? { ...t, ...mudadas[t.uid], editadaNoApp: true } : t)) })
  return { ...plano, projeto: p, ajustes: ajustesNovos, pecas: pecasNovas, uids: [...new Set([acao.uid, uid])], destaque: uid, resumo }
}

// O grupo aberto na aba Cronograma: a tarefa escolhida lá ganha; sem ela, a primeira tarefa da peça tocada.
// uids são as tarefas para alternar no painel: as da peça, ou só a escolhida quando a peça não é dela.
export function grupoAberto(ligacoes, { idPeca = null, uid = null }) {
  const daPeca = idPeca ? tarefasDaPeca(ligacoes, idPeca) : []
  const escolhida = uid ?? daPeca[0]
  const pecas = ligacoes.find((l) => l.uid === escolhida)?.pecas ?? []
  return pecas.length ? { uid: escolhida, uids: daPeca.includes(escolhida) ? daPeca : [escolhida], pecas } : null
}

export const NOME_ACAO = { datas: 'Datas alteradas', mover: 'Movidos para outra tarefa', duplicar: 'Vínculo duplicado', desvincular: 'Desvinculados' }

// A linha de conferência e do histórico: "34 elementos | Tarefa X → Tarefa Y | datas … → … | 2 sucessoras afetadas".
export function textoDoResumo(tipo, r) {
  const partes = [`${r.n} ${r.n === 1 ? 'elemento' : 'elementos'}`]
  if (tipo === 'datas') partes.push(r.para ? `${r.tarefa} → ${r.para} (tarefa nova)` : r.tarefa)
  else partes.push(!r.para ? `${r.tarefa} → sem esta tarefa` : `${r.tarefa} ${r.sai ? '→' : '+'} ${r.para}`)
  if (r.antes) partes.push(`datas ${r.real ? 'reais ' : ''}${r.antes} → ${r.depois}`)
  if (tipo === 'datas' && !r.real) partes.push(r.sucessoras.length ? `${r.sucessoras.length} ${r.sucessoras.length === 1 ? 'sucessora afetada' : 'sucessoras afetadas'}` : 'nenhuma sucessora afetada')
  return partes.join(' | ')
}
