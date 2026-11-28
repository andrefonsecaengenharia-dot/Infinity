// Gestão à Vista: a planta da obra com o avanço pintado por cima.
// Regras puras (sem React, sem banco, sem window): a marcação é vetor em pixels da IMAGEM,
// avançar de etapa cria registro novo (`substitui`), e caminhão de concreto é atributo.
import { somarDias } from './datas.js'

// ── Pavimentos e peças na ordem da obra, não do dicionário ──
const ORDEM_PAVIMENTOS = [/subsolo|garagem/i, /funda[çc][ãa]o/i, /t[ée]rreo/i, /mezanino/i]
export function ordemPavimento(nome) {
  const s = String(nome ?? '').trim()
  if (!s) return 9000
  if (/cobertura|telhado|ático/i.test(s)) return 8000
  const fixo = ORDEM_PAVIMENTOS.findIndex((r) => r.test(s))
  const sub = /subsolo/i.exec(s) && /(\d+)/.exec(s)
  if (fixo === 0) return -100 - (sub ? Number(sub[1]) : 1) // 2º subsolo fica abaixo do 1º
  if (fixo >= 0) return fixo * 10 - 30
  const n = /(\d+)\s*[º°o]?\s*(pav|andar)?/i.exec(s)
  return n ? Number(n[1]) * 10 : 7000
}

export function agruparPorPavimento(plantas) {
  const grupos = new Map()
  for (const p of plantas) {
    const chave = p.pavimento?.trim() || 'Sem pavimento'
    if (!grupos.has(chave)) grupos.set(chave, [])
    grupos.get(chave).push(p)
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => ordemPavimento(a === 'Sem pavimento' ? '' : a) - ordemPavimento(b === 'Sem pavimento' ? '' : b) || a.localeCompare(b, 'pt-BR', { numeric: true }))
    .map(([pavimento, lista]) => ({ pavimento, plantas: lista }))
}

export const ordemNatural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'pt-BR', { numeric: true, sensitivity: 'base' })

// ── Quantidade ──
export const UNIDADES = ['un', 'm²', 'm', 'm³', 'kg', 't']
// Etapa em "un": cada marcação vale 1. Nas outras, vale a quantidade lançada.
export const qtdDe = (m) => (m.quantidade == null ? 1 : Number(m.quantidade) || 0)

// ── Lotes (caminhão de concreto, remessa de aço) ──
// Placa e nota chegam escritas de todo jeito ("bt 1111", "BT-1111"): normalizar junta as grafias.
export function normalizarLote(v) {
  const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return s || null
}
// A mesma placa volta à usina e faz outra viagem: quem separa as duas é a nota.
export function chaveDoLote(m) {
  return normalizarLote(m?.nota) || normalizarLote(m?.lote)
}

// Como o lote aparece na tela: "NF 4410 · BT1111". Quem digitou "NF 4410" não vira "NF NF4410".
export function nomeDoLote(l) {
  const nf = l.nota ? (l.nota.startsWith('NF') ? `NF ${l.nota.slice(2)}` : `NF ${l.nota}`) : null
  return [nf, l.lote].filter(Boolean).join(' · ') || 'Sem placa nem nota'
}

// Paleta própria dos lotes: no modo "por caminhão" a cor deixa de ser etapa.
export const PALETA_LOTES = ['#1F77B4', '#FF7F0E', '#2CA02C', '#D62728', '#9467BD', '#8C564B', '#E377C2', '#17BECF', '#BCBD22', '#393B79']

const porCriacao = (a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))

// Lotes de um dia na ordem do primeiro uso (o primeiro caminhão fica com a primeira cor).
// Cor escolhida à mão ganha da paleta; passando de 10, a paleta recomeça.
export function lotesDoDia(marcacoes, data) {
  const lotes = []
  const vistos = new Map()
  for (const m of [...marcacoes].filter((x) => x.data === data).sort(porCriacao)) {
    const chave = chaveDoLote(m)
    if (!chave) continue
    if (!vistos.has(chave)) {
      const lote = { chave, lote: normalizarLote(m.lote), nota: normalizarLote(m.nota), cor: m.lote_cor || PALETA_LOTES[lotes.length % PALETA_LOTES.length], pecas: 0, quantidade: 0, nomes: [] }
      vistos.set(chave, lote)
      lotes.push(lote)
    }
    const l = vistos.get(chave)
    if (m.lote_cor) l.cor = m.lote_cor
    l.pecas++
    l.quantidade = arred(l.quantidade + qtdDe(m))
    if (m.rotulo && !l.nomes.includes(m.rotulo)) l.nomes.push(m.rotulo)
  }
  for (const l of lotes) l.nomes.sort(ordemNatural)
  return lotes
}

// Cor de cada marcação no modo "por caminhão" (sem lote: cinza).
export function coresPorLote(marcacoes) {
  const cor = {}
  const dias = [...new Set(marcacoes.map((m) => m.data))]
  for (const dia of dias) {
    const lotes = Object.fromEntries(lotesDoDia(marcacoes, dia).map((l) => [l.chave, l.cor]))
    for (const m of marcacoes) if (m.data === dia) cor[m.id] = lotes[chaveDoLote(m)] ?? '#9AA3A8'
  }
  return cor
}

const arred = (v) => Math.round(v * 1000) / 1000

// ── Etapas e o que aparece na planta ──
// Avançar de etapa cria registro novo: a marcação substituída sai da planta, mas fica no histórico.
export function marcacoesNaPlanta(marcacoes) {
  const cobertas = new Set(marcacoes.map((m) => m.substitui).filter(Boolean))
  return marcacoes.filter((m) => !cobertas.has(m.id))
}

// Etapa que aparece em marcação mas saiu da configuração volta como legado: nada some da planta.
export function etapasComLegado(etapas, marcacoes) {
  const ordenadas = [...etapas].sort((a, b) => a.ordem - b.ordem)
  const nomes = new Set(ordenadas.map((e) => e.nome))
  const legado = []
  for (const m of [...marcacoes].sort(porCriacao)) {
    if (nomes.has(m.etapa)) continue
    nomes.add(m.etapa)
    legado.push({ id: `legado-${m.etapa}`, nome: m.etapa, cor: m.cor, ordem: 9999, ativa: false, meta: null, unidade: 'un', legado: true })
  }
  return [...ordenadas, ...legado]
}

const pct = (v, meta) => (meta > 0 ? Math.round((v / meta) * 100) : null)

// Legenda: cada marcação é um evento "a peça chegou nesta etapa". A sapata que já foi
// concretada continua contando como escavada, formada e armada: é produção daquela etapa.
export function legendaEtapas(etapas, marcacoes, hoje) {
  return etapas.map((e) => {
    const daEtapa = marcacoes.filter((m) => m.etapa === e.nome)
    const total = arred(daEtapa.reduce((s, m) => s + qtdDe(m), 0))
    const deHoje = arred(daEtapa.filter((m) => m.data === hoje).reduce((s, m) => s + qtdDe(m), 0))
    return { ...e, total, hoje: deHoje, pctMeta: pct(total, Number(e.meta)) }
  })
}

// ── Períodos do resumo ──
const DIA_SEMANA_ISO = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d).getDay() }

// Semana começa na segunda. `ref` é qualquer dia dentro do período.
export function periodo(tipo, ref) {
  if (tipo === 'semana') {
    const inicio = somarDias(ref, -((DIA_SEMANA_ISO(ref) + 6) % 7))
    return { tipo, inicio, fim: somarDias(inicio, 6) }
  }
  if (tipo === 'mes') {
    const [a, m] = ref.split('-').map(Number)
    const ultimo = new Date(a, m, 0).getDate()
    return { tipo, inicio: `${ref.slice(0, 7)}-01`, fim: `${ref.slice(0, 7)}-${String(ultimo).padStart(2, '0')}` }
  }
  return { tipo: 'tudo', inicio: null, fim: null }
}

export function andarPeriodo(p, passo) {
  if (p.tipo === 'semana') return periodo('semana', somarDias(p.inicio, 7 * passo))
  if (p.tipo === 'mes') {
    const [a, m] = p.inicio.split('-').map(Number)
    const d = new Date(a, m - 1 + passo, 1)
    return periodo('mes', `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`)
  }
  return p
}

const dentro = (data, p) => p.tipo === 'tudo' || (data >= p.inicio && data <= p.fim)

// Produção por etapa no período: quanto, em quantos dias trabalhados e a média real
// (÷ dias em que a etapa andou, não ÷ dias corridos), o acumulado e as peças que andaram.
export function resumoPeriodo(etapas, marcacoes, p) {
  const noPeriodo = marcacoes.filter((m) => dentro(m.data, p))
  const porEtapa = etapas.map((e) => {
    const daEtapa = noPeriodo.filter((m) => m.etapa === e.nome)
    const producao = arred(daEtapa.reduce((s, m) => s + qtdDe(m), 0))
    const dias = new Set(daEtapa.map((m) => m.data)).size
    const acumulado = arred(marcacoes.filter((m) => m.etapa === e.nome).reduce((s, m) => s + qtdDe(m), 0))
    const pecas = [...new Set(daEtapa.map((m) => m.rotulo).filter(Boolean))].sort(ordemNatural)
    return { etapa: e.nome, cor: e.cor, unidade: e.unidade, producao, dias, media: dias ? arred(producao / dias) : 0, acumulado, pctMeta: pct(acumulado, Number(e.meta)), pecas, semNome: daEtapa.filter((m) => !m.rotulo).length }
  }).filter((r) => r.producao > 0 || r.acumulado > 0)
  const dias = [...new Set(noPeriodo.map((m) => m.data))].sort()
  const viagens = dias.flatMap((dia) => lotesDoDia(noPeriodo, dia).map((l) => ({ ...l, dia })))
  return { periodo: p, porEtapa, viagens, marcacoes: noPeriodo.length }
}

// ── Histórico da peça: sobe e desce pelo `substitui` ──
export function historicoDaPeca(marcacoes, id) {
  const porId = Object.fromEntries(marcacoes.map((m) => [m.id, m]))
  const filhoDe = Object.fromEntries(marcacoes.filter((m) => m.substitui).map((m) => [m.substitui, m]))
  if (!porId[id]) return []
  let raiz = porId[id]
  const vistos = new Set([raiz.id])
  while (raiz.substitui && porId[raiz.substitui] && !vistos.has(raiz.substitui)) { raiz = porId[raiz.substitui]; vistos.add(raiz.id) }
  const cadeia = [raiz]
  const naCadeia = new Set([raiz.id])
  for (let f = filhoDe[raiz.id]; f && !naCadeia.has(f.id); f = filhoDe[f.id]) { cadeia.push(f); naCadeia.add(f.id) }
  return cadeia
}

// ── Desenho ──
// Douglas-Peucker: tira o tremido do dedo e guarda só os cantos que definem a forma.
export function simplificarTraco(pts, tolerancia = 2) {
  if (pts.length <= 2) return pts.map((p) => [Math.round(p[0]), Math.round(p[1])])
  const dist = ([x, y], [x1, y1], [x2, y2]) => {
    const dx = x2 - x1, dy = y2 - y1
    const l = Math.hypot(dx, dy)
    if (l === 0) return Math.hypot(x - x1, y - y1)
    return Math.abs(dy * x - dx * y + x2 * y1 - y2 * x1) / l
  }
  const manter = new Array(pts.length).fill(false)
  manter[0] = manter[pts.length - 1] = true
  const pilha = [[0, pts.length - 1]]
  while (pilha.length) {
    const [i, j] = pilha.pop()
    let maior = 0, idx = -1
    for (let k = i + 1; k < j; k++) { const d = dist(pts[k], pts[i], pts[j]); if (d > maior) { maior = d; idx = k } }
    if (maior > tolerancia) { manter[idx] = true; pilha.push([i, idx], [idx, j]) }
  }
  return pts.filter((_, k) => manter[k]).map((p) => [Math.round(p[0]), Math.round(p[1])])
}

export function bboxDe(m) {
  const p = m.pontos ?? {}
  if (m.tipo === 'ret') return { x: Math.min(p.x, p.x + p.w), y: Math.min(p.y, p.y + p.h), w: Math.abs(p.w), h: Math.abs(p.h) }
  if (m.tipo === 'seta') return { x: Math.min(p.x1, p.x2), y: Math.min(p.y1, p.y2), w: Math.abs(p.x2 - p.x1), h: Math.abs(p.y2 - p.y1) }
  const xs = (p.pts ?? []).map((q) => q[0]), ys = (p.pts ?? []).map((q) => q[1])
  if (!xs.length) return { x: 0, y: 0, w: 0, h: 0 }
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
}

// Nome da peça a partir do texto do PDF que cai dentro do desenho: prefere o que parece
// identificador (P12, SAP-04, V1A) e, no empate, o mais central.
const PADRAO_PECA = /^[A-Z]{1,4}[-.\s]?\d{1,3}[A-Z]?$/
export function sugerirRotulo(textos, caixa) {
  if (!textos?.length) return null
  const cx = caixa.x + caixa.w / 2, cy = caixa.y + caixa.h / 2
  const dentroDa = textos.filter((t) => t.x >= caixa.x && t.x <= caixa.x + caixa.w && t.y >= caixa.y && t.y <= caixa.y + caixa.h)
  if (!dentroDa.length) return null
  const nota = (t) => (PADRAO_PECA.test(t.s) ? 0 : 1e6) + Math.hypot(t.x - cx, t.y - cy)
  return [...dentroDa].sort((a, b) => nota(a) - nota(b))[0].s
}

// Imagem em preto e branco: 1 é linha escura, 0 é área clara.
export function binarizar(rgba, limiar = 170) {
  const bin = new Uint8Array(rgba.length / 4)
  for (let i = 0; i < bin.length; i++) bin[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2] < limiar ? 1 : 0
  return bin
}

// Varinha: enche a área clara a partir do toque (4 vizinhos) e devolve o retângulo em volta.
// Contorno aberto vaza: passando de `limite` da imagem, para e avisa.
export function detectarContorno(bin, w, h, px, py, limite = 0.12) {
  px = Math.floor(px); py = Math.floor(py)
  if (px < 0 || py < 0 || px >= w || py >= h) return { erro: 'Toque dentro da planta.' }
  if (bin[py * w + px]) return { erro: 'Você tocou em cima de uma linha. Toque dentro da área clara da peça.' }
  const max = Math.floor(w * h * limite)
  const visto = new Uint8Array(w * h)
  const fila = [py * w + px]
  visto[py * w + px] = 1
  let x0 = px, x1 = px, y0 = py, y1 = py, n = 0
  while (fila.length) {
    const q = fila.pop()
    if (++n > max) return { erro: 'O contorno está aberto e a pintura vazou. Use o retângulo para marcar esta peça.' }
    const x = q % w, y = (q - x) / w
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
    for (const v of [q - 1, q + 1, q - w, q + w]) {
      if (v < 0 || v >= w * h || visto[v] || bin[v]) continue
      if (Math.abs((v % w) - x) > 1) continue // não atravessa a borda lateral
      visto[v] = 1
      fila.push(v)
    }
  }
  return { caixa: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } }
}

// ── Impressão ──
export const escaparHtml = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const orientacaoDaFolha = (largura, altura) => (largura >= altura ? 'landscape' : 'portrait')

// O que sai no papel é o mesmo svg da tela, por cima da mesma imagem.
export function htmlImpressao({ planta, imagemUrl, svg, legenda, filtro, geradoEm }) {
  const itens = legenda.map((e) => `<li><i style="background:${escaparHtml(e.cor)}"></i>${escaparHtml(e.nome)}${e.texto ? ` · ${escaparHtml(e.texto)}` : ''}</li>`).join('')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escaparHtml(planta.nome)}</title>
<style>
@page { size: A4 ${orientacaoDaFolha(planta.largura, planta.altura)}; margin: 10mm; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; box-sizing: border-box; }
body { font: 12px/1.35 system-ui, sans-serif; color: #1B2328; margin: 0; }
header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #26333A; padding-bottom: 4px; margin-bottom: 6px; }
h1 { font-size: 16px; margin: 0; }
.planta { position: relative; width: 100%; }
.planta img { display: block; width: 100%; height: auto; }
.planta svg { position: absolute; inset: 0; width: 100%; height: 100%; }
ul { list-style: none; padding: 0; margin: 6px 0 0; display: flex; flex-wrap: wrap; gap: 4px 14px; }
li i { display: inline-block; width: 12px; height: 12px; border-radius: 2px; margin-right: 5px; vertical-align: -2px; }
footer { margin-top: 6px; color: #4A5A63; font-size: 10px; }
</style></head><body>
<header><h1>${escaparHtml(planta.nome)}${planta.pavimento ? ` · ${escaparHtml(planta.pavimento)}` : ''}</h1><span>${escaparHtml(filtro)}</span></header>
<div class="planta"><img id="planta" src="${escaparHtml(imagemUrl)}" alt="">${svg}</div>
<ul>${itens}</ul>
<footer>Gerado pelo Infinity em ${escaparHtml(geradoEm)}</footer>
</body></html>`
}
