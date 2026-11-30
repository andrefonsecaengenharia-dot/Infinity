// Relatório de execução: os elementos executados (com término), o concreto de cada um (o m³
// lançado ou, sem ele, o volume do IFC), o aço em kg, quem trabalhou neles (equipes da medição)
// e o percentual executado da obra em relação ao cronograma.
import { esc, FOTO_VALIDA } from './html.js'
import { volumeDeProjeto } from './lancamentoConcreto.js'
import { TIPOS } from './orcamento4d.js'
import { aceitaConcreto } from './qualidadeConcreto.js'

const num = (n, casas) => (n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }))
const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')

// fimReal: { idDaPeça: 'AAAA-MM-DD' } (fimRealDasPecas). Executado = tem término.
// medidas: { guid: { volume } } digitadas na peça; sem lançado, o concreto é o volume de projeto.
export function linhasDaExecucao({ elementos, fimReal, execucaoObra, execucoesMdo, funcionarios, nomePav = {}, medidas = {} }) {
  const exec = Object.fromEntries(execucaoObra.map((x) => [x.guid, x]))
  const porFunc = Object.fromEntries(funcionarios.map((f) => [f.id, f]))
  const mdo = {}
  for (const r of execucoesMdo) (mdo[r.guid] ??= []).push(r)
  return elementos
    .filter((e) => e.guid && fimReal[e.id])
    .map((e) => {
      const x = exec[e.guid] ?? {}
      const concreto = aceitaConcreto(e)
      const registros = mdo[e.guid] ?? []
      const equipe = [...new Set(registros.flatMap((r) => r.equipe))].map((id) => porFunc[id]).filter(Boolean)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
      const inicios = [x.inicio, ...registros.map((r) => r.inicio)].filter(Boolean).sort()
      return {
        guid: e.guid, tipo: TIPOS[e.tipo]?.nome ?? e.tipo, nome: e.nome || 'sem nome', pavimentoId: e.pavimentoId ?? null, andar: nomePav[e.pavimentoId] ?? '—',
        inicio: inicios[0] ?? null, fim: fimReal[e.id],
        m3: !concreto ? null : x.m3 ?? volumeDeProjeto(e, medidas[e.guid]), fonteM3: !concreto ? null : x.m3 != null ? 'lançado' : volumeDeProjeto(e, medidas[e.guid]) != null ? 'projeto' : null,
        acoKg: x.aco ?? null,
        colaboradores: equipe.map((f) => ({ nome: f.nome, funcao: f.funcao })),
      }
    })
    .sort((a, b) => a.fim.localeCompare(b.fim) || a.andar.localeCompare(b.andar, 'pt-BR', { numeric: true }) || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))
}

export function totaisDaExecucao(linhas) {
  const soma = (k, casas) => Math.round(linhas.reduce((s, l) => s + (l[k] ?? 0), 0) * 10 ** casas) / 10 ** casas
  return { pecas: linhas.length, m3: soma('m3', 3), acoKg: soma('acoKg', 1), colaboradores: new Set(linhas.flatMap((l) => l.colaboradores.map((c) => c.nome))).size }
}

// Os elementos executados agrupados por andar, na ordem do prédio (ordemAndares: ids de baixo
// para cima; andar fora da lista vai para o fim, na ordem em que aparece).
export function gruposPorAndar(linhas, ordemAndares = []) {
  const porAndar = new Map()
  for (const l of linhas) { if (!porAndar.has(l.pavimentoId)) porAndar.set(l.pavimentoId, []); porAndar.get(l.pavimentoId).push(l) }
  const pos = (id) => { const i = ordemAndares.indexOf(id); return i < 0 ? Infinity : i }
  return [...porAndar.entries()].map(([pavimentoId, ls], i) => ({ pavimentoId, andar: ls[0].andar, linhas: ls, i }))
    .sort((a, b) => pos(a.pavimentoId) - pos(b.pavimentoId) || a.i - b.i)
    .map(({ pavimentoId, andar, linhas: ls }) => ({ pavimentoId, andar, linhas: ls }))
}

// percentual: { executado, projetado (ou null), base: 'custo' | 'pecas', feitas, total }.
// fotos: { pavimentoId: data URL } com o andar no 3D e os executados marcados (outra coisa é ignorada).
export function htmlRelatorioExecucao({ obra, linhas, percentual, geradoEm, fotos = {}, ordemAndares = [] }) {
  const t = totaisDaExecucao(linhas)
  let n = 0
  const linhaHtml = (l) => `<tr><td>${++n}</td><td><b>${esc(l.tipo)}</b><br>${esc(l.nome)}</td>
<td class="n">${dataBr(l.inicio)}</td><td class="n">${dataBr(l.fim)}</td>
<td class="n">${l.m3 == null ? '—' : `${num(l.m3, 3)}<br><small>${esc(l.fonteM3)}</small>`}</td><td class="n">${num(l.acoKg, 1)}</td>
<td>${l.colaboradores.map((c) => `${esc(c.nome)} <small>(${esc(c.funcao)})</small>`).join('<br>') || '—'}</td></tr>`
  const secoes = gruposPorAndar(linhas, ordemAndares).map((g) => {
    const tg = totaisDaExecucao(g.linhas)
    const foto = fotos[g.pavimentoId]
    return `<section class="andar"><h2>${esc(g.andar)} · ${tg.pecas} ${tg.pecas === 1 ? 'elemento executado' : 'elementos executados'} · ${num(tg.m3, 3)} m³ · ${num(tg.acoKg, 1)} kg</h2>
${foto && FOTO_VALIDA.test(foto) ? `<figure><img src="${foto}" alt="${esc(g.andar)} no modelo 3D"><figcaption><i class="exe"></i> executado <i class="res"></i> ainda não</figcaption></figure>` : ''}
<table><thead><tr><th>#</th><th>Elemento</th><th class="n">Início</th><th class="n">Término</th><th class="n">Concreto (m³)</th><th class="n">Aço (kg)</th><th>Colaboradores</th></tr></thead>
<tbody>${g.linhas.map(linhaHtml).join('\n')}</tbody></table></section>`
  }).join('\n')
  const base = percentual.base === 'custo' ? 'pelo custo das peças' : 'pela quantidade de peças'
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de execução - ${esc(obra)}</title>
<style>
@page { size: A4 landscape; margin: 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 11px/1.35 Arial, Helvetica, sans-serif; color: #111; margin: 0; }
header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #0B3D1E; padding-bottom: 6px; }
h1 { font-size: 18px; margin: 0; letter-spacing: .04em; }
.marca { font-size: 13px; letter-spacing: .3em; font-weight: bold; color: #0B3D1E; }
.dados { display: flex; gap: 28px; margin: 10px 0; flex-wrap: wrap; }
.dados div b { display: block; font-size: 15px; }
.barra { height: 12px; background: #E3E8E5; border-radius: 6px; overflow: hidden; margin: 2px 0 10px; position: relative; }
.barra span { display: block; height: 100%; background: #1F9D4C; }
.barra i { position: absolute; top: -2px; bottom: -2px; width: 2px; background: #111; }
table { width: 100%; border-collapse: collapse; margin-top: 6px; }
th { background: #0B3D1E; color: #fff; text-align: left; padding: 5px 6px; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; }
td { border-bottom: 1px solid #ccc; padding: 5px 6px; vertical-align: top; }
tr:nth-child(even) td { background: #F2F5F3; }
tr { break-inside: avoid; }
.n { text-align: right; white-space: nowrap; }
small { color: #555; }
tfoot td { font-weight: bold; border-top: 2px solid #111; }
h2 { font-size: 13px; color: #0B3D1E; margin: 18px 0 6px; text-transform: uppercase; letter-spacing: .04em; }
.andar { break-inside: avoid-page; }
figure { margin: 0 0 6px; }
figure img { width: 100%; max-height: 320px; object-fit: contain; border: 1px solid #ccc; border-radius: 6px; background: #F4F6F5; }
figcaption { font-size: 10px; color: #555; display: flex; gap: 6px; align-items: center; }
figcaption i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; }
.exe { background: #3BDC6C; } .res { background: #C9D0CC; margin-left: 10px; }
.total { margin-top: 14px; font-weight: bold; border-top: 2px solid #111; padding-top: 6px; }
.assinaturas { display: flex; gap: 60px; margin-top: 40px; }
.assinaturas div { flex: 1; border-top: 1px solid #111; padding-top: 4px; text-align: center; }
footer { margin-top: 18px; font-size: 9px; color: #555; }
.vazio { padding: 20px; text-align: center; color: #555; border: 1px dashed #aaa; margin-top: 10px; }
</style></head><body>
<header><div><div class="marca">INFINITY</div><h1>Relatório de execução</h1></div><div>${esc(obra)}</div></header>
<div class="dados">
<div>Executado da obra<b>${num(percentual.executado, 1)}%</b></div>
${percentual.projetado != null ? `<div>Previsto no cronograma até hoje<b>${num(percentual.projetado, 1)}%</b></div>` : ''}
<div>Elementos executados<b>${percentual.feitas} de ${percentual.total}</b></div>
<div>Concreto<b>${num(t.m3, 3)} m³</b></div><div>Aço<b>${num(t.acoKg, 1)} kg</b></div><div>Colaboradores<b>${t.colaboradores}</b></div>
</div>
<div class="barra"><span style="width:${Math.min(100, Math.max(0, percentual.executado))}%"></span>${percentual.projetado != null ? `<i style="left:${Math.min(100, Math.max(0, percentual.projetado))}%"></i>` : ''}</div>
<small>Percentual ${base}, sobre o cronograma total. ${percentual.projetado != null ? 'O traço marca o previsto até hoje.' : ''}</small>
${linhas.length === 0 ? '<p class="vazio">Nenhum elemento executado ainda. No Acompanhamento, marque o término das peças.</p>' : `${secoes}
<p class="total">Total · ${t.pecas} ${t.pecas === 1 ? 'elemento' : 'elementos'} · ${num(t.m3, 3)} m³ de concreto · ${num(t.acoKg, 1)} kg de aço · ${t.colaboradores} ${t.colaboradores === 1 ? 'colaborador' : 'colaboradores'}</p>`}
<div class="assinaturas"><div>Engenheiro responsável</div><div>Encarregado</div></div>
<footer>Gerado em ${esc(geradoEm)} pelo Infinity 4D-5D. Concreto: m³ lançado marcado no Acompanhamento; sem ele, o volume do IFC. Colaboradores: equipes registradas na Medição.</footer>
</body></html>`
}
