// Cronograma do MS Project ligado ao IFC: o 4D por peça.
// Lê o XML que o Project salva (Arquivo → Salvar como → Formato XML), sem biblioteca.
// Puras: sem React, sem banco, sem window (roda no Node para os testes).
import { diasEntre, somarDias } from './datas.js'
import { quantidadeDoElemento } from './orcamento4d.js'
import { COR_FANTASMA, SITUACOES } from './obra3d.js'

// ── Leitura do XML ──
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decodificar = (s) => s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (_, e) => {
  if (e[0] !== '#') return ENTIDADES[e.toLowerCase()]
  return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
})
const tag = (bloco, nome) => { const m = new RegExp(`<${nome}>([\\s\\S]*?)</${nome}>`).exec(bloco); return m ? decodificar(m[1].trim()) : null }
// Blocos internos que repetem <Start>/<Finish> (linha de base, campos extras) saem antes de ler a tarefa.
const SEM_INTERNOS = (b) => b.replace(/<(Baseline|ExtendedAttribute|TimephasedData|PredecessorLink|OutlineCode)>[\s\S]*?<\/\1>/g, '')
const dataDe = (v) => (v && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)

export function lerProjectXml(texto) {
  if (!/<Project[\s>]/.test(texto) || !/<Tasks>/.test(texto)) {
    throw new Error('Este arquivo não parece um cronograma do MS Project em XML. No Project, use Arquivo → Salvar como → Formato XML (*.xml).')
  }
  const cabeca = texto.slice(0, texto.indexOf('<Tasks>'))
  const tarefas = []
  for (const [, bruto] of texto.matchAll(/<Task>([\s\S]*?)<\/Task>/g)) {
    const preds = [...bruto.matchAll(/<PredecessorLink>([\s\S]*?)<\/PredecessorLink>/g)].map(([, p]) => tag(p, 'PredecessorUID')).filter(Boolean)
    // Linha de base 0 do Project (o planejado original), quando o planejador salvou uma.
    const base0 = [...bruto.matchAll(/<Baseline>([\s\S]*?)<\/Baseline>/g)].map(([, b]) => b).find((b) => (tag(b, 'Number') ?? '0') === '0')
    const b = SEM_INTERNOS(bruto)
    const uid = tag(b, 'UID')
    const nivel = Number(tag(b, 'OutlineLevel') ?? 1)
    if (uid == null || nivel === 0 || tag(b, 'IsNull') === '1') continue // tarefa 0 é o resumo do projeto
    tarefas.push({
      uid, id: tag(b, 'ID'), nome: tag(b, 'Name') ?? '', eap: tag(b, 'WBS') ?? tag(b, 'OutlineNumber') ?? '',
      estrutura: tag(b, 'OutlineNumber') ?? '', nivel,
      inicio: dataDe(tag(b, 'Start')), fim: dataDe(tag(b, 'Finish')),
      pct: Math.max(0, Math.min(100, Number(tag(b, 'PercentComplete') ?? 0) || 0)),
      resumo: tag(b, 'Summary') === '1', marco: tag(b, 'Milestone') === '1', predecessoras: preds,
      baseInicio: base0 ? dataDe(tag(base0, 'Start')) : null, baseFim: base0 ? dataDe(tag(base0, 'Finish')) : null,
    })
  }
  if (tarefas.length === 0) throw new Error('O XML do Project abriu, mas não tem nenhuma tarefa.')
  // Caminho de cada tarefa (nomes dos resumos acima dela): "Estrutura > 2º Pavimento".
  const porEstrutura = Object.fromEntries(tarefas.map((t) => [t.estrutura, t]))
  for (const t of tarefas) {
    const partes = t.estrutura.split('.')
    t.acima = partes.slice(0, -1).map((_, i) => porEstrutura[partes.slice(0, i + 1).join('.')]?.nome).filter(Boolean)
  }
  const comData = tarefas.filter((t) => t.inicio && t.fim)
  return {
    nome: tag(cabeca, 'Title') || tag(cabeca, 'Name') || 'Cronograma sem nome',
    inicio: comData.map((t) => t.inicio).sort()[0] ?? null,
    fim: comData.map((t) => t.fim).sort().at(-1) ?? null,
    tarefas,
    fonte: 'xml',
  }
}

// ── Ligação tarefa ↔ peças do IFC, pelo nome ──
export const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/(\d+)\s*[º°ªo]\b/g, '$1').replace(/[º°ª]/g, '').replace(/\s+/g, ' ').trim()

// Qual pavimento um texto cita: 't' térreo, 'sub1'…, 'cob', ou o número do andar.
export function pavimentoCitado(texto) {
  const s = normalizar(texto)
  if (/\bterreo\b/.test(s)) return 't'
  const sub = /\bsubsolo\b\s*(\d+)?|\b(\d+)\s*subsolo/.exec(s)
  if (sub) return `sub${sub[1] ?? sub[2] ?? 1}`
  if (/\b(cobertura|telhado|atico|barrilete)\b/.test(s)) return 'cob'
  const n = /\b(\d+)\s*(?:pav(?:imento)?s?\b|andar\b|pvto\b)/.exec(s) ?? /\b(?:pav(?:imento)?|andar|pvto)\.?\s*(\d+)\b/.exec(s)
  if (n) return n[1]
  // Código do nível, como o TQS e o Project costumam usar: "Laje G1", "L27", "PAV. L5" → 'g1', 'l27', 'l5'.
  const cod = /\b([a-z]{1,2})\s?-?(\d{1,3})\b/.exec(s)
  return cod ? cod[1] + Number(cod[2]) : null
}

// Tipos de peça (os do orçamento) que o nome da tarefa cita.
const PALAVRAS_TIPO = [
  ['fundacao', /\b(fundac|sapata|bloco|estaca|baldrame|radier)/],
  ['pilar', /\bpilar/], ['viga', /\bviga/], ['laje', /\blaje/], ['escada', /\bescada/],
  ['parede', /\b(parede|alvenaria|vedacao)/], ['cobertura', /\b(cobertura|telhado)/],
  ['revestimento', /\b(revestimento|piso|forro|contrapiso)/], ['guarda_corpo', /\bguarda.?corpo/],
  ['porta', /\b(porta|esquadria)/], ['janela', /\b(janela|esquadria)/],
]
export function tiposCitados(texto) {
  const s = normalizar(texto)
  const tipos = PALAVRAS_TIPO.filter(([, r]) => r.test(s)).map(([t]) => t)
  if (tipos.length === 0 && /\bestrutura/.test(s)) return ['pilar', 'viga', 'laje']
  return tipos
}

// A tarefa diz o pavimento e o tipo no próprio nome ou num resumo acima dela.
function adivinhar(t) {
  const textos = [t.nome, ...[...t.acima].reverse()]
  const pav = textos.map(pavimentoCitado).find(Boolean) ?? null
  const doNome = tiposCitados(t.nome)
  const tipos = doNome.length ? doNome : textos.map(tiposCitados).find((x) => x.length) ?? []
  // Serviço sem tipo (forma, armação, concretagem) dentro de "Laje G1": é a laje com as vigas daquele nível.
  if (!doNome.length && tipos.length === 1 && tipos[0] === 'laje') return { pav, tipos: ['viga', 'laje'] }
  return { pav, tipos }
}

// Escolha à mão para as peças que o IFC não pôs em pavimento nenhum (guarda-corpo solto, etc.).
export const SEM_PAVIMENTO = 'sem_pavimento'

// Liga cada tarefa (não resumo, não marco) às peças do IFC. `ajustes[uid]` = { pavimentoId, tipos }
// feitos à mão ganham da adivinhação. Sem pavimento ou sem tipo, a tarefa fica sem peças.
// `ajustesPecas[GlobalId]` = [uids] é a ligação feita clicando na peça: ganha de tudo
// (a peça sai das tarefas automáticas e fica só nas que foram escolhidas; [] = sem tarefa).
// Guardada pelo GlobalId, e não pelo número interno (#123), que muda a cada exportação do
// Revit: assim a ligação sobrevive a um IFC revisado. Peça que saiu do modelo é ignorada.
export function ligarTarefas(projeto, modelo, ajustes = {}, ajustesPecas = {}) {
  const lista = ligarPorNome(projeto, modelo, ajustes)
  const idDoGuid = Object.fromEntries(modelo.elementos.filter((e) => e.guid).map((e) => [e.guid, e.id]))
  const manuais = Object.entries(ajustesPecas).map(([guid, uids]) => [idDoGuid[guid], uids]).filter(([id]) => id)
  if (manuais.length === 0) return lista
  const fixadas = new Set(manuais.map(([id]) => id))
  return lista.map((l) => {
    const pecas = l.pecas.filter((id) => !fixadas.has(id))
    for (const [id, uids] of manuais) if (uids.includes(l.uid)) pecas.push(id)
    return { ...l, pecas }
  })
}

// Peças ligadas à mão (clicando) e as tarefas de uma peça.
export const tarefasDaPeca = (ligacoes, idDaPeca) => ligacoes.filter((l) => l.pecas.includes(idDaPeca)).map((l) => l.uid)
// As peças integradas junto com esta: as das mesmas tarefas, sem ela.
export const companheirasDaPeca = (ligacoes, id) => [...new Set(ligacoes.filter((l) => l.pecas.includes(id)).flatMap((l) => l.pecas))].filter((x) => x !== id)

function ligarPorNome(projeto, modelo, ajustes) {
  const chavePav = Object.fromEntries(modelo.pavimentos.map((p) => [pavimentoCitado(p.nome) ?? p.id, p.id]))
  const doPavimento = (e, pavimentoId) => (pavimentoId === SEM_PAVIMENTO ? !e.pavimentoId : e.pavimentoId === pavimentoId)
  return projeto.tarefas.filter((t) => !t.resumo && !t.marco).map((t) => {
    const manual = ajustes[t.uid]
    const auto = adivinhar(t)
    const pavimentoId = manual ? manual.pavimentoId : (auto.pav ? chavePav[auto.pav] ?? null : null)
    const tipos = manual ? manual.tipos : auto.tipos
    const pecas = pavimentoId && tipos.length ? modelo.elementos.filter((e) => doPavimento(e, pavimentoId) && tipos.includes(e.tipo)).map((e) => e.id) : []
    return { uid: t.uid, pavimentoId, tipos, pecas, origem: manual ? 'manual' : 'auto' }
  })
}

export function resumoDaLigacao(ligacoes, modelo) {
  const ligadas = new Set(ligacoes.flatMap((l) => l.pecas))
  return {
    tarefas: ligacoes.length,
    tarefasLigadas: ligacoes.filter((l) => l.pecas.length).length,
    pecas: modelo.elementos.length,
    pecasLigadas: modelo.elementos.filter((e) => ligadas.has(e.id)).length,
  }
}

// O que falta para o cronograma e o 3D ficarem integrados: tarefas de execução (sem resumo
// nem marco, com data) que não constroem nenhuma peça, e peças que nenhuma tarefa constrói.
export function pendenciasDaLigacao(projeto, ligacoes, modelo) {
  const pecasDe = Object.fromEntries(ligacoes.map((l) => [l.uid, l.pecas]))
  const ligadas = new Set(ligacoes.flatMap((l) => l.pecas))
  const tarefas = projeto.tarefas.filter((x) => !x.resumo && !x.marco && x.inicio)
  const tarefasSemPeca = tarefas.filter((x) => !(pecasDe[x.uid]?.length)).sort((a, b) => a.inicio.localeCompare(b.inicio))
  const pecasSemTarefa = modelo.elementos.filter((e) => !ligadas.has(e.id))
  const pecas = modelo.elementos.length
  return {
    tarefas: tarefas.length,
    tarefasSemPeca,
    pecas,
    pecasSemTarefa,
    pct: pecas ? Math.round(((pecas - pecasSemTarefa.length) / pecas) * 100) : 0,
  }
}

// ── O 4D por peça ──
// Peça com várias tarefas (forma, armação, concretagem da mesma laje): começa na primeira,
// termina na última, e o % é a média das tarefas dela.
export function cronogramaDasPecas(projeto, ligacoes) {
  const porUid = Object.fromEntries(projeto.tarefas.map((t) => [t.uid, t]))
  const pecas = {}
  for (const l of ligacoes) {
    const t = porUid[l.uid]
    if (!t?.inicio || !t?.fim) continue
    for (const id of l.pecas) {
      const p = (pecas[id] ??= { inicio: t.inicio, fim: t.fim, somaPct: 0, tarefas: [] })
      if (t.inicio < p.inicio) p.inicio = t.inicio
      if (t.fim > p.fim) p.fim = t.fim
      p.somaPct += t.pct
      p.tarefas.push(t.uid)
    }
  }
  for (const p of Object.values(pecas)) { p.pct = Math.round(p.somaPct / p.tarefas.length); delete p.somaPct }
  return pecas
}

// Situação real (pelo % do Project) na data de hoje, nas cores da legenda.
export function situacaoPeloProject({ inicio, fim, pct }, hoje) {
  if (pct >= 100) return 'concluido'
  if (fim && fim < hoje) return 'atrasado'
  if (pct === 0 && inicio && inicio < hoje) return 'atrasado' // devia ter começado
  if (pct > 0 || (inicio && inicio <= hoje)) return 'andamento'
  return 'pendente'
}

// Datas do cronograma de semana em semana, do início ao fim (o último dia entra sempre).
export function semanasDoProjeto(projeto) {
  if (!projeto.inicio || !projeto.fim) return []
  const datas = []
  for (let d = projeto.inicio; d < projeto.fim && datas.length < 520; d = somarDias(d, 7)) datas.push(d)
  datas.push(projeto.fim)
  return datas
}

// Custo de uma peça: o do orçamento feito pelo modelo, quando existe (custoPeca[id]);
// senão, a quantidade do IFC × o preço unitário do tipo.
function custoDaPeca(e, precos, custoPeca) {
  if (custoPeca) return custoPeca[e.id] ?? 0
  const q = quantidadeDoElemento(e)
  return q == null ? 0 : q * (Number.isFinite(precos[e.tipo]) ? precos[e.tipo] : 0)
}

// Custo das peças que terminam até a data.
export function custoAteData(elementos, pecas, precos, data, custoPeca = null) {
  return Math.round(elementos.reduce((s, e) => {
    const p = pecas[e.id]
    if (!p || p.fim > data) return s
    return s + custoDaPeca(e, precos, custoPeca)
  }, 0))
}

// ── 5D: o custo de cada tarefa ──
// Custo da peça = quantidade do IFC × preço unitário do tipo. Peça em mais de uma tarefa
// (forma, armação e concreto da mesma laje) tem o custo dividido igualmente entre elas,
// para o total não contar duas vezes. O que não tem tarefa aparece separado.
export function custoPorTarefa(ligacoes, elementos, precos, custoPeca = null) {
  const custoDe = (e) => custoDaPeca(e, precos, custoPeca)
  const porId = Object.fromEntries(elementos.map((e) => [e.id, e]))
  const quantasTarefas = {}
  for (const l of ligacoes) for (const id of l.pecas) quantasTarefas[id] = (quantasTarefas[id] ?? 0) + 1
  const tarefas = Object.fromEntries(ligacoes.map((l) => [l.uid, Math.round(l.pecas.reduce((s, id) => s + (porId[id] ? custoDe(porId[id]) / quantasTarefas[id] : 0), 0))]))
  const semTarefa = Math.round(elementos.filter((e) => !quantasTarefas[e.id]).reduce((s, e) => s + custoDe(e), 0))
  return { tarefas, semTarefa, total: Math.round(elementos.reduce((s, e) => s + custoDe(e), 0)) }
}

// ── Linha de base e reprogramação ──
// Chave que acha a mesma tarefa em duas versões do cronograma: o UID do Project (não muda
// quando a tarefa é renomeada); no PDF não há UID, então vale o caminho "Estrutura › 2º › Lajes".
// PDF e CSV sem Id exclusivo não têm número fixo por tarefa: a ligação vale pelo caminho do nome.
export const chavesPeloNome = (projeto) => projeto.fonte === 'pdf' || (projeto.fonte === 'csv' && !projeto.uidEstavel)
export const chaveDaTarefa = (projeto, t) => (chavesPeloNome(projeto) ? [...t.acima, t.nome].join(' › ') : `uid:${t.uid}`)

// A linha de base que veio dentro do arquivo do Project (null se o planejador não salvou).
export function linhaDeBaseDoArquivo(projeto) {
  const tarefas = {}
  for (const t of projeto.tarefas) if (t.baseInicio && t.baseFim) tarefas[chaveDaTarefa(projeto, t)] = { inicio: t.baseInicio, fim: t.baseFim }
  return Object.keys(tarefas).length ? { origem: 'arquivo', data: null, tarefas } : null
}

// "Fotografa" o cronograma atual como linha de base, na data de hoje.
export function fotografarLinhaDeBase(projeto, hoje) {
  const tarefas = {}
  for (const t of projeto.tarefas) if (t.inicio && t.fim) tarefas[chaveDaTarefa(projeto, t)] = { inicio: t.inicio, fim: t.fim }
  return { origem: 'app', data: hoje, tarefas }
}

// Quantos dias o término andou em relação à base (positivo = atrasou). null = tarefa nova ou sem base.
export function desvioDaTarefa(projeto, t, base) {
  const b = base?.tarefas[chaveDaTarefa(projeto, t)]
  if (!b || !t.fim) return null
  return Math.round((new Date(`${t.fim}T12:00:00`) - new Date(`${b.fim}T12:00:00`)) / 864e5)
}

// Cronograma novo (reprogramação) da mesma obra: a base que veio no arquivo vale; se não veio,
// fica a base guardada antes. Os ajustes à mão continuam para as tarefas que ainda existem
// (só entre dois XML: no PDF o número da linha muda quando entra uma tarefa no meio).
export function trocarCronograma(anterior, projetoNovo) {
  const existe = new Set(projetoNovo.tarefas.filter((t) => !t.resumo).map((t) => t.uid))
  const mesmaFonte = Boolean(anterior) && !chavesPeloNome(projetoNovo) && (anterior.projeto.fonte ?? 'xml') === projetoNovo.fonte
  const ajustes = mesmaFonte ? Object.fromEntries(Object.entries(anterior.ajustes ?? {}).filter(([uid]) => existe.has(uid))) : {}
  const pecas = mesmaFonte ? Object.fromEntries(Object.entries(anterior.pecas ?? {}).map(([g, uids]) => [g, uids.filter((u) => existe.has(u))])) : {}
  return { ajustes, pecas, linhaDeBase: linhaDeBaseDoArquivo(projetoNovo) ?? anterior?.linhaDeBase ?? null, ...(anterior?.historico && { historico: anterior.historico }) }
}

export const tarefasNaData = (projeto, data) => projeto.tarefas.filter((t) => !t.resumo && t.inicio && t.fim && t.inicio <= data && t.fim >= data)

// Curva S (5D): custo acumulado semana a semana. Previsto = peças que o cronograma manda
// terminar até a data; real = peças que terminaram de fato (fimReal: { id: data }) até a data,
// só até hoje (o futuro ainda não aconteceu).
export function curvaS({ semanas, elementos, pecas, precos, custoPeca = null, fimReal = {}, hoje }) {
  const custo = Object.fromEntries(elementos.map((e) => [e.id, custoDaPeca(e, precos, custoPeca)]))
  const total = Math.round(elementos.reduce((s, e) => s + (pecas[e.id] || fimReal[e.id] ? custo[e.id] : 0), 0))
  // Acumulado por data: as peças em ordem de término, somadas uma vez só enquanto as semanas
  // avançam (antes eram todas as peças para cada semana; com milhares de peças pesava).
  const acumulado = (fimDe) => {
    const lista = elementos.filter((e) => fimDe(e)).map((e) => [fimDe(e), custo[e.id]]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    let i = 0
    let soma = 0
    return (data) => { while (i < lista.length && lista[i][0] <= data) soma += lista[i++][1]; return soma }
  }
  const previstoAte = acumulado((e) => pecas[e.id]?.fim)
  const realAte = acumulado((e) => fimReal[e.id])
  const pontos = [...semanas].sort().map((data) => ({ data, previsto: Math.round(previstoAte(data)), real: data > hoje ? null : Math.round(realAte(data)) }))
  const porData = Object.fromEntries(pontos.map((p) => [p.data, p]))
  return { pontos: semanas.map((d) => porData[d]), total }
}

// ── Executado × projetado ──
// Quanto do prazo já devia estar feito numa data: 0 antes do início, 100 depois do término,
// e a fração dos dias corridos no meio (o primeiro e o último dia contam).
export function pctProjetado(inicio, fim, data) {
  if (!inicio || !fim || data < inicio) return 0
  if (data >= fim) return 100
  return Math.round(((diasEntre(inicio, data) + 1) / (diasEntre(inicio, fim) + 1)) * 100)
}

// Situação pelo desvio (executado − projetado, em pontos): 5 pontos de folga para cada lado.
export const situacaoDoDesvio = (desvio) => (desvio >= 5 ? 'adiantada' : desvio <= -5 ? 'atrasada' : 'no_prazo')

// Aba Execução %: só o que foi marcado como executado (término) conta; o resto é não executado.
// Atraso = previsto no cronograma até hoje − executado (zero quando está em dia ou adiantado).
export function executadoNaoExecutado({ executado, projetado }) {
  const r = (x) => Math.round(x * 10) / 10
  return { executado, naoExecutado: r(100 - executado), previsto: projetado, atraso: r(Math.max(0, projetado - executado)), adiantado: r(Math.max(0, executado - projetado)) }
}

// Obra e cada tarefa: o que o cronograma mandava ter feito até a data (projetado) e o que
// terminou de fato (executado: peças com fimReal até a data), pesado pelo custo das peças
// (sem custo, cada peça vale 1). inicioReal/fimReal: { id da peça: data }.
export function executadoXProjetado({ projeto, ligacoes, elementos, pecas, precos, custoPeca = null, inicioReal = {}, fimReal = {}, data }) {
  const porId = Object.fromEntries(elementos.map((e) => [e.id, e]))
  const custos = Object.fromEntries(elementos.map((e) => [e.id, custoDaPeca(e, precos, custoPeca)]))
  const usarCusto = elementos.some((e) => custos[e.id] > 0)
  const peso = (id) => (usarCusto ? custos[id] ?? 0 : 1)
  const feita = (id) => Boolean(fimReal[id] && fimReal[id] <= data)
  const pct = (parte, todo) => (todo ? Math.round((parte / todo) * 1000) / 10 : 0)

  const noCronograma = Object.keys(pecas).filter((id) => porId[id])
  const pesoTotal = noCronograma.reduce((s, id) => s + peso(id), 0)
  const fracao = new Map() // "inicio|fim" → % do prazo na data: as peças de uma tarefa têm as mesmas datas
  const projetadoDe = (id) => {
    const k = `${pecas[id].inicio}|${pecas[id].fim}`
    if (!fracao.has(k)) fracao.set(k, pctProjetado(pecas[id].inicio, pecas[id].fim, data))
    return fracao.get(k)
  }
  const obra = {
    projetado: pct(noCronograma.reduce((s, id) => s + peso(id) * (projetadoDe(id) / 100), 0), pesoTotal),
    executado: pct(noCronograma.filter(feita).reduce((s, id) => s + peso(id), 0), pesoTotal),
  }
  obra.desvio = Math.round((obra.executado - obra.projetado) * 10) / 10
  obra.situacao = situacaoDoDesvio(obra.desvio)

  const pecasDe = Object.fromEntries(ligacoes.map((l) => [l.uid, l.pecas.filter((id) => porId[id])]))
  const tarefas = projeto.tarefas
    .filter((x) => !x.resumo && !x.marco && x.inicio && x.fim)
    .map((x) => {
      const ids = pecasDe[x.uid] ?? []
      // Tarefa fora do orçamento (nenhuma peça com custo): mede pela quantidade de peças, como pesoNaTarefa.
      const pesoT = ids.some((id) => peso(id) > 0) ? peso : () => 1
      const todo = ids.reduce((s, id) => s + pesoT(id), 0)
      const feitas = ids.filter(feita)
      const projetado = pctProjetado(x.inicio, x.fim, data)
      const executado = ids.length ? pct(feitas.reduce((s, id) => s + pesoT(id), 0), todo) : null
      const inicios = ids.map((id) => inicioReal[id] ?? fimReal[id]).filter(Boolean).sort()
      const terminou = ids.length > 0 && feitas.length === ids.length
      const desvio = executado == null ? null : Math.round((executado - projetado) * 10) / 10
      return {
        uid: x.uid, nome: x.nome, acima: x.acima, inicio: x.inicio, fim: x.fim, pecas: ids.length, feitas: feitas.length,
        projetado, executado, desvio, situacao: desvio == null ? null : situacaoDoDesvio(desvio),
        inicioReal: inicios[0] ?? null, fimReal: terminou ? feitas.map((id) => fimReal[id]).sort().at(-1) : null,
      }
    })
    .sort((a, b) => a.inicio.localeCompare(b.inicio) || a.nome.localeCompare(b.nome, 'pt-BR'))
  return { obra, tarefas }
}

// ── Avanço do cronograma no 3D ──
// Situação de uma peça numa data (a da régua ou da simulação), juntando o plano e o real:
// executado (terminou até a data) · andamento (começou e não terminou) · atrasado (até hoje,
// o plano mandava terminar antes e não terminou) · programado (o plano manda fazer nessa data
// e não começou) · pronto_no_plano (data futura: o plano diz que estará pronta) · futuro · sem_tarefa.
// Cores do 4D no 3D (pedido do dono em 30/11): vinculada ao cronograma e próxima execução em
// amarelo, em andamento laranja, concluída verde; atrasada continua vermelha.
export const CORES_4D = { vinculada: '#F5C518', andamento: '#FF8A1F', concluida: SITUACOES.concluido.cor, atrasada: SITUACOES.atrasado.cor }

export const SITUACOES_AVANCO = {
  executado: { nome: 'Concluída', cor: CORES_4D.concluida },
  andamento: { nome: 'Em andamento', cor: CORES_4D.andamento },
  atrasado: { nome: 'Atrasada', cor: CORES_4D.atrasada },
  programado: { nome: 'Próxima execução', cor: CORES_4D.vinculada },
  pronto_no_plano: { nome: 'Pronta pelo plano (futuro)', cor: null },
  futuro: { nome: 'Vinculada, vem depois', cor: CORES_4D.vinculada },
  sem_tarefa: { nome: 'Sem tarefa', cor: COR_FANTASMA },
}

export function situacaoNoAvanco({ planejado = null, inicioReal = null, fimReal = null, data, hoje }) {
  if (fimReal && fimReal <= data) return 'executado'
  if (inicioReal && inicioReal <= data) return data <= hoje && planejado?.fim && planejado.fim < data ? 'atrasado' : 'andamento'
  if (!planejado) return 'sem_tarefa'
  if (planejado.fim < data) return data <= hoje ? 'atrasado' : 'pronto_no_plano'
  if (planejado.inicio <= data) return 'programado'
  return 'futuro'
}

// Cor no 3D de cada situação (null = cor do próprio modelo).
export function estiloDoAvanco(situacao) {
  if (situacao === 'pronto_no_plano') return null
  if (situacao === 'sem_tarefa') return { cor: COR_FANTASMA, opacidade: 0.1 }
  if (situacao === 'futuro') return { cor: CORES_4D.vinculada, opacidade: 0.45 }
  return { cor: SITUACOES_AVANCO[situacao].cor, opacidade: 1 }
}

// Quanto a peça representa da tarefa: pelo custo das peças da tarefa (orçamento pelo modelo
// ou preço do tipo); sem custo nenhum, pela quantidade de peças. null se a peça não é da tarefa.
export function pesoNaTarefa({ ligacoes, elementos, precos, custoPeca = null, uid, id }) {
  const ids = ligacoes.find((l) => l.uid === uid)?.pecas ?? []
  if (!ids.includes(id)) return null
  const porId = Object.fromEntries(elementos.map((e) => [e.id, e]))
  const custos = Object.fromEntries(ids.map((i) => [i, porId[i] ? custoDaPeca(porId[i], precos, custoPeca) : 0]))
  const total = Object.values(custos).reduce((s, v) => s + v, 0)
  const pct = total > 0 ? (custos[id] / total) * 100 : 100 / ids.length
  return { pct: Math.round(pct * 10) / 10, base: total > 0 ? 'custo' : 'pecas', pecas: ids.length, custo: total > 0 ? Math.round(custos[id] * 100) / 100 : null }
}
