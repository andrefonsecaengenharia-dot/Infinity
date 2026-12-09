// Relatório de lançamento de concreto: cada peça de concreto com os três volumes — de projeto
// (o digitado na peça ou, sem ele, o do IFC), o solicitado à concreteira e o lançado — e as
// diferenças, com início e término (data e hora).
import { esc, FOTO_VALIDA } from './html.js'
import { horasDeExecucao } from './acompanhamentoObra.js'
import { TIPOS } from './orcamento4d.js'
import { aceitaConcreto } from './qualidadeConcreto.js'

const num = (n, casas = 2) => (n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }))
const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')

// Volume de projeto da peça: o digitado à mão (medidas da peça) ou, sem ele, o do IFC.
// O do IFC manda (não se altera); o digitado só vale para peça sem volume no IFC.
export const volumeDeProjeto = (elemento, medidas = null) => elemento.volume ?? medidas?.volume ?? null

// Diferença do lançado sobre o projeto, em % (sem projeto ou sem lançado → null).
export function diferencaPct(m3Lancado, m3Ifc) {
  if (m3Lancado == null || !(m3Ifc > 0)) return null
  return Math.round(((m3Lancado - m3Ifc) / m3Ifc) * 1000) / 10
}

// Sobra do pedido: solicitado − lançado, em m³ (negativo = faltou). Sem um dos dois → null.
export const sobraDoPedido = (m3Solicitado, m3Lancado) => (m3Solicitado == null || m3Lancado == null ? null : Math.round((m3Solicitado - m3Lancado) * 1000) / 1000)

// Peças de concreto com lançamento marcado (m³, pedido ou término), em ordem de início.
// medidas: { guid: { volume } } digitadas na peça (por cima do IFC).
export function linhasDoLancamento(elementos, execucaoObra, nomePav = {}, medidas = {}) {
  const exec = Object.fromEntries(execucaoObra.map((x) => [x.guid, x]))
  return elementos
    .filter((e) => e.guid && aceitaConcreto(e) && exec[e.guid] && (exec[e.guid].m3 != null || exec[e.guid].m3Solicitado != null || exec[e.guid].fim))
    .map((e) => {
      const x = exec[e.guid]
      const projeto = volumeDeProjeto(e, medidas[e.guid])
      return {
        guid: e.guid, tipo: TIPOS[e.tipo]?.nome ?? e.tipo, nome: e.nome || 'sem nome', pavimentoId: e.pavimentoId ?? null, andar: nomePav[e.pavimentoId] ?? '—',
        inicio: x.inicio, horaInicio: x.horaInicio ?? null, fim: x.fim ?? null, horaFim: x.horaFim ?? null,
        horas: horasDeExecucao(x), m3Projeto: projeto, m3Solicitado: x.m3Solicitado ?? null, m3Lancado: x.m3 ?? null,
        diferenca: diferencaPct(x.m3 ?? null, projeto), sobra: sobraDoPedido(x.m3Solicitado ?? null, x.m3 ?? null),
      }
    })
    .sort((a, b) => `${a.inicio} ${a.horaInicio ?? ''}`.localeCompare(`${b.inicio} ${b.horaInicio ?? ''}`) || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))
}

// Datas com concretagem (início ou término), da mais recente para a mais antiga.
export function datasDeConcretagem(linhas) {
  return [...new Set(linhas.flatMap((l) => [l.inicio, l.fim]).filter(Boolean))].sort().reverse()
}

// Em qual das datas escolhidas a peça foi concretada: o início, senão o término; nenhuma → null.
export const dataNoRecorte = (l, datas) => (datas.includes(l.inicio) ? l.inicio : datas.includes(l.fim) ? l.fim : null)

// Uma cor por data de concretagem (na ordem das datas, da mais antiga para a mais nova); depois
// da décima, as cores se repetem.
const CORES_DATAS = ['#E6194B', '#3CB44B', '#4363D8', '#F58231', '#911EB4', '#42D4F4', '#F032E6', '#BFEF45', '#9A6324', '#FABED4']
export function coresDasDatas(datas) {
  return Object.fromEntries([...datas].sort().map((d, i) => [d, CORES_DATAS[i % CORES_DATAS.length]]))
}

// Recorte do relatório: algumas datas de concretagem (lista vazia = todas) e alguns andares
// (lista vazia = todos).
export function filtrarLancamento(linhas, { datas = [], andares = [] } = {}) {
  return linhas.filter((l) => (datas.length === 0 || dataNoRecorte(l, datas)) && (andares.length === 0 || andares.includes(l.pavimentoId)))
}

export function totaisDoLancamento(linhas) {
  const soma = (k) => Math.round(linhas.reduce((s, l) => s + (l[k] ?? 0), 0) * 1000) / 1000
  return { pecas: linhas.length, m3Projeto: soma('m3Projeto'), m3Solicitado: soma('m3Solicitado'), m3Lancado: soma('m3Lancado') }
}

// Comparativo dos volumes: cada comparação soma só as peças que têm os dois valores (peça só
// pedida, ainda sem lançamento, não entra no "lançado × projeto"), em m³ e %. Sem nenhuma → null.
export function comparativoDosVolumes(linhas) {
  const linha = (nome, chave, base) => {
    const com = linhas.filter((l) => l[chave] != null && l[base] != null)
    if (!com.length) return { nome, m3: null, pct: null, pecas: 0 }
    const soma = (k) => Math.round(com.reduce((s, l) => s + l[k], 0) * 1000) / 1000
    const v = soma(chave), b = soma(base)
    return { nome, m3: Math.round((v - b) * 1000) / 1000, pct: diferencaPct(v, b), pecas: com.length }
  }
  return [
    linha('Lançado × projeto', 'm3Lancado', 'm3Projeto'),
    linha('Solicitado × projeto', 'm3Solicitado', 'm3Projeto'),
    linha('Solicitado × lançado (sobra do pedido)', 'm3Solicitado', 'm3Lancado'),
  ]
}

const CORES_VOLUME = { m3Projeto: '#8C9792', m3Solicitado: '#2F6FD6', m3Lancado: '#1F9D4C' }
const NOMES_VOLUME = { m3Projeto: 'Projeto', m3Solicitado: 'Solicitado', m3Lancado: 'Lançado' }

// Gráfico de barras (SVG) com os três volumes do total e de cada peça, lado a lado.
export function graficoDosVolumes(linhas) {
  const grupos = [{ rotulo: 'Total', ...totaisDoLancamento(linhas) }, ...linhas.map((l) => ({ rotulo: `${l.tipo} ${l.nome}`, ...l }))]
  const chaves = Object.keys(CORES_VOLUME)
  const maximo = Math.max(0.001, ...grupos.flatMap((g) => chaves.map((k) => g[k] ?? 0)))
  const L = 900; const esq = 200; const larg = L - esq - 90; const alt = 14; const passo = chaves.length * (alt + 3) + 14
  const topo = 26
  const H = topo + grupos.length * passo + 6
  const barras = grupos.map((g, i) => {
    const y0 = topo + i * passo
    const rot = g.rotulo.length > 34 ? `${g.rotulo.slice(0, 33)}…` : g.rotulo
    return `<text x="${esq - 8}" y="${y0 + passo / 2 - 2}" text-anchor="end" class="r${i === 0 ? ' total' : ''}">${esc(rot)}</text>` +
      chaves.map((k, j) => {
        const v = g[k]
        const y = y0 + j * (alt + 3)
        const w = v == null ? 0 : Math.max(1, (v / maximo) * larg)
        return v == null
          ? `<text x="${esq + 4}" y="${y + alt - 2}" class="v">sem ${NOMES_VOLUME[k].toLowerCase()}</text>`
          : `<rect x="${esq}" y="${y}" width="${w.toFixed(1)}" height="${alt}" rx="2" fill="${CORES_VOLUME[k]}"/><text x="${(esq + w + 4).toFixed(1)}" y="${y + alt - 2}" class="v">${num(v, 3)}</text>`
      }).join('')
  }).join('')
  const legenda = chaves.map((k, i) => `<rect x="${esq + i * 130}" y="4" width="14" height="14" rx="2" fill="${CORES_VOLUME[k]}"/><text x="${esq + i * 130 + 19}" y="16" class="v">${NOMES_VOLUME[k]} (m³)</text>`).join('')
  return `<svg viewBox="0 0 ${L} ${H}" width="100%" role="img" aria-label="Gráfico dos volumes de projeto, solicitado e lançado"><style>.r{font:13px Arial;fill:#111}.total{font-weight:bold}.v{font:12px Arial;fill:#333}</style>${legenda}${barras}</svg>`
}

// data (opcional): relatório de um dia de concretagem; foto: data URL do prédio com as peças do dia.
export function htmlRelatorioLancamento({ obra, linhas, geradoEm, datas = [], foto = null, nomesAndares = [] }) {
  const t = totaisDoLancamento(linhas)
  const ordenadas = [...datas].sort()
  const cores = coresDasDatas(ordenadas)
  const ponto = (d) => (d && cores[d] ? `<i class="pt" style="background:${cores[d]}"></i>` : '')
  const textoDatas = ordenadas.map(dataBr).join(', ')
  const sinal = (n, casas, suf = '') => (n == null ? '—' : `${n > 0 ? '+' : ''}${num(n, casas)}${suf}`)
  const comp = comparativoDosVolumes(linhas)
  const comparativo = comp.map((c) => `<tr><td>${esc(c.nome)}<br><small>${c.pecas} ${c.pecas === 1 ? 'peça' : 'peças'} com os dois valores</small></td><td class="n">${sinal(c.m3, 3, ' m³')}</td><td class="n">${sinal(c.pct, 1, '%')}</td></tr>`).join('')
  const corpo = linhas.map((l, i) => `<tr><td>${ponto(dataNoRecorte(l, ordenadas))}${i + 1}</td><td><b>${esc(l.tipo)}</b><br>${esc(l.nome)}</td><td>${esc(l.andar)}</td>
<td class="n">${dataBr(l.inicio)}${l.horaInicio ? ` ${l.horaInicio}` : ''}</td><td class="n">${dataBr(l.fim)}${l.horaFim ? ` ${l.horaFim}` : ''}</td>
<td class="n">${l.horas == null ? '—' : `${num(l.horas, 1)} h`}</td><td class="n">${num(l.m3Projeto, 3)}</td><td class="n">${num(l.m3Solicitado, 3)}</td><td class="n"><b>${num(l.m3Lancado, 3)}</b></td>
<td class="n">${l.diferenca == null ? '—' : `${l.diferenca > 0 ? '+' : ''}${num(l.diferenca, 1)}%`}</td><td class="n">${sinal(diferencaPct(l.m3Solicitado, l.m3Projeto), 1, '%')}</td><td class="n">${l.sobra == null ? '—' : `${l.sobra > 0 ? '+' : ''}${num(l.sobra, 3)}`}</td></tr>`).join('\n')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Lançamento de concreto - ${esc(obra)}</title>
<style>
@page { size: A4 landscape; margin: 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 11px/1.35 Arial, Helvetica, sans-serif; color: #111; margin: 0; }
header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #0B3D1E; padding-bottom: 6px; }
h1 { font-size: 18px; margin: 0; letter-spacing: .04em; }
.marca { font-size: 13px; letter-spacing: .3em; font-weight: bold; color: #0B3D1E; }
.dados { display: flex; gap: 28px; margin: 10px 0; flex-wrap: wrap; }
.dados div b { display: block; font-size: 15px; }
table { width: 100%; border-collapse: collapse; margin-top: 6px; }
th { background: #0B3D1E; color: #fff; text-align: left; padding: 5px 6px; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; }
td { border-bottom: 1px solid #ccc; padding: 5px 6px; vertical-align: top; }
tr:nth-child(even) td { background: #F2F5F3; }
tr { break-inside: avoid; }
.n { text-align: right; white-space: nowrap; }
tfoot td { font-weight: bold; border-top: 2px solid #111; }
.assinaturas { display: flex; gap: 60px; margin-top: 40px; }
.assinaturas div { flex: 1; border-top: 1px solid #111; padding-top: 4px; text-align: center; }
footer { margin-top: 18px; font-size: 9px; color: #555; }
h2 { font-size: 13px; color: #0B3D1E; margin: 16px 0 6px; text-transform: uppercase; letter-spacing: .04em; }
.comparativo { display: flex; flex-direction: column; gap: 10px; break-inside: avoid; }
.comparativo > table { max-width: 520px; }
.comparativo table { margin-top: 0; }
.foto { margin: 10px 0 0; break-inside: avoid; }
.foto img { width: 100%; max-height: 330px; object-fit: contain; border: 1px solid #ccc; border-radius: 6px; background: #F4F6F5; }
.foto figcaption { font-size: 10px; color: #555; display: flex; flex-wrap: wrap; gap: 4px 12px; }
.pt { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 4px; vertical-align: -1px; }
.grafico { border: 1px solid #ccc; border-radius: 6px; padding: 6px; break-inside: avoid; }
.vazio { padding: 20px; text-align: center; color: #555; border: 1px dashed #aaa; margin-top: 10px; }
</style></head><body>
<header><div><div class="marca">INFINITY</div><h1>Relatório de lançamento de concreto${ordenadas.length ? ` · concretagem de ${textoDatas}` : ''}</h1>${nomesAndares.length ? `<div>Andares: ${nomesAndares.map(esc).join(', ')}</div>` : ''}</div><div>${esc(obra)}</div></header>
${foto && FOTO_VALIDA.test(foto) ? `<figure class="foto"><img src="${foto}" alt="Elementos concretados no modelo 3D"><figcaption>${ordenadas.length ? ordenadas.map((d) => `<span>${ponto(d)}concretados em ${dataBr(d)}</span>`).join('') : '<span><i class="pt" style="background:#3BDC6C"></i>concretados</span>'}</figcaption></figure>` : ''}
<div class="dados"><div>Peças<b>${t.pecas}</b></div><div>Volume de projeto<b>${num(t.m3Projeto, 3)} m³</b></div><div>Volume solicitado<b>${num(t.m3Solicitado, 3)} m³</b></div><div>Volume lançado<b>${num(t.m3Lancado, 3)} m³</b></div></div>
${linhas.length === 0 ? (ordenadas.length || nomesAndares.length ? `<p class="vazio">Nenhuma peça de concreto marcada${ordenadas.length ? ` em ${textoDatas}` : ''}${nomesAndares.length ? ` em ${nomesAndares.map(esc).join(', ')}` : ''}.</p>` : '<p class="vazio">Nenhum lançamento marcado ainda. No Acompanhamento, toque na peça e informe o m³ lançado.</p>') : `<h2>Comparativo dos volumes</h2>
<div class="comparativo"><table><thead><tr><th>Comparação</th><th class="n">Diferença</th><th class="n">%</th></tr></thead><tbody>${comparativo}</tbody></table>
<div class="grafico">${graficoDosVolumes(linhas)}</div></div>
<h2>Peça por peça</h2>
<table>
<thead><tr><th>#</th><th>Peça</th><th>Andar</th><th class="n">Início</th><th class="n">Término</th><th class="n">Duração</th><th class="n">Projeto (m³)</th><th class="n">Solicitado (m³)</th><th class="n">Lançado (m³)</th><th class="n">Lançado × projeto</th><th class="n">Solicitado × projeto</th><th class="n">Sobra do pedido (m³)</th></tr></thead>
<tbody>${corpo}</tbody>
<tfoot><tr><td colspan="6">Total</td><td class="n">${num(t.m3Projeto, 3)}</td><td class="n">${num(t.m3Solicitado, 3)}</td><td class="n">${num(t.m3Lancado, 3)}</td><td class="n">${sinal(comp[0].pct, 1, '%')}</td><td class="n">${sinal(comp[1].pct, 1, '%')}</td><td class="n">${sinal(comp[2].m3, 3)}</td></tr></tfoot>
</table>`}
<div class="assinaturas"><div>Engenheiro responsável</div><div>Encarregado</div></div>
<footer>Gerado em ${esc(geradoEm)} pelo Infinity 4D-5D. Volume de projeto = o digitado na peça ou, sem ele, o volume líquido do IFC. Sobra do pedido = solicitado − lançado (negativo = faltou).</footer>
</body></html>`
}
