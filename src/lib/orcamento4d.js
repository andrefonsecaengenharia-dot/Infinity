// Orçamento 4D a partir do IFC: quantidade de cada elemento × preço unitário, por
// pavimento, e o custo colocado no mês em que o pavimento termina no cronograma.
// Preços padrão FICTÍCIOS, só para a demonstração; o engenheiro troca na tela.

export const TIPOS = {
  fundacao: { nome: 'Fundações', medida: 'volume', unidade: 'm³', preco: 1600 },
  pilar: { nome: 'Pilares', medida: 'volume', unidade: 'm³', preco: 1850 },
  viga: { nome: 'Vigas', medida: 'volume', unidade: 'm³', preco: 1850 },
  laje: { nome: 'Lajes', medida: 'volume', unidade: 'm³', preco: 1700 },
  escada: { nome: 'Escadas', medida: 'volume', unidade: 'm³', preco: 2100 },
  parede: { nome: 'Paredes (alvenaria)', medida: 'area', unidade: 'm²', preco: 95 },
  cobertura: { nome: 'Cobertura', medida: 'area', unidade: 'm²', preco: 180 },
  revestimento: { nome: 'Revestimentos', medida: 'area', unidade: 'm²', preco: 85 },
  guarda_corpo: { nome: 'Guarda-corpos', medida: 'comprimento', unidade: 'm', preco: 350 },
  porta: { nome: 'Portas', medida: null, unidade: 'un', preco: 1200 },
  janela: { nome: 'Janelas', medida: null, unidade: 'un', preco: 1600 },
  // Família genérica do Revit (IFCBUILDINGELEMENTPROXY) e chapas: entram por unidade, sem preço
  // de exemplo; o engenheiro dá o item e o preço no orçamento.
  outro: { nome: 'Outros elementos', medida: null, unidade: 'un', preco: 0 },
}

export function precosPadrao() {
  return Object.fromEntries(Object.entries(TIPOS).map(([t, v]) => [t, v.preco]))
}

// Quantidade que entra no orçamento; null quando o IFC não trouxe a medida.
export function quantidadeDoElemento(el) {
  const medida = TIPOS[el.tipo]?.medida
  return medida ? el[medida] : 1
}

// O térreo do IFC: o pavimento chamado Térreo (ou Ground); se não houver, o de altura mais perto de zero.
export function indiceDoTerreo(pavimentosIfc) {
  const porNome = pavimentosIfc.findIndex((p) => /t[ée]rreo|ground/i.test(p.nome))
  if (porNome >= 0) return porNome
  let melhor = 0
  pavimentosIfc.forEach((p, i) => { if (Math.abs(p.elevacao) < Math.abs(pavimentosIfc[melhor].elevacao)) melhor = i })
  return melhor
}

// Liga o pavimento do IFC ao da obra contando a partir do térreo: subsolo fica abaixo de 0
// e, como a obra ainda não cadastra subsolo, entra sem data.
// shortcut: liga pela posição a partir do térreo; se um pavimento do IFC faltar no meio
// (mezanino só no IFC), os de cima deslocam — aí ligar pelo nome também.
export function montarOrcamento4D({ modelo, precos, pavimentosObra = [], frentesObra = [] }) {
  const porOrdem = Object.fromEntries(pavimentosObra.map((p) => [p.ordem, p]))
  const linhaVazia = (id, nome, mes, pavimentoObraId = null) => ({ id, nome, mes, pavimentoObraId, itens: {}, total: 0, semQuantidade: 0 })
  const terreo = indiceDoTerreo(modelo.pavimentos)

  const linhas = modelo.pavimentos.map((pi, i) => {
    const daObra = porOrdem[i - terreo]
    const fins = frentesObra.filter((f) => daObra && f.pavimento_id === daObra.id && f.fim_previsto).map((f) => f.fim_previsto).sort()
    return linhaVazia(pi.id, pi.nome, fins.length ? fins.at(-1).slice(0, 7) : null, daObra?.id ?? null)
  })
  const semPavimento = linhaVazia(null, 'Sem pavimento no IFC', null)
  const porId = Object.fromEntries(linhas.map((l) => [l.id, l]))

  for (const el of modelo.elementos) {
    const linha = porId[el.pavimentoId] ?? semPavimento
    const qtd = quantidadeDoElemento(el)
    const item = (linha.itens[el.tipo] ??= { tipo: el.tipo, elementos: 0, quantidade: 0, valor: 0, semQuantidade: 0 })
    item.elementos++
    if (qtd == null) { item.semQuantidade++; linha.semQuantidade++; continue }
    item.quantidade += qtd
    item.valor += qtd * (Number.isFinite(precos[el.tipo]) ? precos[el.tipo] : 0)
  }

  const todas = [...linhas, ...(Object.keys(semPavimento.itens).length ? [semPavimento] : [])]
  for (const l of todas) {
    l.itens = Object.values(l.itens).map((it) => ({ ...it, quantidade: Math.round(it.quantidade * 100) / 100, valor: Math.round(it.valor) }))
    l.total = l.itens.reduce((s, it) => s + it.valor, 0)
  }

  const meses = {}
  for (const l of todas) meses[l.mes ?? 'sem_data'] = (meses[l.mes ?? 'sem_data'] ?? 0) + l.total
  const porMes = Object.entries(meses).map(([mes, valor]) => ({ mes, valor })).sort((a, b) => a.mes.localeCompare(b.mes))

  return {
    pavimentos: todas,
    porMes,
    total: todas.reduce((s, l) => s + l.total, 0),
    elementos: modelo.elementos.length,
    semQuantidade: todas.reduce((s, l) => s + l.semQuantidade, 0),
    semPavimento: Object.values(semPavimento.itens).reduce((s, it) => s + it.elementos, 0),
  }
}
