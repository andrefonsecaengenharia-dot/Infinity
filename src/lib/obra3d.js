// Obra 3D: o que cada aba pinta no modelo. Puras: o desenho fica em components/visualizador3d.js.
// Cada pavimento do IFC já vem ligado ao pavimento da obra pelo montarOrcamento4D
// (contando a partir do térreo), com o mês em que a última frente dele termina.
import { diasDeAtraso, resumoPavimento } from './regras.js'

// As cores da legenda da referência visual.
export const SITUACOES = {
  pendente: { nome: 'Pendente', cor: '#6B7570' },
  andamento: { nome: 'Em andamento', cor: '#2F8CFF' },
  concluido: { nome: 'Concluído', cor: '#3BDC6C' },
  atrasado: { nome: 'Atrasado', cor: '#FF5A52' },
  aguardando: { nome: 'Aguardando material ou terceiros', cor: '#FFA23A' },
}
export const COR_DESTAQUE = '#2EE668'
export const COR_FANTASMA = '#55625B'
const FANTASMA = { cor: COR_FANTASMA, opacidade: 0.12 }

// Situação do pavimento para pintar o 3D. Atraso pesa mais que tudo; frente parada
// (sempre por falta de algo ou de alguém) é "aguardando"; sem frente nenhuma, pendente.
export function situacaoNo3D(frentesDoPavimento, hoje) {
  const fs = frentesDoPavimento
  if (fs.some((f) => diasDeAtraso(f, hoje) > 0)) return 'atrasado'
  if (fs.some((f) => f.status === 'parada')) return 'aguardando'
  if (fs.length > 0 && fs.every((f) => f.status === 'concluida')) return 'concluido'
  if (fs.some((f) => f.status === 'em_andamento' || f.status === 'concluida')) return 'andamento'
  return 'pendente'
}

// Uma linha por pavimento do IFC, de cima para baixo como no prédio.
export function acompanhamento(pavimentosOrc, frentes, hoje) {
  return pavimentosOrc.filter((p) => p.id).map((p) => {
    const dele = frentes.filter((f) => p.pavimentoObraId && f.pavimento_id === p.pavimentoObraId)
    return { id: p.id, nome: p.nome, mes: p.mes, situacao: situacaoNo3D(dele, hoje), fisico: resumoPavimento(dele).fisico, frentes: dele.length }
  }).reverse()
}

export function contarSituacoes(linhas) {
  const conta = Object.fromEntries(Object.keys(SITUACOES).map((s) => [s, 0]))
  for (const l of linhas) conta[l.situacao]++
  return conta
}

// Meses do cronograma (AAAA-MM), em ordem, só os que têm pavimento terminando.
export function mesesDoCronograma(pavimentosOrc) {
  return [...new Set(pavimentosOrc.map((p) => p.mes).filter(Boolean))].sort()
}

// Num mês escolhido: o pavimento já está pronto, termina agora, ainda vem ou não tem data.
export function estadoNoMes(mesDoPavimento, mesEscolhido) {
  if (!mesDoPavimento) return 'sem_data'
  if (mesDoPavimento < mesEscolhido) return 'pronto'
  if (mesDoPavimento === mesEscolhido) return 'agora'
  return 'depois'
}

// Quanto do orçamento do IFC cai até o fim do mês escolhido (o "4D").
export function custoAteMes(porMes, mesEscolhido) {
  return porMes.filter((m) => m.mes !== 'sem_data' && m.mes <= mesEscolhido).reduce((s, m) => s + m.valor, 0)
}

// Estilo de cada peça no 3D ({ cor, opacidade }); null = cor original do modelo.
// orcamento: o pavimento escolhido aparece e o resto vira fantasma.
// cronograma: o que já ficou pronto mantém a cor, o que termina no mês fica verde, o resto é fantasma.
// acompanhamento: cada pavimento na cor da situação.
export function estiloDaPeca({ aba, pavimentoDaPeca, pavimentoEscolhido = null, mesEscolhido = null, linhas = [] }) {
  if (aba === 'orcamento') return !pavimentoEscolhido || pavimentoDaPeca === pavimentoEscolhido ? null : FANTASMA
  if (!pavimentoDaPeca) return FANTASMA
  const linha = linhas.find((l) => l.id === pavimentoDaPeca)
  if (aba === 'cronograma') {
    const estado = estadoNoMes(linha?.mes, mesEscolhido)
    if (estado === 'pronto') return null
    if (estado === 'agora') return { cor: COR_DESTAQUE, opacidade: 1 }
    return FANTASMA
  }
  if (aba === 'acompanhamento') return linha ? { cor: SITUACOES[linha.situacao].cor, opacidade: 1 } : FANTASMA
  return null
}
