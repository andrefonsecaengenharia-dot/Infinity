// Plano de concretagem: as etapas (Etapa 1, Etapa 2…) com as peças e as partes cortadas de cada uma,
// a data prevista, o m³ por classe e a ligação com a concretagem do dia, quando ela for aberta.
// Etapa: { id, plano: true, nome, data, pecas: [guid], concretagemId }. Puras: sem React, sem banco.
import { guidDaPeca } from './divisaoPecas.js'
import { situacaoProgramada, textoDaFalha } from './concretagem.js'
import { somarDias } from './datas.js'

const DATA = /^\d{4}-\d{2}-\d{2}$/
export const CORES_ETAPAS = ['#F5A524', '#B36BFF', '#00D1FF', '#FF5C8A', '#FFE14D', '#5C7CFF', '#FF8A3D', '#2EE668', '#7FFFD4', '#A0522D']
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

// ── Gestão do processo (ciclo de cada etapa): Planejar → Liberar → Concretar → Curar → Aceitar ──
// Liberação antes de concretar (checklist de verificação, como a FVS), programação do dia com a
// concreteira, cura e desforma depois, e o aceite pelo controle tecnológico. Referências: NBR 14931
// (execução), NBR 12655 (controle e aceite) e NBR 7212 (concreto dosado em central).

export const FASES = [
  { id: 'planejar', nome: 'Planejar' },
  { id: 'liberar', nome: 'Liberar' },
  { id: 'concretar', nome: 'Concretar' },
  { id: 'curar', nome: 'Curar e desformar' },
  { id: 'aceitar', nome: 'Aceitar' },
]

// Checklist de liberação: cada item 'ok' (conferido) ou 'na' (não se aplica). Só libera com todos marcados.
export const CHECKLIST_LIBERACAO = [
  { grupo: 'Fôrmas e escoramento', itens: [
    ['formas', 'Dimensões, níveis e prumo das fôrmas conferidos com o projeto'],
    ['estanque', 'Fôrmas limpas, estanques e com desmoldante'],
    ['escoras', 'Escoramento e travamento conferidos (espaçamento, contraventamento, apoio firme)'],
  ] },
  { grupo: 'Armadura', itens: [
    ['armadura', 'Bitolas, quantidades e espaçamentos conforme o projeto'],
    ['cobrimento', 'Cobrimento garantido com espaçadores'],
    ['arranques', 'Arranques, esperas e ancoragens no lugar'],
  ] },
  { grupo: 'Embutidos', itens: [
    ['instalacoes', 'Instalações elétricas e hidráulicas embutidas conferidas'],
    ['furos', 'Furos, passagens e insertos posicionados'],
  ] },
  { grupo: 'Logística do dia', itens: [
    ['pedido', 'Pedido confirmado com a concreteira (classe, slump, volume, horário e intervalo)'],
    ['lancamento', 'Bomba ou equipamento de lançamento confirmado'],
    ['equipe', 'Equipe, vibradores (com reserva) e ferramentas de acabamento no local'],
    ['cps', 'Moldagem dos corpos de prova programada (moldes, laboratório)'],
    ['clima', 'Previsão do tempo conferida (chuva, calor, vento) e lona à mão'],
    ['juntas', 'Juntas de concretagem definidas (onde parar)'],
  ] },
]
const ITENS = CHECKLIST_LIBERACAO.flatMap((g) => g.itens.map(([id]) => id))

export function pendenciasDaLiberacao(checklist) {
  return ITENS.filter((id) => !['ok', 'na'].includes(checklist?.[id]))
}

export function validarChecklist(checklist) {
  for (const [id, v] of Object.entries(checklist ?? {})) {
    if (!ITENS.includes(id)) return 'Item do checklist desconhecido.'
    if (v != null && v !== 'ok' && v !== 'na') return 'Marque o item como conferido ou não se aplica.'
  }
  return null
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/
// Programação do dia: hora de início, m³ por caminhão, ritmo de lançamento (m³/h), slump pedido.
export const PROGRAMACAO_PADRAO = { hora: '07:00', capacidade: 8, ritmo: 25, slump: 10 }
export function validarProgramacao(p) {
  if (p.hora && !HORA.test(p.hora)) return 'Hora de início inválida.'
  if (p.capacidade != null && !(p.capacidade > 0 && p.capacidade <= 15)) return 'Capacidade do caminhão: de 1 a 15 m³.'
  if (p.ritmo != null && !(p.ritmo > 0 && p.ritmo <= 200)) return 'Ritmo de lançamento: de 1 a 200 m³ por hora.'
  if (p.slump != null && !(p.slump > 0 && p.slump <= 30)) return 'Slump pedido: de 1 a 30 cm.'
  return null
}

const somarMin = (hora, min) => { const t = Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3)) + min; return t >= 24 * 60 ? null : `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }
// Quantos caminhões, de quanto em quanto tempo, quanto dura e quantos corpos de prova moldar
// (controle por amostragem total: um exemplar de 2 CPs por caminhão e por idade de rompimento).
export function programacaoDoDia(volume, prog = {}, idades = 4) {
  const p = { ...PROGRAMACAO_PADRAO, ...Object.fromEntries(Object.entries(prog ?? {}).filter(([, v]) => v != null && v !== '')) }
  if (!(volume > 0)) return null
  const caminhoes = Math.ceil(Math.round(volume * 1000) / 1000 / p.capacidade)
  const duracaoMin = Math.round((volume / p.ritmo) * 60)
  return {
    ...p, caminhoes, duracaoMin, intervaloMin: Math.round((p.capacidade / p.ritmo) * 60),
    fim: somarMin(p.hora, duracaoMin), cps: caminhoes * 2 * idades,
  }
}

// Prazos depois da concretagem (referência: confirmar com o projeto estrutural).
export const PRAZOS_PADRAO = { cura: 7, lateral: 3, escoras: 21 }
export function prazosDaEtapa(dataConcretagem, prazos = {}) {
  if (!dataConcretagem) return null
  const p = { ...PRAZOS_PADRAO, ...prazos }
  return { ...p, fimCura: somarDias(dataConcretagem, p.cura), desformaLateral: somarDias(dataConcretagem, p.lateral), retiradaEscoras: somarDias(dataConcretagem, p.escoras) }
}

// Fase atual da etapa. conc: a concretagem do dia ligada (ou null); aceite: 'aprovado' | 'reprovado' | 'aguardando' | 'sem_caminhao'.
export function faseDaEtapa(etapa, conc, aceite) {
  if (!etapa.liberadaEm) return etapa.programacao || Object.keys(etapa.checklist ?? {}).length ? 'liberar' : 'planejar'
  if (!conc || aceite === 'sem_caminhao') return 'concretar'
  if (!etapa.pos?.escorasEm) return 'curar'
  return 'aceitar'
}
// Situação para mostrar: em qual fase está e se fechou.
export function situacaoDaEtapa(etapa, conc, aceite, hoje = '') {
  const fase = faseDaEtapa(etapa, conc, aceite)
  const falhou = conc && textoDaFalha(conc, hoje)
  if (falhou) return { fase, texto: falhou, tom: 'critico' }
  if (aceite === 'reprovado') return { fase, texto: 'Concreto reprovado', tom: 'critico' }
  if (fase === 'aceitar' && aceite === 'aprovado') return { fase: 'fim', texto: 'Concluída e aceita', tom: 'ok' }
  return { fase, texto: { planejar: 'Planejando', liberar: 'Conferindo para liberar', concretar: 'Liberada para concretar', curar: 'Em cura / desforma', aceitar: 'Esperando o rompimento' }[fase], tom: fase === 'planejar' || fase === 'liberar' ? 'pendente' : 'andamento' }
}

// Prazos editáveis da etapa (dias): cura, desforma lateral e retirada das escoras.
export function validarPrazos(p) {
  for (const k of ['cura', 'lateral', 'escoras']) if (p?.[k] != null && !(Number.isInteger(p[k]) && p[k] >= 0 && p[k] <= 90)) return 'Prazos em dias inteiros, de 0 a 90.'
  return null
}
// Depois da concretagem: método e início da cura, e as datas em que desformou e tirou as escoras.
export const METODOS_CURA = ['Molhagem contínua', 'Manta ou sacaria úmida', "Lâmina d'água", 'Agente de cura (químico)', 'Lona plástica']
export function validarPos(p) {
  if (p?.curaMetodo && !METODOS_CURA.includes(p.curaMetodo)) return 'Escolha o método de cura da lista.'
  for (const k of ['curaInicio', 'lateralEm', 'escorasEm']) if (p?.[k] && !DATA.test(p[k])) return 'Data inválida.'
  if (p?.escorasEm && p?.curaInicio && p.escorasEm < p.curaInicio) return 'A retirada das escoras não pode ser antes do início da cura.'
  return null
}

// Avisos do plano para hoje. etapas com { etapa, conc, aceite, cpsVencidos }.
export function avisosDoPlano(lista, hoje) {
  const amanha = somarDias(hoje, 1)
  const avisos = []
  for (const { etapa, conc, aceite, cpsVencidos = 0 } of lista) {
    const n = etapa.nome
    const prog = conc ? situacaoProgramada(conc, hoje) : null
    if (prog === 'nao_realizada') continue // já justificada: nada a cobrar até programar outra data
    if (prog === 'sem_justificativa') { avisos.push({ tom: 'critico', texto: `${n}: concretagem programada para ${conc.data.split('-').reverse().join('/')} não aconteceu. Registre a justificativa, ou lance os caminhões se ela aconteceu.` }); continue }
    if (!etapa.liberadaEm && etapa.data && etapa.data <= amanha) avisos.push({ tom: 'critico', texto: `${n}: concretagem prevista para ${etapa.data < hoje ? 'uma data que já passou' : etapa.data === hoje ? 'hoje' : 'amanhã'} e ainda não liberada (${pendenciasDaLiberacao(etapa.checklist).length} itens do checklist).` })
    if (etapa.liberadaEm && !conc && etapa.data && etapa.data < hoje) avisos.push({ tom: 'atencao', texto: `${n}: liberada, mas a data prevista passou sem concretagem aberta.` })
    if (conc && aceite !== 'sem_caminhao' && !etapa.pos?.curaInicio) avisos.push({ tom: 'atencao', texto: `${n}: concretada em ${conc.data.split('-').reverse().join('/')} sem o início da cura registrado.` })
    const pr = conc ? prazosDaEtapa(conc.data, etapa.prazos) : null
    if (pr && !etapa.pos?.escorasEm && pr.retiradaEscoras <= hoje) avisos.push({ tom: 'info', texto: `${n}: prazo de retirada das escoras chegou (${pr.escoras} dias). Confirme com o projeto antes de retirar.` })
    if (cpsVencidos) avisos.push({ tom: 'atencao', texto: `${n}: ${cpsVencidos} ${cpsVencidos === 1 ? 'rompimento vencido' : 'rompimentos vencidos'} sem resultado.` })
    if (aceite === 'reprovado') avisos.push({ tom: 'critico', texto: `${n}: concreto abaixo do fck. Avise o projetista estrutural (avaliação, extração de testemunhos).` })
  }
  const peso = { critico: 0, atencao: 1, info: 2 }
  return avisos.sort((a, b) => peso[a.tom] - peso[b.tom])
}
