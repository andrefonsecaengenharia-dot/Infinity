// MDO (mão de obra) por peça do modelo: quem fez cada elemento do IFC, de quando a quando,
// e se a peça já foi concretada/concluída. A peça é o GlobalId (não muda quando o Revit exporta
// de novo). Um registro por peça e por serviço: { guid, servico, equipe: [ids], inicio, fim, concluida, por }.
// Registro antigo, sem serviço, vale como Concretagem (peça de concreto) ou Execução (o resto).
// Puras: sem React, sem banco, sem window.
import { diasEntre } from './datas.js'
import { quantidadeDoElemento, TIPOS } from './orcamento4d.js'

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
        guid: x.guid, servico, tipo: TIPOS[e.tipo]?.nome ?? e.tipo, nome: e.nome || 'Sem nome no IFC', andar: nomePav[e.pavimentoId] ?? 'Sem andar',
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
  return { pecas: new Set(linhas.map((l) => l.guid)).size, quantidades, pessoas: pessoas.size }
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')

// O relatório pronto para imprimir (o navegador salva como PDF). Papel branco, sem as cores do app.
export function htmlRelatorioMedicao({ obra, de, ate, linhas, geradoEm, responsavel }) {
  const t = totaisDoRelatorio(linhas)
  const corpo = linhas.map((l, i) => `<tr>
<td>${i + 1}</td><td><b>${esc(l.tipo)}</b> · ${esc(l.servico)}<br>${esc(l.nome)}</td><td>${esc(l.andar)}</td>
<td class="n">${l.quantidade == null ? '—' : `${l.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${esc(l.unidade)}`}</td>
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
<header><div><div class="marca">∞ INFINITY</div><h1>Relatório de medição de mão de obra</h1></div>
<div style="text-align:right">${esc(obra)}<br>Período: ${dataBr(de)} a ${dataBr(ate)}</div></header>
<div class="dados">
<div>Peças<b>${t.pecas}</b></div>
<div>Quantidade<b>${textoQuantidades(t.quantidades)}</b></div>
<div>Pessoas envolvidas<b>${t.pessoas}</b></div>
</div>
${linhas.length ? `<table><thead><tr><th>#</th><th>Elemento</th><th>Andar</th><th>Quantidade</th><th>Situação</th><th>Equipe</th><th>Início</th><th>Término</th><th>Dias</th></tr></thead>
<tbody>${corpo}</tbody></table>` : '<div class="vazio">Nenhuma peça concluída neste período.</div>'}
<div class="assinaturas"><div>${esc(responsavel ?? 'Engenheiro responsável')}</div><div>Encarregado / empreiteiro</div></div>
<footer>Gerado pelo Infinity em ${esc(geradoEm)}. Quantidades lidas do modelo IFC.</footer>
</body></html>`
}
