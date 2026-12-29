// Custo do concreto (pedido do dono, 18/12): o item "concreto" do orçamento tem o preço por m³; com o volume do
// IFC dá o programado e, com o que os caminhões lançaram nas peças, o custo do consumo. Puras: sem React, sem banco.
// O item é um item comum do orçamento (em m³) com a marca concreto: { classe, slump } — classe null = as peças sem preço
// próprio; slump null = qualquer um. Item sem peça ligada vale como tabela: é o preço do caminhão daquele slump.
import { lerPreco, precosDoItem } from './orcamentoModelo.js'
import { distribuicaoDoCaminhao, fckDaClasse, fckEntregue, lerClasse, pedidosDaConcretagem } from './concretagem.js'

const centavos = (v) => Math.round(v * 100) / 100

// Classes de abatimento da NBR 8953 (pedido do dono, 18/12: S100 e S160 têm preços diferentes). de/ate em cm, ate não entra.
export const CLASSES_SLUMP = [
  { id: 'S10', de: 1, ate: 5 }, { id: 'S50', de: 5, ate: 10 }, { id: 'S100', de: 10, ate: 16 }, { id: 'S160', de: 16, ate: 22 }, { id: 'S220', de: 22, ate: Infinity },
]
export const classeDoSlump = (cm) => CLASSES_SLUMP.find((c) => cm >= c.de && cm < c.ate)?.id ?? null
const chave = (classe, slump) => `${classe ?? ''}|${slump ?? ''}`
const chaveDoItem = (it) => chave(it.concreto.classe, it.concreto.slump)
export const itemDoConcreto = (itens, classe, slump) => (itens ?? []).find((it) => it.concreto && chaveDoItem(it) === chave(classe, slump)) ?? null
// Já há preço para esta classe, com ou sem slump? (só o primeiro entra ligado a todas as peças, senão tomaria o lugar dele)
export const temPrecoDaClasse = (itens, classe) => (itens ?? []).some((it) => it.concreto && (it.concreto.classe ?? null) === (classe ?? null))

export const nomeDoConcreto = (classe, slump = null) => ['Concreto', classe, slump].filter(Boolean).join(' ')
export function validarPrecoConcreto(preco) {
  const p = lerPreco(preco)
  return Number.isFinite(p) && p > 0 && p <= 100000 ? null : 'Preço por m³: um número maior que zero (ex.: 480,00).'
}

// Liga o item de concreto às peças. Cada peça tem um preço de concreto só: o último ligado fica; o geral (classe null)
// não tira a peça do preço da classe dela. Devolve o { guid: [ids] } novo.
export function ligarConcreto({ itens, pecas }, item, guids) {
  const outros = new Set(itens.filter((it) => it.concreto && it.id !== item.id).map((it) => it.id))
  const daClasse = new Set(itens.filter((it) => it.concreto?.classe).map((it) => it.id))
  const novo = { ...pecas }
  for (const g of guids) {
    const ids = novo[g] ?? []
    if (!item.concreto.classe && ids.some((id) => daClasse.has(id))) continue
    novo[g] = [...new Set([...ids.filter((id) => !outros.has(id)), item.id])]
  }
  return novo
}

// O orçamento com o preço incluído (ou trocado, se a classe e o slump já existem). É o que se grava e também a prévia
// das tabelas enquanto o preço é digitado. idNovo: o id se o item ainda não existe; um item da planilha com o mesmo nome vira este.
export function incluirConcreto(orcamento, { classe = null, slump = null, preco, guids = [] }, idNovo) {
  const { itens, pecas } = orcamento ?? { itens: [], pecas: {} }
  const nome = nomeDoConcreto(classe, slump)
  const antes = itemDoConcreto(itens, classe, slump) ?? itens.find((it) => !it.concreto && it.unidade === 'm³' && it.descricao.toLowerCase() === nome.toLowerCase())
  const base = antes ?? { id: idNovo, codigo: '', descricao: nome, unidade: 'm³', maoDeObra: 0, quantidadeAvulsa: 0 }
  const item = { ...base, ...precosDoItem(base), material: lerPreco(preco), concreto: { classe, slump } }
  delete item.preco
  const novos = antes ? itens.map((it) => (it.id === item.id ? item : it)) : [...itens, item]
  return { ...orcamento, itens: novos, pecas: ligarConcreto({ itens: novos, pecas }, item, guids) }
}

// Ligando à mão ou pela planilha: dos itens de concreto da peça fica só o último ligado (dois contariam em dobro).
export function soUmConcreto(itens, ids) {
  const concreto = new Set(itens.filter((it) => it.concreto).map((it) => it.id))
  const vale = ids.findLast((id) => concreto.has(id))
  return ids.filter((id) => !concreto.has(id) || id === vale)
}

// { porPeca: { guid: { preco, classe, slump } }, tabela } das peças com item de concreto (só o material: é o preço da
// concreteira). tabela: o preço de cada classe e slump. Sem item nenhum: null.
export function precosDoConcreto(orcamento) {
  const itens = (orcamento?.itens ?? []).filter((it) => it.concreto)
  if (!itens.length) return null
  const porId = Object.fromEntries(itens.map((it) => [it.id, { preco: precosDoItem(it).material, classe: it.concreto.classe ?? null, slump: it.concreto.slump ?? null }]))
  const porPeca = {}
  for (const [g, ids] of Object.entries(orcamento.pecas)) for (const id of ids) if (porId[id]) porPeca[g] = porId[id]
  return { porPeca, tabela: Object.fromEntries(itens.map((it) => [chaveDoItem(it), porId[it.id].preco])) }
}

// Peças de concreto que já estão em outro item em m³: o concreto pode estar contado nele também.
export function concretoEmDobro({ itens, pecas }, guids) {
  const m3 = new Set(itens.filter((it) => it.unidade === 'm³' && !it.concreto).map((it) => it.id))
  return guids.filter((g) => pecas[g]?.some((id) => m3.has(id))).length
}

// O preço do concreto que veio no caminhão: o da classe dele com o slump da nota; sem esse slump, outro preço da mesma
// classe (o da peça primeiro); sem a classe, o geral. null = falta incluir o preço dessa classe.
function precoDoCaminhao({ tabela, porPeca }, classe, slump, guid) {
  const daPeca = porPeca[guid]
  for (const c of new Set([classe ?? daPeca?.classe ?? null, null])) {
    const p = tabela[chave(c, slump)] ?? (daPeca && daPeca.classe === c ? daPeca.preco : null) ?? tabela[chave(c)] ?? Object.entries(tabela).find(([k]) => k.startsWith(chave(c)))?.[1]
    if (p != null) return p
  }
  return null
}

const ordemDoSlump = (id) => { const i = CLASSES_SLUMP.findIndex((c) => c.id === id); return i < 0 ? 99 : i }
const classeDoFck = (fck) => (fck == null ? null : lerClasse(`C${fck}`))
const r3 = (n) => Math.round(n * 1000) / 1000

// Quanto se gastou de concreto pelo plano de concretagem (pedido do dono, 23/12), por classe (aberta pelo slump
// de cada nota: `slumps`) e por concretagem (`tipos`: as classes usadas nela, do mesmo jeito; `variosTipos`: mais de uma classe ou slump).
// previsto = volume solicitado × preço (um pedido só sem volume: o de projeto dos elementos); gasto = o m³ da nota de cada
// caminhão × o preço da classe e do slump dela: o que se paga à concreteira, também o que sobrou no caminhão (`sobra`).
// m³ sem preço no orçamento fica fora do custo e somado em semPrecoPrevisto / semPrecoEntregue.
export function gastoDoPlano(concs, { precos, volumeDe }) {
  const nova = () => ({ solicitado: 0, previsto: 0, entregue: 0, gasto: 0, sobraM3: 0, sobra: 0, semPrecoPrevisto: 0, semPrecoEntregue: 0 })
  const total = nova()
  const classes = {}
  const porConcretagem = concs.map((conc) => {
    const daConc = nova()
    const tipos = {}
    const somar = (classe, x, slump) => {
      const daClasse = [classes, tipos].map((mapa) => (mapa[classe] ??= { classe, slumps: {}, ...nova() }))
      const doSlump = slump === undefined ? [] : daClasse.map((l) => (l.slumps[slump] ??= { slump, ...nova() }))
      for (const l of [...daClasse, ...doSlump, daConc, total]) for (const [k, v] of Object.entries(x)) l[k] += v
    }
    const pedidos = pedidosDaConcretagem(conc)
    for (const p of pedidos.length ? pedidos : [{ fck: null, m3: null }]) {
      const m3 = p.m3 ?? (pedidos.length > 1 ? 0 : conc.pecas.reduce((s, g) => s + (volumeDe(g) ?? 0), 0))
      if (!m3) continue
      const classe = classeDoFck(p.fck ?? fckDaClasse(lerClasse(conc.classe)))
      const preco = precoDoCaminhao(precos, classe, null, conc.pecas[0])
      somar(classe, { solicitado: m3, previsto: m3 * (preco ?? 0), semPrecoPrevisto: preco == null ? m3 : 0 })
    }
    for (const cam of conc.caminhoes ?? []) {
      const classe = classeDoFck(fckEntregue(cam, conc).fck)
      const slump = classeDoSlump(cam.slump)
      const dist = distribuicaoDoCaminhao(cam, conc)
      const custo = (m3, guid) => {
        const preco = precoDoCaminhao(precos, classe, slump, guid)
        return { gasto: m3 * (preco ?? 0), semPrecoEntregue: preco == null ? m3 : 0 }
      }
      for (const d of dist) somar(classe, { entregue: d.m3, ...custo(d.m3, d.guid) }, slump)
      const resto = r3((cam.m3 ?? 0) - dist.reduce((s, d) => s + d.m3, 0))
      if (resto > 0) {
        const c = custo(resto, dist[0]?.guid ?? conc.pecas[0])
        somar(classe, { entregue: resto, ...c, sobraM3: resto, sobra: c.gasto }, slump)
      }
    }
    return { id: conc.id, numero: conc.numero, titulo: conc.titulo, data: conc.data, tipos, ...daConc }
  })
  const fechada = (l) => ({ ...l, ...Object.fromEntries(Object.keys(nova()).map((k) => [k, ['previsto', 'gasto', 'sobra'].includes(k) ? centavos(l[k]) : r3(l[k])])) })
  const comPreco = (l) => { const m3 = l.entregue - l.semPrecoEntregue; const plan = l.solicitado - l.semPrecoPrevisto; return m3 > 0 ? centavos(l.gasto / m3) : plan > 0 ? centavos(l.previsto / plan) : null }
  const fecharClasses = (mapa) => Object.values(mapa).map((l) => ({ ...fechada(l), preco: comPreco(l), slumps: Object.values(l.slumps).map((s) => ({ ...fechada(s), preco: comPreco(s) })).sort((a, b) => ordemDoSlump(a.slump) - ordemDoSlump(b.slump)) })).sort((a, b) => numeroDaClasse(a.classe) - numeroDaClasse(b.classe))
  return {
    total: fechada(total),
    porClasse: fecharClasses(classes),
    porConcretagem: porConcretagem.filter((l) => l.solicitado || l.entregue).map((l) => {
      const tipos = fecharClasses(l.tipos)
      return { ...fechada(l), tipos, variosTipos: tipos.length > 1 || tipos.some((x) => x.slumps.length > 1) }
    }),
  }
}

// Programado (volume de projeto × preço do item da peça) e lançado (m³ de cada caminhão × o preço da classe e do slump da
// nota dele, mesmo que a peça seja de outra classe no IFC: pedido do dono, 18/12, é o concreto que se paga).
// concs: as concretagens que contam. semPreco: peças fora do programado. porClasse: o lançado aberto por classe, slump e
// preço; preco null = classe sem preço no orçamento (fora do custo lançado, somada em m3SemPreco).
// Perda (pedido do dono, 23/12): o que veio na nota e não foi para peça nenhuma também se paga: pagar = lancado + perda.
// Só entra quando todas as peças da concretagem estão em guids: a sobra do caminhão é da concretagem, não de uma peça.
export function custoDoConcreto(guids, concs, { precos, volumeDe }) {
  const alvo = new Set(guids)
  const t = { programado: 0, lancado: 0, m3Programado: 0, m3Lancado: 0, perda: 0, m3Perda: 0, m3SemPreco: 0, semPreco: 0, semVolume: 0 }
  for (const g of alvo) {
    const p = precos.porPeca[g]
    if (!p) { t.semPreco++; continue }
    const v = volumeDe(g)
    if (v == null) t.semVolume++
    t.programado += (v ?? 0) * p.preco; t.m3Programado += v ?? 0
  }
  const linhas = {}
  for (const conc of concs) {
    const inteira = conc.pecas.every((g) => alvo.has(g))
    for (const cam of conc.caminhoes ?? []) {
      const classe = classeDoFck(fckEntregue(cam, conc).fck)
      const slump = classeDoSlump(cam.slump)
      const dist = distribuicaoDoCaminhao(cam, conc)
      const somar = (m3, guid, perda) => {
        const preco = precoDoCaminhao(precos, classe, slump, guid)
        const custo = m3 * (preco ?? 0)
        t[perda ? 'm3Perda' : 'm3Lancado'] += m3
        t[perda ? 'perda' : 'lancado'] += custo
        if (preco == null) t.m3SemPreco += m3
        const l = (linhas[`${classe}|${slump}|${preco}`] ??= { classe, slump, preco, m3: 0, m3Perda: 0, custo: preco == null ? null : 0 })
        l[perda ? 'm3Perda' : 'm3'] += m3
        if (preco != null) l.custo += custo
      }
      for (const d of dist) if (alvo.has(d.guid)) somar(d.m3, d.guid, false)
      const resto = r3((cam.m3 ?? 0) - dist.reduce((s, d) => s + d.m3, 0))
      if (inteira && resto > 0) somar(resto, dist[0]?.guid ?? conc.pecas[0], true)
    }
  }
  return {
    ...t, programado: centavos(t.programado), lancado: centavos(t.lancado), perda: centavos(t.perda), pagar: centavos(t.lancado + t.perda), m3Perda: r3(t.m3Perda), m3Programado: r3(t.m3Programado), m3Lancado: r3(t.m3Lancado), m3SemPreco: r3(t.m3SemPreco),
    porClasse: fechar(Object.values(linhas)).map((l) => ({ ...l, m3Perda: r3(l.m3Perda) })).sort(porClasseEPreco),
  }
}

// ── Tabelas da aba Orçamento (pedido do dono, 18/12) ── pecas: [{ guid, classe, volume }]. preco null = peças sem preço.
const fechar = (linhas) => linhas.map((l) => ({ ...l, m3: Math.round(l.m3 * 1000) / 1000, custo: l.custo == null ? null : centavos(l.custo) }))
// O total das duas tabelas: um só, arredondado uma vez (somar linhas arredondadas daria centavos de diferença).
export function totalDoConcreto(pecas, precos) {
  const custo = pecas.reduce((v, x) => v + (x.volume ?? 0) * (precos.porPeca[x.guid]?.preco ?? 0), 0)
  return fechar([{ m3: pecas.reduce((v, x) => v + (x.volume ?? 0), 0), custo }])[0]
}
// nome: "Grupo › Tarefa". O grupo só conta se for "Concretagem": "Estrutura de Concreto › Forma" não é concretagem.
const ehConcretagem = (nome) => /concretagem/i.test(nome ?? '') || /concret/i.test((nome ?? '').split(' › ').at(-1))
const numeroDaClasse = (c) => (c ? Number(c.slice(1)) : 999)
const porClasseEPreco = (a, b) => numeroDaClasse(a.classe) - numeroDaClasse(b.classe) || (a.preco ?? 1e9) - (b.preco ?? 1e9)
// m³ e custo de cada classe do IFC, aberta por slump e preço. O preço de outro slump da mesma classe também tem linha
// (pedido do dono, 23/12: ver S100 e S160 juntos), com pecas 0 e custo null: não entra no total, senão dobraria.
// classeToda: quanto custaria o volume inteiro da classe naquele preço.
export function custoPorClasse(pecas, precos) {
  const linhas = {}
  for (const x of pecas) {
    const p = precos.porPeca[x.guid]
    const l = (linhas[`${x.classe}|${p?.slump}|${p?.preco}`] ??= { classe: x.classe ?? null, slump: p?.slump ?? null, preco: p?.preco ?? null, pecas: 0, m3: 0, custo: p ? 0 : null })
    l.pecas++
    l.m3 += x.volume ?? 0
    if (p) l.custo += (x.volume ?? 0) * p.preco
  }
  const volume = {}
  for (const l of Object.values(linhas)) volume[l.classe] = (volume[l.classe] ?? 0) + l.m3
  for (const [k, preco] of Object.entries(precos.tabela)) {
    const [classe, slump] = k.split('|').map((x) => x || null)
    if (classe && classe in volume) linhas[`${classe}|${slump}|${preco}`] ??= { classe, slump, preco, pecas: 0, m3: 0, custo: null }
  }
  return fechar(Object.values(linhas)).map((l) => ({ ...l, classeToda: l.preco == null ? null : centavos(volume[l.classe] * l.preco) }))
    .sort((a, b) => numeroDaClasse(a.classe) - numeroDaClasse(b.classe) || (a.preco == null) - (b.preco == null) || ordemDoSlump(a.slump) - ordemDoSlump(b.slump) || a.preco - b.preco)
}
// m³ e custo de cada tarefa do cronograma com peça de concreto. etapas: [{ uid, nome, inicio, fim, guids }].
// Peça em várias tarefas: conta na de concretagem, se houver; senão é dividida entre elas (o total não dobra).
// Por último, o que não está em tarefa nenhuma (uid null).
export function custoPorEtapa(pecas, precos, etapas) {
  const tarefasDe = {}
  for (const e of etapas) for (const g of new Set(e.guids)) (tarefasDe[g] ??= []).push(e)
  const linhas = {}
  for (const x of pecas) {
    const todas = tarefasDe[x.guid] ?? [{ uid: null, nome: null, inicio: null, fim: null }]
    const doConcreto = todas.filter((e) => ehConcretagem(e.nome))
    const vale = doConcreto.length ? doConcreto : todas
    const preco = precos.porPeca[x.guid]?.preco
    for (const e of vale) {
      const l = (linhas[e.uid] ??= { uid: e.uid, nome: e.nome, inicio: e.inicio, fim: e.fim, pecas: 0, m3: 0, custo: 0, semPreco: 0 })
      l.pecas++
      l.m3 += (x.volume ?? 0) / vale.length
      if (preco == null) l.semPreco++
      else l.custo += ((x.volume ?? 0) * preco) / vale.length
    }
  }
  return fechar(Object.values(linhas)).sort((a, b) => (a.uid == null) - (b.uid == null) || (a.inicio ?? '9').localeCompare(b.inicio ?? '9'))
}
