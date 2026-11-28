// Regras do módulo Qualidade. Puras: sem React, sem banco. A tela só pergunta.
import { diasEntre, hojeISO } from './datas.js'

// ── Pendências (vistoria rápida) ──
export const STATUS_PENDENCIA = { pendente: 'Pendente', em_andamento: 'Em andamento', resolvido: 'Resolvido' }
export const PROXIMO_STATUS = { pendente: 'em_andamento', em_andamento: 'resolvido' }
export const ACAO_STATUS = { pendente: 'Colocar em andamento', em_andamento: 'Resolver' }
export const FILTROS_PRAZO = { todos: 'Todos', atrasados: 'Atrasados', hoje: 'Hoje', semana: 'Esta semana' }

export function estaVencida(p, hoje) {
  return p.status !== 'resolvido' && !!p.prazo && p.prazo < hoje
}

export function kpisPendencias(lista) {
  const conta = (s) => lista.filter((p) => p.status === s).length
  return { total: lista.length, pendentes: conta('pendente'), andamento: conta('em_andamento'), resolvidos: conta('resolvido') }
}

// Quem tem mais pendências não resolvidas primeiro; empate em ordem alfabética.
export function pendentesPorResponsavel(lista) {
  const conta = {}
  for (const p of lista) if (p.status !== 'resolvido') conta[p.responsavel] = (conta[p.responsavel] ?? 0) + 1
  return Object.entries(conta).map(([responsavel, total]) => ({ responsavel, total }))
    .sort((a, b) => b.total - a.total || a.responsavel.localeCompare(b.responsavel, 'pt-BR'))
}

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// "Esta semana" = de hoje até 6 dias à frente (os próximos 7 dias), sem as já resolvidas.
export function filtrarPendencias(lista, { status = 'todos', responsavel = 'todos', prazo = 'todos', busca = '' } = {}, hoje = hojeISO()) {
  const termo = semAcento(busca.trim())
  return lista.filter((p) => {
    if (status !== 'todos' && p.status !== status) return false
    if (responsavel !== 'todos' && p.responsavel !== responsavel) return false
    if (prazo === 'atrasados' && !estaVencida(p, hoje)) return false
    if (prazo === 'hoje' && (p.status === 'resolvido' || p.prazo !== hoje)) return false
    if (prazo === 'semana') {
      if (p.status === 'resolvido' || !p.prazo) return false
      const dias = diasEntre(hoje, p.prazo)
      if (dias < 0 || dias > 6) return false
    }
    if (termo && ![p.descricao, p.local, p.pavimento, p.empresa, p.responsavel, `#${p.numero_registro}`].some((c) => semAcento(c).includes(termo))) return false
    return true
  })
}

// Mais recentes primeiro: o número maior foi registrado depois.
export const ordenarPendencias = (lista) => [...lista].sort((a, b) => b.numero_registro - a.numero_registro)

export function proximoNumero(lista) {
  return Math.max(0, ...lista.map((p) => p.numero_registro)) + 1
}

// [DD/MM/AAAA HH:MM] no fuso local, a partir de um Date.
export function carimbo(agora) {
  const dois = (v) => String(v).padStart(2, '0')
  return `[${dois(agora.getDate())}/${dois(agora.getMonth() + 1)}/${agora.getFullYear()} ${dois(agora.getHours())}:${dois(agora.getMinutes())}]`
}

// A nota nova entra em cima do histórico, com o carimbo.
export function acrescentarObservacao(historico, nota, agora) {
  const linha = `${carimbo(agora)} ${nota.trim()}`
  return historico ? `${linha}\n${historico}` : linha
}

// Mudança de status permitida: só para a frente, um passo; resolver exige foto de evidência.
export function conferirMudancaStatus(p, novo, { foto_evidencia } = {}) {
  if (PROXIMO_STATUS[p.status] !== novo) return 'Essa mudança de situação não é permitida.'
  if (novo === 'resolvido' && !foto_evidencia) return 'Para resolver, anexe a foto da correção.'
  return null
}

export function pendenciaEmBranco(hoje) {
  return { descricao: '', local: '', pavimento: '', empresa: '', responsavel: '', prazo: hoje, foto: null }
}

export function validarPendencia(form) {
  const erros = {}
  if (!form.descricao.trim()) erros.descricao = 'Descreva o problema.'
  if (!form.local.trim()) erros.local = 'Diga onde está (ex.: Apto 91 · sala).'
  if (!form.empresa.trim()) erros.empresa = 'Diga qual empresa corrige.'
  if (!form.responsavel.trim()) erros.responsavel = 'Diga quem acompanha.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.prazo ?? '')) erros.prazo = 'Escolha o prazo.'
  return erros
}

// ── FVS (Ficha de Verificação de Serviço) ──
export const CATEGORIAS_FVS = ['Impermeabilização', 'Estrutura', 'Instalações', 'Acabamento']
export const GRUPOS_SUGERIDOS = ['Pré-execução', 'Execução', 'Proteção e acabamento']
export const RESPOSTAS = { ok: 'OK', nc: 'NC', na: 'N.A.' }
export const SEVERIDADES = { baixa: 'Baixa', media: 'Média', alta: 'Alta' }
export const STATUS_NC = { aberta: 'Aberta', encaminhada: 'Encaminhada', corrigida: 'Corrigida', fechada: 'Fechada' }

// AAAA-MM-DD HH:MM no fuso local, para a linha do tempo.
export function agoraLocal(agora) {
  const dois = (v) => String(v).padStart(2, '0')
  return `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())} ${dois(agora.getHours())}:${dois(agora.getMinutes())}`
}
// '2026-11-27 14:18' → '27/11 14:18'
export function formatarQuando(q) {
  const [data, hora] = q.split(' ')
  const [, m, d] = data.split('-')
  return `${d}/${m} ${hora}`
}

// Itens numerados por grupo: 1.1, 1.2, 2.1...
export function itensNumerados(grupos) {
  return grupos.flatMap((g, gi) => g.itens.map((item, ii) => ({ grupo: g.nome, numero: `${gi + 1}.${ii + 1}`, item })))
}

// Conformidade = OK / (OK + NC); N.A. não entra na conta.
export function progressoVistoria(grupos, respostas = {}) {
  const ids = grupos.flatMap((g) => g.itens.map((i) => i.id))
  const conta = (r) => ids.filter((id) => respostas[id] === r).length
  const ok = conta('ok'), nc = conta('nc'), na = conta('na')
  const verificados = ok + nc + na
  return { total: ids.length, ok, nc, na, verificados, pendentes: ids.length - verificados, conformidade: ok + nc ? Math.round((ok / (ok + nc)) * 100) : null }
}

export function conformidadeGeral(vistorias, gruposDe) {
  let ok = 0, nc = 0
  for (const v of vistorias) { const p = progressoVistoria(gruposDe(v), v.respostas); ok += p.ok; nc += p.nc }
  return ok + nc ? Math.round((ok / (ok + nc)) * 100) : null
}

export function proximoCodigo(lista, prefixo, campo = 'codigo') {
  const n = Math.max(0, ...lista.map((x) => Number(String(x[campo]).replace(/\D/g, '')) || 0)) + 1
  return `${prefixo}${String(n).padStart(prefixo === 'NC-' ? 3 : 2, '0')}`
}

// O que dá para fazer com uma NC em cada situação. soEngenheiro: aprovar e reprovar são do engenheiro.
export const ACOES_NC = {
  aberta: [{ acao: 'encaminhar', para: 'encaminhada', rotulo: 'Encaminhar p/ correção' }],
  encaminhada: [{ acao: 'corrigir', para: 'corrigida', rotulo: 'Marcar corrigida' }],
  corrigida: [
    { acao: 'aprovar', para: 'fechada', rotulo: 'Aprovar e fechar', soEngenheiro: true },
    { acao: 'reprovar', para: 'encaminhada', rotulo: 'Reprovar', soEngenheiro: true, pedeMotivo: true },
  ],
  fechada: [],
}

export function textoTimeline(acao, nome, { responsavel, motivo } = {}) {
  if (acao === 'abrir') return `Aberta por ${nome}`
  if (acao === 'encaminhar') return `Encaminhada à ${responsavel} por ${nome}`
  if (acao === 'corrigir') return `Marcada como corrigida por ${nome}`
  if (acao === 'aprovar') return `Aprovada e fechada por ${nome}`
  if (acao === 'reprovar') return `Reprovada por ${nome}: ${motivo}; volta para correção`
  return acao
}

export function conferirAcaoNc(nc, acao, { engenheiro, motivo } = {}) {
  const a = (ACOES_NC[nc.status] ?? []).find((x) => x.acao === acao)
  if (!a) return 'Essa mudança de situação não é permitida.'
  if (a.soEngenheiro && !engenheiro) return 'Só o engenheiro aprova ou reprova a correção.'
  if (a.pedeMotivo && !motivo?.trim()) return 'Diga por que a correção foi reprovada.'
  return null
}

// Dias desde a abertura até hoje (ou até o fechamento).
export function diasEmAberto(nc, hoje) {
  const fim = nc.fechada_em ? nc.fechada_em.slice(0, 10) : hoje
  return Math.max(0, diasEntre(nc.aberta_em.slice(0, 10), fim))
}

export function validarNc(form) {
  const erros = {}
  if (!form.descricao?.trim()) erros.descricao = 'Descreva o problema.'
  if (!SEVERIDADES[form.severidade]) erros.severidade = 'Escolha a severidade.'
  if (!form.responsavel?.trim()) erros.responsavel = 'Diga quem corrige.'
  return erros
}

export function validarModeloFvs(m) {
  const erros = {}
  if (!m.codigo?.trim()) erros.codigo = 'Dê um código (ex.: FVS-03).'
  if (!m.nome?.trim()) erros.nome = 'Dê um nome ao serviço.'
  if (!CATEGORIAS_FVS.includes(m.categoria)) erros.categoria = 'Escolha a categoria.'
  if (!m.grupos?.length) erros.grupos = 'Crie pelo menos um grupo de itens.'
  m.grupos?.forEach((g, i) => {
    if (!g.nome?.trim()) erros[`grupo_${i}`] = 'Dê um nome ao grupo.'
    else if (!g.itens.some((it) => it.titulo?.trim())) erros[`grupo_${i}`] = 'O grupo precisa de pelo menos um item.'
  })
  return erros
}

// Limpa o modelo antes de salvar: tira itens em branco e espaços sobrando.
export function limparModeloFvs(m) {
  return {
    ...m, codigo: m.codigo.trim(), nome: m.nome.trim(),
    grupos: m.grupos.map((g) => ({ nome: g.nome.trim(), itens: g.itens.filter((it) => it.titulo?.trim()).map((it) => ({ id: it.id, titulo: it.titulo.trim() })) })),
  }
}

export function temAlgoNaPendencia(form, hoje) {
  const vazio = pendenciaEmBranco(hoje)
  return Object.keys(vazio).some((k) => (k === 'foto' ? !!form.foto : String(form[k] ?? '').trim() !== String(vazio[k]).trim()))
}
