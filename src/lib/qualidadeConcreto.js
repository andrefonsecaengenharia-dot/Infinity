// Controle tecnológico do concreto na peça: cada caminhão da concretagem (data, chegada, saída,
// slump) e o rompimento dos corpos de prova dele nas idades de controle (MPa por idade).
import { somarDias } from './datas.js'
import { servicosDaPeca } from './mdo.js'
import { lerMedida } from './orcamentoModelo.js'

const DATA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

// Só peça de concreto (pilar, viga, laje, fundação, escada) tem concretagem.
export const aceitaConcreto = (elemento) => servicosDaPeca(elemento).includes('Concretagem')

// "10", "10,5" ou "10.5" cm → número; vazio ou inválido → null.
export function lerNumero(texto) {
  const n = lerMedida(texto)
  return Number.isFinite(n) ? n : null
}

export function validarCaminhao({ data, chegada, saida, slump }) {
  if (!DATA.test(data ?? '')) return 'Escolha o dia da concretagem.'
  if (!HORA.test(chegada ?? '')) return 'Informe a hora de chegada do caminhão.'
  if (saida && !HORA.test(saida)) return 'Hora de saída inválida.'
  if (saida && saida < chegada) return 'A saída não pode ser antes da chegada.'
  if (slump == null || !(slump > 0) || slump > 30) return 'Informe o slump em cm (maior que 0 e até 30).'
  return null
}

// Idades de rompimento dos corpos de prova, em dias.
export const IDADES_CP = [7, 14, 28, 62]

// Dois corpos de prova por idade: mpa = [CP1, CP2], cada um número ou null; pelo menos um.
export function validarRompimento({ idade, mpa }) {
  if (!IDADES_CP.includes(idade)) return 'Idade do corpo de prova inválida.'
  if (!Array.isArray(mpa) || mpa.length !== 2 || mpa.every((x) => x == null)) return 'Informe a resistência em MPa de pelo menos um corpo de prova.'
  if (mpa.some((x) => x != null && (!(x > 0) || x > 200))) return 'MPa inválido: use um número entre 0 e 200.'
  return null
}

// Resultado da idade (exemplar): o maior dos corpos de prova rompidos; nenhum → null.
export function resultadoDaIdade(mpa) {
  const valores = (mpa ?? []).filter((x) => x != null)
  return valores.length ? Math.max(...valores) : null
}

// Dia previsto do rompimento: concretagem + idade.
export const dataDoRompimento = (dataConcretagem, idade) => somarDias(dataConcretagem, idade)

// Corpo de prova de uma idade: rompido (tem resultado), vence hoje ou já venceu sem MPa, ou ainda vem.
export function situacaoDoCP({ dataConcretagem, idade, mpa, hoje }) {
  if (mpa != null) return 'rompido'
  const dia = dataDoRompimento(dataConcretagem, idade)
  return dia < hoje ? 'vencido' : dia === hoje ? 'hoje' : 'aguardando'
}

// Tempo do caminhão na obra: "1h20", "45 min"; sem saída → null.
export function tempoNaObra(chegada, saida) {
  if (!HORA.test(chegada ?? '') || !HORA.test(saida ?? '')) return null
  const min = (Number(saida.slice(0, 2)) * 60 + Number(saida.slice(3))) - (Number(chegada.slice(0, 2)) * 60 + Number(chegada.slice(3)))
  if (min < 0) return null
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`
}

// Situação da peça na qualidade: sem registro, concretada (caminhão sem rompimento) ou rompida.
export function situacaoQualidade(caminhoes) {
  if (!caminhoes?.length) return 'sem'
  return caminhoes.some((c) => c.rompimentos?.length) ? 'rompida' : 'concretada'
}
