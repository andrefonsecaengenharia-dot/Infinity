// Concretagem do dia: um lançamento de concreto em várias peças (laje + vigas do andar, por exemplo),
// com a classe e o volume pedido à concreteira, e os caminhões que chegaram: nota fiscal, placa, lacre,
// classe da nota, m³, saída da usina, chegada, saída da obra, slump e os corpos de prova por idade.
// Daí saem: entregue × pedido × projeto (IFC ou digitado), tempo desde a usina (limite de 2h30),
// classe da nota diferente da pedida e a aprovação pelo fck aos 28 dias.
// Puras: sem React, sem banco.
import { esc, FOTO_VALIDA } from './html.js'
import { classeDoValor } from './classeConcreto.js'
import { dataDoRompimento, IDADES_CP, resultadoDaIdade, situacaoDoCP, validarCaminhao } from './qualidadeConcreto.js'

const DATA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/
export const LIMITE_USINA_MIN = 150 // 2h30 da saída da usina até o fim da descarga
export const IDADE_ACEITE = 28 // idade de controle do fck

// "C30", "c 40", "30" → "C30"; vazio/inválido → null.
export function lerClasse(texto) {
  if (texto == null || String(texto).trim() === '') return null
  const t = String(texto).trim()
  return classeDoValor(/^\d{2,3}$/.test(t) ? `C${t}` : t)
}
export const fckDaClasse = (classe) => (classe ? Number(String(classe).slice(1)) : null)

// Uma concretagem é a que tem peças (os caminhões antigos, um por peça, têm `guid`).
export const ehConcretagemDoDia = (x) => Array.isArray(x?.pecas) && !x.plano // a etapa do plano também tem peças

export function validarConcretagem({ data, classe, pedidoM3, pecas, horaInicio = null }) {
  if (!DATA.test(data ?? '')) return 'Escolha o dia da concretagem.'
  if (horaInicio && !HORA.test(horaInicio)) return 'Hora de início inválida (ex.: 07:00).'
  if (!lerClasse(classe)) return 'Informe a classe do concreto (ex.: C30).'
  if (pedidoM3 != null && !(pedidoM3 > 0 && pedidoM3 <= 5000)) return 'Volume pedido inválido: use um número em m³, como 42,5.'
  if (!Array.isArray(pecas) || !pecas.length) return 'Escolha as peças da concretagem no 3D.'
  return null
}

// Nº da próxima concretagem da obra: o maior nº já usado + 1 (nº com texto, como "12A", conta pelo número).
export function proximoNumeroConcretagem(lista) {
  const ns = (lista ?? []).map((c) => parseInt(String(c.numero ?? ''), 10)).filter(Number.isFinite)
  return String(ns.length ? Math.max(...ns) + 1 : 1)
}

export function validarCaminhaoDoDia(c, dataConcretagem) {
  if (!String(c.nf ?? '').trim()) return 'Informe o número da nota fiscal.'
  if (!(c.m3 > 0 && c.m3 <= 20)) return 'Informe os m³ do caminhão (maior que 0 e até 20).'
  if (c.classeExtra && !lerClasse(c.classeExtra)) return 'Classe acrescentada inválida (ex.: C35).'
  if (c.cps != null && !(Number.isInteger(c.cps) && c.cps >= 0 && c.cps <= 30)) return 'Corpos de prova moldados: número inteiro de 0 a 30.'
  if (c.classe && !lerClasse(c.classe)) return 'Classe da nota inválida (ex.: C30).'
  if (c.usina && !HORA.test(c.usina)) return 'Hora de saída da usina inválida.'
  if (c.usina && c.chegada && HORA.test(c.chegada) && c.usina > c.chegada) return 'A saída da usina não pode ser depois da chegada na obra.'
  const base = validarCaminhao({ data: dataConcretagem, chegada: c.chegada, saida: c.saida, slump: c.slump })
  if (base) return base
  const ab = c.abatimentos ?? []
  if (!ab.length || ab[0] == null) return 'Informe o abatimento medido na obra (cm).'
  if (ab.length > 3 || ab.some((x) => !(x > 0 && x <= 30))) return 'Abatimentos: até 3 medidas, cada uma maior que 0 e até 30 cm.'
  return null
}

const minutos = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3))
// Da saída da usina ao fim da descarga (saída da obra; sem ela, a chegada). null sem a hora da usina.
export function minutosDesdeUsina({ usina, chegada, saida }) {
  const fim = HORA.test(saida ?? '') ? saida : HORA.test(chegada ?? '') ? chegada : null
  if (!HORA.test(usina ?? '') || !fim) return null
  const m = minutos(fim) - minutos(usina)
  return m >= 0 ? m : null
}
export const textoMinutos = (m) => (m == null ? '—' : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`)

// Resultado do caminhão no controle: aos 28 dias (ou, sem ele, a primeira idade maior já rompida)
// ≥ fck → aprovado; abaixo → reprovado; sem rompimento de 28 dias ou mais → aguardando.
export function aceiteDoCaminhao(caminhao, fck) {
  const r = IDADES_CP.filter((i) => i >= IDADE_ACEITE)
    .map((idade) => ({ idade, mpa: resultadoDaIdade(caminhao.rompimentos?.find((x) => x.idade === idade)?.mpa) }))
    .find((x) => x.mpa != null)
  if (!r || !fck) return { situacao: 'aguardando', idade: null, mpa: null }
  return { situacao: r.mpa >= fck ? 'aprovado' : 'reprovado', idade: r.idade, mpa: r.mpa }
}

// ── Volume lançado em cada peça: um caminhão pode concretar várias peças (e uma peça, vários caminhões) ──
const r3x = (n) => Math.round(n * 1000) / 1000
// Distribuição do caminhão nas peças: a informada ou, se a concretagem tem uma peça só, o caminhão todo nela.
export function distribuicaoDoCaminhao(c, conc) {
  if (c.distribuicao?.length) return c.distribuicao
  return conc.pecas?.length === 1 && c.m3 > 0 ? [{ guid: conc.pecas[0], m3: c.m3 }] : []
}
export function validarDistribuicao(dist, m3, pecas) {
  for (const d of dist ?? []) {
    if (!pecas.includes(d.guid)) return 'Peça fora desta concretagem.'
    if (!(d.m3 > 0 && d.m3 <= 20)) return 'Volume na peça: maior que 0 e até 20 m³.'
  }
  if (new Set((dist ?? []).map((d) => d.guid)).size !== (dist ?? []).length) return 'Peça repetida na distribuição.'
  const soma = r3x((dist ?? []).reduce((s, d) => s + d.m3, 0))
  if (m3 > 0 && soma > m3 + 0.0005) return `A soma lançada nas peças (${String(soma).replace('.', ',')} m³) passa do volume do caminhão (${String(m3).replace('.', ',')} m³).`
  return null
}
// Por peça: m³ lançado e de quais caminhões (nota fiscal). semCaminhao = caminhão sem a parte distribuída.
export function lancadoPorPeca(conc, excetoCaminhao = null) {
  const m = {}
  let naoDistribuido = 0
  for (const c of conc.caminhoes ?? []) {
    if (c.id === excetoCaminhao) continue
    const dist = distribuicaoDoCaminhao(c, conc)
    for (const d of dist) {
      m[d.guid] ??= { m3: 0, caminhoes: [] }
      m[d.guid].m3 = r3x(m[d.guid].m3 + d.m3)
      m[d.guid].caminhoes.push(c.nf)
    }
    naoDistribuido = r3x(naoDistribuido + (c.m3 ?? 0) - dist.reduce((s, d) => s + d.m3, 0))
  }
  return { porPeca: m, naoDistribuido: Math.max(0, naoDistribuido) }
}
// Peças concretadas por mais de um caminhão (de qualquer concretagem): no 3D ficam em magenta.
export const COR_VARIOS_CAMINHOES = '#FF00FF'
export function pecasComVariosCaminhoes(concs) {
  const n = {}
  for (const conc of concs ?? []) for (const [g, l] of Object.entries(lancadoPorPeca(conc).porPeca)) n[g] = (n[g] ?? 0) + l.caminhoes.length
  return new Set(Object.keys(n).filter((g) => n[g] > 1))
}

// O que foi informado na obra e diverge do IFC (pedido do dono, 08/12): volume digitado, volume lançado,
// classe digitada, classe da concretagem e classe acrescentada no caminhão.
// pecas: [{ guid, nome, volumeIfc, volumeDigitado, classeIfc, classeDigitada }]. Volume diverge acima de TOLERANCIA_IFC.
export const TOLERANCIA_IFC = 0.03
const fmt = (n) => (Math.round(n * 1000) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const difVol = (a, b) => a != null && b > 0 && Math.abs(a - b) / b > TOLERANCIA_IFC
export function divergenciasComIfc(conc, pecas) {
  const { porPeca } = lancadoPorPeca(conc)
  const out = []
  for (const x of pecas) {
    const p = { ...x, nome: x.tipo ? `${x.tipo} · ${x.nome}` : x.nome }
    const lancado = porPeca[p.guid]?.m3
    if (difVol(p.volumeDigitado, p.volumeIfc)) out.push({ guid: p.guid, nome: p.nome, campo: 'Volume digitado', informado: `${fmt(p.volumeDigitado)} m³`, ifc: `${fmt(p.volumeIfc)} m³` })
    if (lancado && difVol(lancado, p.volumeIfc)) out.push({ guid: p.guid, nome: p.nome, campo: 'Volume lançado', informado: `${fmt(lancado)} m³`, ifc: `${fmt(p.volumeIfc)} m³` })
    if (p.classeDigitada && p.classeIfc && p.classeDigitada !== p.classeIfc) out.push({ guid: p.guid, nome: p.nome, campo: 'Classe digitada na peça', informado: p.classeDigitada, ifc: p.classeIfc })
    if (p.classeIfc && conc.classe && conc.classe !== p.classeIfc) out.push({ guid: p.guid, nome: p.nome, campo: 'Classe da concretagem', informado: conc.classe, ifc: p.classeIfc })
    for (const c of conc.caminhoes ?? []) {
      const ext = lerClasse(c.classeExtra)
      if (ext && p.classeIfc && ext !== p.classeIfc && distribuicaoDoCaminhao(c, conc).some((d) => d.guid === p.guid)) out.push({ guid: p.guid, nome: p.nome, campo: `Classe acrescentada (NF ${c.nf})`, informado: ext, ifc: p.classeIfc })
    }
  }
  return out
}

// Linhas por elemento: projeto, lançado, diferença (lançado − projeto) e os caminhões.
export function volumesPorElemento(conc, volumeDe) {
  const { porPeca, naoDistribuido } = lancadoPorPeca(conc)
  const linhas = conc.pecas.map((guid) => {
    const projeto = volumeDe(guid) ?? null
    const lancado = porPeca[guid]?.m3 ?? 0
    return { guid, projeto, lancado, dif: projeto != null && lancado ? r3x(lancado - projeto) : null, falta: projeto != null ? Math.max(0, r3x(projeto - lancado)) : null, caminhoes: porPeca[guid]?.caminhoes ?? [] }
  })
  return { linhas, naoDistribuido }
}
// "Preencher na ordem": o caminhão enche as peças em sequência, cada uma até o volume de projeto que ainda falta
// (descontando os outros caminhões); a sobra vai para a última peça.
export function preencherNaOrdem(conc, caminhaoId, m3, volumeDe) {
  const { porPeca } = lancadoPorPeca(conc, caminhaoId)
  let resto = r3x(m3 ?? 0)
  const dist = []
  for (const guid of conc.pecas) {
    if (resto <= 0) break
    const falta = Math.max(0, r3x((volumeDe(guid) ?? 0) - (porPeca[guid]?.m3 ?? 0)))
    const vai = r3x(Math.min(falta, resto))
    if (vai > 0) { dist.push({ guid, m3: vai }); resto = r3x(resto - vai) }
  }
  if (resto > 0 && conc.pecas.length) {
    const ultima = dist.at(-1)?.guid ?? conc.pecas.at(-1)
    const d = dist.find((x) => x.guid === ultima)
    if (d) d.m3 = r3x(d.m3 + resto); else dist.push({ guid: ultima, m3: resto })
  }
  return dist
}

// Corpos de prova moldados por caminhão: o informado; sem ele, 2 por idade de rompimento.
export const CPS_PADRAO = 2 * IDADES_CP.length
export const cpsDoCaminhao = (c) => c.cps ?? CPS_PADRAO

// Tolerância do abatimento em relação ao slump pedido (NBR 7212): até 9 cm ±1; de 10 a 15 ±2; 16 ou mais ±3.
export const toleranciaAbatimento = (slump) => (slump < 10 ? 1 : slump < 16 ? 2 : 3)
// Abatimentos medidos fora da tolerância: [{ n, valor }] (n = 1, 2 ou 3).
export function abatimentosForaDaTolerancia(c) {
  if (!(c.slump > 0)) return []
  const t = toleranciaAbatimento(c.slump)
  return (c.abatimentos ?? []).map((valor, i) => ({ n: i + 1, valor })).filter((x) => x.valor != null && Math.abs(x.valor - c.slump) > t + 1e-9)
}

// Avisos de um caminhão: passou do tempo, classe diferente da pedida, abatimento fora da tolerância.
export function alertasDoCaminhao(c, classeConcretagem) {
  const a = []
  const m = minutosDesdeUsina(c)
  if (m != null && m > LIMITE_USINA_MIN) a.push(`${textoMinutos(m)} desde a usina (limite 2h30)`)
  const cl = lerClasse(c.classe)
  if (cl && classeConcretagem && cl !== lerClasse(classeConcretagem)) a.push(`nota com ${cl}, pedido ${lerClasse(classeConcretagem)}`)
  const ext = lerClasse(c.classeExtra)
  if (ext && ext !== (cl ?? lerClasse(classeConcretagem))) a.push(`classe acrescentada ${ext}, projeto ${cl ?? lerClasse(classeConcretagem)}`)
  for (const x of abatimentosForaDaTolerancia(c)) a.push(`${x.n}º abatimento ${String(x.valor).replace('.', ',')} cm fora da tolerância (slump ${String(c.slump).replace('.', ',')} ± ${toleranciaAbatimento(c.slump)} cm)`)
  return a
}

const r3 = (n) => Math.round(n * 1000) / 1000
// volumeDe(guid) → m³ de projeto da peça (digitado ou IFC) ou null.
export function resumoDaConcretagem(conc, volumeDe) {
  const fck = fckDaClasse(lerClasse(conc.classe))
  const caminhoes = conc.caminhoes ?? []
  const entregue = r3(caminhoes.reduce((s, c) => s + (c.m3 ?? 0), 0))
  const vols = conc.pecas.map(volumeDe)
  const projeto = vols.some((v) => v != null) ? r3(vols.reduce((s, v) => s + (v ?? 0), 0)) : null
  const aceites = caminhoes.map((c) => aceiteDoCaminhao(c, fck))
  const situacao = !caminhoes.length ? 'sem_caminhao'
    : aceites.some((x) => x.situacao === 'reprovado') ? 'reprovado'
    : aceites.every((x) => x.situacao === 'aprovado') ? 'aprovado' : 'aguardando'
  return {
    fck, entregue, pedido: conc.pedidoM3 ?? null, projeto, semVolume: vols.filter((v) => v == null).length,
    sobraDoPedido: conc.pedidoM3 != null ? r3(conc.pedidoM3 - entregue) : null,
    difProjeto: projeto != null && caminhoes.length ? r3(entregue - projeto) : null,
    caminhoes: caminhoes.length, cps: caminhoes.reduce((s, c) => s + cpsDoCaminhao(c), 0), alertas: caminhoes.reduce((s, c) => s + alertasDoCaminhao(c, conc.classe).length, 0),
    aprovados: aceites.filter((x) => x.situacao === 'aprovado').length, reprovados: aceites.filter((x) => x.situacao === 'reprovado').length,
    situacao,
  }
}

// Situação de cada peça pelas concretagens do dia: { guid: 'concretada' | 'aprovado' | 'reprovado' }.
// Peça em mais de uma concretagem: reprovado ganha, depois concretada (falta resultado), depois aprovado.
export function situacaoDasPecasConcretadas(concretagens, volumeDe = () => null) {
  const peso = { reprovado: 3, concretada: 2, aprovado: 1 }
  const m = {}
  for (const c of concretagens.filter(ehConcretagemDoDia)) {
    if (!c.caminhoes?.length) continue
    const s = resumoDaConcretagem(c, volumeDe).situacao
    const da = s === 'reprovado' ? 'reprovado' : s === 'aprovado' ? 'aprovado' : 'concretada'
    for (const g of c.pecas) if (!m[g] || peso[da] > peso[m[g]]) m[g] = da
  }
  return m
}

const num = (n, casas = 3) => (n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }))
const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')
const NOME_CP = { rompido: 'Rompido', vencido: 'Vencido', hoje: 'Romper hoje', aguardando: 'Aguardando' }
const NOME_ACEITE = { aprovado: 'Aprovado', reprovado: 'Reprovado', aguardando: 'Aguardando 28 dias' }

// Relatório imprimível da concretagem. pecas: [{ tipo, nome, andar, volume }]; foto: data URL da imagem 3D.
export function htmlRelatorioConcretagem({ obra, conc, pecas, resumo, foto = null, hoje, geradoEm }) {
  const { porPeca, naoDistribuido } = lancadoPorPeca(conc)
  const diverg = divergenciasComIfc(conc, pecas)
  const comDiverg = new Set(diverg.map((d) => d.guid))
  const lista = [...(conc.caminhoes ?? [])].sort((a, b) => (a.chegada ?? '').localeCompare(b.chegada ?? ''))
  const linhaCam = (c, i) => {
    const ac = aceiteDoCaminhao(c, resumo.fck)
    const al = alertasDoCaminhao(c, conc.classe)
    return `<tr><td>${i + 1}</td><td>${esc(c.numero || '—')}</td><td>${esc(c.nf)}</td><td>${esc(c.placa || '—')}</td><td>${esc(c.lacre || '—')}</td><td>${esc(lerClasse(c.classe) ?? lerClasse(conc.classe) ?? '—')}${lerClasse(c.classeExtra) ? ` + ${esc(lerClasse(c.classeExtra))}` : ''}</td>
<td class="n">${num(c.m3)}</td><td class="n">${cpsDoCaminhao(c)}</td><td>${esc(c.usina || '—')}</td><td>${esc(c.chegada)}</td><td>${esc(c.saida || '—')}</td><td>${esc(textoMinutos(minutosDesdeUsina(c)))}</td><td class="n">${num(c.slump, 1)}${c.abatimentos?.length ? `<br><small>abat. ${c.abatimentos.map((x) => num(x, 1)).join(' / ')}</small>` : ''}</td>
<td class="${ac.situacao}">${NOME_ACEITE[ac.situacao]}${ac.mpa != null ? ` (${num(ac.mpa, 1)} MPa aos ${ac.idade} d)` : ''}</td></tr>${al.length ? `<tr><td></td><td colspan="13" class="alerta">⚠ ${al.map(esc).join(' · ')}</td></tr>` : ''}`
  }
  const cps = lista.map((c, i) => `<tr><td>${i + 1}${c.numero ? ` (nº ${esc(c.numero)})` : ''} · NF ${esc(c.nf)} · ${cpsDoCaminhao(c)} CPs</td>${IDADES_CP.map((idade) => {
    const mpa = c.rompimentos?.find((x) => x.idade === idade)?.mpa
    const res = resultadoDaIdade(mpa)
    const sit = situacaoDoCP({ dataConcretagem: conc.data, idade, mpa: res, hoje })
    return `<td>${dataBr(dataDoRompimento(conc.data, idade))}<br>${mpa ? `CP ${mpa.map((x) => num(x, 1)).join(' · ')} → <b>${num(res, 1)}</b>` : `<small class="${sit}">${NOME_CP[sit]}</small>`}</td>`
  }).join('')}</tr>`).join('')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Concretagem ${esc(dataBr(conc.data))} - ${esc(obra)}</title>
<style>
@page { size: A4 landscape; margin: 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 11px/1.4 Arial, Helvetica, sans-serif; color: #111; margin: 0; }
header { border-bottom: 3px solid #0B3D1E; padding-bottom: 6px; display: flex; justify-content: space-between; align-items: flex-end; }
h1 { font-size: 17px; margin: 0; } h2 { font-size: 13px; margin: 14px 0 4px; } .marca { font-size: 12px; letter-spacing: .3em; font-weight: bold; color: #0B3D1E; }
.topo { display: flex; gap: 14px; margin-top: 10px; } .topo img { width: 300px; border: 1px solid #ccc; border-radius: 6px; }
.cards { display: flex; gap: 8px; flex-wrap: wrap; align-content: flex-start; } .cards div { border: 1px solid #0B3D1E; border-radius: 6px; padding: 6px 10px; min-width: 110px; } .cards b { display: block; font-size: 15px; }
table { width: 100%; border-collapse: collapse; } th { background: #0B3D1E; color: #fff; text-align: left; padding: 4px 5px; font-size: 9px; text-transform: uppercase; }
td { border-bottom: 1px solid #ccc; padding: 4px 5px; vertical-align: top; } .n { text-align: right; white-space: nowrap; }
.aprovado { color: #0B7A3B; font-weight: bold; } .reprovado, .vencido, .alerta { color: #B3261E; font-weight: bold; } .alerta { font-size: 10px; }
footer { margin-top: 14px; font-size: 9px; color: #555; } .assin { display: flex; gap: 40px; margin-top: 36px; } .assin div { flex: 1; border-top: 1px solid #111; padding-top: 4px; text-align: center; }
</style></head><body>
<header><div><div class="marca">∞ INFINITY</div><h1>Controle da concretagem${conc.numero ? ` nº ${esc(conc.numero)}` : ''} · ${esc(conc.titulo || dataBr(conc.data))}</h1></div><div>${esc(obra)}<br>${dataBr(conc.data)}${conc.horaInicio ? `<br>Início da equipe ${esc(conc.horaInicio)}` : ''}</div></header>
<div class="topo">${foto && FOTO_VALIDA.test(foto) ? `<img src="${foto}" alt="Peças da concretagem">` : ''}
<div class="cards">
<div>Classe<b>${esc(lerClasse(conc.classe) ?? '—')}</b><small>fck ${resumo.fck ?? '—'} MPa</small></div>
<div>Pedido<b>${num(resumo.pedido)} m³</b>${conc.concreteira ? `<small>${esc(conc.concreteira)}</small>` : ''}</div>
<div>Entregue<b>${num(resumo.entregue)} m³</b><small>${resumo.caminhoes} caminhões · ${resumo.cps} CPs</small></div>
<div>Projeto (IFC)<b>${num(resumo.projeto)} m³</b><small>${pecas.length} peças</small></div>
<div>Entregue − projeto<b>${num(resumo.difProjeto)} m³</b></div>
<div>Resultado<b class="${resumo.situacao}">${resumo.situacao === 'sem_caminhao' ? '—' : NOME_ACEITE[resumo.situacao]}</b><small>${resumo.aprovados} aprov. · ${resumo.reprovados} reprov.</small></div>
</div></div>
<h2>Caminhões</h2>
<table><thead><tr><th>#</th><th>Nº caminhão</th><th>Nota fiscal</th><th>Placa</th><th>Lacre</th><th>Classe</th><th class="n">m³</th><th class="n">CPs</th><th>Usina</th><th>Chegada</th><th>Saída</th><th>Desde a usina</th><th class="n">Slump / abat. (cm)</th><th>Aceite (fck)</th></tr></thead>
<tbody>${lista.map(linhaCam).join('') || '<tr><td colspan="14">Nenhum caminhão registrado.</td></tr>'}</tbody></table>
<h2>Corpos de prova (MPa)</h2>
<table><thead><tr><th>Caminhão</th>${IDADES_CP.map((i) => `<th>${i} dias</th>`).join('')}</tr></thead><tbody>${cps}</tbody></table>
<h2>Divergências com o IFC</h2>
${diverg.length ? `<table><thead><tr><th>Peça</th><th>O que diverge</th><th>Informado na obra</th><th>IFC</th></tr></thead>
<tbody>${diverg.map((d) => `<tr><td class="alerta">⚠ ${esc(d.nome)}</td><td>${esc(d.campo)}</td><td>${esc(d.informado)}</td><td>${esc(d.ifc)}</td></tr>`).join('')}</tbody></table>
<p><small>Volume diverge quando passa de ${Math.round(TOLERANCIA_IFC * 100)}% do IFC. Peças sem volume ou classe no IFC não são comparadas.</small></p>` : '<p>Nenhuma divergência: o informado bate com o IFC (volume até 3% de diferença).</p>'}
<h2>Volume lançado por elemento</h2>
<table><thead><tr><th>Peça</th><th>Andar</th><th class="n">Projeto</th><th class="n">Lançado</th><th class="n">Lançado − projeto</th><th>Caminhões (NF)</th></tr></thead>
<tbody>${pecas.map((p) => { const l = porPeca[p.guid]; const dif = p.volume != null && l?.m3 ? l.m3 - p.volume : null
  return `<tr><td${comDiverg.has(p.guid) ? ' class="alerta"' : ''}>${comDiverg.has(p.guid) ? '⚠ ' : ''}${esc(p.tipo)} · ${esc(p.nome)}</td><td>${esc(p.andar)}</td><td class="n">${num(p.volume)} m³</td><td class="n">${num(l?.m3 ?? 0)} m³</td><td class="n">${dif == null ? '—' : `${dif > 0 ? '+' : ''}${num(dif)} m³`}</td><td>${esc((l?.caminhoes ?? []).join(', ') || '—')}</td></tr>` }).join('')}</tbody></table>
${naoDistribuido > 0 ? `<p class="alerta">⚠ ${num(naoDistribuido)} m³ entregues sem peça indicada.</p>` : ''}
<div class="assin"><div>Engenheiro responsável</div><div>Laboratório de controle</div></div>
<footer>Gerado pelo Infinity em ${esc(geradoEm)}. Aceite: resultado do exemplar aos 28 dias (o maior dos dois corpos de prova) maior ou igual ao fck da classe. Tempo desde a usina: da saída da usina ao fim da descarga (limite de 2h30).</footer>
</body></html>`
}

// Corpos de prova com o dia de romper já passado e sem resultado, em todos os caminhões.
export function cpsVencidos(conc, hoje) {
  return (conc?.caminhoes ?? []).reduce((n, c) => n + (c.rompimentos ?? [])
    .filter((r) => situacaoDoCP({ dataConcretagem: conc.data, idade: r.idade, mpa: resultadoDaIdade(r.mpa), hoje }) === 'vencido').length, 0)
}
