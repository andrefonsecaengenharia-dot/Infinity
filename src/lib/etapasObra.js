// Etapas da obra por andar: escolhendo um andar no 3D e uma etapa (Estrutura, Alvenaria…),
// as peças daquele andar que pertencem à etapa entram juntas na tarefa "Etapa · Andar".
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

// As etapas que têm peças no andar, com quantas peças cada uma (para a lista da tela).
export function etapasDoAndar(elementos, pavimentoId) {
  return Object.entries(ETAPAS)
    .map(([id, e]) => ({ id, nome: e.nome, pecas: pecasDaEtapaNoAndar(elementos, pavimentoId, id).length }))
    .filter((e) => e.pecas > 0)
}

// Nome da tarefa da etapa no andar: "Alvenaria · 2º Pavimento".
export const nomeDaEtapa = (etapa, nomeAndar) => [ETAPAS[etapa]?.nome ?? etapa, nomeAndar].filter(Boolean).join(' · ')
