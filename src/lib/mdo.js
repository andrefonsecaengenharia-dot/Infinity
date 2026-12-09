// MDO (mão de obra) por peça do modelo: quem fez cada elemento do IFC, de quando a quando,
// e se a peça já foi concretada/concluída. A peça é o GlobalId (não muda quando o Revit exporta
// de novo). Um registro por peça e por serviço: { guid, servico, equipe: [ids], inicio, fim, concluida, por }.
// Registro antigo, sem serviço, vale como Concretagem (peça de concreto) ou Execução (o resto).
// Puras: sem React, sem banco, sem window.
import { esc, FOTO_VALIDA } from './html.js'
import { diasEntre } from './datas.js'
import { quantidadeDoElemento, TIPOS } from './orcamento4d.js'
import { lerMedida, lerPreco } from './orcamentoModelo.js'

export const FUNCOES = ['Pedreiro', 'Armador', 'Carpinteiro', 'Eletricista', 'Encanador', 'Servente', 'Encarregado']
// Peças de concreto: no relatório aparecem como "Concretada"; as outras, "Concluída".
const DE_CONCRETO = new Set(['pilar', 'viga', 'laje', 'fundacao', 'escada'])
const DATA = /^\d{4}-\d{2}-\d{2}$/

export const SERVICOS = ['Armação', 'Concretagem', 'Execução']
const FEITO = { 'Armação': 'Armada', 'Concretagem': 'Concretada', 'Execução': 'Concluída' }
// Texto da caixa de marcar "terminou" de cada serviço, na ficha.
export const ROTULO_CONCLUIDO = { 'Armação': 'Armação concluída', 'Concretagem': 'Peça concretada', 'Execução': 'Peça concluída' }
// Concreto armado tem armação e concretagem; parede, porta, janela… têm execução.
export const servicosDaPeca = (elemento) => (DE_CONCRETO.has(elemento?.tipo) ? ['Armação', 'Concretagem'] : ['Execução'])
export const servicoDoRegistro = (x, elemento) => x.servico ?? (DE_CONCRETO.has(elemento?.tipo) ? 'Concretagem' : 'Execução')

// Situação da peça na MDO: "concluida" quando o último serviço dela (concretagem ou execução)
// está concluído; "execucao" quando tem algum registro; null sem registro.
export function situacaoMdo(registros, elemento) {
  if (!registros?.length) return null
  const ultimo = servicosDaPeca(elemento).at(-1)
  return registros.some((x) => servicoDoRegistro(x, elemento) === ultimo && x.concluida) ? 'concluida' : 'execucao'
}
// Cada serviço da peça e onde ele está: "concluido", "execucao" ou "pendente" (sem registro).
export function situacaoDosServicos(registros, elemento) {
  return servicosDaPeca(elemento).map((servico) => {
    const r = (registros ?? []).find((x) => servicoDoRegistro(x, elemento) === servico)
    if (!r) return { servico, estado: 'pendente', inicio: null, fim: null, pessoas: 0 }
    return { servico, estado: r.concluida ? 'concluido' : 'execucao', inicio: r.inicio, fim: r.fim, pessoas: r.equipe.length }
  })
}

export function registrosPorPeca(execucoes) {
  const r = {}
  for (const x of execucoes) (r[x.guid] ??= []).push(x)
  return r
}

// Funcionários por função, na ordem da lista acima (as outras funções vão para o fim).
export function porFuncao(funcionarios) {
  const ordem = (f) => { const i = FUNCOES.indexOf(f); return i < 0 ? FUNCOES.length : i }
  const grupos = {}
  for (const f of funcionarios) (grupos[f.funcao] ??= []).push(f)
  return Object.entries(grupos)
    .sort(([a], [b]) => ordem(a) - ordem(b) || a.localeCompare(b, 'pt-BR'))
    .map(([funcao, lista]) => ({ funcao, funcionarios: [...lista].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) }))
}

export function validarExecucao({ inicio, fim, concluida }) {
  if (!DATA.test(inicio ?? '')) return 'Escolha a data de início.'
  if (fim && !DATA.test(fim)) return 'Data de término inválida.'
  if (fim && fim < inicio) return 'O término não pode ser antes do início.'
  if (concluida && !fim) return 'Para marcar a peça como concluída, informe o término.'
  return null
}

// ── Medição de produção: quanto o serviço produziu (m³) × R$ por m³ de mão de obra = valor a pagar.
const vazio = (v) => v == null || String(v).trim() === ''
const numeroOuNada = (v, ler) => (vazio(v) ? null : typeof v === 'number' ? v : ler(v))

export function valorDaMedicao(quantidade, preco) {
  const q = numeroOuNada(quantidade, lerMedida)
  const p = numeroOuNada(preco, lerPreco)
  return q == null || p == null || !Number.isFinite(q) || !Number.isFinite(p) ? null : Math.round(q * p * 100) / 100
}

export function validarProducao({ quantidade, preco }) {
  const q = numeroOuNada(quantidade, lerMedida)
  const p = numeroOuNada(preco, lerPreco)
  if (q != null && !(q >= 0)) return 'Quantidade produzida: um número igual ou maior que zero.'
  if (p != null && !(p >= 0)) return 'Mão de obra por m³: um número igual ou maior que zero.'
  return null
}

// Pagamento de cada funcionário da equipe que tem preço por m³ cadastrado: m³ da peça × preço dele.
// Quem não tem preço fica de fora (é pago de outro jeito). → { linhas: [{ id, nome, funcao, preco, valor }], total, preco }
// preco = soma dos preços (R$/m³ da equipe); null quando ninguém tem preço.
export function pagamentosDaEquipe(quantidade, equipe) {
  const q = numeroOuNada(quantidade, lerMedida)
  const linhas = equipe.filter((f) => f.precoM3 != null).map((f) => ({ id: f.id, nome: f.nome, funcao: f.funcao, preco: f.precoM3, valor: valorDaMedicao(q, f.precoM3) }))
  if (!linhas.length) return { linhas, total: null, preco: null }
  const total = q == null || !Number.isFinite(q) ? null : Math.round(linhas.reduce((s, l) => s + l.valor, 0) * 100) / 100
  return { linhas, total, preco: Math.round(linhas.reduce((s, l) => s + l.preco, 0) * 100) / 100 }
}

// Medição de várias peças de uma vez (pedido do dono, 08/12): os serviços que dá para lançar nelas
// (os de pelo menos uma), as peças em que o serviço escolhido vale, o volume de cada uma e o total.
// Cada funcionário recebe o volume total × o preço dele (pagamentosDaEquipe sobre o total).
export const servicosDasPecas = (elementos) => SERVICOS.filter((s) => elementos.some((e) => servicosDaPeca(e).includes(s)))
export function medicaoDeVarias(elementos, servico, volumeDe = (e) => e.volume ?? null) {
  const pecas = elementos.filter((e) => e.guid && servicosDaPeca(e).includes(servico)).map((e) => ({ guid: e.guid, id: e.id, volume: volumeDe(e) ?? null }))
  const volume = Math.round(pecas.reduce((s, p) => s + (p.volume ?? 0), 0) * 1000) / 1000
  return { pecas, volume, semVolume: pecas.filter((p) => p.volume == null).length, foraDoServico: elementos.length - pecas.length }
}

// Planejamento (pedido do dono, 08/12): equipe alocada nas peças antes de executar. O a pagar sai do volume de
// projeto (digitado ou IFC) × o R$/m³ de cada funcionário. pecas: [{ guid, volume }].
export function planejamentoDaEquipe(pecas, equipe) {
  const volume = Math.round(pecas.reduce((s, p) => s + (p.volume ?? 0), 0) * 1000) / 1000
  const pag = pagamentosDaEquipe(volume, equipe)
  return { volume, semVolume: pecas.filter((p) => p.volume == null).length, linhas: pag.linhas, total: pag.total ?? 0, semPreco: equipe.filter((f) => f.precoM3 == null) }
}
// Finalizar a peça no Acompanhamento: cada serviço planejado (com equipe e ainda aberto) é concluído na data;
// início depois do fim vira o fim. → [{ servico, equipe, inicio, fim, quantidade, precoMO }]
export function registrosParaFinalizar(registros, fim) {
  return (registros ?? []).filter((r) => !r.concluida && r.equipe?.length)
    .map((r) => ({ servico: r.servico, equipe: r.equipe, inicio: r.inicio && r.inicio <= fim ? r.inicio : fim, fim, quantidade: r.quantidade ?? null, precoMO: r.precoMO ?? null }))
}

// Soma do valor a pagar de todos os registros (cada serviço medido conta).
export const totalMedido = (execucoes) => Math.round(execucoes.reduce((s, x) => s + (x.valor ?? 0), 0) * 100) / 100

// Quem trabalhou em cada peça, somando os serviços (armação + concretagem).
export function equipeDasPecas(execucoes) {
  const r = {}
  for (const x of execucoes) r[x.guid] = [...new Set([...(r[x.guid] ?? []), ...x.equipe])]
  return r
}

// O que cada funcionário fez: quantas peças e quanto de cada unidade (m³, m², m, un).
// Peça com 3 pessoas conta inteira para cada uma: é "em quanto trabalhou", não divisão de pagamento.
export function resumoPorFuncionario(execucoes, elementos, funcionarios) {
  const porGuid = Object.fromEntries(elementos.filter((e) => e.guid).map((e) => [e.guid, e]))
  return funcionarios.map((f) => {
    // A mesma peça em dois serviços (armou e concretou) conta uma vez.
    const guids = [...new Set(execucoes.filter((x) => x.equipe.includes(f.id) && porGuid[x.guid]).map((x) => x.guid))]
    return { ...f, pecas: guids.length, quantidades: somarQuantidades(guids.map((g) => porGuid[g])) }
  }).filter((r) => r.pecas > 0).sort((a, b) => b.pecas - a.pecas || a.nome.localeCompare(b.nome, 'pt-BR'))
}

function somarQuantidades(elementos) {
  const q = {}
  for (const e of elementos) {
    const v = quantidadeDoElemento(e)
    if (v == null) continue
    const un = TIPOS[e.tipo]?.unidade ?? 'un'
    q[un] = Math.round(((q[un] ?? 0) + v) * 1000) / 1000
  }
  return q
}

// Peças iguais do mesmo pavimento (para registrar a equipe de uma vez nos 6 pilares do térreo).
export const pecasIguais = (elementos, elemento) => elementos.filter((e) => e.guid && e.tipo === elemento.tipo && e.pavimentoId === elemento.pavimentoId)

// Texto curto das quantidades: "1,5 m³ · 12 m²".
export const textoQuantidades = (q) => Object.entries(q).map(([un, v]) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${un}`).join(' · ') || '—'

// ── Relatório de medição de mão de obra ──
// Peças concluídas com término no período (ou todas as que têm equipe, se soConcluidas = false),
// com a equipe, o início, o término e os dias. Em ordem de término e de andar.
export function linhasDoRelatorio(execucoes, elementos, funcionarios, nomePav, { de, ate, soConcluidas = true }) {
  const porGuid = Object.fromEntries(elementos.filter((e) => e.guid).map((e) => [e.guid, e]))
  const porId = Object.fromEntries(funcionarios.map((f) => [f.id, f]))
  return execucoes
    .filter((x) => porGuid[x.guid] && (!soConcluidas || x.concluida))
    .filter((x) => {
      const ref = x.fim ?? x.inicio
      return (!de || ref >= de) && (!ate || ref <= ate)
    })
    .map((x) => {
      const e = porGuid[x.guid]
      const q = quantidadeDoElemento(e)
      const servico = servicoDoRegistro(x, e)
      return {
        guid: x.guid, servico, medido: x.quantidade ?? null, precoMO: x.precoMO ?? null, valor: x.valor ?? null, pagamentos: x.pagamentos ?? [], tipo: TIPOS[e.tipo]?.nome ?? e.tipo, nome: e.nome || 'Sem nome no IFC', andar: nomePav[e.pavimentoId] ?? 'Sem andar',
        quantidade: q, unidade: TIPOS[e.tipo]?.unidade ?? 'un',
        situacao: x.concluida ? FEITO[servico] ?? 'Concluída' : 'Em execução',
        equipe: x.equipe.map((id) => porId[id]).filter(Boolean).map((f) => ({ nome: f.nome, funcao: f.funcao })),
        inicio: x.inicio, fim: x.fim, dias: x.fim ? diasEntre(x.inicio, x.fim) + 1 : null,
      }
    })
    .sort((a, b) => String(a.fim ?? '9').localeCompare(String(b.fim ?? '9')) || a.andar.localeCompare(b.andar, 'pt-BR', { numeric: true }) || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }) || SERVICOS.indexOf(a.servico) - SERVICOS.indexOf(b.servico))
}

// A peça armada e concretada no mesmo período aparece em duas linhas, mas conta uma vez.
export function totaisDoRelatorio(linhas) {
  const quantidades = {}
  const umaPorPeca = [...new Map(linhas.map((l) => [l.guid, l])).values()]
  for (const l of umaPorPeca) if (l.quantidade != null) quantidades[l.unidade] = Math.round(((quantidades[l.unidade] ?? 0) + l.quantidade) * 1000) / 1000
  const pessoas = new Set(linhas.flatMap((l) => l.equipe.map((p) => p.nome)))
  const valor = Math.round(linhas.reduce((s, l) => s + (l.valor ?? 0), 0) * 100) / 100
  // m³ executado (medido na obra) de cada serviço: armação e concretagem da mesma peça contam cada uma.
  const m3PorServico = {}
  for (const l of linhas) if (l.medido != null) m3PorServico[l.servico] = Math.round(((m3PorServico[l.servico] ?? 0) + l.medido) * 1000) / 1000
  return { pecas: new Set(linhas.map((l) => l.guid)).size, quantidades, pessoas: pessoas.size, valor, m3PorServico }
}

// Quanto pagar a cada funcionário no relatório: soma do m³ e do valor dos pagamentos dele (os
// registros com R$ por m³ por pessoa). Os registros sem pagamento por pessoa (R$ por m³ da equipe)
// vão juntos em semDivisao. → { pessoas: [{ nome, funcao, m3, valor }], semDivisao, total }
export function pagamentoPorFuncionario(linhas) {
  const porId = {}
  let semDivisao = 0
  for (const l of linhas) {
    if (!l.pagamentos?.length) { semDivisao += l.valor ?? 0; continue }
    for (const p of l.pagamentos) {
      const r = (porId[p.id] ??= { nome: p.nome, funcao: p.funcao, m3: 0, valor: 0 })
      r.m3 += l.medido ?? 0
      r.valor += p.valor ?? 0
    }
  }
  const pessoas = Object.values(porId).map((r) => ({ ...r, m3: Math.round(r.m3 * 1000) / 1000, valor: Math.round(r.valor * 100) / 100 }))
    .sort((a, b) => b.valor - a.valor || a.nome.localeCompare(b.nome, 'pt-BR'))
  semDivisao = Math.round(semDivisao * 100) / 100
  return { pessoas, semDivisao, total: Math.round((pessoas.reduce((s, p) => s + p.valor, 0) + semDivisao) * 100) / 100 }
}

const reais = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')

// O relatório pronto para imprimir (o navegador salva como PDF). Papel branco, sem as cores do app.
// titulo/resumo (opcionais): o mesmo relatório para uma tarefa do cronograma ("Relatório da
// tarefa: Lajes · 3º Pavimento", "6 de 6 peças concluídas").
export function htmlRelatorioMedicao({ obra, de, ate, linhas, geradoEm, responsavel, titulo = 'Relatório de medição de mão de obra', resumo = null }) {
  const t = totaisDoRelatorio(linhas)
  const pf = pagamentoPorFuncionario(linhas)
  const m3 = (v) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} m³`
  const m3Executado = SERVICOS.filter((s) => t.m3PorServico[s] != null).map((s) => `<div>m³ executado · ${esc(s.toLowerCase())}<b>${m3(t.m3PorServico[s])}</b></div>`).join('')
  const tabelaPessoas = pf.pessoas.length || pf.semDivisao ? `<p style="margin:14px 0 4px;font-weight:bold">A pagar por funcionário</p>
<table><thead><tr><th>Funcionário</th><th>Função</th><th class="n">m³ executado</th><th class="n">A pagar</th></tr></thead><tbody>
${pf.pessoas.map((p) => `<tr><td>${esc(p.nome)}</td><td>${esc(p.funcao)}</td><td class="n">${m3(p.m3)}</td><td class="n">${reais(p.valor)}</td></tr>`).join('')}
${pf.semDivisao ? `<tr><td colspan="3">Equipe sem valor por pessoa (R$ por m³ da equipe)</td><td class="n">${reais(pf.semDivisao)}</td></tr>` : ''}
<tr><td colspan="3"><b>Total a pagar</b></td><td class="n"><b>${reais(pf.total)}</b></td></tr></tbody></table>
<p style="margin:14px 0 4px;font-weight:bold">Peças medidas</p>` : ''
  const corpo = linhas.map((l, i) => `<tr>
<td>${i + 1}</td><td><b>${esc(l.tipo)}</b> · ${esc(l.servico)}<br>${esc(l.nome)}</td><td>${esc(l.andar)}</td>
<td class="n">${l.medido != null ? `${l.medido.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} m³` : l.quantidade == null ? '—' : `${l.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${esc(l.unidade)}`}</td>
<td class="n">${l.valor == null ? '—' : `${reais(l.valor)}${l.precoMO != null ? `<br><small>${reais(l.precoMO)}/m³</small>` : ''}`}</td>
<td>${esc(l.situacao)}</td>
<td>${l.equipe.map((p) => `${esc(p.nome)} <small>(${esc(p.funcao)})</small>`).join('<br>') || '—'}</td>
<td class="n">${dataBr(l.inicio)}</td><td class="n">${dataBr(l.fim)}</td><td class="n">${l.dias ?? '—'}</td></tr>`).join('\n')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório de medição - ${esc(obra)}</title>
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
small { color: #555; }
.assinaturas { display: flex; gap: 60px; margin-top: 40px; }
.assinaturas div { flex: 1; border-top: 1px solid #111; padding-top: 4px; text-align: center; }
footer { margin-top: 18px; font-size: 9px; color: #555; }
.vazio { padding: 20px; text-align: center; color: #555; border: 1px dashed #aaa; margin-top: 10px; }
</style></head><body>
<header><div><div class="marca">∞ INFINITY</div><h1>${esc(titulo)}</h1></div>
<div style="text-align:right">${esc(obra)}<br>Período: ${dataBr(de)} a ${dataBr(ate)}${resumo ? `<br>${esc(resumo)}` : ''}</div></header>
<div class="dados">
<div>Peças<b>${t.pecas}</b></div>
${m3Executado || `<div>Quantidade<b>${textoQuantidades(t.quantidades)}</b></div>`}
<div>Pessoas envolvidas<b>${t.pessoas}</b></div>
<div>Valor total a pagar<b>${reais(t.valor)}</b></div>
</div>
${tabelaPessoas}
${linhas.length ? `<table><thead><tr><th>#</th><th>Elemento</th><th>Andar</th><th>Quantidade</th><th>Valor (MO)</th><th>Situação</th><th>Equipe</th><th>Início</th><th>Término</th><th>Dias</th></tr></thead>
<tbody>${corpo}</tbody></table>` : '<div class="vazio">Nenhuma peça com medição neste período.</div>'}
<div class="assinaturas"><div>${esc(responsavel ?? 'Engenheiro responsável')}</div><div>Encarregado / empreiteiro</div></div>
<footer>Gerado pelo Infinity em ${esc(geradoEm)}. Quantidade medida na obra (m³) ou, sem medição, lida do modelo IFC. Valor = m³ × mão de obra por m³.</footer>
</body></html>`
}

// Só aceita a foto que o próprio 3D gera (imagem em data URL); qualquer outra coisa fica de fora.

// Relatório de uma medição: a peça (com a foto dela no 3D), o serviço, as datas e os dias, a
// equipe, o m³ produzido, o R$/m³ e o valor a pagar, com as assinaturas. Papel branco, A4 em pé.
export function htmlMedicaoDaPeca({ obra, peca, registro, equipe, foto = null, geradoEm, responsavel }) {
  const dias = registro.fim ? diasEntre(registro.inicio, registro.fim) + 1 : null
  const situacao = registro.concluida ? FEITO[registro.servico] ?? 'Concluída' : 'Em execução'
  const pago = Object.fromEntries((registro.pagamentos ?? []).map((p) => [p.id, p]))
  const comPagamento = Object.keys(pago).length > 0
  const reais = (v) => (v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
  const linhasEquipe = equipe.map((p) => `<tr><td>${esc(p.nome)}</td><td>${esc(p.funcao)}</td><td>${esc(p.empresa ?? '')}</td>${comPagamento ? `<td>${pago[p.id] ? `${esc(reais(pago[p.id].preco))}/m³` : '—'}</td><td>${esc(reais(pago[p.id]?.valor ?? null))}</td>` : ''}</tr>`).join('')
  const m3 = registro.quantidade == null ? '—' : `${registro.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} m³`
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Medição - ${esc(peca.tipo)} ${esc(peca.nome)} - ${esc(obra)}</title>
<style>
@page { size: A4; margin: 14mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 12px/1.4 Arial, Helvetica, sans-serif; color: #111; margin: 0; }
header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #0B3D1E; padding-bottom: 6px; }
h1 { font-size: 18px; margin: 0; }
.marca { font-size: 13px; letter-spacing: .3em; font-weight: bold; color: #0B3D1E; }
.foto { margin: 12px 0; text-align: center; }
.foto img { max-width: 100%; max-height: 330px; border: 1px solid #ccc; border-radius: 4px; }
.grade { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px 16px; margin: 10px 0; }
.grade div { border-bottom: 1px solid #ddd; padding: 4px 0; }
.grade b { display: block; font-size: 14px; }
.valor { margin: 14px 0; padding: 12px 14px; border: 2px solid #0B3D1E; border-radius: 6px; display: flex; justify-content: space-between; align-items: center; }
.valor b { font-size: 22px; }
table { width: 100%; border-collapse: collapse; margin-top: 6px; }
th { background: #0B3D1E; color: #fff; text-align: left; padding: 5px 6px; font-size: 11px; }
td { border-bottom: 1px solid #ccc; padding: 5px 6px; }
.assinaturas { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 48px; }
.assinaturas div { border-top: 1px solid #111; padding-top: 4px; text-align: center; }
footer { margin-top: 18px; font-size: 9px; color: #555; }
</style></head><body>
<header><div><div class="marca">∞ INFINITY</div><h1>Medição de mão de obra · ${esc(registro.servico)}</h1></div>
<div style="text-align:right">${esc(obra)}<br>${esc(peca.tipo)} · ${esc(peca.nome)} · ${esc(peca.andar)}</div></header>
${foto && FOTO_VALIDA.test(foto) ? `<div class="foto"><img src="${foto}" alt="A peça no modelo 3D"></div>` : ''}
<div class="grade">
<div>Peça<b>${esc(peca.tipo)} · ${esc(peca.nome)}</b></div>
<div>Andar<b>${esc(peca.andar)}</b></div>
<div>Situação<b>${esc(situacao)}</b></div>
<div>Início<b>${dataBr(registro.inicio)}</b></div>
<div>Término<b>${dataBr(registro.fim)}</b></div>
<div>Tempo<b>${dias == null ? '—' : `${dias} ${dias === 1 ? 'dia' : 'dias'}`}</b></div>
<div>Produzido<b>${m3}</b></div>
<div>Mão de obra por m³<b>${registro.precoMO == null ? '—' : reais(registro.precoMO)}</b></div>
<div>Registrado por<b>${esc(registro.por ?? '—')}</b></div>
</div>
<div class="valor"><span>Valor a pagar (${m3} × ${registro.precoMO == null ? '—' : reais(registro.precoMO)})</span><b>${registro.valor == null ? '—' : reais(registro.valor)}</b></div>
<p style="margin:14px 0 4px;font-weight:bold">Equipe (${equipe.length} ${equipe.length === 1 ? 'pessoa' : 'pessoas'})</p>
${equipe.length ? `<table><thead><tr><th>Nome</th><th>Função</th><th>Empresa</th>${comPagamento ? '<th>R$ por m³</th><th>A pagar</th>' : ''}</tr></thead><tbody>${linhasEquipe}</tbody></table>` : '<p>Nenhum funcionário marcado.</p>'}
<div class="assinaturas"><div>${esc(responsavel ?? 'Engenheiro responsável')}</div><div>Encarregado / empreiteiro</div></div>
<footer>Gerado pelo Infinity em ${esc(geradoEm)}. Foto: vista da peça no modelo IFC. Valor = m³ produzido × mão de obra por m³.</footer>
</body></html>`
}

// Funcionário da obra: nome e função são obrigatórios (a empresa é opcional).
// precoM3 (opcional): quanto ele recebe por m³ executado.
export function validarFuncionario({ nome, funcao, precoM3 }) {
  if (String(nome ?? '').trim().length < 3) return 'Escreva o nome do funcionário.'
  if (!String(funcao ?? '').trim()) return 'Escolha a função.'
  const p = numeroOuNada(precoM3, lerPreco)
  if (p != null && !(p >= 0)) return 'Valor pago por m³: um número igual ou maior que zero.'
  return null
}
