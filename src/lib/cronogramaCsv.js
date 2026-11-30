// Cronograma a partir de um CSV (MS Project: Arquivo → Salvar como → CSV, ou Excel). Acha as
// colunas pelo cabeçalho (português ou inglês) e devolve o mesmo formato do lerProjectXml.
// Puras: sem React, sem banco, sem window.
import { lerPlanilha } from './planilhaOrcamento.js'

const sem = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
const COLUNAS = {
  uid: (h) => /^(id exclusivo|unique id|uid)$/.test(h),
  id: (h) => /^(id|n|no|nº|#)$/.test(h),
  nome: (h) => /^(nome|nome da tarefa|tarefa|task name|name|atividade|descricao|servico)$/.test(h),
  inicio: (h) => /^(inicio|start|data de inicio|data inicio|inicio previsto)$/.test(h),
  fim: (h) => /^(termino|fim|finish|end|data de termino|data termino|termino previsto|conclusao)$/.test(h),
  pct: (h) => /^(% concluida|% concluido|% complete|percent complete|% executado|%)$/.test(h),
  nivel: (h) => /^(nivel|nivel da estrutura de topicos|nivel de estrutura de topicos|outline level)$/.test(h),
  eap: (h) => /^(edt|eap|wbs|numero da estrutura de topicos|outline number)$/.test(h),
}

// "seg 01/12/25", "01/12/2025 08:00", "2025-12-01" → "2025-12-01"; outra coisa → null.
export function lerDataCsv(texto) {
  const s = String(texto ?? '')
  const iso = s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/)
  const br = s.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/)
  const [a, m, d] = iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : br ? [br[3].length === 2 ? 2000 + Number(br[3]) : Number(br[3]), Number(br[2]), Number(br[1])] : []
  if (!a || m < 1 || m > 12 || d < 1 || d > new Date(a, m, 0).getDate()) return null // 31/02 não existe
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// Acha a linha do cabeçalho (a primeira com nome e uma data) e o índice de cada coluna.
export function detectarColunasCronograma(linhas) {
  for (let i = 0; i < Math.min(linhas.length, 15); i++) {
    const cab = linhas[i].map(sem)
    const col = {}
    for (const [k, teste] of Object.entries(COLUNAS)) { const j = cab.findIndex(teste); if (j >= 0) col[k] = j }
    if (col.nome !== undefined && (col.inicio !== undefined || col.fim !== undefined)) return { linha: i, col }
  }
  return null
}

export function montarCronogramaDoCsv(texto, arquivo = 'cronograma.csv') {
  const linhas = lerPlanilha(texto)
  const det = detectarColunasCronograma(linhas)
  if (!det) throw new Error('Não achei as colunas do cronograma neste CSV. Ele precisa de um cabeçalho com Nome (ou Nome da tarefa) e Início e/ou Término.')
  const { col } = det
  const brutas = []
  for (const l of linhas.slice(det.linha + 1)) {
    const nome = (l[col.nome] ?? '').trim()
    const inicio = lerDataCsv(l[col.inicio]) ?? lerDataCsv(l[col.fim])
    const fim = lerDataCsv(l[col.fim]) ?? inicio
    if (!nome || !inicio) continue
    const eap = col.eap !== undefined ? (l[col.eap] ?? '').trim() : ''
    const nivelCol = col.nivel !== undefined ? Number(l[col.nivel]) : NaN
    const nivel = Number.isFinite(nivelCol) && nivelCol > 0 ? nivelCol : /^\d+(\.\d+)*$/.test(eap) ? eap.split('.').length : 1
    const pct = col.pct !== undefined ? Math.min(100, Math.max(0, Number(String(l[col.pct]).replace(/[^\d,.]/g, '').replace(',', '.')) || 0)) : 0
    const uid = col.uid !== undefined ? String(l[col.uid] ?? '').trim() : ''
    brutas.push({ nome, inicio: inicio <= fim ? inicio : fim, fim: inicio <= fim ? fim : inicio, nivel, pct, uid })
  }
  if (brutas.length === 0) throw new Error('O CSV não tem nenhuma tarefa com data (Início ou Término no formato dd/mm/aaaa).')
  const uidEstavel = brutas.every((b) => b.uid) && new Set(brutas.map((b) => b.uid)).size === brutas.length
  const contadores = []
  const tarefas = brutas.map((b, i) => {
    const nivel = Math.min(b.nivel, i === 0 ? 1 : brutas[i - 1].nivel + 1) // não pula nível
    contadores.length = nivel
    contadores[nivel - 1] = (contadores[nivel - 1] ?? 0) + 1
    for (let k = 0; k < nivel - 1; k++) contadores[k] ??= 1
    const estrutura = contadores.slice(0, nivel).join('.')
    const uid = uidEstavel ? b.uid : String(i + 1)
    return { uid, id: String(i + 1), nome: b.nome, eap: estrutura, estrutura, nivel, inicio: b.inicio, fim: b.fim, pct: b.pct, resumo: false, marco: b.inicio === b.fim && /marco|entrega|in[ií]cio da obra|fim da obra/i.test(b.nome), predecessoras: [] }
  })
  tarefas.forEach((t, i) => { t.resumo = Boolean(tarefas[i + 1] && tarefas[i + 1].nivel > t.nivel) })
  const porEstrutura = Object.fromEntries(tarefas.map((t) => [t.estrutura, t]))
  for (const t of tarefas) {
    const partes = t.estrutura.split('.')
    t.acima = partes.slice(0, -1).map((_, i) => porEstrutura[partes.slice(0, i + 1).join('.')]?.nome).filter(Boolean)
  }
  return {
    nome: arquivo.replace(/\.(csv|txt)$/i, ''),
    inicio: tarefas.map((t) => t.inicio).sort()[0],
    fim: tarefas.map((t) => t.fim).sort().at(-1),
    tarefas,
    fonte: 'csv',
    uidEstavel, // com "Id exclusivo" do Project, as ligações sobrevivem a trocar o arquivo; sem ele, valem pelo nome
  }
}
