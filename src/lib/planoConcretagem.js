// Plano de concretagem: as etapas (Etapa 1, Etapa 2…) com as peças e as partes cortadas de cada uma,
// a data prevista, o m³ por classe e a ligação com a concretagem do dia, quando ela for aberta.
// Etapa: { id, plano: true, nome, data, pecas: [guid], concretagemId }. Puras: sem React, sem banco.
import { guidDaPeca } from './divisaoPecas.js'

const DATA = /^\d{4}-\d{2}-\d{2}$/
export const CORES_ETAPAS = ['#F5A524', '#B36BFF', '#00D1FF', '#FF5C8A', '#FFE14D', '#5C7CFF', '#FF8A3D', '#2EE668', '#E8E8E8', '#A0522D']
export const ehEtapaDoPlano = (x) => x?.plano === true

export function validarEtapa({ nome, data }) {
  if (!String(nome ?? '').trim()) return 'Dê um nome à etapa (ex.: Etapa 1).'
  if (data && !DATA.test(data)) return 'Data prevista inválida.'
  return null
}

// Próximo nome livre: "Etapa 3" se já há Etapa 1 e 2.
export function proximoNome(etapas) {
  const usados = new Set(etapas.map((e) => e.nome))
  let n = etapas.length + 1
  while (usados.has(`Etapa ${n}`)) n++
  return `Etapa ${n}`
}

// Uma peça fica numa etapa só: pôr numa tira das outras. → etapas novas (não muda as recebidas).
export function porNaEtapa(etapas, etapaId, guids) {
  const novos = new Set(guids)
  return etapas.map((e) => (e.id === etapaId ? { ...e, pecas: [...new Set([...e.pecas, ...guids])] } : { ...e, pecas: e.pecas.filter((g) => !novos.has(g)) }))
}

// Depois de dividir/cortar (ou voltar a inteira) a peça `guid`: onde estava a peça ou uma parte dela,
// passam a estar as partes novas (ou a peça inteira). partesNovas: [guid…] das partes, [] = voltou inteira.
export function trocarPecasDivididas(etapas, guid, partesNovas) {
  const daPeca = (g) => g === guid || guidDaPeca(g) === guid
  const novas = partesNovas.length ? partesNovas : [guid]
  return etapas.map((e) => (e.pecas.some(daPeca) ? { ...e, pecas: [...e.pecas.filter((g) => !daPeca(g)), ...novas] } : e))
}

// guid → etapa (para a cor no 3D).
export const etapaDasPecas = (etapas) => Object.fromEntries(etapas.flatMap((e) => e.pecas.map((g) => [g, e.id])))

// Resumo da etapa: peças, m³ (digitado ou IFC) e m³ por classe. volumeDe(guid), classeDe(guid) → "C30" | null.
export function resumoDaEtapa(etapa, volumeDe, classeDe) {
  const porClasse = {}
  let volume = 0
  let semVolume = 0
  for (const g of etapa.pecas) {
    const v = volumeDe(g)
    const c = classeDe(g) ?? 'Sem classe'
    if (v == null) { semVolume++; continue }
    volume += v
    porClasse[c] = (porClasse[c] ?? 0) + v
  }
  const r3 = (n) => Math.round(n * 1000) / 1000
  return {
    pecas: etapa.pecas.length, volume: r3(volume), semVolume,
    porClasse: Object.entries(porClasse).map(([classe, v]) => ({ classe, volume: r3(v) })).sort((a, b) => b.volume - a.volume),
  }
}

// A classe mais usada (pelo volume) da etapa: a sugestão para abrir a concretagem.
export const classeSugerida = (resumo) => resumo.porClasse.find((x) => x.classe !== 'Sem classe')?.classe ?? ''
