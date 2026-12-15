// Etapas da obra por andar: escolhendo um andar no 3D e uma etapa (Estrutura, Alvenaria…),
// as peças daquele andar que pertencem à etapa entram juntas na tarefa "Etapa · Andar".
// Dá para marcar várias: o que fica marcado são os tipos de peça, então "Estrutura" é o atalho
// que marca pilares, vigas, lajes e escadas de uma vez, e dela se pode tirar um tipo.
// Puras: sem React, sem banco, sem window.

export const ETAPAS = {
  fundacao: { nome: 'Fundação', tipos: ['fundacao'] },
  estrutura: { nome: 'Estrutura', tipos: ['pilar', 'viga', 'laje', 'escada'] },
  pilares: { nome: 'Pilares', tipos: ['pilar'] },
  vigas: { nome: 'Vigas', tipos: ['viga'] },
  lajes: { nome: 'Lajes', tipos: ['laje'] },
  escadas: { nome: 'Escadas', tipos: ['escada'] },
  alvenaria: { nome: 'Alvenaria', tipos: ['parede'] },
  esquadrias: { nome: 'Esquadrias', tipos: ['porta', 'janela'] },
  revestimento: { nome: 'Revestimento', tipos: ['revestimento'] },
  cobertura: { nome: 'Cobertura', tipos: ['cobertura'] },
  guarda_corpo: { nome: 'Guarda-corpos', tipos: ['guarda_corpo'] },
  outros: { nome: 'Outros elementos', tipos: ['outro'] },
  todas: { nome: 'Todas as peças do andar', tipos: null }, // null = todos os tipos (ligar o andar inteiro de uma vez)
}

// Peças (com GlobalId) do andar que pertencem à etapa. Sem andar, as do prédio inteiro.
export function pecasDaEtapaNoAndar(elementos, pavimentoId, etapa) {
  if (!ETAPAS[etapa]) return []
  const tipos = ETAPAS[etapa].tipos
  return elementos.filter((e) => e.guid && (!tipos || tipos.includes(e.tipo)) && (!pavimentoId || e.pavimentoId === pavimentoId))
}

// As etapas que têm peças no andar, com quantas peças e quais tipos existem ali (para a lista da tela).
export function etapasDoAndar(elementos, pavimentoId) {
  return Object.entries(ETAPAS)
    .map(([id, e]) => {
      const pecas = pecasDaEtapaNoAndar(elementos, pavimentoId, id)
      return { id, nome: e.nome, pecas: pecas.length, tipos: [...new Set(pecas.map((p) => p.tipo))] }
    })
    .filter((e) => e.pecas > 0)
}

// A etapa (linha de etapasDoAndar) está marcada quando todos os tipos dela estão.
export const etapaMarcada = (etapa, tipos) => etapa.tipos.every((t) => tipos.includes(t))

// Tocar na etapa: marca os tipos dela; se já estava marcada, desmarca.
export const alternarEtapa = (etapa, tipos) => (etapaMarcada(etapa, tipos) ? tipos.filter((t) => !etapa.tipos.includes(t)) : [...new Set([...tipos, ...etapa.tipos])])

// Peças (com GlobalId) do andar dos tipos marcados, cada uma uma vez só.
export const pecasDosTiposNoAndar = (elementos, pavimentoId, tipos) => pecasDaEtapaNoAndar(elementos, pavimentoId, 'todas').filter((e) => tipos.includes(e.tipo))

// Nome da tarefa das etapas marcadas: "Pilares e Lajes · 2º Pavimento". A estrutura completa é "Estrutura".
export function nomeDasEtapas(etapas, tipos, nomeAndar) {
  const marcadas = etapas.filter((e) => e.id !== 'todas' && etapaMarcada(e, tipos))
  const estrutura = marcadas.find((e) => e.id === 'estrutura' && e.tipos.length > 1)
  const nomes = marcadas.filter((e) => (estrutura ? e === estrutura || !e.tipos.every((t) => estrutura.tipos.includes(t)) : e.id !== 'estrutura')).map((e) => e.nome)
  const todas = etapas.find((e) => e.id === 'todas')
  const nome = todas && nomes.length !== 1 && etapaMarcada(todas, tipos) ? todas.nome : [nomes.slice(0, -1).join(', '), nomes.at(-1)].filter(Boolean).join(' e ')
  return [nome, nomeAndar].filter(Boolean).join(' · ')
}
