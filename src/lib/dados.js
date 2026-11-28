// CAMADA DE DADOS: a única porta de entrada dos dados. Nenhuma tela lê o mock nem o
// Supabase direto. Toda função devolve { data, erro }.
// A obra atual e o usuário são injetados aqui dentro: as telas não passam obra_id.
// Na Etapa 7, USAR_MOCK vira false e só o miolo destas funções muda.
import { criarMock } from './mockData.js'
import { formatarData, hojeISO } from './datas.js'
import { pode, relatorioVisivelPara, tarefaVisivelPara } from './permissoes.js'
import { lerIfc } from './ifc.js'
import { precosPadrao } from './orcamento4d.js'
import { conferirBoletim } from './medicoes.js'
import {
  ACOES_NC, acrescentarObservacao, agoraLocal, conferirAcaoNc, conferirMudancaStatus, limparModeloFvs, progressoVistoria,
  proximoCodigo, proximoNumero, textoTimeline, validarModeloFvs, validarNc, validarPendencia,
} from './qualidade.js'

export const USAR_MOCK = true

const banco = criarMock(hojeISO())
let obraAtualId = null
let usuarioAtual = null

const ok = (data) => Promise.resolve({ data, erro: null })
const falha = (erro) => Promise.resolve({ data: null, erro })
const semBanco = () => falha('O banco ainda não foi ligado (Etapa 7).')
const daObra = (lista) => lista.filter((x) => x.obra_id === obraAtualId)
const copia = (x) => JSON.parse(JSON.stringify(x))

function exigirContexto() {
  if (!usuarioAtual) return 'Faça login para continuar.'
  if (!obraAtualId) return 'Escolha uma obra.'
  return null
}

// ── Sessão e obra atual ──
export function definirUsuarioAtual(usuario) { usuarioAtual = usuario }
export function definirObraAtual(obraId) { obraAtualId = obraId }

// Login de demonstração: entra como o primeiro usuário daquele perfil.
export function entrarComoDemo(perfil) {
  if (!USAR_MOCK) return semBanco()
  const u = banco.usuarios.find((x) => x.perfil === perfil)
  return u ? ok(copia(u)) : falha('Perfil não encontrado.')
}

export function listarMinhasObras() {
  if (!USAR_MOCK) return semBanco()
  if (!usuarioAtual) return falha('Faça login para continuar.')
  const ids = banco.membros.filter((m) => m.user_id === usuarioAtual.id).map((m) => m.obra_id)
  return ok(copia(banco.obras.filter((o) => ids.includes(o.id))))
}

// ── Leituras da obra atual ──
function ler(lista, filtro = () => true) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirContexto()
  if (erro) return falha(erro)
  return ok(copia(daObra(lista).filter(filtro)))
}

export const listarPavimentos = () => ler(banco.pavimentos)

// Valores só para quem pode ver valores: o resto recebe as frentes sem o campo.
export async function listarFrentes() {
  const r = await ler(banco.frentes)
  if (r.erro || pode(usuarioAtual.perfil, 'ver_valores')) return r
  return { data: r.data.map(({ valor_orcado: _v, ...f }) => f), erro: null }
}

export const listarTarefas = () => ler(banco.tarefas, (t) => tarefaVisivelPara(t, usuarioAtual))
export const listarDiarios = () => ler(banco.diarios)
export const listarMateriais = () => ler(banco.materiais)
export const listarRelatorios = () => ler(banco.relatorios, (r) => relatorioVisivelPara(r, usuarioAtual.perfil))

function lerComValores(lista) {
  if (usuarioAtual && !pode(usuarioAtual.perfil, 'ver_valores')) return falha('Você não tem acesso a valores.')
  return ler(lista)
}
export const listarContratos = () => lerComValores(banco.contratos)
export const listarMedicoes = () => lerComValores(banco.medicoes)
export const listarOrcamento = () => lerComValores(banco.orcamento)

// Busca várias listas de uma vez: buscarVarios({ frentes: listarFrentes, ... })
export async function buscarVarios(mapa) {
  const chaves = Object.keys(mapa)
  const resultados = await Promise.all(chaves.map((k) => mapa[k]()))
  const erro = resultados.find((r) => r.erro)?.erro
  if (erro) return { data: null, erro }
  return { data: Object.fromEntries(chaves.map((k, i) => [k, resultados[i].data])), erro: null }
}

// ── Gravações (no mock, ficam só na memória até recarregar a página) ──
// O diário chega montado por montarDiario (lib/diario.js); a obra e o autor vêm daqui.
export function lancarDiario(diario) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirContexto()
  if (erro) return falha(erro)
  if (!pode(usuarioAtual.perfil, 'lancar_diario')) return falha('Você não pode lançar o diário.')
  if (daObra(banco.diarios).some((d) => d.data === diario.data)) return falha(`Já existe um diário de ${formatarData(diario.data)} nesta obra.`)
  const novo = { ...copia(diario), id: `${obraAtualId}-d-${crypto.randomUUID()}`, obra_id: obraAtualId, lancado_por: usuarioAtual.nome }
  banco.diarios.push(novo)
  return ok(copia(novo))
}

export function marcarTarefa(id, concluida) {
  if (!USAR_MOCK) return semBanco()
  const t = daObra(banco.tarefas).find((x) => x.id === id)
  if (!t || !tarefaVisivelPara(t, usuarioAtual) || !pode(usuarioAtual.perfil, 'concluir_tarefa')) return falha('Você não pode alterar esta tarefa.')
  t.concluida = concluida
  return ok(copia(t))
}

// ── Orçamento 4D a partir do IFC (só o engenheiro: tem valores) ──
// No mock, o modelo e os preços ficam na memória, um por obra, até recarregar a página.
const modelos = {}
const arquivos = {} // o texto do IFC, para o Modelo 3D desenhar a geometria
const precos = {}

function exigirValores() {
  return exigirContexto() ?? (pode(usuarioAtual.perfil, 'ver_valores') ? null : 'Só o engenheiro vê o orçamento.')
}

export function importarIfc(texto, arquivo) {
  const erro = exigirValores()
  if (erro) return falha(erro)
  try {
    const modelo = lerIfc(texto)
    if (modelo.elementos.length === 0) return falha('O arquivo abriu, mas não tem pilares, vigas, lajes, paredes, portas nem janelas.')
    modelos[obraAtualId] = { arquivo, ...modelo }
    arquivos[obraAtualId] = texto
    return ok(copia(modelos[obraAtualId]))
  } catch (e) {
    return falha(`Não deu para ler o IFC: ${e.message}`)
  }
}

export async function carregarIfcExemplo() {
  try {
    const resposta = await fetch('/exemplo.ifc')
    if (!resposta.ok) return falha('O IFC de exemplo não foi encontrado.')
    return importarIfc(await resposta.text(), 'exemplo.ifc (fictício)')
  } catch {
    return falha('Sem conexão com o app para buscar o exemplo.')
  }
}

export function obterModeloIfc() {
  const erro = exigirValores()
  if (erro) return falha(erro)
  return ok(modelos[obraAtualId] ? copia(modelos[obraAtualId]) : null)
}

// Texto inteiro do IFC (pode ter dezenas de MB): devolvido sem cópia.
export function obterArquivoIfc() {
  const erro = exigirValores()
  if (erro) return falha(erro)
  return ok(arquivos[obraAtualId] ?? null)
}

export function obterPrecos() {
  const erro = exigirValores()
  if (erro) return falha(erro)
  return ok({ ...precosPadrao(), ...precos[obraAtualId] })
}

export function salvarPreco(tipo, valor) {
  const erro = exigirValores()
  if (erro) return falha(erro)
  if (!(tipo in precosPadrao())) return falha('Tipo de elemento desconhecido.')
  if (!Number.isFinite(valor) || valor < 0) return falha('O preço precisa ser um número igual ou maior que zero.')
  precos[obraAtualId] = { ...precos[obraAtualId], [tipo]: valor }
  return ok(valor)
}

// ── Qualidade · Pendências ──
// Engenheiro e equipe de campo registram e mudam a situação; só o engenheiro exclui; cliente não vê.
function exigirQualidade() {
  return exigirContexto() ?? (pode(usuarioAtual.perfil, 'registrar_qualidade') ? null : 'Você não tem acesso à Qualidade.')
}
const pendenciaDaObra = (id) => daObra(banco.pendencias).find((p) => p.id === id)

export function listarPendencias() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  return ok(copia(daObra(banco.pendencias)))
}

export function criarPendencia(form) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  const erros = validarPendencia(form)
  if (Object.keys(erros).length) return falha(Object.values(erros)[0])
  const hoje = hojeISO()
  const nova = {
    id: `pe-${crypto.randomUUID()}`, obra_id: obraAtualId, numero_registro: proximoNumero(daObra(banco.pendencias)),
    descricao: form.descricao.trim(), local: form.local.trim(), pavimento: form.pavimento?.trim() || null,
    empresa: form.empresa.trim(), prazo: form.prazo, responsavel: form.responsavel.trim(),
    data_vistoria: hoje, vistoriado_por: usuarioAtual.nome, status: 'pendente',
    foto: form.foto ?? null, foto_evidencia: null, data_resolucao: null,
    observacoes: acrescentarObservacao('', `Registrada por ${usuarioAtual.nome}.`, new Date()),
  }
  banco.pendencias.push(nova)
  return ok(copia(nova))
}

export function mudarStatusPendencia(id, status, { foto_evidencia } = {}) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  const p = pendenciaDaObra(id)
  if (!p) return falha('Pendência não encontrada nesta obra.')
  const recusa = conferirMudancaStatus(p, status, { foto_evidencia })
  if (recusa) return falha(recusa)
  p.status = status
  if (status === 'resolvido') { p.foto_evidencia = foto_evidencia; p.data_resolucao = hojeISO() }
  const nota = status === 'resolvido' ? `Resolvida por ${usuarioAtual.nome}, com foto da correção.` : `Colocada em andamento por ${usuarioAtual.nome}.`
  p.observacoes = acrescentarObservacao(p.observacoes, nota, new Date())
  return ok(copia(p))
}

export function anotarPendencia(id, nota) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  const p = pendenciaDaObra(id)
  if (!p) return falha('Pendência não encontrada nesta obra.')
  if (!nota?.trim()) return falha('Escreva a observação.')
  p.observacoes = acrescentarObservacao(p.observacoes, `${nota.trim()} (${usuarioAtual.nome})`, new Date())
  return ok(copia(p))
}

export function excluirPendencia(id) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  if (!pode(usuarioAtual.perfil, 'apagar')) return falha('Só o engenheiro exclui pendências.')
  const i = banco.pendencias.findIndex((p) => p.id === id && p.obra_id === obraAtualId)
  if (i < 0) return falha('Pendência não encontrada nesta obra.')
  banco.pendencias.splice(i, 1)
  return ok(true)
}

// ── Qualidade · FVS ──
// Modelos: só o engenheiro edita. Vistorias e NCs: engenheiro e equipe de campo; aprovar/reprovar NC: engenheiro.
const vistoriaDaObra = (id) => daObra(banco.vistoriasFvs).find((v) => v.id === id)
const gruposDaVistoria = (v) => v.grupos ?? daObra(banco.modelosFvs).find((m) => m.id === v.modelo_id)?.grupos ?? []

export function listarFvs() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  return ok(copia({ modelos: daObra(banco.modelosFvs), vistorias: daObra(banco.vistoriasFvs), ncs: daObra(banco.naoConformidades) }))
}

export function salvarModeloFvs(modelo) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  if (!pode(usuarioAtual.perfil, 'aprovar_qualidade')) return falha('Só o engenheiro edita os modelos de FVS.')
  const erros = validarModeloFvs(modelo)
  if (Object.keys(erros).length) return falha(Object.values(erros)[0])
  const limpo = limparModeloFvs(modelo)
  limpo.grupos.forEach((g) => g.itens.forEach((it) => { it.id ||= `it-${crypto.randomUUID()}` }))
  const existente = modelo.id && daObra(banco.modelosFvs).find((m) => m.id === modelo.id)
  if (daObra(banco.modelosFvs).some((m) => m.codigo === limpo.codigo && m.id !== modelo.id)) return falha(`Já existe um modelo com o código ${limpo.codigo}.`)
  if (existente) {
    Object.assign(existente, { codigo: limpo.codigo, nome: limpo.nome, categoria: limpo.categoria, grupos: limpo.grupos, versao: existente.versao + 1 })
    return ok(copia(existente))
  }
  const novo = { id: `fvs-${crypto.randomUUID()}`, obra_id: obraAtualId, codigo: limpo.codigo, nome: limpo.nome, categoria: limpo.categoria, versao: 1, grupos: limpo.grupos }
  banco.modelosFvs.push(novo)
  return ok(copia(novo))
}

// A vistoria guarda uma cópia dos itens do modelo: editar o modelo depois não muda a ficha já feita.
export function iniciarVistoria({ modelo_id, ambiente }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  const modelo = daObra(banco.modelosFvs).find((m) => m.id === modelo_id)
  if (!modelo) return falha('Escolha o modelo de FVS.')
  if (!ambiente?.trim()) return falha('Diga o ambiente (ex.: Banheiro social · Térreo).')
  const v = {
    id: `vf-${crypto.randomUUID()}`, obra_id: obraAtualId, modelo_id, modelo_versao: modelo.versao, grupos: copia(modelo.grupos),
    ambiente: ambiente.trim(), iniciada_em: agoraLocal(new Date()), vistoriado_por: usuarioAtual.nome, status: 'em_andamento', concluida_em: null, respostas: {},
  }
  banco.vistoriasFvs.push(v)
  return ok(copia(v))
}

function conferirVistoriaAberta(v, item_id) {
  if (!v) return 'Vistoria não encontrada nesta obra.'
  if (v.status === 'concluida') return 'Vistoria concluída: só leitura.'
  if (item_id && !gruposDaVistoria(v).some((g) => g.itens.some((i) => i.id === item_id))) return 'Item não pertence a esta ficha.'
  const ncDoItem = item_id && daObra(banco.naoConformidades).find((n) => n.vistoria_id === v.id && n.item_id === item_id)
  if (ncDoItem) return `Este item tem a ${ncDoItem.codigo}; trate a não conformidade na lista de NCs.`
  return null
}

// OK e N.A. Marcar NC é só por registrarNc, que cria a não conformidade junto.
export function responderItem(vistoria_id, item_id, resposta) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  if (resposta === 'nc') return falha('Para marcar NC, registre a não conformidade.')
  if (resposta !== 'ok' && resposta !== 'na') return falha('Resposta inválida.')
  const v = vistoriaDaObra(vistoria_id)
  const recusa = conferirVistoriaAberta(v, item_id)
  if (recusa) return falha(recusa)
  v.respostas[item_id] = resposta
  return ok(copia(v))
}

export function registrarNc(vistoria_id, item_id, form) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  const v = vistoriaDaObra(vistoria_id)
  const recusa = conferirVistoriaAberta(v, item_id)
  if (recusa) return falha(recusa)
  const erros = validarNc(form)
  if (Object.keys(erros).length) return falha(Object.values(erros)[0])
  const item = gruposDaVistoria(v).flatMap((g) => g.itens).find((i) => i.id === item_id)
  const agora = agoraLocal(new Date())
  const nc = {
    id: `nc-${crypto.randomUUID()}`, obra_id: obraAtualId, codigo: proximoCodigo(daObra(banco.naoConformidades), 'NC-'),
    vistoria_id, item_id, titulo: item.titulo, descricao: form.descricao.trim(), solucao: form.solucao?.trim() ?? '',
    severidade: form.severidade, responsavel: form.responsavel.trim(), status: 'aberta', aberta_em: agora, fechada_em: null,
    fotos: form.fotos ?? [], timeline: [{ em: agora, texto: textoTimeline('abrir', usuarioAtual.nome) }],
  }
  banco.naoConformidades.push(nc)
  v.respostas[item_id] = 'nc'
  return ok(copia({ nc, vistoria: v }))
}

export function finalizarVistoria(id) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  const v = vistoriaDaObra(id)
  const recusa = conferirVistoriaAberta(v)
  if (recusa) return falha(recusa)
  const { pendentes } = progressoVistoria(gruposDaVistoria(v), v.respostas)
  if (pendentes > 0) return falha(`Ainda há ${pendentes} ${pendentes === 1 ? 'item' : 'itens'} sem resposta.`)
  v.status = 'concluida'
  v.concluida_em = agoraLocal(new Date())
  return ok(copia(v))
}

export function mudarStatusNc(id, acao, { motivo } = {}) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  const nc = daObra(banco.naoConformidades).find((n) => n.id === id)
  if (!nc) return falha('Não conformidade não encontrada nesta obra.')
  const recusa = conferirAcaoNc(nc, acao, { engenheiro: pode(usuarioAtual.perfil, 'aprovar_qualidade'), motivo })
  if (recusa) return falha(recusa)
  const a = ACOES_NC[nc.status].find((x) => x.acao === acao)
  const agora = agoraLocal(new Date())
  nc.status = a.para
  if (a.para === 'fechada') nc.fechada_em = agora
  nc.timeline.push({ em: agora, texto: textoTimeline(acao, usuarioAtual.nome, { responsavel: nc.responsavel, motivo: motivo?.trim() }) })
  return ok(copia(nc))
}

// Boletim de medição: a regra de 100% (lib/medicoes.js) é conferida aqui também, para que
// nenhuma tela consiga gravar uma medição acima do contratado.
export function registrarMedicao({ contrato_id, periodo_inicio, periodo_fim, itens, percentual }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  const contrato = daObra(banco.contratos).find((c) => c.id === contrato_id)
  if (!contrato) return falha('Contrato não encontrado nesta obra.')
  if (contrato.situacao !== 'aprovado') return falha('Só dá para medir contrato aprovado (ativo).')
  const anteriores = daObra(banco.medicoes).filter((m) => m.contrato_id === contrato_id)
  const r = conferirBoletim({
    contrato,
    itens: daObra(banco.itensContrato).filter((i) => i.contrato_id === contrato_id),
    medicoesAnteriores: anteriores,
    boletim: { itens, percentual },
  })
  if (r.erros.length) return falha(r.erros.join(' '))
  const nova = {
    ...r.boletim, id: `me-${crypto.randomUUID()}`, obra_id: obraAtualId, contrato_id,
    numero: Math.max(0, ...anteriores.map((m) => m.numero)) + 1, periodo_inicio, periodo_fim, status: 'rascunho',
  }
  banco.medicoes.push(nova)
  return ok(copia(nova))
}

export function alterarVisibilidadeRelatorio(id, campo, visivel) {
  if (!USAR_MOCK) return semBanco()
  if (!pode(usuarioAtual?.perfil, 'gerenciar_relatorios')) return falha('Só o engenheiro libera relatórios.')
  if (campo !== 'visivel_campo' && campo !== 'visivel_cliente') return falha('Campo inválido.')
  const r = daObra(banco.relatorios).find((x) => x.id === id)
  if (!r) return falha('Relatório não encontrado.')
  r[campo] = visivel
  return ok(copia(r))
}
