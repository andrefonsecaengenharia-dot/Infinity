// Cronograma a partir do TEXTO de um PDF (tabela do MS Project, Excel ou outro programa
// impressa em PDF). Recebe os pedaços de texto com posição, já tirados do PDF por
// components/lerPdf.js, e devolve o mesmo formato do lerProjectXml.
// Puras: sem React, sem banco, sem window.
// shortcut: entende a tabela com nome, datas (dd/mm/aa ou dd/mm/aaaa) e %; o gráfico de
// barras (Gantt) é desenho e é ignorado. PDF escaneado não tem texto e não dá.

const DATA = /\b(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/g
const PCT = /^\d{1,3}\s?%$/
const DURACAO = /^\d+([.,]\d+)?\s?(dias?|d|days?|sem(anas?)?|s|horas?|h|hrs?|meses|m[eê]s|ed|edias?)\??$/i
const SO_NUMERO = /^\d{1,5}$/

function dataIso([, d, m, a]) {
  const ano = a.length === 2 ? 2000 + Number(a) : Number(a)
  const mes = Number(m), dia = Number(d)
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

// Pedaços na mesma altura viram uma linha; pedaços colados viram uma célula.
export function linhasDoPdf(paginas) {
  const linhas = []
  paginas.forEach((itens, pagina) => {
    const ordenados = itens.filter((i) => i.s && i.s.trim()).map((i) => ({ ...i, y: i.y + pagina * 100000 })).sort((a, b) => a.y - b.y || a.x - b.x)
    for (const it of ordenados) {
      const tol = Math.max(2, (it.h || 8) * 0.45)
      const linha = linhas.find((l) => Math.abs(l.y - it.y) <= tol && l.pagina === pagina)
      if (linha) linha.itens.push(it)
      else linhas.push({ y: it.y, pagina, itens: [it] })
    }
  })
  return linhas.sort((a, b) => a.y - b.y).map((l) => {
    const itens = l.itens.sort((a, b) => a.x - b.x)
    const celulas = []
    for (const it of itens) {
      const ultima = celulas.at(-1)
      const folga = Math.max(3, (it.h || 8) * 0.6)
      if (ultima && it.x - (ultima.x + ultima.w) <= folga) {
        ultima.s += (it.x - (ultima.x + ultima.w) > 0.5 ? ' ' : '') + it.s
        ultima.w = it.x + (it.w || 0) - ultima.x
      } else celulas.push({ s: it.s, x: it.x, w: it.w || 0 })
    }
    return celulas.map((c) => ({ ...c, s: c.s.replace(/\s+/g, ' ').trim() })).filter((c) => c.s)
  })
}

// Uma linha da tabela vira tarefa quando tem nome e pelo menos uma data.
export function tarefaDaLinha(celulas) {
  const datas = []
  let pct = null
  let primeiraColunaDeDado = Infinity
  const texto = []
  for (const c of celulas) {
    const achadas = [...c.s.matchAll(DATA)].map(dataIso).filter(Boolean)
    if (achadas.length) { datas.push(...achadas); primeiraColunaDeDado = Math.min(primeiraColunaDeDado, c.x); continue }
    if (PCT.test(c.s)) { pct = Number(c.s.replace(/\D/g, '')); continue }
    if (DURACAO.test(c.s)) { primeiraColunaDeDado = Math.min(primeiraColunaDeDado, c.x); continue }
    texto.push(c)
  }
  if (datas.length === 0) return null
  // O nome é o texto antes das colunas de duração e data; um número sozinho no começo é o Id.
  const antes = texto.filter((c) => c.x < primeiraColunaDeDado)
  const semId = antes.length > 1 && SO_NUMERO.test(antes[0].s) ? antes.slice(1) : antes
  const nome = semId.map((c) => c.s).join(' ').trim()
  if (!nome || SO_NUMERO.test(nome)) return null
  // Início e término são as duas primeiras datas da linha (linha de base e outras colunas vêm depois).
  const [a, b = a] = datas
  return { nome, x: semId[0].x, inicio: a <= b ? a : b, fim: a <= b ? b : a, pct: pct ?? 0 }
}

// Recuo do nome vira o nível (1, 2, 3…); quem tem filhos logo abaixo é resumo.
export function montarCronogramaDoPdf(paginas, arquivo = 'cronograma.pdf') {
  const tarefasBrutas = linhasDoPdf(paginas).map(tarefaDaLinha).filter(Boolean)
  if (tarefasBrutas.length === 0) {
    throw new Error('Não achei nenhuma tarefa com data neste PDF. Ele precisa ter a tabela com o nome da tarefa e as datas de início e término (PDF escaneado, foto do papel, não tem texto).')
  }
  const recuos = []
  for (const t of [...tarefasBrutas].sort((a, b) => a.x - b.x)) if (!recuos.some((r) => Math.abs(r - t.x) <= 4)) recuos.push(t.x)
  const nivelDe = (x) => recuos.findIndex((r) => Math.abs(r - x) <= 4) + 1
  const contadores = []
  const tarefas = tarefasBrutas.map((t, i) => {
    const nivel = Math.min(nivelDe(t.x), (i === 0 ? 1 : nivelDe(tarefasBrutas[i - 1].x) + 1))
    contadores.length = nivel
    contadores[nivel - 1] = (contadores[nivel - 1] ?? 0) + 1
    for (let k = 0; k < nivel - 1; k++) contadores[k] ??= 1
    const estrutura = contadores.slice(0, nivel).join('.')
    return { uid: String(i + 1), id: String(i + 1), nome: t.nome, eap: estrutura, estrutura, nivel, inicio: t.inicio, fim: t.fim, pct: Math.min(100, t.pct), resumo: false, marco: t.inicio === t.fim && /marco|entrega|in[ií]cio da obra|fim da obra/i.test(t.nome), predecessoras: [] }
  })
  tarefas.forEach((t, i) => { t.resumo = Boolean(tarefas[i + 1] && tarefas[i + 1].nivel > t.nivel) })
  const porEstrutura = Object.fromEntries(tarefas.map((t) => [t.estrutura, t]))
  for (const t of tarefas) {
    const partes = t.estrutura.split('.')
    t.acima = partes.slice(0, -1).map((_, i) => porEstrutura[partes.slice(0, i + 1).join('.')]?.nome).filter(Boolean)
  }
  return {
    nome: arquivo.replace(/\.pdf$/i, ''),
    inicio: tarefas.map((t) => t.inicio).sort()[0],
    fim: tarefas.map((t) => t.fim).sort().at(-1),
    tarefas,
    fonte: 'pdf',
  }
}
