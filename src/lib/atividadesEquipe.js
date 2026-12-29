// Atividades dos funcionários no Carômetro (pedido do dono, 29/12): o que cada um está fazendo, desde quando, e o histórico.
// Puro: sem React, sem 3D, sem banco. Momentos são texto local 'AAAA-MM-DDTHH:MM' (momento), nunca UTC.
// Atividade: { id, funcionarioId, nome, funcao, data, inicio: 'HH:MM', fim: 'HH:MM' | null, pausas: [{ de, ate }], descricao, local,
//   localSugerido, frente, uid (tarefa do cronograma), pavimento, observacoes, guids, ponto }.
// Fica na linha 'funcionarios' do servidor, que quem só acompanha não lê (a do carômetro ele lê): observação de gente não vai para ele.
import { somarDias } from './datas.js'
import { inicioDaConcretagem } from './concretagem.js'
import { agoraLocal } from './qualidade.js'

export const momento = (data = new Date()) => agoraLocal(data).replace(' ', 'T')

// A borda da foto (legenda do dono).
export const SITUACOES_COLABORADOR = {
  andamento: { nome: 'Em andamento', cor: '#2EE668' },
  pausada: { nome: 'Pausada', cor: '#FFD33D' },
  sem: { nome: 'Sem atividade', cor: '#FF4D4D' },
  concluida: { nome: 'Concluída', cor: '#3DA5FF' },
}
export const MAXIMO_MIN = 16 * 60 // mais que isso é horário trocado ou término esquecido

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/
const DATA = /^\d{4}-\d{2}-\d{2}$/
const minutos = (m) => { const [a, me, d, h, mi] = m.split(/[-T:]/).map(Number); return Date.UTC(a, me - 1, d, h, mi) / 60000 }
const entre = (de, ate) => minutos(ate) - minutos(de)

// Começo e fim como momentos; término antes do início = virou a noite.
export function intervalo(a) {
  const ini = `${a.data}T${a.inicio}`
  return { ini, fim: a.fim ? `${a.fim < a.inicio ? somarDias(a.data, 1) : a.data}T${a.fim}` : null }
}
// Aberta há mais de 16 horas: esqueceram de lançar o término. Não conta como trabalhando nem soma horas.
export const semTermino = (a, agora) => !a.fim && entre(intervalo(a).ini, agora) > MAXIMO_MIN

export function situacaoDaAtividade(a, agora) {
  const { ini, fim } = intervalo(a)
  if (ini > agora) return 'programada'
  if (fim && fim <= agora) return 'concluida'
  return a.pausas?.some((p) => !p.ate) ? 'pausada' : 'andamento'
}
export const estaAberta = (a, agora) => ['andamento', 'pausada'].includes(situacaoDaAtividade(a, agora))

// Tempo de execução em minutos: do início ao término (ou até agora), menos as pausas.
export function minutosDaAtividade(a, agora) {
  const { ini, fim } = intervalo(a)
  const ate = fim && fim < agora ? fim : agora
  if (ate <= ini) return 0
  let total = entre(ini, ate)
  for (const p of a.pausas ?? []) {
    const de = p.de < ini ? ini : p.de, x = p.ate && p.ate < ate ? p.ate : ate
    if (x > de) total -= entre(de, x)
  }
  return Math.max(0, total)
}

// A situação da pessoa: a atividade aberta; senão a concretagem dela que já começou; senão a última concluída hoje.
// concretagem: a que a pôs no carômetro (ou null). → { situacao, atividade, minutos, doConcreto }
export function situacaoDoColaborador(funcionarioId, atividades, agora, concretagem = null) {
  const dela = atividades.filter((a) => a.funcionarioId === funcionarioId).sort((a, b) => intervalo(b).ini.localeCompare(intervalo(a).ini))
  const com = (situacao, a) => ({ situacao, atividade: a, minutos: a ? minutosDaAtividade(a, agora) : null, doConcreto: null })
  const aberta = dela.find((a) => estaAberta(a, agora) && !semTermino(a, agora))
  if (aberta) return com(situacaoDaAtividade(aberta, agora), aberta)
  const h = concretagem && !concretagem.finalizada ? inicioDaConcretagem(concretagem) : null
  if (h && `${concretagem.data}T${h}` <= agora) return { situacao: 'andamento', atividade: null, minutos: entre(`${concretagem.data}T${h}`, agora), doConcreto: { numero: concretagem.numero ?? null, inicio: h, data: concretagem.data } }
  const esquecida = dela.find((a) => semTermino(a, agora))
  if (esquecida) return com('sem', esquecida)
  const hoje = agora.slice(0, 10)
  const feita = dela.find((a) => { const { fim } = intervalo(a); return fim && fim <= agora && fim.slice(0, 10) === hoje })
  if (feita) return com('concluida', feita)
  return com('sem', dela.find((a) => situacaoDaAtividade(a, agora) === 'programada' && a.data === hoje) ?? null)
}

// Antes de gravar. outras: as atividades da obra. → frase do erro ou null.
export function validarAtividade(a, outras, agora) {
  if (!String(a.descricao ?? '').trim()) return 'Descreva a atividade.'
  if (!DATA.test(a.data ?? '')) return 'Informe a data da atividade.'
  if (!HORA.test(a.inicio ?? '')) return 'Informe o horário de início.'
  if (a.fim && !HORA.test(a.fim)) return 'Horário de término inválido.'
  const { ini, fim } = intervalo(a)
  if (fim && entre(ini, fim) > MAXIMO_MIN) return `Confira os horários: de ${a.inicio} a ${a.fim} daria ${textoDoTempo(entre(ini, fim))}.`
  for (const o of outras) {
    if (o.id === a.id || o.funcionarioId !== a.funcionarioId) continue
    const x = intervalo(o)
    // a aberta vai até onde se sabe: sem término, ocupa dali em diante
    if ((!x.fim || ini < x.fim) && (!fim || x.ini < fim)) {
      return !x.fim && x.ini <= agora ? `Já tem uma atividade aberta desde ${dataHora(x.ini)} ("${o.descricao}"): conclua essa antes.` : `Nesse horário já tem outra atividade: "${o.descricao}", ${o.inicio}${o.fim ? ` às ${o.fim}` : ''}.`
    }
  }
  return null
}
const dataHora = (m) => `${m.slice(8, 10)}/${m.slice(5, 7)} às ${m.slice(11, 16)}`

// O registro como vai ser guardado. Com o término, a pausa aberta fecha junto.
export function montarAtividade(atual, campos) {
  const texto = (v) => String(v ?? '').trim()
  const a = { ...atual, ...campos }
  const novo = {
    ...a, descricao: texto(a.descricao), local: texto(a.local), frente: texto(a.frente), observacoes: texto(a.observacoes), pavimento: texto(a.pavimento),
    fim: a.fim || null, pausas: a.pausas ?? [], guids: a.guids ?? [], ponto: a.ponto ?? null, uid: a.uid ?? null,
  }
  if (novo.fim && HORA.test(novo.inicio ?? '') && DATA.test(novo.data ?? '')) {
    const { fim } = intervalo(novo)
    novo.pausas = novo.pausas.filter((p) => p.de < fim).map((p) => (p.ate && p.ate <= fim ? p : { ...p, ate: fim }))
  }
  return novo
}

// Pausar, retomar e concluir agora. → os campos que mudam.
export function acaoNaAtividade(a, acao, agora) {
  const abertas = (a.pausas ?? []).some((p) => !p.ate)
  if (acao === 'pausar') return abertas ? {} : { pausas: [...(a.pausas ?? []), { de: agora, ate: null }] }
  if (acao === 'retomar') return { pausas: (a.pausas ?? []).map((p) => (p.ate ? p : { ...p, ate: agora })) }
  return { fim: agora.slice(11, 16) }
}

// Mudou de lugar no 3D: a atividade aberta vai junto. O local e a frente que a pessoa escreveu à mão ficam.
export function levarParaOLugar(a, lugar) {
  return {
    ...a, guids: lugar.guids ?? [], ponto: lugar.ponto ?? null, pavimento: lugar.pavimento ?? '',
    local: a.local && a.local !== a.localSugerido ? a.local : lugar.local ?? '', localSugerido: lugar.local ?? '',
    ...(a.frente && a.frente !== a.frenteSugerida ? {} : { frente: lugar.frente ?? '', uid: lugar.uid ?? null }), frenteSugerida: lugar.frente ?? '',
  }
}

// Histórico: por colaborador e por período (vazio = todos), a mais nova primeiro.
export const filtrarAtividades = (lista, { funcionarioId = '', de = '', ate = '' } = {}) => lista
  .filter((a) => (!funcionarioId || a.funcionarioId === funcionarioId) && (!de || a.data >= de) && (!ate || a.data <= ate))
  .sort((a, b) => intervalo(b).ini.localeCompare(intervalo(a).ini))

// Horas do período por pessoa, pavimento e frente. As sem término ficam fora da soma e são contadas à parte.
export function horasDoPeriodo(lista, agora) {
  const soma = { pessoa: new Map(), pavimento: new Map(), frente: new Map() }
  let total = 0, abertasDemais = 0
  for (const a of lista) {
    if (semTermino(a, agora)) { abertasDemais++; continue }
    const m = minutosDaAtividade(a, agora)
    total += m
    for (const [k, chave, nome] of [['pessoa', a.funcionarioId, a.nome], ['pavimento', a.pavimento || 'Sem pavimento', null], ['frente', a.frente || 'Sem frente de serviço', null]]) {
      const x = soma[k].get(chave) ?? { nome: nome ?? chave, minutos: 0, gente: new Set() }
      x.minutos += m; x.gente.add(a.funcionarioId)
      soma[k].set(chave, x)
    }
  }
  const emLista = (m) => [...m.values()].map((x) => ({ nome: x.nome, minutos: x.minutos, pessoas: x.gente.size })).sort((a, b) => b.minutos - a.minutos || a.nome.localeCompare(b.nome, 'pt-BR'))
  return { total, semTermino: abertasDemais, porPessoa: emLista(soma.pessoa), porPavimento: emLista(soma.pavimento), porFrente: emLista(soma.frente) }
}

// Distribuição de agora: colocados = [{ nome, pavimentos: [], frente, situacao }] → por pavimento e por frente, com quem está em cada.
export function distribuicaoAgora(colocados) {
  const juntar = (chavesDe) => {
    const m = new Map()
    for (const c of colocados) for (const k of chavesDe(c)) m.set(k, [...(m.get(k) ?? []), c])
    return [...m.entries()].map(([nome, gente]) => ({ nome, gente })).sort((a, b) => b.gente.length - a.gente.length || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))
  }
  return { porPavimento: juntar((c) => (c.pavimentos.length ? c.pavimentos : ['Fora das peças'])), porFrente: juntar((c) => [c.frente || 'Sem frente de serviço']) }
}

// Simulação 4D: quem trabalhou no dia da régua (com hora, quem estava lá naquele momento). Uma por pessoa, a última do dia.
export function equipeNaData(atividades, data, hora, agora) {
  const m = new Map()
  const instante = hora ? `${data}T${hora}` : null
  for (const a of [...atividades].sort((x, y) => intervalo(x).ini.localeCompare(intervalo(y).ini))) {
    const { ini, fim } = intervalo(a)
    if (ini > agora || semTermino(a, agora) && data !== a.data) continue
    if (instante ? ini > instante || (fim && fim <= instante) || (!fim && instante > agora) : data < a.data || data > (fim ?? ini).slice(0, 10)) continue
    m.set(a.funcionarioId, a)
  }
  return [...m.values()]
}

export function textoDoTempo(min) {
  if (min == null) return '—'
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`
}

// Deslocamentos possíveis, em rostos (de 1/4 em 1/4, até 5), do mais curto ao mais longo.
const VIZINHOS = Array.from({ length: 41 * 41 }, (_, k) => [(k % 41 - 20) / 4, (Math.floor(k / 41) - 20) / 4]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
// Rostos perto demais na tela: cada um no lugar livre mais próximo do seu ponto, sem tapar outro.
// Quem se afasta fica dentro do quadro ({ w, h, acima: altura do marcador acima do ponto }), se couber.
// pontos: [{ id, x, y }] em pixels; largura e altura do marcador. → { id: { dx, dy } }
export function afastarRostos(pontos, largura, altura, quadro = null) {
  const postos = [], saida = {}
  for (const p of pontos) {
    const perto = postos.filter((q) => Math.abs(p.x - q.x) < 6 * largura && Math.abs(p.y - q.y) < 6 * altura)
    const livre = ([i, j]) => perto.every((q) => Math.abs(p.x + i * largura - q.x) >= largura - 0.01 || Math.abs(p.y + j * altura - q.y) >= altura - 0.01)
    const noQuadro = ([i, j]) => !quadro || (!i && !j) || (p.x + i * largura >= largura / 2 && p.x + i * largura <= quadro.w - largura / 2 && p.y + j * altura >= quadro.acima && p.y + j * altura <= quadro.h)
    const [i, j] = VIZINHOS.find((v) => noQuadro(v) && livre(v)) ?? VIZINHOS.find(livre) ?? [0, 0], dx = i * largura, dy = j * altura
    postos.push({ x: p.x + dx, y: p.y + dy })
    saida[p.id] = { dx, dy }
  }
  return saida
}

// Largura do rosto do carômetro na tela, em pixels: o equivalente a 1,2 m da obra, de 24 (prédio inteiro) a 52 (de perto).
// metrosPorPixel: quanto da obra cabe num pixel, na distância dos rostos. O nome só aparece quando dá para ler.
export const ROSTO_COM_NOME = 40
export const tamanhoDoRosto = (metrosPorPixel) => Math.round(Math.min(52, Math.max(24, 1.2 / Math.max(metrosPorPixel, 1e-6))))
