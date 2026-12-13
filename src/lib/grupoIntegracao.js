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
//   mover e duplicar: destino (uid) }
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

  if (acao.tipo === 'mover' || acao.tipo === 'duplicar') {
    const destino = projeto.tarefas.find((t) => t.uid === acao.destino)
    if (!destino || destino.resumo || destino.marco) return { erro: 'Escolha a tarefa de destino.' }
    if (destino.uid === acao.uid) return { erro: 'Escolha uma tarefa diferente da atual.' }
    const jaLa = marcadas.filter((id) => tarefasDaPeca(ligacoes, id).includes(destino.uid)).length
    if (jaLa) {
      if (acao.tipo === 'duplicar' && jaLa === marcadas.length) return { erro: `Esses elementos já estão em "${destino.nome}".` }
      resumo.avisos.push(`${jaLa} ${jaLa === 1 ? 'elemento já está' : 'elementos já estão'} em "${destino.nome}".`)
    }
    if (acao.tipo === 'mover' && todas) resumo.avisos.push(`"${tarefa.nome}" fica no cronograma, sem elementos.`)
    resumo.para = destino.nome
    if (destino.nome === tarefa.nome) { // "Pilares" se repete em cada laje: o grupo diz qual é qual
      const comGrupo = (t) => [t.acima?.at(-1), t.nome].filter(Boolean).join(' › ')
      resumo.tarefa = comGrupo(tarefa); resumo.para = comGrupo(destino)
    }
    resumo.antes = periodo(tarefa); resumo.depois = periodo(destino)
    return {
      ...plano, uids: [acao.uid, destino.uid], destaque: destino.uid,
      pecas: religar((atuais) => [...new Set([...(acao.tipo === 'mover' ? atuais.filter((u) => u !== acao.uid) : atuais), destino.uid])]),
    }
  }
  if (acao.tipo === 'desvincular') {
    const outras = marcadas.filter((id) => tarefasDaPeca(ligacoes, id).length > 1).length
    if (outras) resumo.avisos.push(`${outras} ${outras === 1 ? 'elemento continua ligado' : 'elementos continuam ligados'} a outra tarefa; os demais ficam não vinculados.`)
    if (todas) resumo.avisos.push(`"${tarefa.nome}" fica no cronograma, sem elementos.`)
    return { ...plano, pecas: religar((atuais) => atuais.filter((u) => u !== acao.uid)) }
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

export const NOME_ACAO = { datas: 'Datas alteradas', mover: 'Movidos para outra tarefa', duplicar: 'Vínculo duplicado', desvincular: 'Desvinculados' }

// A linha de conferência e do histórico: "34 elementos | Tarefa X → Tarefa Y | datas … → … | 2 sucessoras afetadas".
export function textoDoResumo(tipo, r) {
  const partes = [`${r.n} ${r.n === 1 ? 'elemento' : 'elementos'}`]
  if (tipo === 'desvincular') partes.push(`${r.tarefa} → sem esta tarefa`)
  else if (tipo === 'duplicar') partes.push(`${r.tarefa} + ${r.para}`)
  else partes.push(r.para ? `${r.tarefa} → ${r.para}${r.criada ? ' (tarefa nova)' : ''}` : r.tarefa)
  if (r.antes && tipo !== 'duplicar') partes.push(`datas ${r.real ? 'reais ' : ''}${r.antes} → ${r.depois}`)
  if (tipo === 'datas' && !r.real) partes.push(r.sucessoras.length ? `${r.sucessoras.length} ${r.sucessoras.length === 1 ? 'sucessora afetada' : 'sucessoras afetadas'}` : 'nenhuma sucessora afetada')
  return partes.join(' | ')
}
