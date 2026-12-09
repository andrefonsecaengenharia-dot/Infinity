// Classe do concreto de cada peça (C25, C30, C40, C50…) e o volume de concreto por classe.
// A classe vem, nesta ordem: do parâmetro digitado na peça (aba IFC), das propriedades do IFC
// (fck, classe, resistência, StrengthClass…) e do material da peça ("Concreto C40", "C40/50").
// Puras: sem React, sem banco.
import { aceitaConcreto } from './qualidadeConcreto.js'
import { esc } from './html.js'

export const SEM_CLASSE = 'Sem classe no IFC'
const NOME_DE_CLASSE = /fck|classe|class|resist|strength|grade|concreto|concrete/i
const CLASSE_NO_TEXTO = /(?:^|[^A-Z0-9])C\s?-?(\d{2,3})(?:\s?\/\s?\d{2,3})?(?![0-9])/i

// Lê "C40", "Concreto C 40", "C40/50", "fck 40 MPa", 40 (no campo fck) e 40000000 (Pa) → "C40".
export function classeDoValor(valor, nome = '') {
  if (valor == null || valor === '') return null
  const texto = String(valor)
  const m = CLASSE_NO_TEXTO.exec(texto)
  if (m) return `C${Number(m[1])}`
  if (!/fck|resist|strength|compress/i.test(nome) && !/fck|mpa/i.test(texto)) return null
  let n = typeof valor === 'number' ? valor : Number(texto.replace(',', '.').replace(/[^0-9.]/g, ''))
  if (!Number.isFinite(n) || n <= 0) return null
  if (n >= 1e6) n /= 1e6 // em Pa (N/m²): 40.000.000 Pa = 40 MPa
  else if (n >= 1e3) n /= 1e3 // em kPa
  return n >= 10 && n <= 150 ? `C${Math.round(n)}` : null
}

// elemento (do lerIfc, com materiais), ficha (parametros[id] do lerIfc), manuais ({ "conjunto::nome": valor }
// digitados na peça). → "C40" ou null.
export function classeDaPeca(elemento, ficha = null, manuais = {}) {
  // A do IFC manda (dado do IFC não se altera, 09/12); a digitada na peça só vale quando o IFC não tem classe.
  const doIfc = [
    ...(ficha?.conjuntos ?? []).filter((c) => c.origem === 'propriedades').flatMap((c) => c.itens),
    ...(elemento.materiais ?? []).flatMap((m) => m.props ?? []),
  ].filter((x) => NOME_DE_CLASSE.test(x.nome))
  for (const x of doIfc) {
    const c = classeDoValor(x.valor, x.nome)
    if (c) return c
  }
  for (const m of elemento.materiais ?? []) {
    const c = classeDoValor(m.nome)
    if (c) return c
  }
  for (const [chave, valor] of Object.entries(manuais ?? {})) {
    const nome = chave.split('::').at(-1)
    const c = NOME_DE_CLASSE.test(nome) ? classeDoValor(valor, nome) : null
    if (c) return c
  }
  return null
}

// Volume de concreto por classe, só das peças de concreto (pilar, viga, laje, fundação, escada).
// classeDe(peça) → "C40" | null; volumeDe(peça) → m³ | null.
// → { classes: [{ classe, volume, pecas, semVolume }] (C25 antes de C40; sem classe no fim), total }
export function volumePorClasse(elementos, classeDe, volumeDe = (e) => e.volume ?? null) {
  const grupos = {}
  for (const e of elementos) {
    if (!aceitaConcreto(e)) continue
    const classe = classeDe(e) ?? SEM_CLASSE
    const g = (grupos[classe] ??= { classe, volume: 0, pecas: 0, semVolume: 0 })
    const v = volumeDe(e)
    g.pecas++
    if (v == null) g.semVolume++
    else g.volume += v
  }
  const classes = Object.values(grupos).map((g) => ({ ...g, volume: Math.round(g.volume * 1000) / 1000 }))
    .sort((a, b) => (a.classe === SEM_CLASSE) - (b.classe === SEM_CLASSE) || Number(a.classe.slice(1)) - Number(b.classe.slice(1)))
  return { classes, total: Math.round(classes.reduce((s, g) => s + g.volume, 0) * 1000) / 1000 }
}

// O mesmo por andar, na ordem do prédio: [{ pavimentoId, andar, classes, total }] (andar sem concreto fica de fora).
export function volumePorClasseEAndar(elementos, pavimentos, classeDe, volumeDe = (e) => e.volume ?? null) {
  const ordem = [...pavimentos].sort((a, b) => a.elevacao - b.elevacao)
  return [...ordem, { id: null, nome: 'Sem andar' }]
    .map((p) => ({ pavimentoId: p.id, andar: p.nome, ...volumePorClasse(elementos.filter((e) => (e.pavimentoId ?? null) === p.id), classeDe, volumeDe) }))
    .filter((a) => a.classes.length)
}

const m3 = (v) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³`

// Relatório para imprimir: total por classe e a tabela andar × classe.
export function htmlConcretoPorClasse({ obra, geral, porAndar, geradoEm }) {
  const classes = geral.classes.map((g) => g.classe)
  const celula = (a, c) => { const g = a.classes.find((x) => x.classe === c); return g ? m3(g.volume) : '—' }
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Concreto por classe - ${esc(obra)}</title>
<style>
@page { size: A4; margin: 14mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 12px/1.4 Arial, Helvetica, sans-serif; color: #111; margin: 0; }
header { border-bottom: 3px solid #0B3D1E; padding-bottom: 6px; display: flex; justify-content: space-between; align-items: flex-end; }
h1 { font-size: 18px; margin: 0; } .marca { font-size: 13px; letter-spacing: .3em; font-weight: bold; color: #0B3D1E; }
.cards { display: flex; gap: 12px; flex-wrap: wrap; margin: 14px 0; }
.cards div { border: 1px solid #0B3D1E; border-radius: 6px; padding: 8px 12px; min-width: 120px; }
.cards b { display: block; font-size: 17px; }
table { width: 100%; border-collapse: collapse; margin-top: 8px; }
th { background: #0B3D1E; color: #fff; text-align: left; padding: 5px 6px; font-size: 10px; text-transform: uppercase; }
td { border-bottom: 1px solid #ccc; padding: 5px 6px; } tr:nth-child(even) td { background: #F2F5F3; }
.n { text-align: right; white-space: nowrap; } small { color: #555; } footer { margin-top: 16px; font-size: 9px; color: #555; }
</style></head><body>
<header><div><div class="marca">∞ INFINITY</div><h1>Volume de concreto por classe</h1></div><div>${esc(obra)}</div></header>
<div class="cards">${geral.classes.map((g) => `<div>${esc(g.classe)}<b>${m3(g.volume)}</b><small>${g.pecas} ${g.pecas === 1 ? 'peça' : 'peças'}${g.semVolume ? ` · ${g.semVolume} sem volume` : ''}</small></div>`).join('')}<div>Total<b>${m3(geral.total)}</b></div></div>
<table><thead><tr><th>Andar</th>${classes.map((c) => `<th class="n">${esc(c)}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>
${porAndar.map((a) => `<tr><td>${esc(a.andar)}</td>${classes.map((c) => `<td class="n">${celula(a, c)}</td>`).join('')}<td class="n"><b>${m3(a.total)}</b></td></tr>`).join('')}
<tr><td><b>Total</b></td>${geral.classes.map((g) => `<td class="n"><b>${m3(g.volume)}</b></td>`).join('')}<td class="n"><b>${m3(geral.total)}</b></td></tr>
</tbody></table>
<footer>Gerado pelo Infinity em ${esc(geradoEm)}. Peças de concreto do modelo IFC (pilar, viga, laje, fundação, escada). Volume digitado na peça, senão o do IFC. Classe: digitada na peça, senão a das propriedades (fck, classe) ou a do material do IFC.</footer>
</body></html>`
}
