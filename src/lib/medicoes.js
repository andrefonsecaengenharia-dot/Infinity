// Regras do boletim de medição de empreiteiro. A medição nunca passa de 100%:
// nem a quantidade de um item (contrato por escopo), nem o valor do contrato.
import { formatarReais } from './formato.js'

const n = (v) => Math.round(v * 1000) / 1000 // evita 0,1 + 0,2 = 0,30000000000000004
const qtdTexto = (v, unidade) => `${n(v).toLocaleString('pt-BR')} ${unidade}`

// Quanto de cada item já foi medido nos boletins anteriores e quanto ainda cabe.
export function saldosDosItens(itens, medicoesAnteriores) {
  return itens.map((item) => {
    const medido = n(medicoesAnteriores.flatMap((m) => m.itens ?? []).filter((i) => i.item_id === item.id).reduce((s, i) => s + i.quantidade, 0))
    return { item, medido, saldo: n(Math.max(0, item.quantidade - medido)) }
  })
}

// Quanto do contrato já foi medido. Vale o acumulado registrado no último boletim (os boletins
// antigos podem não estar todos guardados); sem ele, a soma dos boletins. Fica sempre o maior.
export function medidoNoContrato(medicoesAnteriores, contrato) {
  const soma = medicoesAnteriores.reduce((s, m) => s + m.valor, 0)
  const ultimo = [...medicoesAnteriores].sort((a, b) => b.numero - a.numero)[0]
  const registrado = !ultimo ? 0 : ultimo.acumulado_valor ?? (ultimo.acumulado_pct != null && contrato ? (ultimo.acumulado_pct / 100) * contrato.valor : 0)
  return Math.max(soma, registrado)
}

// Confere um boletim novo. Devolve { erros, boletim } — erros vazio = pode registrar.
// Por escopo: boletim.itens = [{ item_id, quantidade }]. Global: boletim.percentual (do contrato, neste boletim).
// O valor é sempre recalculado aqui; o que vem da tela não vale.
export function conferirBoletim({ contrato, itens = [], medicoesAnteriores = [], boletim }) {
  const erros = []
  const jaMedido = medidoNoContrato(medicoesAnteriores, contrato)

  if (contrato.tipo === 'escopo') {
    const saldos = Object.fromEntries(saldosDosItens(itens, medicoesAnteriores).map((s) => [s.item.id, s]))
    const linhas = []
    const nesteBoletim = {} // o mesmo item em duas linhas soma: cada linha conta contra o que sobrou
    for (const linha of boletim.itens ?? []) {
      const s = saldos[linha.item_id]
      if (!s) { erros.push('Há um item que não pertence a este contrato.'); continue }
      const q = Number(linha.quantidade)
      if (!Number.isFinite(q) || q < 0) { erros.push(`${s.item.descricao}: use um número igual ou maior que zero.`); continue }
      const antes = n(s.medido + (nesteBoletim[linha.item_id] ?? 0))
      if (n(antes + q) > s.item.quantidade) {
        erros.push(`${s.item.descricao}: passaria de 100%. Já foram medidos ${qtdTexto(antes, s.item.unidade)} de ${qtdTexto(s.item.quantidade, s.item.unidade)}; o máximo neste boletim é ${qtdTexto(Math.max(0, s.item.quantidade - antes), s.item.unidade)}.`)
        continue
      }
      nesteBoletim[linha.item_id] = n((nesteBoletim[linha.item_id] ?? 0) + q)
      linhas.push({ item_id: linha.item_id, quantidade: q, valor: Math.round(q * s.item.preco_unitario * 100) / 100 })
    }
    const valor = linhas.reduce((t, l) => t + l.valor, 0)
    if (!erros.length && valor <= 0) erros.push('Informe a quantidade medida de pelo menos um item.')
    return fecharBoletim({ contrato, jaMedido, valor, itens: linhas, erros })
  }

  const p = Number(boletim.percentual)
  const jaPct = contrato.valor ? (jaMedido / contrato.valor) * 100 : 0
  if (!Number.isFinite(p) || p <= 0) erros.push('Informe o percentual medido neste boletim (maior que zero).')
  else if (n(jaPct + p) > 100) erros.push(`O contrato passaria de 100%. Já foram medidos ${n(jaPct).toLocaleString('pt-BR')}%; o máximo neste boletim é ${n(100 - jaPct).toLocaleString('pt-BR')}% (${formatarReais(contrato.valor - jaMedido)}).`)
  const valor = erros.length ? 0 : Math.round(contrato.valor * p) / 100
  return fecharBoletim({ contrato, jaMedido, valor, itens: [], erros })
}

// O valor do contrato também é teto: nenhum boletim leva o acumulado além dele.
function fecharBoletim({ contrato, jaMedido, valor, itens, erros }) {
  const acumulado = Math.round((jaMedido + valor) * 100) / 100
  if (!erros.length && acumulado > contrato.valor) {
    erros.push(`O contrato passaria de 100%: o máximo neste boletim é ${formatarReais(contrato.valor - jaMedido)}.`)
  }
  if (erros.length) return { erros, boletim: null }
  return {
    erros,
    boletim: {
      valor,
      itens,
      acumulado_valor: acumulado,
      saldo: Math.round((contrato.valor - acumulado) * 100) / 100,
      acumulado_pct: Math.round((acumulado / contrato.valor) * 100),
    },
  }
}
