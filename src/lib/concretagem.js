// Concretagem do dia: um lançamento de concreto em várias peças (laje + vigas do andar, por exemplo),
// com a classe e o volume pedido à concreteira, e os caminhões que chegaram: nota fiscal, placa, lacre,
// classe da nota, m³, saída da usina, chegada, saída da obra, slump e os corpos de prova por idade.
// Daí saem: entregue × pedido × projeto (IFC ou digitado), tempo desde a usina (limite de 2h30),
// classe da nota diferente da pedida e a aprovação pelo fck aos 28 dias.
// Puras: sem React, sem banco.
import { esc, FOTO_VALIDA } from './html.js'
import { formatarPreco } from './formato.js'
import { classeDoValor } from './classeConcreto.js'
import { dataDoRompimento, IDADES_CP, resultadoDaIdade, situacaoDoCP, validarCaminhao } from './qualidadeConcreto.js'

const DATA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/
export const LIMITE_USINA_MIN = 150 // 2h30 da saída da usina até o fim da descarga
export const IDADE_ACEITE = 28 // idade de controle do fck

// "C30", "c 40", "30" → "C30"; vazio/inválido → null.
export function lerClasse(texto) {
  if (texto == null || String(texto).trim() === '') return null
  const t = String(texto).trim()
  return classeDoValor(/^\d{2,3}$/.test(t) ? `C${t}` : t)
}
export const fckDaClasse = (classe) => (classe ? Number(String(classe).slice(1)) : null)

// Uma concretagem é a que tem peças (os caminhões antigos, um por peça, têm `guid`).
export const ehConcretagemDoDia = (x) => Array.isArray(x?.pecas) && !x.plano // a etapa do plano também tem peças

// terminoPrevisto (pedido do dono, 10/12): dia previsto para acabar o serviço; não vem antes de `data` (início do serviço).
// cargaCaminhao: quantos m³ cada caminhão traz (o engenheiro informa); com ela, o nº de caminhões (`caminhoesDoPedido`).
export function validarConcretagem({ data, classe, pedidoM3, pecas, horaInicio = null, horaFim = null, terminoPrevisto = null, cargaCaminhao = null, fckSolicitado = null, finalizada = null, semPecas = false }) {
  if (finalizada && !DATA.test(finalizada)) return 'Data de finalização inválida.'
  if (fckSolicitado != null && !(fckSolicitado > 0 && fckSolicitado <= 150)) return 'fck solicitado: um número em MPa, maior que 0 e até 150 (ex.: 30).'
  if (cargaCaminhao != null && !(cargaCaminhao > 0 && cargaCaminhao <= 20)) return 'Carga de cada caminhão: um número em m³, maior que 0 e até 20 (ex.: 8).'
  if (!DATA.test(data ?? '')) return 'Escolha o dia da concretagem.'
  if (terminoPrevisto && !DATA.test(terminoPrevisto)) return 'Término previsto inválido.'
  if (terminoPrevisto && terminoPrevisto < data) return 'O término previsto não pode ser antes do início do serviço.'
  if (horaInicio && !HORA.test(horaInicio)) return 'Hora de início inválida (ex.: 07:00).'
  if (horaFim && !HORA.test(horaFim)) return 'Hora de término inválida (ex.: 12:30).'
  // classe opcional (pedido do dono, 10/12): vazia passa; escrita errada não
  if (String(classe ?? '').trim() && !lerClasse(classe)) return 'Classe do concreto inválida (ex.: C30).'
  if (pedidoM3 != null && !(pedidoM3 > 0 && pedidoM3 <= 5000)) return 'Volume pedido inválido: use um número em m³, como 42,5.'
  // semPecas: a concretagem do Plano nasce vazia e os elementos são alocados depois (pedido do dono, 10/12)
  if (!Array.isArray(pecas) || (!pecas.length && !semPecas)) return 'Escolha as peças da concretagem no 3D.'
  return null
}

// Nº de caminhões (pedido do dono, 10/12): volume solicitado (sem ele, o de projeto) ÷ carga de cada caminhão, para cima.
export function caminhoesDoPedido({ solicitado = null, projeto = null, carga = null }) {
  const v = solicitado > 0 ? solicitado : projeto
  if (!(v > 0) || !(carga > 0)) return null
  const n = Math.ceil(Math.round((v / carga) * 1000) / 1000)
  const ultimo = r3x(v - (n - 1) * carga) // o último leva o volume quebrado (pedido do dono, 10/12)
  const cargas = [...Array(n - 1).fill(carga), ultimo] // m³ de cada caminhão, na ordem de chegada
  return { volume: v, peloSolicitado: solicitado > 0, caminhoes: n, ultimo, cargas, cheios: cargas.filter((c) => c === carga).length }
}

// Vários concretos na mesma concretagem (pedido do dono, 22/12): cada pedido tem o fck e o volume solicitado.
// Concretagem antiga (um só) lê fckSolicitado e pedidoM3. O 1º pedido continua sendo o fckSolicitado.
export function pedidosDaConcretagem(conc) {
  if (Array.isArray(conc?.pedidos) && conc.pedidos.length) return conc.pedidos
  return conc?.fckSolicitado != null || conc?.pedidoM3 != null ? [{ fck: conc.fckSolicitado ?? null, m3: conc.pedidoM3 ?? null }] : []
}
export function validarPedidos(pedidos) {
  for (const [i, p] of pedidos.entries()) {
    if (i > 0 && p.fck == null) return `Concreto ${i + 1}: informe o fck solicitado.`
    if (p.fck != null && !(p.fck > 0 && p.fck <= 150)) return `Concreto ${i + 1}: fck em MPa, maior que 0 e até 150 (ex.: 30).`
    if (p.m3 != null && !(p.m3 > 0 && p.m3 <= 5000)) return `Concreto ${i + 1}: volume solicitado inválido (ex.: 42,5).`
  }
  const fcks = pedidos.map((p) => p.fck).filter((f) => f != null)
  if (new Set(fcks).size < fcks.length) return 'Há dois pedidos com o mesmo fck: junte os volumes numa linha só.'
  return null
}
// O 1º pedido vira fckSolicitado; o volume solicitado é a soma (os outros códigos leem esses dois).
export function resumoDosPedidos(pedidos) {
  const m3s = pedidos.map((p) => p.m3).filter((v) => v != null)
  return { fckSolicitado: pedidos[0]?.fck ?? null, pedidoM3: m3s.length ? r3x(m3s.reduce((s, v) => s + v, 0)) : null, pedidos: pedidos.length > 1 ? pedidos : null }
}
// De qual pedido o caminhão é: o escolhido no caminhão; sem escolha, o 1º.
export const fckDoCaminhao = (c, conc) => c?.fckPedido ?? conc?.fckSolicitado ?? null
// O fck que chegou na obra: o da nota fiscal (fck, senão classe, senão a classe acrescentada no caminhão); sem ele na
// nota, o do pedido, senão o da concretagem. O relatório e o custo do concreto usam o mesmo.
export function fckEntregue(c, conc) {
  const nota = c.fckNota ?? fckDaClasse(lerClasse(c.classeNota) ?? lerClasse(c.classeExtra))
  return { fck: nota ?? fckDoCaminhao(c, conc) ?? fckDaClasse(lerClasse(conc.classe)), daNota: nota != null }
}
// Volume de cada fck (pedido do dono, 23/12): solicitado × entregue × lançado. O entregue vai pelo fck que chegou, não
// pelo pedido marcado no caminhão; `outroPedido` são as notas cujo fck é o de outro pedido (marcação a conferir).
export function volumePorFck(conc) {
  const linhas = new Map()
  const linha = (fck) => linhas.get(fck) ?? linhas.set(fck, { fck, solicitado: null, entregue: 0, lancado: 0, notas: [], semFckNaNota: [], outroPedido: [] }).get(fck)
  const pedidos = pedidosDaConcretagem(conc)
  for (const p of pedidos) if (p.m3 != null || p.fck != null) linha(p.fck ?? fckDaClasse(lerClasse(conc.classe))).solicitado = p.m3
  for (const c of conc.caminhoes ?? []) {
    const { fck, daNota } = fckEntregue(c, conc)
    const l = linha(fck)
    l.entregue = r3x(l.entregue + (c.m3 ?? 0))
    l.lancado = r3x(l.lancado + distribuicaoDoCaminhao(c, conc).reduce((s, d) => s + d.m3, 0))
    l.notas.push(c.nf)
    if (!daNota) l.semFckNaNota.push(c.nf)
    const marcado = fckDoCaminhao(c, conc)
    if (marcado !== fck && pedidos.some((p) => p.fck === fck)) l.outroPedido.push({ nf: c.nf, marcado })
  }
  return [...linhas.values()].sort((a, b) => (a.fck ?? 0) - (b.fck ?? 0))
}

// Nº da próxima concretagem da obra: o maior nº já usado + 1 (nº com texto, como "12A", conta pelo número).
export function proximoNumeroConcretagem(lista) {
  const ns = (lista ?? []).map((c) => parseInt(String(c.numero ?? ''), 10)).filter(Number.isFinite)
  return String(ns.length ? Math.max(...ns) + 1 : 1)
}

// Início da descarga (pedido do dono, 21/12): opcional, entre a chegada e o fim da descarga.
export function problemaDoInicioDescarga(c, hora) {
  if (!hora) return null
  if (!HORA.test(hora)) return 'Hora de início da descarga inválida.'
  if (c.chegada && hora < c.chegada) return 'O início da descarga não pode ser antes da chegada na obra.'
  if (c.saida && hora > c.saida) return 'O início da descarga não pode ser depois do fim.'
  return null
}
export function validarCaminhaoDoDia(c, dataConcretagem) {
  if (!String(c.nf ?? '').trim()) return 'Informe o número da nota fiscal.'
  if (!(c.m3 > 0 && c.m3 <= 20)) return 'Informe os m³ do caminhão (maior que 0 e até 20).'
  if (c.classeExtra && !lerClasse(c.classeExtra)) return 'Classe acrescentada inválida (ex.: C35).'
  if (c.cps != null && !(Number.isInteger(c.cps) && c.cps >= 0 && c.cps <= 30)) return 'Corpos de prova moldados: número inteiro de 0 a 30.'
  if (c.classe && !lerClasse(c.classe)) return 'Classe da nota inválida (ex.: C30).'
  if (c.classeNota && !lerClasse(c.classeNota)) return 'Classe da nota fiscal inválida (ex.: C30).'
  if (c.fckNota != null && !(c.fckNota > 0 && c.fckNota <= 150)) return 'fck da nota fiscal: um número em MPa (ex.: 30).'
  if (c.usina && !HORA.test(c.usina)) return 'Hora de saída da usina inválida.'
  if (c.usina && c.chegada && HORA.test(c.chegada) && c.usina > c.chegada) return 'A saída da usina não pode ser depois da chegada na obra.'
  const base = validarCaminhao({ data: dataConcretagem, chegada: c.chegada, saida: c.saida, slump: c.slump })
  if (base) return base
  const descarga = problemaDoInicioDescarga(c, c.inicioDescarga)
  if (descarga) return descarga
  if (c.slumpTol != null && !(c.slumpTol >= 0 && c.slumpTol <= 10 && c.slumpTol < c.slump)) return 'Tolerância do abatimento (±): de 0 a 10 cm e menor que o abatimento da nota.'
  const ab = c.abatimentos ?? []
  if (!ab.length || ab[0] == null) return 'Informe o abatimento constatado no campo (cm).'
  if (ab.length > 3 || ab.some((x) => !(x > 0 && x <= 30))) return 'Abatimentos: até 3 medidas, cada uma maior que 0 e até 30 cm.'
  return null
}

// ── Programada e não aconteceu (pedido do dono, 18/12): fica registrada como não realizada, com justificativa ──
// conc.naoRealizadas: [{ data (a programada), motivo, justificativa, em, por }], da mais antiga para a mais nova.
// Programar outra data volta a concretagem ao normal e o registro fica no histórico.
export const MOTIVOS_NAO_REALIZADA = ['Chuva ou mau tempo', 'Concreteira não entregou', 'Serviço anterior não ficou pronto', 'Bomba ou equipamento com defeito', 'Falta de equipe', 'Mudança de projeto', 'Outro']
const aconteceu = (c) => Boolean(c.finalizada || c.caminhoes?.length)
export const foiNaoRealizada = (c) => !aconteceu(c) && c.naoRealizadas?.at(-1)?.data === c.data
// 'realizada' (finalizada ou com caminhão) | 'nao_realizada' | 'sem_justificativa' (a data passou e nada aconteceu) | 'programada'
export function situacaoProgramada(c, hoje) {
  if (aconteceu(c)) return 'realizada'
  if (foiNaoRealizada(c)) return 'nao_realizada'
  return c.data < hoje ? 'sem_justificativa' : 'programada'
}
const NOME_PROGRAMADA = { nao_realizada: 'NÃO REALIZADA', sem_justificativa: 'NÃO REALIZADA · falta a justificativa' }
// Texto da falha para a lista e os relatórios (null = não falhou).
export const textoDaFalha = (c, hoje) => NOME_PROGRAMADA[situacaoProgramada(c, hoje)] ?? null
// No próprio dia já dá para registrar; antes dele, é só mudar a data.
export const podeRegistrarNaoRealizada = (c, hoje) => c.data <= hoje && ['sem_justificativa', 'programada'].includes(situacaoProgramada(c, hoje))
export const problemaDaNovaData = (c, novaData) => (!DATA.test(novaData ?? '') ? 'Nova data inválida.' : novaData <= c.data ? 'A nova data precisa ser depois da data programada.' : null)
// Cada data que falhou e para quando foi remarcada (null = ainda sem nova data).
export const historicoNaoRealizada = (c) => (c.naoRealizadas ?? []).map((x, i, l) => ({ ...x, novaData: l[i + 1]?.data ?? (c.data > x.data ? c.data : null) }))
// Data vencida sem acontecer não se troca calada: primeiro a justificativa.
export const faltaJustificarAntesDeRemarcar = (c, novaData, hoje) => situacaoProgramada(c, hoje) === 'sem_justificativa' && novaData > c.data
export function validarNaoRealizada(conc, { motivo, justificativa, novaData = null }, hoje) {
  if (conc.finalizada) return 'Esta concretagem já foi finalizada: desfaça o término antes.'
  if (conc.caminhoes?.length) return 'Esta concretagem já tem caminhão lançado: ela aconteceu.'
  if (conc.data > hoje) return 'A data programada ainda não chegou: para adiar, mude a data no passo 1.'
  if (foiNaoRealizada(conc)) return 'Esta concretagem já está registrada como não realizada.'
  if (!MOTIVOS_NAO_REALIZADA.includes(motivo)) return 'Escolha o motivo.'
  if (String(justificativa ?? '').trim().length < 5) return 'Escreva a justificativa: por que a concretagem não aconteceu.'
  return novaData ? problemaDaNovaData(conc, novaData) : null
}

const minutos = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3))
// Da saída da usina ao fim da descarga (saída da obra; sem ela, a chegada). null sem a hora da usina.
// Duração da concretagem (pedido do dono, 10/12): do dia e hora de início ao dia e hora em que se apertou
// "Finalizar"; vale de um dia para o outro. ate = { dia, hora } conta até agora (relógio em tempo real).
export function duracaoDaConcretagem({ data, horaInicio, finalizada, horaFim }, ate = null) {
  const fimDia = ate?.dia ?? finalizada
  const fimHora = ate?.hora ?? horaFim
  if (!DATA.test(data ?? '') || !HORA.test(horaInicio ?? '') || !DATA.test(fimDia ?? '') || !HORA.test(fimHora ?? '')) return null
  const dias = Math.round((Date.UTC(...fimDia.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0))) - Date.UTC(...data.split('-').map((n, i) => Number(n) - (i === 1 ? 1 : 0)))) / 86400000)
  const min = dias * 1440 + minutos(fimHora) - minutos(horaInicio)
  return min >= 0 ? min : null
}

export function minutosDesdeUsina({ usina, chegada, saida }) {
  const fim = HORA.test(saida ?? '') ? saida : HORA.test(chegada ?? '') ? chegada : null
  if (!HORA.test(usina ?? '') || !fim) return null
  const m = minutos(fim) - minutos(usina)
  return m >= 0 ? m : null
}
export const textoMinutos = (m) => (m == null ? '—' : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`)

// Resultado do caminhão no controle: aos 28 dias (ou, sem ele, a primeira idade maior já rompida)
// ≥ fck → aprovado; abaixo → reprovado; sem rompimento de 28 dias ou mais → aguardando.
export function aceiteDoCaminhao(caminhao, fck) {
  const r = IDADES_CP.filter((i) => i >= IDADE_ACEITE)
    .map((idade) => ({ idade, mpa: resultadoDaIdade(caminhao.rompimentos?.find((x) => x.idade === idade)?.mpa) }))
    .find((x) => x.mpa != null)
  if (!r || !fck) return { situacao: 'aguardando', idade: null, mpa: null }
  return { situacao: r.mpa >= fck ? 'aprovado' : 'reprovado', idade: r.idade, mpa: r.mpa }
}

// ── Volume lançado em cada peça: um caminhão pode concretar várias peças (e uma peça, vários caminhões) ──
const r3x = (n) => Math.round(n * 1000) / 1000
// Distribuição do caminhão nas peças: a informada ou, se a concretagem tem uma peça só, o caminhão todo nela.
export function distribuicaoDoCaminhao(c, conc) {
  if (c.distribuicao?.length) return c.distribuicao
  if (c.nadaLancado) return [] // tiraram o último elemento dele: não volta sozinho para a peça única
  return conc.pecas?.length === 1 && c.m3 > 0 ? [{ guid: conc.pecas[0], m3: c.m3 }] : []
}
export function validarDistribuicao(dist, m3, pecas) {
  for (const d of dist ?? []) {
    if (!pecas.includes(d.guid)) return 'Peça fora desta concretagem.'
    if (!(d.m3 > 0 && d.m3 <= 20)) return 'Volume na peça: maior que 0 e até 20 m³.'
  }
  if (new Set((dist ?? []).map((d) => d.guid)).size !== (dist ?? []).length) return 'Peça repetida na distribuição.'
  const soma = r3x((dist ?? []).reduce((s, d) => s + d.m3, 0))
  if (m3 > 0 && soma > m3 + 0.0005) return `A soma lançada nas peças (${String(soma).replace('.', ',')} m³) passa do volume do caminhão (${String(m3).replace('.', ',')} m³).`
  return null
}
// Um caminhão em várias peças (pedido do dono, 09/12): lança um pouco em cada peça, até dar o volume da nota;
// o que sobra sem peça é saldo e vira perda quando o caminhão é marcado descarregado. Caminhão sem distribuição numa concretagem de várias peças fica de fora (não se sabe o saldo).
const usadoNoCaminhao = (c, conc) => r3x(distribuicaoDoCaminhao(c, conc).reduce((s, d) => s + d.m3, 0))
// Saldo: o que ainda não foi lançado em peça. Vira perda só quando o caminhão é marcado descarregado
// (pedido do dono, 10/12): antes disso o saldo pode ir para outra peça.
export function saldoDoCaminhao(c, conc) {
  const dist = distribuicaoDoCaminhao(c, conc)
  return dist.length && c.m3 > 0 ? Math.max(0, r3x(c.m3 - usadoNoCaminhao(c, conc))) : 0
}
// Saldo enquanto se digita o volume de cada peça (pedido do dono, 10/12): nota − soma digitada.
// distribuicao vazia = ainda nada indicado (null). Negativo = passou da nota.
export function saldoDaDigitacao(m3, distribuicao) {
  const lidos = (distribuicao ?? []).filter((d) => d.m3 > 0)
  if (!(m3 > 0) || !lidos.length) return null
  const soma = r3x(lidos.reduce((s, d) => s + d.m3, 0))
  return { soma, saldo: r3x(m3 - soma), zerou: r3x(m3 - soma) === 0 }
}
// Zerou (pedido do dono, 10/12): todo o volume da nota já foi lançado em peças; a tela avisa.
export function caminhaoZerou(c, conc) {
  return c.m3 > 0 && distribuicaoDoCaminhao(c, conc).length > 0 && saldoDoCaminhao(c, conc) === 0
}
// Lançar nos blocos (pedido do dono, 10/12): o caminhão vai sendo lançado bloco a bloco até esgotar.
// Saldo para lançar = nota − o que já foi para os blocos (também com nada lançado ainda); descarregado = 0.
export function saldoParaLancar(c, conc) {
  if (c.descarregado || !(c.m3 > 0)) return 0
  return Math.max(0, r3x(c.m3 - usadoNoCaminhao(c, conc)))
}
// Novo total do caminhão no bloco: o que ele já tinha lá + o lançado agora (o mesmo bloco pode receber de novo).
export function somarNoBloco(c, conc, guid, m3) {
  const atual = distribuicaoDoCaminhao(c, conc).find((d) => d.guid === guid)?.m3 ?? 0
  return r3x(atual + m3)
}
// Acompanhamento pelo elemento (pedido do dono, 10/12): os caminhões que ainda têm concreto para sair
// (de qualquer concretagem; o da concretagem do elemento primeiro) e os que já lançaram neste elemento.
export function caminhoesParaLancar(concs, concIdPrimeiro = null) {
  const out = []
  for (const conc of concs) for (const c of conc.caminhoes ?? []) {
    const saldo = saldoParaLancar(c, conc)
    if (saldo > 0) out.push({ concId: conc.id, camId: c.id, nf: c.nf, numero: c.numero || '', data: conc.data, m3: c.m3, saldo })
  }
  return out.sort((a, b) => (b.concId === concIdPrimeiro) - (a.concId === concIdPrimeiro) || b.data.localeCompare(a.data))
}
export function caminhoesNoElemento(concs, guid) {
  const out = []
  for (const conc of concs) for (const c of conc.caminhoes ?? []) {
    const d = distribuicaoDoCaminhao(c, conc).find((x) => x.guid === guid)
    if (d) out.push({ concId: conc.id, camId: c.id, nf: c.nf, numero: c.numero || '', m3: c.m3, noElemento: d.m3, saldo: saldoParaLancar(c, conc), descarregado: Boolean(c.descarregado) })
  }
  return out
}
const entre = (a, b) => (HORA.test(a ?? '') && HORA.test(b ?? '') ? (minutos(b) - minutos(a) + 1440) % 1440 : null)
// Início da concretagem para o Finalizar do Acompanhamento (pedido do dono, 10/12): a hora informada, senão a
// chegada do 1º caminhão.
export function inicioDaConcretagem(conc) {
  if (HORA.test(conc.horaInicio ?? '')) return conc.horaInicio
  return (conc.caminhoes ?? []).map((c) => c.chegada).filter((h) => HORA.test(h ?? '')).sort()[0] ?? null
}
// Finalizar com data e hora (pedido do dono, 17/12: concretagem retroativa). O que já vem preenchido: o término já
// informado; concretagem de hoje = agora; de dia passado = o dia dela, com a hora em branco (quem finaliza digita).
export function terminoSugerido(conc, agora) {
  if (conc.finalizada) return { dia: conc.finalizada, hora: conc.horaFim ?? '' }
  return conc.data < agora.dia ? { dia: conc.data, hora: conc.horaFim ?? '' } : agora
}
// Por que o término não vale, ou null. agora = { dia, hora }: término no futuro não existe.
export function problemaDoTermino(conc, { dia, hora }, agora) {
  if (!DATA.test(dia ?? '')) return 'Informe o dia do término.'
  if (!HORA.test(hora ?? '')) return 'Informe a hora do término.'
  const horaInicio = inicioDaConcretagem(conc)
  if (!horaInicio) return 'Falta a hora de início da concretagem.'
  if (dia > agora.dia || (dia === agora.dia && hora > agora.hora)) return 'O término não pode ser no futuro.'
  if (duracaoDaConcretagem({ data: conc.data, horaInicio, finalizada: dia, horaFim: hora }) == null) return 'O término não pode ser antes do início da concretagem.'
  return null
}
// Caminhão concluído (pedido do dono, 10/12): zerou = concluído sozinho; concluir sem zerar = o que sobrou é perda.
// A hora da conclusão vira o fim da descarga quando ele não foi informado (`saidaAuto` para desfazer igual).
export function concluirCaminhao(c, hora) {
  const fim = c.saida || !HORA.test(hora ?? '') ? {} : { saida: hora, saidaAuto: true }
  return { ...c, ...fim, descarregado: true, concluidoEm: HORA.test(hora ?? '') ? hora : c.concluidoEm ?? null }
}
export function desfazerConclusao(c) {
  const { descarregado: _d, concluidoEm: _c, saidaAuto, ...resto } = c
  if (saidaAuto) delete resto.saida
  return resto
}
// Caminhão a caminho (pedido do dono, 21/12): o que já se sabe dele antes de estar completo. Mora em conc.aCaminho, fora
// de conc.caminhoes, para não contar em volume, relatório nem finalização até ser registrado.
const TEXTOS_ACAMINHO = ['numero', 'nf', 'placa', 'classeNota', 'classeExtra']
const NUMEROS_ACAMINHO = ['m3', 'slump', 'slumpTol', 'fckNota', 'cps']
export function lerACaminho(k) {
  const horas = Object.fromEntries(['usina', 'chegada', 'inicioDescarga', 'saida'].map((c) => [c, k[c] || null]))
  if (Object.values(horas).some((h) => h && !HORA.test(h))) return { erro: 'Hora inválida.' }
  if (!horas.usina && !horas.chegada) return { erro: 'Informe a hora de saída da usina.' }
  if (horas.usina && horas.chegada && horas.usina > horas.chegada) return { erro: 'A saída da usina não pode ser depois da chegada na obra.' }
  const descarga = problemaDoInicioDescarga(horas, horas.inicioDescarga)
  if (descarga) return { erro: descarga }
  const num = (n) => (Number.isFinite(n) ? n : null)
  return {
    erro: null,
    caminhao: {
      ...horas, ...Object.fromEntries(TEXTOS_ACAMINHO.map((c) => [c, String(k[c] ?? '').trim()])), ...Object.fromEntries(NUMEROS_ACAMINHO.map((c) => [c, num(k[c])])),
      abatimentos: (k.abatimentos ?? []).filter(Number.isFinite), distribuicao: (k.distribuicao ?? []).filter((d) => d.m3 > 0),
    },
  }
}
// O que o caminhão está fazendo agora e desde que horas: { fase, desde } (desde null = já terminou).
export function faseDoCaminhao(c) {
  const t = temposDoCaminhao(c)
  if (t.fim || c.descarregado) return { fase: 'terminou', desde: null }
  if (t.inicio) return { fase: 'descarregando', desde: t.inicio }
  if (t.chegada && c.distribuicao?.length) return { fase: 'descarregando', desde: null } // lançou sem marcar o início
  return t.chegada ? { fase: 'na obra, esperando descarregar', desde: t.chegada } : { fase: 'a caminho da obra', desde: t.usina }
}
// Cronômetro: de "07:10" até agora → "23:14" ou "1:02:09". Hora ainda por vir (ou de ontem) → null.
export function tempoCorrido(desde, agora = new Date()) {
  if (!HORA.test(desde ?? '')) return null
  const s = ((agora.getHours() * 60 + agora.getMinutes() - minutos(desde) + 1440) % 1440) * 60 + agora.getSeconds()
  if (s >= 12 * 3600) return null
  const dois = (n) => String(n).padStart(2, '0')
  return s < 3600 ? `${dois(Math.floor(s / 60))}:${dois(s % 60)}` : `${Math.floor(s / 3600)}:${dois(Math.floor(s / 60) % 60)}:${dois(s % 60)}`
}
// Horários do caminhão: saída da usina → chegada na obra → início da descarga → fim do lançamento, com os tempos entre eles.
// Sem o início da descarga (caminhões antigos), a descarga conta da chegada.
export function temposDoCaminhao(c) {
  const fim = c.saida || null
  const inicio = c.inicioDescarga || null
  return { usina: c.usina || null, chegada: c.chegada || null, inicio, fim, trajeto: entre(c.usina, c.chegada), espera: entre(c.chegada, inicio), descarga: entre(inicio ?? c.chegada, fim), total: entre(c.usina || c.chegada, fim) }
}
export function perdaDoCaminhao(c, conc) {
  return c.descarregado && c.m3 > 0 ? Math.max(0, r3x(c.m3 - usadoNoCaminhao(c, conc))) : 0 // nada lançado = tudo perda
}
// O máximo que o caminhão pode ter neste elemento: a nota menos o que ele lançou nos outros.
const maximoNoElemento = (c, conc, guid) => r3x(c.m3 - distribuicaoDoCaminhao(c, conc).filter((d) => d.guid !== guid).reduce((s, d) => s + d.m3, 0))
// Lançar m³ do caminhão numa peça: troca o que já havia dela neste caminhão e não passa do volume da nota.
export function validarUsoDoCaminhao(c, conc, guid, m3) {
  if (c.descarregado) return `O caminhão (NF ${c.nf}) já foi marcado como descarregado: desfaça a marca para lançar mais.`
  if (!(m3 > 0 && m3 <= 20)) return 'Volume na peça: maior que 0 e até 20 m³.'
  const saldo = maximoNoElemento(c, conc, guid)
  if (m3 > saldo + 0.0005) return `O caminhão (NF ${c.nf}) só tem ${String(saldo).replace('.', ',')} m³ para lançar.`
  return null
}
// Alterar o que o caminhão já lançou num elemento (pedido do dono, 15/12): m3 = o volume certo; 0 tira o elemento.
// Vale também com o caminhão concluído: o que zerou e volta a ter sobra reabre (a sobra vai para outro elemento);
// o concluído com perda continua concluído e a perda muda; se passar a zerar, conclui. Não altera o que recebeu.
export function alterarNoElemento(c, conc, guid, m3, hora = null) {
  const dist = distribuicaoDoCaminhao(c, conc)
  if (!dist.some((d) => d.guid === guid)) return { erro: `O caminhão (NF ${c.nf}) não tem concreto lançado neste elemento.` }
  if (!(m3 >= 0 && m3 <= 20)) return { erro: 'Volume no elemento: de 0 a 20 m³.' }
  const max = maximoNoElemento(c, conc, guid)
  if (m3 > max + 0.0005) return { erro: `O caminhão (NF ${c.nf}) só tem ${String(max).replace('.', ',')} m³ para este elemento.` }
  const distribuicao = m3 > 0 ? dist.map((d) => (d.guid === guid ? { guid, m3 } : d)) : dist.filter((d) => d.guid !== guid)
  const zerava = caminhaoZerou(c, conc)
  const novo = { ...c, distribuicao, nadaLancado: !distribuicao.length }
  const zera = caminhaoZerou(novo, conc)
  if (zera && !c.descarregado) return { caminhao: concluirCaminhao(novo, hora) }
  if (!zera && zerava && c.descarregado) {
    // reabre mantendo o fim da descarga: corrigir o volume horas depois não muda a hora em que o caminhão descarregou
    const { descarregado: _d, concluidoEm: _c, ...aberto } = novo
    return { caminhao: aberto }
  }
  return { caminhao: novo }
}
// Por peça: m³ lançado e de quais caminhões (nota fiscal). semCaminhao = caminhão sem a parte distribuída.
export function lancadoPorPeca(conc, excetoCaminhao = null) {
  const m = {}
  let naoDistribuido = 0
  for (const c of conc.caminhoes ?? []) {
    if (c.id === excetoCaminhao) continue
    const dist = distribuicaoDoCaminhao(c, conc)
    for (const d of dist) {
      m[d.guid] ??= { m3: 0, caminhoes: [] }
      m[d.guid].m3 = r3x(m[d.guid].m3 + d.m3)
      m[d.guid].caminhoes.push(c.nf)
    }
    naoDistribuido = r3x(naoDistribuido + (c.m3 ?? 0) - dist.reduce((s, d) => s + d.m3, 0))
  }
  return { porPeca: m, naoDistribuido: Math.max(0, naoDistribuido) }
}
// Peças concretadas por mais de um caminhão (de qualquer concretagem): no 3D ficam em magenta.
export const COR_VARIOS_CAMINHOES = '#FF00FF'
export function pecasComVariosCaminhoes(concs) {
  const n = {}
  for (const conc of concs ?? []) for (const [g, l] of Object.entries(lancadoPorPeca(conc).porPeca)) n[g] = (n[g] ?? 0) + l.caminhoes.length
  return new Set(Object.keys(n).filter((g) => n[g] > 1))
}
// Lançamento concluído (pedido do dono, 10/12): o lançado na peça (somando as concretagens) chegou ao volume de
// projeto, com a mesma folga de 3% do IFC. Sem volume de projeto não dá para saber: fica de fora.
// No 3D a peça concluída fica na cor sólida de concreto.
export const COR_CONCRETO = '#D2CEC4'
export function pecasComLancamentoConcluido(concs, volumeDe = () => null) {
  const lancado = {}
  for (const conc of (concs ?? []).filter(ehConcretagemDoDia)) for (const [g, l] of Object.entries(lancadoPorPeca(conc).porPeca)) lancado[g] = r3x((lancado[g] ?? 0) + l.m3)
  return new Set(Object.keys(lancado).filter((g) => { const p = volumeDe(g); return p > 0 && lancado[g] >= p * (1 - TOLERANCIA_IFC) }))
}

// Dia em que a peça recebeu todo o concreto: o da última concretagem dela. concluidas: pecasComLancamentoConcluido.
export function diaDoConcretoCompleto(concs, concluidas) {
  const dias = {}
  for (const conc of (concs ?? []).filter(ehConcretagemDoDia)) for (const g of conc.pecas) if (concluidas.has(g) && (!dias[g] || conc.data > dias[g])) dias[g] = conc.data
  return dias
}

// O que foi informado na obra e diverge do IFC (pedido do dono, 08/12): volume digitado, volume lançado,
// classe digitada, classe da concretagem e classe acrescentada no caminhão.
// pecas: [{ guid, nome, volumeIfc, volumeDigitado, classeIfc, classeDigitada }]. Volume diverge acima de TOLERANCIA_IFC.
export const TOLERANCIA_IFC = 0.03
// Elemento com mais concreto que o projeto (pedido do dono, 10/12): m³ acima do projeto, só passada a folga de 3%; senão 0.
export function passouDoProjeto(lancado, projeto) {
  if (!(projeto > 0) || !(lancado > projeto * (1 + TOLERANCIA_IFC))) return 0
  return r3x(lancado - projeto)
}
const fmt = (n) => (Math.round(n * 1000) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const difVol = (a, b) => a != null && b > 0 && Math.abs(a - b) / b > TOLERANCIA_IFC
export function divergenciasComIfc(conc, pecas) {
  const { porPeca } = lancadoPorPeca(conc)
  const out = []
  for (const x of pecas) {
    const p = { ...x, nome: x.tipo ? `${x.tipo} · ${x.nome}` : x.nome }
    const lancado = porPeca[p.guid]?.m3
    if (difVol(p.volumeDigitado, p.volumeIfc)) out.push({ guid: p.guid, nome: p.nome, campo: 'Volume digitado', informado: `${fmt(p.volumeDigitado)} m³`, ifc: `${fmt(p.volumeIfc)} m³` })
    if (lancado && difVol(lancado, p.volumeIfc)) out.push({ guid: p.guid, nome: p.nome, campo: 'Volume lançado', informado: `${fmt(lancado)} m³`, ifc: `${fmt(p.volumeIfc)} m³` })
    if (p.classeDigitada && p.classeIfc && p.classeDigitada !== p.classeIfc) out.push({ guid: p.guid, nome: p.nome, campo: 'Classe digitada na peça', informado: p.classeDigitada, ifc: p.classeIfc })
    if (p.classeIfc && conc.classe && conc.classe !== p.classeIfc) out.push({ guid: p.guid, nome: p.nome, campo: 'Classe da concretagem', informado: conc.classe, ifc: p.classeIfc })
    for (const c of conc.caminhoes ?? []) {
      const ext = lerClasse(c.classeExtra)
      if (ext && p.classeIfc && ext !== p.classeIfc && distribuicaoDoCaminhao(c, conc).some((d) => d.guid === p.guid)) out.push({ guid: p.guid, nome: p.nome, campo: `Classe acrescentada (NF ${c.nf})`, informado: ext, ifc: p.classeIfc })
    }
  }
  return out
}

// Concretagens pelo nº (igual, sem diferenciar maiúscula nem espaços) ou pela data (AAAA-MM-DD), em ordem de nº e data.
export function concretagensPor(lista, { numero = '', data = '' } = {}) {
  const n = String(numero ?? '').trim().toLowerCase()
  return (lista ?? []).filter(ehConcretagemDoDia)
    .filter((c) => (!n || String(c.numero ?? '').trim().toLowerCase() === n) && (!data || c.data === data))
    .sort((a, b) => a.data.localeCompare(b.data) || (parseInt(a.numero, 10) || 0) - (parseInt(b.numero, 10) || 0))
}
// Todas as concretagens numa tabela (pedido do dono, 08/12): em ordem de nº ou de data, com período opcional e totais.
const numeroDe = (c) => parseInt(String(c.numero ?? ''), 10)
export function resumoDasConcretagens(lista, volumeDe = () => null, { ordem = 'numero', de = '', ate = '', hoje = '' } = {}) {
  const concs = (lista ?? []).filter(ehConcretagemDoDia).filter((c) => (!de || c.data >= de) && (!ate || c.data <= ate))
    .sort((a, b) => (ordem === 'data'
      ? a.data.localeCompare(b.data) || (numeroDe(a) || 0) - (numeroDe(b) || 0)
      : (Number.isFinite(numeroDe(a)) ? numeroDe(a) : Infinity) - (Number.isFinite(numeroDe(b)) ? numeroDe(b) : Infinity) || a.data.localeCompare(b.data)))
  const linhas = concs.map((c) => {
    const r = resumoDaConcretagem(c, volumeDe)
    const e = estatisticasDaConcretagem(c, volumeDe)
    return {
      id: c.id, numero: c.numero || '', data: c.data, titulo: c.titulo || `${c.pecas.length} peças`, classe: c.classe, pecas: c.pecas.length,
      caminhoes: r.caminhoes, cps: r.cps, pedido: r.pedido, nota: e.volumes.nota, descarregado: e.volumes.descarregado, projeto: e.volumes.projeto,
      difProjeto: e.volumes.difProjeto, difProjetoPct: e.volumes.difProjetoPct, duracao: e.tempos.total, m3PorHora: e.tempos.m3PorHora,
      acimaDoLimite: e.acimaDoLimite, alertas: r.alertas, situacao: r.situacao, falha: textoDaFalha(c, hoje),
    }
  })
  // o projeto do que não aconteceu não entra no total: seria comparado com um lançado que não existe
  const somaDe = (ls, k) => r3(ls.reduce((s, l) => s + (l[k] ?? 0), 0))
  const soma = (k) => somaDe(linhas, k)
  // cada data programada que falhou, também das já reprogramadas (pela data em que deveria ter sido)
  const naoRealizadas = (lista ?? []).filter(ehConcretagemDoDia).flatMap((c) => historicoNaoRealizada(c).map((x) => ({ ...x, numero: c.numero || '', titulo: c.titulo || `${c.pecas.length} peças` })))
    .filter((x) => (!de || x.data >= de) && (!ate || x.data <= ate)).sort((a, b) => a.data.localeCompare(b.data))
  const horas = linhas.reduce((s, l) => s + (l.m3PorHora ? l.descarregado / l.m3PorHora : 0), 0)
  const totais = {
    concretagens: linhas.length, caminhoes: soma('caminhoes'), cps: soma('cps'), nota: soma('nota'), descarregado: soma('descarregado'), projeto: somaDe(linhas.filter((l) => !l.falha), 'projeto'),
    naoRealizadas: linhas.filter((l) => l.falha).length,
    difProjeto: linhas.some((l) => l.difProjeto != null) ? soma('difProjeto') : null,
    m3PorHora: horas ? Math.round((linhas.filter((l) => l.m3PorHora).reduce((s, l) => s + l.descarregado, 0) / horas) * 10) / 10 : null,
    reprovadas: linhas.filter((l) => l.situacao === 'reprovado').length, acimaDoLimite: soma('acimaDoLimite'),
  }
  return { linhas, totais, naoRealizadas }
}
// Datas programadas que não aconteceram, com a justificativa (nos dois relatórios).
function tabelaNaoRealizadas(lista) {
  if (!lista.length) return ''
  return `<h2>Concretagens não realizadas</h2>
<table><thead><tr><th>Nº</th><th>Data programada</th><th>Etapa</th><th>Motivo</th><th>Justificativa</th><th>Nova data</th><th>Registrado por</th></tr></thead>
<tbody>${lista.map((x) => `<tr><td>${esc(x.numero || '—')}</td><td class="reprovado">${dataBr(x.data)}</td><td>${esc(x.titulo)}</td><td>${esc(x.motivo)}</td><td>${esc(x.justificativa)}</td><td>${dataBr(x.novaData)}</td><td>${esc(x.por ?? '—')}<br><small>em ${dataBr(x.em)}</small></td></tr>`).join('')}</tbody></table>`
}
// Gasto com concreto nos relatórios (pedido do dono, 23/12). gasto: o resultado de gastoDoPlano (custoConcreto.js); null =
// nenhum preço de concreto no orçamento, e o relatório sai sem valores.
const classesSemPreco = (gasto) => gasto.porClasse.filter((l) => l.semPrecoEntregue > 0 || l.semPrecoPrevisto > 0).map((l) => l.classe ?? 'sem classe')
const reaisDe = (v, m3, semPreco) => (!m3 ? '—' : semPreco >= m3 ? 'sem preço' : `${formatarPreco(v)}${semPreco > 0 ? ' *' : ''}`)
const cartaoDoGasto = (gasto) => (!gasto ? '' : `<div>Concreto a pagar (com a perda)<b>${reaisDe(gasto.total.gasto, gasto.total.entregue, gasto.total.semPrecoEntregue)}</b><small>previsto ${reaisDe(gasto.total.previsto, gasto.total.solicitado, gasto.total.semPrecoPrevisto)}${gasto.total.sobra > 0 ? ` · perda ${formatarPreco(gasto.total.sobra)}` : ''}</small></div>`)
const avisoSemPreco = (gasto) => { const faltam = gasto ? classesSemPreco(gasto) : []; return faltam.length ? `<p class="reprovado">⚠ Falta o preço por m³ de ${esc(faltam.join(', '))} no Orçamento: esse concreto está fora do gasto.</p>` : '' }
function tabelaDoGasto(gasto) {
  if (!gasto?.porClasse.length) return ''
  const preco = (l) => (l.preco == null ? 'sem preço' : formatarPreco(l.preco))
  const sobra = (l) => (l.sobraM3 > 0 ? `${num(l.sobraM3)} m³${l.sobra > 0 ? ` · ${formatarPreco(l.sobra)}` : ''}` : '—')
  const entregue = (l) => `<td class="n">${num(l.entregue)} m³</td><td class="n"><b>${reaisDe(l.gasto, l.entregue, l.semPrecoEntregue)}</b></td><td class="n">${sobra(l)}</td>`
  const pedido = (l) => `<td class="n">${num(l.solicitado)} m³</td><td class="n">${reaisDe(l.previsto, l.solicitado, l.semPrecoPrevisto)}</td>`
  const linhas = gasto.porClasse.map((l) => {
    const varios = l.slumps.length > 1
    return `<tr><td><b>${esc(l.classe ?? 'Sem classe')}</b></td><td>${varios ? 'todos' : l.slumps[0]?.slump ?? '—'}</td><td class="n">${preco(l)}${varios && l.preco != null ? ' <small>média</small>' : ''}</td>${pedido(l)}${entregue(l)}</tr>${varios
      ? l.slumps.map((s) => `<tr><td></td><td>${s.slump ?? 'sem slump'}</td><td class="n">${preco(s)}</td><td class="n">—</td><td class="n">—</td>${entregue(s)}</tr>`).join('') : ''}`
  }).join('')
  return `<h2>Gasto com concreto</h2>
<table><thead><tr><th>Classe</th><th>Slump</th><th class="n">R$ por m³</th><th class="n">Solicitado</th><th class="n">Custo previsto</th><th class="n">Entregue</th><th class="n">A pagar (com a perda)</th><th class="n">Perda incluída</th></tr></thead>
<tbody>${linhas}<tr><td colspan="3"><b>Total</b></td>${pedido(gasto.total)}${entregue(gasto.total)}</tr></tbody></table>
<p><small>A pagar = volume da nota de cada caminhão × o preço da classe e do slump dela. A perda (o que chegou e não foi lançado) já está dentro.</small></p>
${avisoSemPreco(gasto)}`
}
export function htmlResumoDasConcretagens({ obra, resumo, ordem, de = '', ate = '', geradoEm, gasto = null }) {
  const gastoDe = Object.fromEntries((gasto?.porConcretagem ?? []).map((l) => [l.id, l]))
  // Com mais de um concreto na concretagem, o custo de cada um embaixo do total (pedido do dono, 23/12).
  const tiposDe = (l) => (!l?.variosTipos ? [] : l.tipos.flatMap((t) => t.slumps.map((s) => `${[t.classe ?? 'Sem classe', s.slump].filter(Boolean).join(' ')}: ${num(s.entregue)} m³ · ${reaisDe(s.gasto, s.entregue, s.semPrecoEntregue)}`)))
  const celGasto = (l) => (gasto ? `<td class="n">${l ? reaisDe(l.gasto, l.entregue, l.semPrecoEntregue) : '—'}${tiposDe(l).map((t) => `<br><small>${esc(t)}</small>`).join('')}</td>` : '')
  const { linhas, totais: t, naoRealizadas = [] } = resumo
  const sinal = (n) => (n == null ? '—' : `${n > 0 ? '+' : ''}${num(n)}`)
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Concretagens - ${esc(obra)}</title>
<style>
@page { size: A4 landscape; margin: 12mm; } * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 11px/1.4 Arial, Helvetica, sans-serif; color: #111; margin: 0; }
header { border-bottom: 3px solid #0B3D1E; padding-bottom: 6px; display: flex; justify-content: space-between; align-items: flex-end; }
h1 { font-size: 17px; margin: 0; } .marca { font-size: 12px; letter-spacing: .3em; font-weight: bold; color: #0B3D1E; }
.cards { display: flex; gap: 8px; flex-wrap: wrap; margin: 10px 0; } .cards div { border: 1px solid #0B3D1E; border-radius: 6px; padding: 6px 10px; min-width: 110px; } .cards b { display: block; font-size: 15px; }
table { width: 100%; border-collapse: collapse; } th { background: #0B3D1E; color: #fff; text-align: left; padding: 4px 5px; font-size: 9px; text-transform: uppercase; }
td { border-bottom: 1px solid #ccc; padding: 4px 5px; vertical-align: top; } .n { text-align: right; white-space: nowrap; } tfoot td { font-weight: bold; border-top: 2px solid #0B3D1E; }
.aprovado { color: #0B7A3B; font-weight: bold; } .reprovado { color: #B3261E; font-weight: bold; } footer { margin-top: 14px; font-size: 9px; color: #555; }
</style></head><body>
<header><div><div class="marca">∞ INFINITY</div><h1>Concretagens da obra · por ${ordem === 'data' ? 'data' : 'nº'}</h1></div><div>${esc(obra)}<br>${de || ate ? `${de ? dataBr(de) : 'início'} a ${ate ? dataBr(ate) : 'hoje'}` : 'todo o período'}</div></header>
<div class="cards">
<div>Concretagens<b>${t.concretagens}</b><small>${t.caminhoes} caminhões · ${t.cps} CPs</small></div>
<div>Projeto<b>${num(t.projeto)} m³</b></div>
<div>Lançado<b>${num(t.descarregado)} m³</b><small>notas ${num(t.nota)} m³</small></div>
<div>Lançado − projeto<b>${sinal(t.difProjeto)} m³</b></div>
${cartaoDoGasto(gasto)}
<div>Produtividade média<b>${t.m3PorHora != null ? `${num(t.m3PorHora, 1)} m³/h` : '—'}</b></div>
<div>Acima de 2h30 da usina<b class="${t.acimaDoLimite ? 'reprovado' : 'aprovado'}">${t.acimaDoLimite}</b><small>caminhões</small></div>
<div>Reprovadas<b class="${t.reprovadas ? 'reprovado' : 'aprovado'}">${t.reprovadas}</b></div>
<div>Não realizadas<b class="${t.naoRealizadas ? 'reprovado' : 'aprovado'}">${t.naoRealizadas}</b></div>
</div>
<table><thead><tr><th>Nº</th><th>Data</th><th>Peças</th><th>Classe</th><th class="n">Caminhões</th><th class="n">CPs</th><th class="n">Pedido</th><th class="n">Notas</th><th class="n">Lançado</th><th class="n">Projeto</th><th class="n">Lançado − projeto</th><th class="n">Duração</th><th class="n">m³/h</th>${gasto ? '<th class="n">A pagar (com a perda)</th>' : ''}<th>Resultado</th></tr></thead>
<tbody>${linhas.map((l) => `<tr><td>${esc(l.numero || '—')}</td><td>${dataBr(l.data)}</td><td>${esc(l.titulo)} <small>(${l.pecas})</small></td><td>${esc(l.classe ?? '—')}</td><td class="n">${l.caminhoes}</td><td class="n">${l.cps}</td><td class="n">${num(l.pedido)}</td><td class="n">${num(l.nota)}</td><td class="n">${num(l.descarregado)}</td><td class="n">${num(l.projeto)}</td>
<td class="n">${sinal(l.difProjeto)}${l.difProjetoPct != null ? ` <small>(${l.difProjetoPct > 0 ? '+' : ''}${num(l.difProjetoPct, 1)}%)</small>` : ''}</td><td class="n">${textoMinutos(l.duracao)}</td><td class="n">${l.m3PorHora != null ? num(l.m3PorHora, 1) : '—'}</td>${celGasto(gastoDe[l.id])}<td class="${l.falha ? 'reprovado' : l.situacao}">${l.falha ?? (l.situacao === 'sem_caminhao' ? 'Sem caminhão' : NOME_ACEITE[l.situacao])}${l.alertas ? ` <small>⚠ ${l.alertas}</small>` : ''}</td></tr>`).join('') || '<tr><td colspan="15">Nenhuma concretagem no período.</td></tr>'}</tbody>
<tfoot><tr><td colspan="4">Total · ${t.concretagens} concretagens</td><td class="n">${t.caminhoes}</td><td class="n">${t.cps}</td><td></td><td class="n">${num(t.nota)}</td><td class="n">${num(t.descarregado)}</td><td class="n">${num(t.projeto)}</td><td class="n">${sinal(t.difProjeto)}</td><td></td><td class="n">${t.m3PorHora != null ? num(t.m3PorHora, 1) : '—'}</td>${celGasto(gasto?.total)}<td></td></tr></tfoot></table>
${avisoSemPreco(gasto)}
${tabelaNaoRealizadas(naoRealizadas)}
<footer>Gerado pelo Infinity em ${esc(geradoEm)}. Volumes em m³. Lançado = o descarregado nas peças (sem indicação, a nota inteira). Duração: da entrada da equipe (ou da 1ª chegada) ao fim da última descarga.</footer>
</body></html>`
}

// Vários relatórios num documento só (um por página): o cabeçalho do primeiro e o corpo de cada um.
export function juntarRelatorios(htmls) {
  if (htmls.length <= 1) return htmls[0] ?? ''
  const corpo = (h) => h.slice(h.indexOf('<body>') + 6, h.lastIndexOf('</body>'))
  const estilos = [...new Set(htmls.map((h) => h.match(/<style>[\s\S]*?<\/style>/)?.[0] ?? ''))].join('') // o estilo de cada tipo de relatório
  return `${htmls[0].slice(0, htmls[0].indexOf('</head>'))}${estilos.replace(htmls[0].match(/<style>[\s\S]*?<\/style>/)?.[0] ?? '', '')}</head><body>${htmls.map((h, i) => `<section${i ? ' style="break-before: page"' : ''}>${corpo(h)}</section>`).join('')}</body></html>`
}

// Linhas por elemento: projeto, lançado, diferença (lançado − projeto) e os caminhões.
export function volumesPorElemento(conc, volumeDe) {
  const { porPeca, naoDistribuido } = lancadoPorPeca(conc)
  const linhas = conc.pecas.map((guid) => {
    const projeto = volumeDe(guid) ?? null
    const lancado = porPeca[guid]?.m3 ?? 0
    return { guid, projeto, lancado, dif: projeto != null && lancado ? r3x(lancado - projeto) : null, falta: projeto != null ? Math.max(0, r3x(projeto - lancado)) : null, caminhoes: porPeca[guid]?.caminhoes ?? [] }
  })
  return { linhas, naoDistribuido }
}
// "Preencher na ordem": o caminhão enche as peças em sequência, cada uma até o volume de projeto que ainda falta
// (descontando os outros caminhões); a sobra vai para a última peça.
export function preencherNaOrdem(conc, caminhaoId, m3, volumeDe) {
  const { porPeca } = lancadoPorPeca(conc, caminhaoId)
  let resto = r3x(m3 ?? 0)
  const dist = []
  for (const guid of conc.pecas) {
    if (resto <= 0) break
    const falta = Math.max(0, r3x((volumeDe(guid) ?? 0) - (porPeca[guid]?.m3 ?? 0)))
    const vai = r3x(Math.min(falta, resto))
    if (vai > 0) { dist.push({ guid, m3: vai }); resto = r3x(resto - vai) }
  }
  if (resto > 0 && conc.pecas.length) {
    const ultima = dist.at(-1)?.guid ?? conc.pecas.at(-1)
    const d = dist.find((x) => x.guid === ultima)
    if (d) d.m3 = r3x(d.m3 + resto); else dist.push({ guid: ultima, m3: resto })
  }
  return dist
}

// Corpos de prova moldados por caminhão: o informado; sem ele, 2 por idade de rompimento.
export const CPS_PADRAO = 2 * IDADES_CP.length
export const cpsDoCaminhao = (c) => c.cps ?? CPS_PADRAO

// Tolerância do abatimento em relação ao slump pedido (NBR 7212): até 9 cm ±1; de 10 a 15 ±2; 16 ou mais ±3.
export const toleranciaAbatimento = (slump) => (slump < 10 ? 1 : slump < 16 ? 2 : 3)
// Faixa aceita do caminhão (pedido do dono, 18/12: "14 ± 2"): a tolerância da nota; sem ela, a da norma.
// { slump, tol, min, max, texto: '14 ± 2' } ou null sem slump.
const cm = (n) => String(r3x(n)).replace('.', ',')
export function faixaDoAbatimento({ slump, slumpTol = null }) {
  if (!(slump > 0)) return null
  const tol = slumpTol ?? toleranciaAbatimento(slump)
  return { slump, tol, min: r3x(slump - tol), max: r3x(slump + tol), texto: `${cm(slump)} ± ${cm(tol)}`, aceita: `${cm(slump - tol)} a ${cm(slump + tol)} cm` }
}
// Abatimentos medidos fora da tolerância: [{ n, valor }] (n = 1, 2 ou 3).
export function abatimentosForaDaTolerancia(c) {
  const faixa = faixaDoAbatimento(c)
  if (!faixa) return []
  return (c.abatimentos ?? []).map((valor, i) => ({ n: i + 1, valor })).filter((x) => x.valor != null && (x.valor > faixa.max + 1e-9 || x.valor < faixa.min - 1e-9))
}

// Avisos de um caminhão: passou do tempo, classe diferente da pedida, abatimento fora da tolerância.
// fckSolicitado (o do Plano) manda: nota com a classe pedida não é divergência, e fck abaixo dele avisa.
export function alertasDoCaminhao(c, classeConcretagem, fckSolicitado = null) {
  const a = []
  const m = minutosDesdeUsina(c)
  if (m != null && m > LIMITE_USINA_MIN) a.push(`${textoMinutos(m)} desde a usina (limite 2h30)`)
  // Classe e fck escritos na nota fiscal (pedido do dono, 09/12) contra a classe do concreto do projeto.
  const cl = lerClasse(c.classeNota ?? c.classe)
  const proj = lerClasse(classeConcretagem)
  if (cl && proj && cl !== proj && fckDaClasse(cl) !== fckSolicitado) a.push(`nota com ${cl}, projeto ${proj}`)
  const fckProj = fckDaClasse(proj)
  if (c.fckNota != null && c.fckNota < fckSolicitado) a.push(`fck da nota ${String(c.fckNota).replace('.', ',')} MPa abaixo do solicitado (${String(fckSolicitado).replace('.', ',')} MPa)`)
  else if (c.fckNota != null && fckProj && c.fckNota < fckProj) a.push(`fck da nota ${String(c.fckNota).replace('.', ',')} MPa abaixo do fck ${fckProj} MPa da classe ${proj}`)
  const ext = lerClasse(c.classeExtra)
  if (ext && ext !== (cl ?? lerClasse(classeConcretagem))) a.push(`classe acrescentada ${ext}, projeto ${cl ?? lerClasse(classeConcretagem)}`)
  for (const x of abatimentosForaDaTolerancia(c)) a.push(`${c.abatimentos.length > 1 ? `${x.n}º abatimento` : 'abatimento'} constatado ${cm(x.valor)} cm fora de ${faixaDoAbatimento(c).texto} cm (aceita ${faixaDoAbatimento(c).aceita})`)
  return a
}

const r3 = (n) => Math.round(n * 1000) / 1000
// volumeDe(guid) → m³ de projeto da peça (digitado ou IFC) ou null.
export function resumoDaConcretagem(conc, volumeDe) {
  const fck = fckDaClasse(lerClasse(conc.classe))
  const caminhoes = conc.caminhoes ?? []
  const entregue = r3(caminhoes.reduce((s, c) => s + (c.m3 ?? 0), 0))
  const vols = conc.pecas.map(volumeDe)
  const projeto = vols.some((v) => v != null) ? r3(vols.reduce((s, v) => s + (v ?? 0), 0)) : null
  const aceites = caminhoes.map((c) => aceiteDoCaminhao(c, c.fckPedido ?? fck)) // com vários pedidos, cada caminhão pelo fck do seu
  const situacao = !caminhoes.length ? 'sem_caminhao'
    : aceites.some((x) => x.situacao === 'reprovado') ? 'reprovado'
    : aceites.every((x) => x.situacao === 'aprovado') ? 'aprovado' : 'aguardando'
  return {
    fck, entregue, pedido: conc.pedidoM3 ?? null, projeto, semVolume: vols.filter((v) => v == null).length,
    sobraDoPedido: conc.pedidoM3 != null ? r3(conc.pedidoM3 - entregue) : null,
    difProjeto: projeto != null && caminhoes.length ? r3(entregue - projeto) : null,
    caminhoes: caminhoes.length, cps: caminhoes.reduce((s, c) => s + cpsDoCaminhao(c), 0), alertas: caminhoes.reduce((s, c) => s + alertasDoCaminhao(c, conc.classe, fckDoCaminhao(c, conc)).length, 0),
    situacao,
  }
}

// ── Indicadores para a gestão (pedido do dono, 08/12): volumes, tempos, trajeto e descarga por caminhão ──
// Horas no mesmo dia; uma passagem da meia-noite conta como dia seguinte (diferença sempre de 0 a 24 h).
const media = (xs) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null)
function extremos(lista, campo) {
  const v = lista.filter((x) => x[campo] != null)
  if (!v.length) return { melhor: null, pior: null, media: null }
  const ord = [...v].sort((a, b) => a[campo] - b[campo])
  return { melhor: ord[0], pior: ord.at(-1), media: media(v.map((x) => x[campo])) }
}
export function estatisticasDaConcretagem(conc, volumeDe = () => null) {
  const cams = [...(conc.caminhoes ?? [])].filter((c) => HORA.test(c.chegada ?? '')).sort((a, b) => a.chegada.localeCompare(b.chegada))
  const porCaminhao = cams.map((c, i) => {
    const dist = distribuicaoDoCaminhao(c, conc)
    const descarregado = dist.length ? r3(dist.reduce((s, d) => s + d.m3, 0)) : c.nadaLancado ? 0 : c.m3 ?? null
    return {
      ordem: i + 1, nf: c.nf, numero: c.numero || '', usina: c.usina || null, chegada: c.chegada, fim: c.saida || null, m3: c.m3 ?? null, descarregado, perda: !c.descarregado ? 0 : c.m3 != null && descarregado != null ? r3(Math.max(0, c.m3 - descarregado)) : null,
      trajeto: entre(c.usina, c.chegada), descarga: entre(c.chegada, c.saida), total: minutosDesdeUsina(c),
      // obra parada esperando este caminhão; chegou antes de o anterior terminar (fila) = 0
      esperaAnterior: i ? (((d) => (d == null ? null : d > 720 ? 0 : d))(entre(cams[i - 1].saida || cams[i - 1].chegada, c.chegada))) : null,
    }
  })
  const nota = r3(porCaminhao.reduce((s, c) => s + (c.m3 ?? 0), 0))
  const descarregado = r3(porCaminhao.reduce((s, c) => s + (c.descarregado ?? 0), 0))
  const vols = conc.pecas.map(volumeDe)
  const projeto = vols.some((v) => v != null) ? r3(vols.reduce((s, v) => s + (v ?? 0), 0)) : null
  const primeira = porCaminhao[0]?.chegada ?? null
  const ultimoFim = porCaminhao.map((c) => c.fim ?? c.chegada).reduce((m, h) => (m == null || entre(primeira, h) > entre(primeira, m) ? h : m), null)
  const lancamento = entre(primeira, ultimoFim)
  const inicio = HORA.test(conc.horaInicio ?? '') ? conc.horaInicio : primeira
  const intervalos = porCaminhao.slice(1).map((c, i) => ({ de: porCaminhao[i].chegada, ate: c.chegada, minutos: entre(porCaminhao[i].chegada, c.chegada), nf: c.nf }))
  return {
    volumes: {
      projeto, nota, descarregado,
      difProjeto: projeto != null && descarregado ? r3(descarregado - projeto) : null,
      difProjetoPct: projeto && descarregado ? Math.round(((descarregado - projeto) / projeto) * 1000) / 10 : null,
      naoDescarregado: r3(porCaminhao.reduce((s, c) => s + (c.perda ?? 0), 0)), // perda: sobra dos caminhões marcados descarregados
      perdaPct: nota ? Math.round((porCaminhao.reduce((s, c) => s + (c.perda ?? 0), 0) / nota) * 1000) / 10 : null,
    },
    tempos: {
      inicioEquipe: conc.horaInicio || null, primeiraChegada: primeira, ultimoFim,
      esperaInicial: conc.horaInicio && primeira ? entre(conc.horaInicio, primeira) : null, // equipe em campo sem concreto
      // término informado no Plano ganha do fim da última descarga
      termino: conc.horaFim || ultimoFim, lancamento, total: inicio && (conc.horaFim || ultimoFim) ? entre(inicio, conc.horaFim || ultimoFim) : null,
      m3PorHora: lancamento ? Math.round((descarregado / (lancamento / 60)) * 10) / 10 : null,
      paradas: r3(porCaminhao.reduce((s, c) => s + (c.esperaAnterior ?? 0), 0)),
    },
    porCaminhao,
    trajeto: extremos(porCaminhao, 'trajeto'), descarga: extremos(porCaminhao, 'descarga'), totalUsina: extremos(porCaminhao, 'total'),
    acimaDoLimite: porCaminhao.filter((c) => c.total != null && c.total > LIMITE_USINA_MIN).length,
    intervalo: { media: media(intervalos.map((x) => x.minutos).filter((x) => x != null)), maior: [...intervalos].sort((a, b) => b.minutos - a.minutos)[0] ?? null },
    maiorEspera: [...porCaminhao].filter((c) => c.esperaAnterior != null).sort((a, b) => b.esperaAnterior - a.esperaAnterior)[0] ?? null,
  }
}

// Linha do tempo em SVG (sem biblioteca): por caminhão, trajeto (usina → obra, cinza) e descarga (chegada → fim, verde).
export function graficoLinhaDoTempo(est) {
  const linhas = est.porCaminhao
  if (!linhas.length) return ''
  // começo da régua: o mais cedo entre o início da equipe e as saídas da usina (até 12 h antes da 1ª chegada)
  const ini = [est.tempos.inicioEquipe, ...linhas.map((c) => c.usina)].filter((h) => HORA.test(h ?? '') && entre(h, linhas[0].chegada) < 720)
    .reduce((m, h) => (entre(h, linhas[0].chegada) > entre(m, linhas[0].chegada) ? h : m), linhas[0].chegada)
  const fimTotal = Math.max(...linhas.map((c) => entre(ini, c.fim ?? c.chegada))) || 60
  const W = 900, E = 110, A = 18, H = linhas.length * A + 30
  const x = (h) => E + (entre(ini, h) / fimTotal) * (W - E - 10)
  const marcas = []
  for (let m = 0; m <= fimTotal; m += fimTotal > 360 ? 60 : 30) {
    const t = (minutos(ini) + m) % 1440
    marcas.push(`<line x1="${E + (m / fimTotal) * (W - E - 10)}" y1="0" x2="${E + (m / fimTotal) * (W - E - 10)}" y2="${H - 18}" stroke="#ddd"/><text x="${E + (m / fimTotal) * (W - E - 10)}" y="${H - 6}" font-size="9" text-anchor="middle">${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}</text>`)
  }
  const barras = linhas.map((c, i) => {
    const y = i * A + 4
    const traj = c.usina && c.trajeto != null ? `<rect x="${x(c.usina)}" y="${y + 5}" width="${Math.max(1, x(c.chegada) - x(c.usina))}" height="4" fill="#9AA5A0"/>` : ''
    const desc = c.fim ? `<rect x="${x(c.chegada)}" y="${y}" width="${Math.max(2, x(c.fim) - x(c.chegada))}" height="14" rx="2" fill="#0B7A3B"/>` : `<rect x="${x(c.chegada)}" y="${y}" width="3" height="14" fill="#0B7A3B"/>`
    return `<text x="0" y="${y + 11}" font-size="9">${c.ordem}. NF ${esc(c.nf)}</text>${traj}${desc}`
  }).join('')
  const equipe = HORA.test(est.tempos.inicioEquipe ?? '') && entre(est.tempos.inicioEquipe, linhas[0].chegada) < 720 ? `<line x1="${x(est.tempos.inicioEquipe)}" y1="0" x2="${x(est.tempos.inicioEquipe)}" y2="${H - 18}" stroke="#B3261E" stroke-dasharray="3 2"/>` : ''
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Linha do tempo dos caminhões">${marcas.join('')}${equipe}${barras}</svg>`
}

// Situação de cada peça pelas concretagens do dia: { guid: 'concretada' | 'aprovado' | 'reprovado' }.
// Peça em mais de uma concretagem: reprovado ganha, depois concretada (falta resultado), depois aprovado.
export function situacaoDasPecasConcretadas(concretagens, volumeDe = () => null) {
  const peso = { reprovado: 3, concretada: 2, aprovado: 1 }
  const m = {}
  for (const c of concretagens.filter(ehConcretagemDoDia)) {
    if (!c.caminhoes?.length) continue
    const s = resumoDaConcretagem(c, volumeDe).situacao
    const da = s === 'reprovado' ? 'reprovado' : s === 'aprovado' ? 'aprovado' : 'concretada'
    for (const g of c.pecas) if (!m[g] || peso[da] > peso[m[g]]) m[g] = da
  }
  return m
}

const num = (n, casas = 3) => (n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }))
const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')
const NOME_CP = { rompido: 'Rompido', vencido: 'Vencido', hoje: 'Romper hoje', aguardando: 'Aguardando' }
const NOME_ACEITE = { aprovado: 'Aprovado', reprovado: 'Reprovado', aguardando: 'Aguardando 28 dias' }

// Quadro do topo do relatório (pedido do dono, 17/12): classe do IFC × solicitada, volume dos elementos × solicitado e
// o volume lançado. Perda total (pedido do dono, 18/12) = só o que chegou e não foi lançado em nenhum elemento; o lançado
// a mais que o IFC aparece no volume lançado, não é perda. Sem caminhão: perda null.
// Classe solicitada: o fck pedido; sem ele, a das notas fiscais.
export function quadroDaConcretagem(conc, pecas, resumo) {
  const unicas = (xs) => [...new Set(xs.filter(Boolean))].sort()
  const notas = unicas((conc.caminhoes ?? []).map((c) => lerClasse(c.classeNota)))
  const lancado = r3(Object.values(lancadoPorPeca(conc).porPeca).reduce((v, l) => v + l.m3, 0))
  const perda = Math.max(0, r3(resumo.entregue - lancado))
  return {
    classesIfc: unicas(pecas.map((p) => lerClasse(p.classeIfc))), semClasseIfc: pecas.filter((p) => !lerClasse(p.classeIfc)).length,
    classesSolicitadas: conc.fckSolicitado ? pedidosDaConcretagem(conc).filter((p) => p.fck != null).map((p) => `C${String(p.fck).replace('.', ',')}`) : notas, pelaNota: !conc.fckSolicitado && notas.length > 0,
    porFck: volumePorFck(conc),
    volumeIfc: resumo.projeto, semVolume: resumo.semVolume, solicitado: resumo.pedido, entregue: resumo.entregue,
    lancado, difIfc: resumo.projeto > 0 && lancado ? r3(lancado - resumo.projeto) : null,
    perda: resumo.entregue > 0 ? { total: perda, pct: Math.round((perda / resumo.entregue) * 1000) / 10, abertos: (conc.caminhoes ?? []).filter((c) => !c.descarregado && saldoParaLancar(c, conc) > 0).length } : null,
  }
}

// Relatório imprimível da concretagem. pecas: [{ tipo, nome, andar, volume }]; foto: data URL da imagem 3D.
export function htmlRelatorioConcretagem({ obra, conc, pecas, resumo, foto = null, hoje, geradoEm, gasto = null }) {
  const { porPeca, naoDistribuido } = lancadoPorPeca(conc)
  const diverg = divergenciasComIfc(conc, pecas)
  const comDiverg = new Set(diverg.map((d) => d.guid))
  const volPeca = Object.fromEntries(pecas.map((p) => [p.guid, p.volume]))
  const est = estatisticasDaConcretagem(conc, (g) => volPeca[g] ?? null)
  const q = quadroDaConcretagem(conc, pecas, resumo)
  const nomeFck = (fck) => (fck == null ? 'fck não informado' : `fck ${String(fck).replace('.', ',')}`)
  const entregues = q.porFck.filter((l) => l.notas.length)
  const semNaNota = entregues.flatMap((l) => l.semFckNaNota)
  const difFck = (l) => { const d = l.solicitado == null ? null : r3(l.entregue - l.solicitado); return d == null ? '—' : `${d > 0 ? '+' : ''}${num(d)} m³` }
  const tabelaFck = !entregues.length ? '' : `<h2>Volume entregue na obra por fck</h2>
<table><thead><tr><th>Concreto</th><th class="n">Solicitado</th><th class="n">Entregue</th><th class="n">Entregue − solicitado</th><th class="n">Lançado</th><th class="n">Caminhões</th><th>Notas fiscais</th></tr></thead>
<tbody>${q.porFck.map((l) => `<tr><td><b>${nomeFck(l.fck)}${l.fck == null ? '' : ' MPa'}</b></td><td class="n">${l.solicitado == null ? '—' : `${num(l.solicitado)} m³`}</td><td class="n"><b>${num(l.entregue)} m³</b></td><td class="n">${difFck(l)}</td><td class="n">${num(l.lancado)} m³</td><td class="n">${l.notas.length}</td><td>${esc(l.notas.join(', ') || '—')}</td></tr>`).join('')}
<tr><td><b>Total</b></td><td class="n">${q.solicitado == null ? '—' : `${num(q.solicitado)} m³`}</td><td class="n"><b>${num(q.entregue)} m³</b></td><td class="n">${difFck(q)}</td><td class="n">${num(q.lancado)} m³</td><td class="n">${resumo.caminhoes}</td><td></td></tr></tbody></table>
<p><small>O fck é o da nota fiscal de cada caminhão.${semNaNota.length ? ` Sem fck na nota (vale o do pedido): NF ${esc(semNaNota.join(', '))}.` : ''}</small></p>
${q.porFck.flatMap((l) => l.outroPedido.map((o) => `<p class="alerta">⚠ NF ${esc(o.nf)}: a nota é ${nomeFck(l.fck)}, mas o caminhão está marcado no pedido de ${nomeFck(o.marcado)}. Confira no cartão do caminhão (✎ Corrigir).</p>`)).join('')}`
  const classeDifere = q.classesIfc.length > 0 && q.classesSolicitadas.some((c) => !q.classesIfc.includes(c))
  const tm = textoMinutos
  const quem = (c, campo) => (c ? `${tm(c[campo])} <small>NF ${esc(c.nf)}${c.numero ? ` (nº ${esc(c.numero)})` : ''} · chegou ${esc(c.chegada)}</small>` : '—')
  const sinal = (n, un) => (n == null ? '—' : `${n > 0 ? '+' : ''}${num(n, un === '%' ? 1 : 3)} ${un}`)
  const marca = (c, campo, ext) => (ext.melhor && c[campo] === ext.melhor[campo] && ext.melhor !== ext.pior ? ' class="aprovado"' : ext.pior && c[campo] === ext.pior[campo] && ext.melhor !== ext.pior ? ' class="reprovado"' : '')
  const indicadores = !est.porCaminhao.length ? '' : `<h2>Indicadores da concretagem</h2>
<div class="cards">
<div>Projeto × lançado<b>${sinal(est.volumes.difProjeto, 'm³')}</b><small>${num(est.volumes.projeto)} projeto · ${num(est.volumes.descarregado)} lançado (${sinal(est.volumes.difProjetoPct, '%')})</small></div>
<div>Sobra dos caminhões concluídos<b>${num(est.volumes.naoDescarregado)} m³</b><small>${est.volumes.perdaPct != null ? `${num(est.volumes.perdaPct, 1)}% ` : ''}de ${num(est.volumes.nota)} m³ das notas · já contada na perda total</small></div>
<div>Duração total<b>${tm(est.tempos.total)}</b><small>${esc(est.tempos.inicioEquipe ?? est.tempos.primeiraChegada)} → ${esc(est.tempos.termino ?? '—')}</small></div>
<div>Lançamento<b>${tm(est.tempos.lancamento)}</b><small>1ª chegada ${esc(est.tempos.primeiraChegada)} → fim ${esc(est.tempos.ultimoFim ?? '—')}</small></div>
<div>Produtividade<b>${est.tempos.m3PorHora != null ? `${num(est.tempos.m3PorHora, 1)} m³/h` : '—'}</b><small>lançado ÷ tempo de lançamento</small></div>
${est.tempos.esperaInicial != null ? `<div>Equipe esperando o 1º caminhão<b>${tm(est.tempos.esperaInicial)}</b><small>início ${esc(est.tempos.inicioEquipe)} · chegada ${esc(est.tempos.primeiraChegada)}</small></div>` : ''}
<div>Obra parada entre caminhões<b>${tm(est.tempos.paradas)}</b><small>${est.maiorEspera ? `maior: ${tm(est.maiorEspera.esperaAnterior)} antes da NF ${esc(est.maiorEspera.nf)} (${esc(est.maiorEspera.chegada)})` : 'sem espera'}</small></div>
<div>Intervalo entre chegadas<b>${tm(est.intervalo.media)}</b><small>${est.intervalo.maior ? `maior ${tm(est.intervalo.maior.minutos)} (${esc(est.intervalo.maior.de)} → ${esc(est.intervalo.maior.ate)})` : 'média'}</small></div>
<div>Acima de 2h30 da usina<b class="${est.acimaDoLimite ? 'reprovado' : 'aprovado'}">${est.acimaDoLimite} de ${est.porCaminhao.length}</b><small>caminhões</small></div>
</div>
<table style="margin-top:8px"><thead><tr><th></th><th>Melhor</th><th>Pior</th><th>Média</th></tr></thead><tbody>
<tr><td>Trajeto (usina → obra)</td><td>${quem(est.trajeto.melhor, 'trajeto')}</td><td>${quem(est.trajeto.pior, 'trajeto')}</td><td>${tm(est.trajeto.media)}</td></tr>
<tr><td>Descarga (chegada → fim)</td><td>${quem(est.descarga.melhor, 'descarga')}</td><td>${quem(est.descarga.pior, 'descarga')}</td><td>${tm(est.descarga.media)}</td></tr>
<tr><td>Usina → fim da descarga</td><td>${quem(est.totalUsina.melhor, 'total')}</td><td>${quem(est.totalUsina.pior, 'total')}</td><td>${tm(est.totalUsina.media)}</td></tr>
</tbody></table>
<h2>Linha do tempo dos caminhões</h2>
${graficoLinhaDoTempo(est)}
<p><small>Cinza: trajeto da usina à obra. Verde: descarga (chegada → fim). Tracejado vermelho: a equipe entra em campo.</small></p>
<h2>Tempos por caminhão</h2>
<table><thead><tr><th>#</th><th>NF</th><th>Usina</th><th>Chegada</th><th>Fim</th><th class="n">Trajeto</th><th class="n">Descarga</th><th class="n">Usina → fim</th><th class="n">Obra parada antes</th><th class="n">Nota</th><th class="n">Lançado</th><th class="n">Perda</th></tr></thead>
<tbody>${est.porCaminhao.map((c) => `<tr><td>${c.ordem}</td><td>${esc(c.nf)}${c.numero ? ` <small>(nº ${esc(c.numero)})</small>` : ''}</td><td>${esc(c.usina ?? '—')}</td><td>${esc(c.chegada)}</td><td>${esc(c.fim ?? '—')}</td>
<td class="n"><span${marca(c, 'trajeto', est.trajeto)}>${tm(c.trajeto)}</span></td><td class="n"><span${marca(c, 'descarga', est.descarga)}>${tm(c.descarga)}</span></td><td class="n${c.total > LIMITE_USINA_MIN ? ' reprovado' : ''}">${tm(c.total)}</td><td class="n">${tm(c.esperaAnterior)}</td><td class="n">${num(c.m3)} m³</td><td class="n">${num(c.descarregado)} m³</td><td class="n${c.perda > 0 ? ' reprovado' : ''}">${num(c.perda)} m³</td></tr>`).join('')}</tbody></table>
<p><small>Verde: melhor tempo; vermelho: pior tempo ou acima de 2h30 da usina.</small></p>`
  const lista = [...(conc.caminhoes ?? [])].sort((a, b) => (a.chegada ?? '').localeCompare(b.chegada ?? ''))
  const linhaCam = (c, i) => {
    const ac = aceiteDoCaminhao(c, c.fckPedido ?? resumo.fck)
    const al = alertasDoCaminhao(c, conc.classe, fckDoCaminhao(c, conc))
    return `<tr><td>${i + 1}</td><td>${esc(c.numero || '—')}</td><td>${esc(c.nf)}</td><td>${esc(c.placa || '—')}</td><td>${esc(lerClasse(c.classeNota ?? c.classe) ?? lerClasse(conc.classe) ?? '—')}${lerClasse(c.classeExtra) ? ` + ${esc(lerClasse(c.classeExtra))}` : ''}${c.fckNota != null ? `<br><small>fck NF ${num(c.fckNota, 1)} MPa</small>` : ''}</td>
<td class="n">${num(c.m3)}</td><td class="n">${cpsDoCaminhao(c)}</td><td>${esc(c.usina || '—')}</td><td>${esc(c.chegada)}</td><td>${esc(c.saida || '—')}</td><td>${esc(textoMinutos(minutosDesdeUsina(c)))}</td><td class="n">${faixaDoAbatimento(c)?.texto ?? '—'}</td><td class="n${abatimentosForaDaTolerancia(c).length ? ' reprovado' : ''}">${(c.abatimentos ?? []).map(cm).join(' / ') || '—'}</td>
<td class="${ac.situacao}">${NOME_ACEITE[ac.situacao]}${ac.mpa != null ? ` (${num(ac.mpa, 1)} MPa aos ${ac.idade} d)` : ''}</td></tr>${al.length ? `<tr><td></td><td colspan="13" class="alerta">⚠ ${al.map(esc).join(' · ')}</td></tr>` : ''}`
  }
  const cps = lista.map((c, i) => `<tr><td>${i + 1}${c.numero ? ` (nº ${esc(c.numero)})` : ''} · NF ${esc(c.nf)} · ${cpsDoCaminhao(c)} CPs</td>${IDADES_CP.map((idade) => {
    const mpa = c.rompimentos?.find((x) => x.idade === idade)?.mpa
    const res = resultadoDaIdade(mpa)
    const sit = situacaoDoCP({ dataConcretagem: conc.data, idade, mpa: res, hoje })
    return `<td>${dataBr(dataDoRompimento(conc.data, idade))}<br>${mpa ? `CP ${mpa.map((x) => num(x, 1)).join(' · ')} → <b>${num(res, 1)}</b>` : `<small class="${sit}">${NOME_CP[sit]}</small>`}</td>`
  }).join('')}</tr>`).join('')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Concretagem ${esc(dataBr(conc.data))} - ${esc(obra)}</title>
<style>
@page { size: A4 landscape; margin: 12mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 11px/1.4 Arial, Helvetica, sans-serif; color: #111; margin: 0; }
header { border-bottom: 3px solid #0B3D1E; padding-bottom: 6px; display: flex; justify-content: space-between; align-items: flex-end; }
h1 { font-size: 17px; margin: 0; } h2 { font-size: 13px; margin: 14px 0 4px; } .marca { font-size: 12px; letter-spacing: .3em; font-weight: bold; color: #0B3D1E; }
.topo { display: flex; gap: 14px; margin-top: 10px; } .topo img { width: 300px; border: 1px solid #ccc; border-radius: 6px; }
.cards { display: flex; gap: 8px; flex-wrap: wrap; align-content: flex-start; } .cards div { border: 1px solid #0B3D1E; border-radius: 6px; padding: 6px 10px; min-width: 110px; } .cards b { display: block; font-size: 15px; } .cards small { display: block; max-width: 230px; }
table { width: 100%; border-collapse: collapse; } th { background: #0B3D1E; color: #fff; text-align: left; padding: 4px 5px; font-size: 9px; text-transform: uppercase; }
td { border-bottom: 1px solid #ccc; padding: 4px 5px; vertical-align: top; } .n { text-align: right; white-space: nowrap; }
.aprovado { color: #0B7A3B; font-weight: bold; } .reprovado, .vencido, .alerta { color: #B3261E; font-weight: bold; } .alerta { font-size: 10px; }
footer { margin-top: 14px; font-size: 9px; color: #555; } .assin { display: flex; gap: 40px; margin-top: 36px; } .assin div { flex: 1; border-top: 1px solid #111; padding-top: 4px; text-align: center; }
</style></head><body>
<header><div><div class="marca">∞ INFINITY</div><h1>Controle da concretagem${conc.numero ? ` nº ${esc(conc.numero)}` : ''} · ${esc(conc.titulo || dataBr(conc.data))}</h1></div><div>${esc(obra)}<br>${dataBr(conc.data)}${textoDaFalha(conc, hoje) ? `<br><b class="reprovado">${textoDaFalha(conc, hoje)}</b>` : ''}${conc.horaInicio ? `<br>Início da equipe ${esc(conc.horaInicio)}` : ''}${conc.horaFim ? `<br>Término ${esc(conc.horaFim)}` : ''}${conc.finalizada ? `<br>Finalizada em ${dataBr(conc.finalizada)}${conc.horaFim ? ` às ${esc(conc.horaFim)}` : ''}` : ''}${conc.terminoPrevisto ? `<br>Término previsto ${dataBr(conc.terminoPrevisto)}` : ''}${conc.fckSolicitado ? `<br>fck solicitado ${esc(String(conc.fckSolicitado).replace('.', ','))} MPa` : ''}</div></header>
<div class="topo">${foto && FOTO_VALIDA.test(foto) ? `<img src="${foto}" alt="Peças da concretagem">` : ''}
<div class="cards">
<div>Classe do concreto (IFC)<b>${esc(q.classesIfc.join(' e ') || '—')}</b><small>${!q.classesIfc.length ? 'não consta no IFC' : q.semClasseIfc ? `${q.semClasseIfc} elemento(s) sem classe no IFC` : `de ${pecas.length} elemento(s)`}</small></div>
<div>Classe solicitada<b${classeDifere ? ' class="reprovado"' : ''}>${esc(q.classesSolicitadas.join(' e ') || '—')}</b><small>${!q.classesSolicitadas.length ? 'não informada' : classeDifere ? 'diferente da classe do IFC' : q.pelaNota ? 'pela nota fiscal' : q.classesIfc.length ? 'igual à do IFC' : 'pelo fck solicitado'}</small></div>
<div>Volume total dos elementos (IFC)<b>${num(q.volumeIfc)} m³</b><small>${pecas.length} elemento(s)${q.semVolume ? ` · ${q.semVolume} sem volume` : ''}</small></div>
<div>Volume de concreto solicitado<b>${num(q.solicitado)} m³</b>${pedidosDaConcretagem(conc).length > 1 ? `<small>${q.porFck.filter((l) => l.solicitado != null).map((l) => `${nomeFck(l.fck)}: ${num(l.solicitado)} m³`).join('<br>')}</small>` : conc.concreteira ? `<small>${esc(conc.concreteira)}</small>` : ''}</div>
<div>Volume entregue<b>${num(q.entregue)} m³</b><small>${entregues.map((l) => `${nomeFck(l.fck)}: ${num(l.entregue)} m³<br>`).join('')}${resumo.caminhoes} caminhões · ${resumo.cps} CPs</small></div>
<div>Volume lançado<b>${num(q.lancado)} m³</b><small>${q.difIfc != null ? `${num(Math.abs(q.difIfc))} a ${q.difIfc < 0 ? 'menos' : 'mais'} que o IFC` : 'nos elementos'}</small></div>
<div>Perda total<b${q.perda?.total > 0 ? ' class="reprovado"' : ''}>${q.perda ? `${num(q.perda.total)} m³ (${num(q.perda.pct, 1)}%)` : '—'}</b><small>${q.perda ? `entregue − lançado${q.perda.abertos ? ` · ${q.perda.abertos} ${q.perda.abertos === 1 ? 'caminhão ainda aberto' : 'caminhões ainda abertos'}: falta lançar` : ''}` : 'sem caminhão'}</small></div>
${cartaoDoGasto(gasto)}
</div></div>
${tabelaFck}
${tabelaDoGasto(gasto)}
${tabelaNaoRealizadas(historicoNaoRealizada(conc).map((x) => ({ ...x, numero: conc.numero, titulo: conc.titulo || `${pecas.length} peças` })))}
${indicadores}
<h2>Caminhões</h2>
<table><thead><tr><th>#</th><th>Nº caminhão</th><th>Nota fiscal</th><th>Placa</th><th>Classe</th><th class="n">m³</th><th class="n">CPs</th><th>Usina</th><th>Chegada</th><th>Saída</th><th>Desde a usina</th><th class="n">Abatimento da nota (cm)</th><th class="n">Constatado no campo (cm)</th><th>Aceite (fck)</th></tr></thead>
<tbody>${lista.map(linhaCam).join('') || '<tr><td colspan="14">Nenhum caminhão registrado.</td></tr>'}</tbody></table>
<h2>Corpos de prova (MPa)</h2>
<table><thead><tr><th>Caminhão</th>${IDADES_CP.map((i) => `<th>${i} dias</th>`).join('')}</tr></thead><tbody>${cps}</tbody></table>
<h2>Divergências com o IFC</h2>
${diverg.length ? `<table><thead><tr><th>Peça</th><th>O que diverge</th><th>Informado na obra</th><th>IFC</th></tr></thead>
<tbody>${diverg.map((d) => `<tr><td class="alerta">⚠ ${esc(d.nome)}</td><td>${esc(d.campo)}</td><td>${esc(d.informado)}</td><td>${esc(d.ifc)}</td></tr>`).join('')}</tbody></table>
<p><small>Volume diverge quando passa de ${Math.round(TOLERANCIA_IFC * 100)}% do IFC. Peças sem volume ou classe no IFC não são comparadas.</small></p>` : '<p>Nenhuma divergência: o informado bate com o IFC (volume até 3% de diferença).</p>'}
<h2>Volume lançado por elemento</h2>
<table><thead><tr><th>Peça</th><th>Andar</th><th class="n">Projeto</th><th class="n">Lançado</th><th class="n">Lançado − projeto</th><th>Caminhões (NF)</th></tr></thead>
<tbody>${pecas.map((p) => { const l = porPeca[p.guid]; const dif = p.volume != null && l?.m3 ? l.m3 - p.volume : null
  return `<tr><td${comDiverg.has(p.guid) ? ' class="alerta"' : ''}>${comDiverg.has(p.guid) ? '⚠ ' : ''}${esc(p.tipo)} · ${esc(p.nome)}</td><td>${esc(p.andar)}</td><td class="n">${num(p.volume)} m³</td><td class="n">${num(l?.m3 ?? 0)} m³</td><td class="n">${dif == null ? '—' : `${dif > 0 ? '+' : ''}${num(dif)} m³`}</td><td>${esc((l?.caminhoes ?? []).join(', ') || '—')}</td></tr>` }).join('')}</tbody></table>
${naoDistribuido > 0 ? `<p class="alerta">⚠ ${num(naoDistribuido)} m³ entregues sem peça indicada.</p>` : ''}
<div class="assin"><div>Engenheiro responsável</div><div>Laboratório de controle</div></div>
<footer>Gerado pelo Infinity em ${esc(geradoEm)}. Aceite: resultado do exemplar aos 28 dias (o maior dos dois corpos de prova) maior ou igual ao fck da classe. Tempo desde a usina: da saída da usina ao fim da descarga (limite de 2h30).</footer>
</body></html>`
}

// Corpos de prova com o dia de romper já passado e sem resultado, em todos os caminhões.
export function cpsVencidos(conc, hoje) {
  return (conc?.caminhoes ?? []).reduce((n, c) => n + (c.rompimentos ?? [])
    .filter((r) => situacaoDoCP({ dataConcretagem: conc.data, idade: r.idade, mpa: resultadoDaIdade(r.mpa), hoje }) === 'vencido').length, 0)
}
