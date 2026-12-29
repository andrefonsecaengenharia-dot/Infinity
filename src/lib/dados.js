// CAMADA DE DADOS: a única porta de entrada dos dados. Nenhuma tela lê o mock nem o
// Supabase direto. Toda função devolve { data, erro }.
// A obra atual e o usuário são injetados aqui dentro: as telas não passam obra_id.
// Na Etapa 7, USAR_MOCK vira false e só o miolo destas funções muda.
import { criarMock } from './mockData.js'
import { ouvir, sinalizar } from './aoVivo.js'
import { formatarData, hojeISO } from './datas.js'
import { pode, tarefaVisivelPara } from './permissoes.js'
import { lerIfc, VERSAO_LEITOR } from './ifc.js'
import { ehMalhaLeve } from './malhaLeve.js'
import { acaoNaAtividade, estaAberta, levarParaOLugar, momento, montarAtividade, validarAtividade } from './atividadesEquipe.js'
import { alocacoesDasConcretagens, alocar, publicoDoCarometro, tirarDoCarometro, validarAlocacao } from './carometro.js'
import { dividirModelo, guidDaPeca, guidValido, origemDasPartes, pctsDoCorte, regioesDoCorte, validarCorte, validarDivisao } from './divisaoPecas.js'
import { fotografarLinhaDeBase, lerProjectXml, ligarTarefas, tarefasDaPeca, trocarCronograma } from './project.js'
import { NOME_ACAO, planejarMudanca, textoDoResumo } from './grupoIntegracao.js'
import { agendarTarefa, apagarTarefa, criarTarefa, cronogramaVazio, editarTarefa, validarTarefa } from './cronogramaEdicao.js'
import { adivinharDisciplina, DISCIPLINAS, juntarModelos, prefixoDo } from './federacao.js'
import { pagamentosDaEquipe, SERVICOS, validarExecucao, validarFuncionario, validarProducao, valorDaMedicao } from './mdo.js'
import { fimRealDasPecas, validarExecucaoPeca } from './acompanhamentoObra.js'
import { pctDasTarefasPelasPecas } from './execucaoCronograma.js'
import { validarCaminhao, validarRompimento } from './qualidadeConcreto.js'
import { pedidosDaConcretagem, resumoDosPedidos, validarPedidos, lerACaminho, problemaDoInicioDescarga, faltaJustificarAntesDeRemarcar, foiNaoRealizada, validarNaoRealizada, alterarNoElemento, concluirCaminhao, desfazerConclusao, saldoParaLancar, distribuicaoDoCaminhao, ehConcretagemDoDia, lerClasse, proximoNumeroConcretagem, validarCaminhaoDoDia, validarConcretagem, validarDistribuicao, validarUsoDoCaminhao } from './concretagem.js'
import { ehEtapaDoPlano, pendenciasDaLiberacao, porNaEtapa, trocarPecasDivididas, validarChecklist, validarEtapa, validarPos, validarPrazos, validarProgramacao } from './planoConcretagem.js'
import { semDadosInternos } from './programacaoConcretagem.js'
import { validarMaterialCanteiro } from './simulacao.js'
import { CONJUNTO_APP, chaveParametro, validarParametro } from './modelo3d.js'
import { CLASSES_SLUMP, incluirConcreto, itemDoConcreto, soUmConcreto, validarPrecoConcreto } from './custoConcreto.js'
import { calcularOrcamento, itensPorTipo, lerMedida, lerPreco, medidaDaUnidade, NOME_MEDIDA, precosDoItem, validarItem } from './orcamentoModelo.js'
import { montarCronogramaDoPdf } from './cronogramaPdf.js'
import { montarCronogramaDoCsv } from './cronogramaCsv.js'
import { precosPadrao } from './orcamento4d.js'
import { conferirBoletim } from './medicoes.js'
import { supabase } from './supabase.js'
import { apagarDoAparelho, guardarNoAparelho, lerDoAparelho } from './aparelho.js'
import {
  ACOES_NC, acrescentarObservacao, agoraLocal, conferirAcaoNc, conferirMudancaStatus, limparModeloFvs, progressoVistoria,
  proximoCodigo, proximoNumero, textoTimeline, validarModeloFvs, validarNc, validarPendencia,
} from './qualidade.js'

export const USAR_MOCK = true
// Com o Supabase ligado (.env.local / Vercel), o login é de verdade e o 4D-5D da obra fica
// guardado no servidor (tabela obra_estado + pasta "ifc"). As regras continuam as daqui.
export const NUVEM = Boolean(supabase)
// No ar (build de produção) o login é sempre o de verdade, mesmo se faltar a chave do servidor.
const PRODUCAO = Boolean(import.meta.env?.PROD)
export const LOGIN_REAL = NUVEM || PRODUCAO
// O cliente do servidor; os testes trocam por um de mentira (usarServidorDeTeste).
let servidor = supabase
const nuvem = () => Boolean(servidor)
export function usarServidorDeTeste(cliente) { servidor = cliente }
let obrasDaNuvem = []
// As telas que ainda não gravam no servidor recusam com aviso (em vez de perder na hora do F5).
const soNoComputador = () => falha('Esta parte ainda não grava no servidor. Por enquanto, use o Infinity 4D-5D.')

const banco = { atividades: [], ...criarMock(hojeISO()) }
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

// Login de demonstração: entra como o primeiro usuário daquele perfil. Nunca com o servidor ligado.
export function entrarComoDemo(perfil) {
  if (!USAR_MOCK) return semBanco()
  if (LOGIN_REAL) return falha('Entre com o seu e-mail e senha.')
  const u = banco.usuarios.find((x) => x.perfil === perfil)
  return u ? ok(copia(u)) : falha('Perfil não encontrado.')
}

async function perfilDe(user) {
  const { data, error } = await servidor.from('profiles').select('id, nome, perfil, cargo').eq('id', user.id).maybeSingle()
  if (error || !data) return falha('Não achei o seu perfil no servidor. Fale com o engenheiro responsável.')
  return ok({ ...data, nome: data.nome || user.email })
}

// Login de verdade (Supabase). Só entra quem foi convidado: o cadastro público fica desligado.
export async function entrarComSenha(email, senha) {
  if (!nuvem()) return semBanco()
  if (!String(email ?? '').trim() || !senha) return falha('Preencha o e-mail e a senha.')
  const { data, error } = await servidor.auth.signInWithPassword({ email: String(email).trim(), password: senha })
  if (error) return falha(error.message === 'Invalid login credentials' ? 'E-mail ou senha errados.' : `Não deu para entrar: ${error.message}`)
  return perfilDe(data.user)
}

// Quem já entrou neste aparelho continua dentro ao abrir de novo.
export async function sessaoSalva() {
  if (!nuvem()) return ok(null)
  const { data } = await servidor.auth.getSession()
  return data.session ? perfilDe(data.session.user) : ok(null)
}

export async function sairDaConta() {
  if (nuvem()) await servidor.auth.signOut()
  return ok(true)
}

const nomeDaObra = () => [...banco.obras, ...obrasDaNuvem].find((o) => o.id === obraAtualId)?.nome

export async function listarMinhasObras() {
  if (!usuarioAtual) return falha('Faça login para continuar.')
  if (nuvem()) {
    const { data, error } = await servidor.from('obras').select('id, nome').order('nome')
    if (error) return falha(`Não deu para buscar as suas obras: ${error.message}`)
    obrasDaNuvem = data
    return ok(data)
  }
  if (!USAR_MOCK) return semBanco()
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
  return salvo('diarios', copia(novo))
}

export function marcarTarefa(id, concluida) {
  if (nuvem()) return soNoComputador()
  if (!USAR_MOCK) return semBanco()
  const t = daObra(banco.tarefas).find((x) => x.id === id)
  if (!t || !tarefaVisivelPara(t, usuarioAtual) || !pode(usuarioAtual.perfil, 'concluir_tarefa')) return falha('Você não pode alterar esta tarefa.')
  t.concluida = concluida
  return ok(copia(t))
}

// ── Orçamento 4D a partir do IFC (só o engenheiro: tem valores) ──
// No mock, o modelo e os preços ficam na memória, um por obra, até recarregar a página.
// Vários IFCs por obra (arquitetura do Revit + estrutura do TQS…): cada um com o texto (para o
// 3D desenhar), o modelo lido e a disciplina. O modelo que as telas usam é a junção deles,
// guardada até um arquivo mudar.
const ifcsDaObra = {} // obra → [{ id: 'm1', arquivo, disciplina, texto, modelo }]
const juntados = {}
let cargas = 0 // cada arquivo que entra na memória ganha um número: é o que diz ao 3D que precisa ser montado de novo
const precos = {}
// O modelo juntado é congelado (não muda depois de pronto): as telas o recebem sem cópia, o
// que deixa cada clique leve com milhares de peças; se algum código tentar alterá-lo, dá erro na
// hora em vez de estragar o dado em silêncio. Um arquivo novo, removido ou de outra disciplina
// refaz a junção.
const congelar = (x) => {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) { Object.freeze(x); for (const v of Object.values(x)) congelar(v) }
  return x
}
function modeloDaObra(obra = obraAtualId) {
  const lista = ifcsDaObra[obra]
  if (!lista?.length) return null
  return (juntados[obra] ??= congelar(juntarModelos(lista)))
}
// O modelo que as telas e as contas usam: o do IFC com as peças divididas trocadas pelas partes
// (divisaoPecas.js). Refeito só quando o IFC ou alguma divisão muda. O que sobe como 'ifcs' é o de cima.
const comPartes = {}
const divisoesDaObra = (obra) => Object.fromEntries(Object.entries(pecasDoApp[obra] ?? {}).filter(([, p]) => p.partes).map(([g, p]) => [g, p.corte ? { partes: p.partes, corte: p.corte } : p.partes]))
function modeloComPartes(obra = obraAtualId) {
  const base = modeloDaObra(obra)
  if (!base) return null
  const divisoes = divisoesDaObra(obra)
  const chave = JSON.stringify(divisoes)
  const c = comPartes[obra]
  if (c?.base === base && c.chave === chave) return c.modelo
  const modelo = congelar(dividirModelo(base, divisoes))
  comPartes[obra] = { base, chave, modelo }
  return modelo
}

function exigirValores() {
  return exigirContexto() ?? (pode(usuarioAtual.perfil, 'ver_valores') ? null : 'Só o engenheiro vê o orçamento.')
}

// acrescentar: junta este IFC aos que a obra já tem (ex.: a estrutura do TQS ao Revit);
// sem ele, este arquivo troca os que contam no 4D/5D (as disciplinas abertas só para ver ficam).
// soVer + disciplina: outra disciplina aberta só para ver no 3D, fora de toda conta (pedido do dono, 29/12).
export async function importarIfc(texto, arquivo, { acrescentar = false, soVer = false, disciplina = null } = {}) {
  const erro = exigirValores()
  if (erro) return falha(erro)
  if (disciplina && !DISCIPLINAS[disciplina]) return falha('Escolha a disciplina na lista.')
  if (soVer && !ifcsDaObra[obraAtualId]?.length) return falha('Carregue primeiro o IFC principal da obra.')
  let modelo
  try {
    modelo = lerIfc(texto)
  } catch (e) {
    return falha(`Não deu para ler o IFC: ${e.message}`)
  }
  if (soVer && !modelo.elementos.length && !Object.keys(modelo.outrasPecas).length) return falha('O arquivo abriu, mas não tem nenhuma peça nos pavimentos.')
  if (!soVer && modelo.elementos.length === 0) return falha('O arquivo abriu, mas não tem pilares, vigas, lajes, paredes, portas nem janelas.')
  const obra = obraAtualId
  const anteriores = ifcsDaObra[obra] ?? []
  const juntar = acrescentar || soVer
  const lista = juntar ? anteriores : anteriores.filter((m) => m.soVer)
  const id = !juntar && !lista.some((m) => m.id === 'm1') ? 'm1' : `m${lista.reduce((n, m) => Math.max(n, Number(m.id.slice(1))), 0) + 1}`
  let caminho = null
  if (nuvem()) {
    // O IFC sobe comprimido (gzip): texto de IFC encolhe umas 5 vezes, e o servidor gratuito aceita
    // no máximo 50 MB por arquivo (um IFC de 120 MB vira uns 20 MB).
    caminho = `${obra}/${id}-${Date.now()}.ifc.gz`
    let corpo
    try {
      corpo = await comprimir(texto)
    } catch {
      return falha('Este navegador não conseguiu preparar o IFC para enviar (navegador antigo ou sem memória). Tente no computador, com o Chrome ou o Edge atualizado.')
    }
    if (corpo.size > LIMITE_ARQUIVO) return falha(`O IFC tem ${Math.round(texto.length / 1e6)} MB e, mesmo comprimido, passa de 50 MB, o limite do servidor no plano gratuito. Exporte por disciplina ou por pavimento.`)
    const { error } = await servidor.storage.from('ifc').upload(caminho, corpo, { cacheControl: '31536000', contentType: 'application/gzip' })
    if (error) return falha(/exceeded|too large|maximum/i.test(error.message) ? 'O IFC passa de 50 MB mesmo comprimido, o limite do servidor no plano gratuito. Exporte por disciplina ou por pavimento.' : `Não deu para guardar o IFC no servidor: ${error.message}`)
  }
  if (caminho) await guardarNoAparelho(caminho, texto)
  const novo = { id, arquivo, disciplina: disciplina ?? adivinharDisciplina(arquivo, modelo), texto, modelo, caminho, carga: ++cargas, ...(soVer ? { soVer } : {}) }
  ifcsDaObra[obra] = juntar ? [...lista, novo] : [novo, ...lista]
  delete juntados[obra]
  const r = await salvo('ifcs', copia(modeloDaObra(obra)), obra)
  if (r.erro) { if (caminho) await apagarArquivos([{ caminho }]); return r }
  if (nuvem() && !juntar) await apagarArquivos(anteriores.filter((m) => !m.soVer))
  return r
}

// Arquivo que sobrar por falha aqui só ocupa espaço (nenhuma linha aponta para ele).
const LIMITE_ARQUIVO = 50 * 1024 * 1024
const comprimir = (texto) => new Response(new Blob([texto]).stream().pipeThrough(new CompressionStream('gzip'))).blob()
const descomprimir = (blob) => new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text()
// A versão leve do 3D (malhaLeve.js) mora ao lado do IFC, na mesma pasta da obra: as mesmas travas de quem lê e grava.
const caminhoLeve = (caminho) => `${caminho.replace(/\.ifc(\.gz)?$/i, '')}.leve.gz`
// O modelo já lido (lerIfc) também: com ele e a versão leve, o aparelho abre a obra sem baixar nem ler o IFC.
const caminhoModelo = (caminho) => `${caminho.replace(/\.ifc(\.gz)?$/i, '')}.modelo.gz`
const comprimirBytes = (dados) => new Response(new Blob([dados]).stream().pipeThrough(new CompressionStream('gzip'))).blob()
const descomprimirBytes = async (blob) => new Uint8Array(await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())

async function apagarArquivos(ifcs) {
  const caminhos = ifcs.map((m) => m.caminho).filter(Boolean).flatMap((c) => [c, caminhoLeve(c), caminhoModelo(c)])
  for (const c of caminhos) await apagarDoAparelho(c)
  if (caminhos.length) await servidor.storage.from('ifc').remove(caminhos)
}

// Trocar a disciplina ou o uso de um arquivo não pode tirar do 4D/5D uma peça que já tem registro na obra
// (caminhão, término, medição, ligação…). Devolve o aviso, ou null se nenhuma peça com registro sai.
function perderiaRegistros(novaLista) {
  const texto = JSON.stringify([concretagens, execucaoObra, execucoes, pecasDoApp, orcamentosModelo, cronogramas].map((g) => g[obraAtualId] ?? null))
  const comRegistro = new Set([...texto.matchAll(/"([0-9A-Za-z_$]{22})(?:~p\d+)?"/g)].map((m) => m[1]))
  const ficam = new Set(juntarModelos(novaLista).elementos.map((e) => e.guid))
  const n = modeloDaObra().elementos.filter((e) => e.guid && comRegistro.has(e.guid) && !ficam.has(e.guid)).length
  return n ? `Isso tiraria do 4D/5D ${n} ${n === 1 ? 'peça que já tem' : 'peças que já têm'} registro na obra (concretagem, execução, medição, orçamento ou cronograma). Nada foi mudado.` : null
}

// Outra disciplina: só para ver no 3D (soVer) ou contando também no cronograma e no orçamento.
export function definirUsoIfc(id, contar) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  const lista = ifcsDaObra[obraAtualId] ?? []
  const este = lista.find((x) => x.id === id)
  if (!este) return falha('Arquivo não encontrado nesta obra.')
  const nova = lista.map((x) => (x.id === id ? { ...x, soVer: contar ? undefined : true } : x))
  if (nova.every((x) => x.soVer)) return falha('Pelo menos um arquivo precisa contar no 4D/5D.')
  if (contar) {
    if (!este.modelo.elementos.length) return falha('Este arquivo não tem pilares, vigas, lajes, paredes, portas nem janelas: ele fica só para ver no 3D.')
    const jaContam = new Set(lista.filter((x) => x.id !== id && !x.soVer).flatMap((x) => x.modelo.elementos.map((e) => e.guid)).filter(Boolean))
    if (este.modelo.elementos.some((e) => jaContam.has(e.guid))) return falha('Este arquivo tem peças que já estão no 4D/5D por outro arquivo: contariam em dobro.')
  }
  const aviso = perderiaRegistros(nova)
  if (aviso) return falha(aviso)
  ifcsDaObra[obraAtualId] = nova
  delete juntados[obraAtualId]
  return salvo('ifcs', copia(modeloDaObra()))
}

// A disciplina de cada arquivo: com um arquivo de Estrutura, a estrutura dos outros fica só no desenho.
export function definirDisciplinaIfc(id, disciplina) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  if (!DISCIPLINAS[disciplina]) return falha('Escolha a disciplina na lista.')
  const lista = ifcsDaObra[obraAtualId] ?? []
  if (!lista.some((x) => x.id === id)) return falha('Arquivo não encontrado nesta obra.')
  const nova = lista.map((x) => (x.id === id ? { ...x, disciplina } : x)) // lista nova: a do servidor fica intacta para desfazer
  const aviso = perderiaRegistros(nova)
  if (aviso) return falha(aviso)
  ifcsDaObra[obraAtualId] = nova
  delete juntados[obraAtualId]
  return salvo('ifcs', copia(modeloDaObra()))
}

// Tira um arquivo da obra. As ligações (cronograma, orçamento, medição) são pelo GlobalId:
// voltam sozinhas se o mesmo arquivo for carregado de novo.
export async function removerIfc(id) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  const lista = ifcsDaObra[obraAtualId] ?? []
  if (!lista.some((x) => x.id === id)) return falha('Arquivo não encontrado nesta obra.')
  if (lista.some((x) => x.id !== id) && lista.every((x) => x.id === id || x.soVer)) return falha('Este é o arquivo que conta no 4D/5D. Para mudar, use "Trocar o IFC".')
  ifcsDaObra[obraAtualId] = lista.filter((x) => x.id !== id)
  delete juntados[obraAtualId]
  const r = await salvo('ifcs', modeloDaObra() ? copia(modeloDaObra()) : null)
  if (!r.erro && nuvem()) await apagarArquivos(lista.filter((x) => x.id === id))
  return r
}

// Começar a obra do zero no 4D-5D: tira os IFCs (e os arquivos da pasta), o cronograma, as marcas de
// execução, medições da MDO, concreto, orçamento pelo modelo, preços, parâmetros das peças e o canteiro.
// Diário, pendências, FVS, plantas e funcionários ficam. Um assunto por vez; o que falhar volta ao do
// servidor e o erro é devolvido (os que já foram ficam apagados: é só apertar de novo).
const ASSUNTOS_DO_4D = ['cronograma', 'execucao_obra', 'execucoes_mdo', 'concretagens', 'orcamento_modelo', 'precos', 'pecas_app', 'canteiro', 'carometro']
export async function zerarObra4D() {
  const erro = exigirValores()
  if (erro) return falha(erro)
  const obra = obraAtualId
  for (const chave of ASSUNTOS_DO_4D) {
    if (GUARDAS[chave].ler(obra) == null) continue
    GUARDAS[chave].por(obra, null)
    const r = await salvo(chave, null, obra)
    if (r.erro) return r
  }
  const anteriores = ifcsDaObra[obra] ?? []
  if (anteriores.length) {
    ifcsDaObra[obra] = []
    delete juntados[obra]
    const r = await salvo('ifcs', null, obra)
    if (r.erro) return r
    if (nuvem()) await apagarArquivos(anteriores)
  }
  return ok(true)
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
  return ok(modeloComPartes())
}

// Os textos dos IFCs (podem ter dezenas de MB), sem cópia, cada um com o prefixo dos ids das
// peças dele no 3D. null sem nenhum arquivo.
export function obterArquivoIfc() {
  const erro = exigirValores()
  return erro ? falha(erro) : ok(textosDosIfcs())
}
// Com as disciplinas abertas só para ver: só o 4D-5D as desenha (as outras telas e quem acompanha ficam sem elas).
export function obterArquivosComDisciplinas() {
  const erro = exigirValores()
  return erro ? falha(erro) : ok(textosDosIfcs(true))
}
function textosDosIfcs(comDisciplinas = false) {
  const lista = (ifcsDaObra[obraAtualId] ?? []).filter((m) => comDisciplinas || !m.soVer)
  return lista.length ? lista.map((m) => ({ id: m.id, carga: m.carga, prefixo: prefixoDo(m.id), texto: m.texto, leve: m.leve ?? null, modeloGuardado: Boolean(m.modeloGuardado) })) : null
}

// O computador grava a versão leve do 3D de um IFC que ainda não tem (pedido do dono, 22/12: o celular não abria o 3D
// de um IFC grande) e o modelo já lido (o celular demorava lendo o IFC). Só quem edita o modelo; os arquivos são o
// mesmo IFC de outro jeito, então gravar de novo não muda nada. bytes: a versão leve, ou null quando ela já existe.
export async function salvarVersaoLeve(id, bytes) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirContexto() ?? (pode(usuarioAtual.perfil, 'editar_modelo') ? null : 'Só o engenheiro grava a versão leve do 3D.')
  if (erro) return falha(erro)
  const m = (ifcsDaObra[obraAtualId] ?? []).find((x) => x.id === id)
  if (!m) return falha('Esse IFC não está mais na obra.')
  const faltaLeve = !m.leve
  if (!faltaLeve && m.modeloGuardado) return ok(false)
  if (faltaLeve && (!(bytes instanceof Uint8Array) || !bytes.length)) return falha('A versão leve veio vazia.')
  if (nuvem() && m.caminho) {
    const subir = async (caminho, dados, oQue) => {
      const corpo = await comprimirBytes(dados)
      if (corpo.size > LIMITE_ARQUIVO) throw new Error(`${oQue} passa de 50 MB, o limite do servidor.`)
      const { error } = await servidor.storage.from('ifc').upload(caminho, corpo, { cacheControl: '31536000', contentType: 'application/gzip', upsert: true })
      if (error) throw new Error(error.message)
      await guardarNoAparelho(caminho, dados)
    }
    try {
      if (faltaLeve) await subir(caminhoLeve(m.caminho), bytes, 'A versão leve do 3D')
      if (!m.modeloGuardado) await subir(caminhoModelo(m.caminho), JSON.stringify({ versao: VERSAO_LEITOR, modelo: m.modelo }), 'O modelo lido')
    } catch (e) {
      return falha(`Não deu para guardar a versão leve do 3D: ${e.message}`)
    }
  }
  if (faltaLeve) m.leve = bytes
  m.modeloGuardado = true
  return ok(true)
}

// Tela de quem só acompanha (pedido do dono, 21/12): o modelo, os dados das peças e o plano de concretagem. Sem valores.
export function obterAcompanhamento() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirContexto() ?? (pode(usuarioAtual.perfil, 'ver_programacao') ? null : 'Você não tem acesso ao acompanhamento.')
  if (erro) return falha(erro)
  // cronograma e execução das peças entram para a Interação 4D (pedido do dono, 22/12): datas, sem valor em dinheiro
  const car = carometros[obraAtualId] ? semDadosInternos(carometros[obraAtualId]) : null
  // a foto que o servidor não abriu para esta pessoa continua como caminho: fica com as iniciais
  for (const p of car?.publico?.pessoas ?? []) if (p.foto?.startsWith(PREFIXO_FOTO)) delete p.foto
  return ok({ modelo: modeloComPartes(), texto: textosDosIfcs(), concretagens: semDadosInternos(concretagens[obraAtualId] ?? []), pecasApp: copia(pecasDoApp[obraAtualId] ?? {}), carometro: car, cronograma: cronogramas[obraAtualId] ? semDadosInternos(cronogramas[obraAtualId]) : null, execucaoObra: semDadosInternos(Object.values(execucaoObra[obraAtualId] ?? {})) })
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
  return salvo('precos', valor)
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
  return salvo('pendencias', copia(nova))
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
  return salvo('pendencias', copia(p))
}

export function anotarPendencia(id, nota) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  const p = pendenciaDaObra(id)
  if (!p) return falha('Pendência não encontrada nesta obra.')
  if (!nota?.trim()) return falha('Escreva a observação.')
  p.observacoes = acrescentarObservacao(p.observacoes, `${nota.trim()} (${usuarioAtual.nome})`, new Date())
  return salvo('pendencias', copia(p))
}

export function excluirPendencia(id) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirQualidade()
  if (erro) return falha(erro)
  if (!pode(usuarioAtual.perfil, 'apagar')) return falha('Só o engenheiro exclui pendências.')
  const i = banco.pendencias.findIndex((p) => p.id === id && p.obra_id === obraAtualId)
  if (i < 0) return falha('Pendência não encontrada nesta obra.')
  banco.pendencias.splice(i, 1)
  return salvo('pendencias', true)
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
    return salvo('fvs', copia(existente))
  }
  const novo = { id: `fvs-${crypto.randomUUID()}`, obra_id: obraAtualId, codigo: limpo.codigo, nome: limpo.nome, categoria: limpo.categoria, versao: 1, grupos: limpo.grupos }
  banco.modelosFvs.push(novo)
  return salvo('fvs', copia(novo))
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
  return salvo('fvs', copia(v))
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
  return salvo('fvs', copia(v))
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
  return salvo('fvs', copia({ nc, vistoria: v }))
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
  return salvo('fvs', copia(v))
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
  return salvo('fvs', copia(nc))
}

// Boletim de medição: a regra de 100% (lib/medicoes.js) é conferida aqui também, para que
// nenhuma tela consiga gravar uma medição acima do contratado.
export function registrarMedicao({ contrato_id, periodo_inicio, periodo_fim, itens, percentual }) {
  if (nuvem()) return soNoComputador()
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

// ── Gestão à Vista: planta com o avanço pintado ──
// Engenheiro e equipe de campo marcam; só o engenheiro sobe planta e configura etapas.
// No mock, a imagem enviada fica só neste aparelho (endereço local) e some ao recarregar.
const TIPOS_MARCACAO = ['pincel', 'ret', 'seta']
const UNIDADES_ETAPA = ['un', 'm²', 'm', 'm³', 'kg', 't']
let seqCriacao = 0
const agoraRegistro = () => `${new Date().toISOString()}-${String(++seqCriacao).padStart(6, '0')}`
function exigirPlantas(acao = 'marcar_planta') {
  const erro = exigirContexto()
  if (erro) return erro
  if (pode(usuarioAtual.perfil, acao)) return null
  return acao === 'marcar_planta' ? 'Você não tem acesso à Gestão à Vista.' : 'Só o engenheiro sobe plantas e configura etapas.'
}
const plantaDaObra = (id) => daObra(banco.plantasVisuais).find((p) => p.id === id)
const etapasDaObra = () => daObra(banco.plantaEtapas)
const marcacaoDaObra = (id) => daObra(banco.plantaMarcacoes).find((m) => m.id === id)
const foiSubstituida = (id) => banco.plantaMarcacoes.some((m) => m.substitui === id)
const textoOuNulo = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim())

export function listarPlantas() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirPlantas()
  if (erro) return falha(erro)
  const plantas = daObra(banco.plantasVisuais).map(({ textos: _t, ...p }) => ({ ...p, marcacoes: banco.plantaMarcacoes.filter((m) => m.planta_id === p.id).length }))
  return ok(copia(plantas))
}

export function abrirPlanta(id) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirPlantas()
  if (erro) return falha(erro)
  const planta = plantaDaObra(id)
  if (!planta) return falha('Planta não encontrada nesta obra.')
  return ok(copia({ planta, etapas: etapasDaObra(), marcacoes: daObra(banco.plantaMarcacoes).filter((m) => m.planta_id === id) }))
}

export function criarPlanta({ nome, pavimento, imagem_url, largura, altura, textos = null }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirPlantas('gerenciar_plantas')
  if (erro) return falha(erro)
  if (!nome?.trim()) return falha('Dê um nome para a planta.')
  if (!(largura > 0 && altura > 0) || !imagem_url) return falha('Não deu para ler a imagem da planta.')
  const nova = { id: `pl-${crypto.randomUUID()}`, obra_id: obraAtualId, nome: nome.trim(), pavimento: textoOuNulo(pavimento), imagem_url, largura, altura, textos, created_by: usuarioAtual.id, created_at: agoraRegistro() }
  banco.plantasVisuais.push(nova)
  return salvo('plantas', copia(nova))
}

export function editarPlanta(id, { nome, pavimento }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirPlantas('gerenciar_plantas')
  if (erro) return falha(erro)
  const p = plantaDaObra(id)
  if (!p) return falha('Planta não encontrada nesta obra.')
  if (!nome?.trim()) return falha('Dê um nome para a planta.')
  p.nome = nome.trim()
  p.pavimento = textoOuNulo(pavimento)
  return salvo('plantas', copia(p))
}

// Apaga a planta e as marcações dela (no banco, on delete cascade).
export function apagarPlanta(id) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirPlantas('gerenciar_plantas')
  if (erro) return falha(erro)
  if (!plantaDaObra(id)) return falha('Planta não encontrada nesta obra.')
  banco.plantasVisuais = banco.plantasVisuais.filter((p) => p.id !== id)
  banco.plantaMarcacoes = banco.plantaMarcacoes.filter((m) => m.planta_id !== id)
  return salvo('plantas', true)
}

export function salvarEtapaPlanta({ id, nome, cor, ordem, ativa = true, meta = null, unidade = 'un' }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirPlantas('gerenciar_plantas')
  if (erro) return falha(erro)
  if (!nome?.trim()) return falha('Dê um nome para a etapa.')
  if (!/^#[0-9a-f]{6}$/i.test(cor ?? '')) return falha('Escolha uma cor para a etapa.')
  if (!UNIDADES_ETAPA.includes(unidade)) return falha('Unidade inválida.')
  const metaNum = meta === '' || meta == null ? null : Number(String(meta).replace(',', '.'))
  if (metaNum != null && !(metaNum > 0)) return falha('A meta precisa ser um número maior que zero.')
  if (etapasDaObra().some((e) => e.nome.toLowerCase() === nome.trim().toLowerCase() && e.id !== id)) return falha(`Já existe a etapa ${nome.trim()}.`)
  const existente = id && etapasDaObra().find((e) => e.id === id)
  const dados = { nome: nome.trim(), cor, ordem: Number(ordem) || 0, ativa: Boolean(ativa), meta: metaNum, unidade }
  if (existente) {
    // Renomear leva as marcações junto: a etapa é texto na marcação, de propósito.
    if (existente.nome !== dados.nome) daObra(banco.plantaMarcacoes).filter((m) => m.etapa === existente.nome).forEach((m) => { m.etapa = dados.nome })
    Object.assign(existente, dados)
    return salvo('plantas', copia(existente))
  }
  const nova = { id: `pe-${crypto.randomUUID()}`, obra_id: obraAtualId, ...dados, ordem: dados.ordem || Math.max(0, ...etapasDaObra().map((e) => e.ordem)) + 1 }
  banco.plantaEtapas.push(nova)
  return salvo('plantas', copia(nova))
}

// As marcações antigas continuam na planta com o nome que tinham (voltam como etapa "legado").
export function apagarEtapaPlanta(id) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirPlantas('gerenciar_plantas')
  if (erro) return falha(erro)
  if (!etapasDaObra().some((e) => e.id === id)) return falha('Etapa não encontrada nesta obra.')
  banco.plantaEtapas = banco.plantaEtapas.filter((e) => e.id !== id)
  return salvo('plantas', true)
}

function validarMarcacao(m) {
  if (!TIPOS_MARCACAO.includes(m.tipo)) return 'Tipo de desenho inválido.'
  if (!m.etapa?.trim()) return 'Escolha a etapa.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(m.data ?? '')) return 'Escolha a data da marcação.'
  if (m.quantidade != null && !(Number(m.quantidade) >= 0)) return 'A quantidade precisa ser um número igual ou maior que zero.'
  const p = m.pontos ?? {}
  const num = (...v) => v.every(Number.isFinite)
  if (m.tipo === 'ret' && !num(p.x, p.y, p.w, p.h)) return 'Retângulo sem medidas.'
  if (m.tipo === 'seta' && !num(p.x1, p.y1, p.x2, p.y2)) return 'Seta sem pontas.'
  if (m.tipo === 'pincel' && !(Array.isArray(p.pts) && p.pts.length >= 2)) return 'Traço curto demais.'
  return null
}

function novaMarcacao(planta_id, dados) {
  return {
    id: `pm-${crypto.randomUUID()}`, obra_id: obraAtualId, planta_id, etapa: dados.etapa.trim(), cor: dados.cor, tipo: dados.tipo, pontos: copia(dados.pontos),
    data: dados.data, rotulo: textoOuNulo(dados.rotulo), quantidade: dados.quantidade == null ? null : Number(dados.quantidade),
    rotacao: Number(dados.rotacao) || 0, espessura: Number(dados.espessura) || 1,
    lote: textoOuNulo(dados.lote), nota: textoOuNulo(dados.nota), lote_cor: dados.lote_cor || null, substitui: dados.substitui ?? null,
    created_by: usuarioAtual.id, criado_por_nome: usuarioAtual.nome, created_at: agoraRegistro(),
  }
}

export function criarMarcacao(planta_id, dados) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirPlantas()
  if (erro) return falha(erro)
  if (!plantaDaObra(planta_id)) return falha('Planta não encontrada nesta obra.')
  const invalida = validarMarcacao(dados)
  if (invalida) return falha(invalida)
  const nova = novaMarcacao(planta_id, { ...dados, substitui: null })
  banco.plantaMarcacoes.push(nova)
  return salvo('plantas', copia(nova))
}

// Avançar de etapa nunca sobrescreve: nasce um registro novo apontando o anterior,
// com a mesma forma, nome, rotação e espessura.
export function avancarMarcacao(id, { etapa, cor, data, quantidade = null, lote, nota, lote_cor }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirPlantas()
  if (erro) return falha(erro)
  const anterior = marcacaoDaObra(id)
  if (!anterior) return falha('Marcação não encontrada nesta obra.')
  if (foiSubstituida(id)) return falha('Esta peça já avançou. Toque na marcação que está na planta.')
  if (anterior.etapa === etapa) return falha(`Esta peça já está em ${etapa}.`)
  const dados = { ...anterior, etapa, cor, data, quantidade, lote, nota, lote_cor, substitui: id }
  const invalida = validarMarcacao(dados)
  if (invalida) return falha(invalida)
  const nova = novaMarcacao(anterior.planta_id, dados)
  banco.plantaMarcacoes.push(nova)
  return salvo('plantas', copia(nova))
}

export function editarMarcacao(id, { rotulo, quantidade }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirPlantas()
  if (erro) return falha(erro)
  const m = marcacaoDaObra(id)
  if (!m) return falha('Marcação não encontrada nesta obra.')
  if (quantidade !== undefined && quantidade !== null && !(Number(quantidade) >= 0)) return falha('A quantidade precisa ser um número igual ou maior que zero.')
  if (quantidade !== undefined) m.quantidade = quantidade === null ? null : Number(quantidade)
  if (rotulo !== undefined) m.rotulo = textoOuNulo(rotulo)
  return salvo('plantas', copia(m))
}

// Apagar a etapa mais nova de uma peça faz a anterior voltar para a planta.
export function apagarMarcacao(id) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirPlantas()
  if (erro) return falha(erro)
  if (!marcacaoDaObra(id)) return falha('Marcação não encontrada nesta obra.')
  if (foiSubstituida(id)) return falha('Esta peça já avançou de etapa. Apague primeiro a marcação mais nova.')
  banco.plantaMarcacoes = banco.plantaMarcacoes.filter((m) => m.id !== id)
  return salvo('plantas', true)
}

// ── Cronograma do MS Project (XML), ligado ao IFC ──
// Só o engenheiro carrega e ajusta. No mock fica na memória, um por obra, até recarregar a página.
// Os ajustes da ligação (tarefa → pavimento e tipos de peça) ficam guardados junto.
const cronogramas = {}
const exigirCronograma = () => exigirContexto() ?? (pode(usuarioAtual.perfil, 'editar_cronograma') ? null : 'Só o engenheiro carrega o cronograma.')

export function importarProject(texto, arquivo) {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  try {
    const projeto = lerProjectXml(texto)
    cronogramas[obraAtualId] = { arquivo, projeto, ...trocarCronograma(cronogramas[obraAtualId], projeto) }
    return salvo('cronograma', copia(cronogramas[obraAtualId]))
  } catch (e) {
    return falha(e.message)
  }
}

// O texto do PDF (páginas com pedaços e posição) é tirado na tela por components/lerPdf.js.
export function importarCronogramaPdf(paginas, arquivo) {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  try {
    const projeto = montarCronogramaDoPdf(paginas, arquivo)
    cronogramas[obraAtualId] = { arquivo, projeto, ...trocarCronograma(cronogramas[obraAtualId], projeto) }
    return salvo('cronograma', copia(cronogramas[obraAtualId]))
  } catch (e) {
    return falha(e.message)
  }
}

// Cronograma em CSV (MS Project "Salvar como CSV" ou Excel): mesmo caminho do PDF.
export function importarCronogramaCsv(texto, arquivo) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  try {
    const projeto = montarCronogramaDoCsv(texto, arquivo)
    cronogramas[obraAtualId] = { arquivo, projeto, ...trocarCronograma(cronogramas[obraAtualId], projeto) }
    return salvo('cronograma', copia(cronogramas[obraAtualId]))
  } catch (e) {
    return falha(e.message)
  }
}

export async function carregarProjectExemplo() {
  try {
    const resposta = await fetch('/exemplo-cronograma.xml')
    if (!resposta.ok) return falha('O cronograma de exemplo não foi encontrado.')
    return importarProject(await resposta.text(), 'exemplo-cronograma.xml (fictício)')
  } catch {
    return falha('Sem conexão com o app para buscar o exemplo.')
  }
}

export function obterProject() {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  return ok(cronogramas[obraAtualId] ? { ...copia(cronogramas[obraAtualId]), podeDesfazer: Boolean(desfazeres[obraAtualId]?.length) } : null)
}

// ajuste = { pavimentoId, tipos } ou null para voltar à ligação automática.
export function ajustarLigacao(uid, ajuste) {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  const c = cronogramas[obraAtualId]
  if (!c) return falha('Carregue o cronograma do Project antes.')
  if (!c.projeto.tarefas.some((x) => x.uid === uid && !x.resumo)) return falha('Tarefa não encontrada no cronograma.')
  if (ajuste && !(Array.isArray(ajuste.tipos))) return falha('Escolha os tipos de peça.')
  if (ajuste) c.ajustes[uid] = { pavimentoId: ajuste.pavimentoId || null, tipos: [...ajuste.tipos] }
  else delete c.ajustes[uid]
  return salvo('cronograma', copia(c.ajustes))
}

// Ligação feita clicando na peça do 3D, guardada pelo GlobalId do IFC (não muda quando o modelo
// é exportado de novo): uids = tarefas da peça ([] = nenhuma), null = volta ao automático.
export const ligarPeca = (guid, uids) => ligarPecas([{ guid, uids }])

// Várias peças de uma vez (o andar inteiro): confere todas antes e grava UMA vez no servidor.
// Peça por peça eram centenas de envios em fila e a tela parecia não integrar.
export function ligarPecas(pares) {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  const c = cronogramas[obraAtualId]
  if (!c) return falha('Carregue o cronograma antes.')
  if (!Array.isArray(pares) || !pares.length) return falha('Escolha as peças.')
  const validas = new Set(c.projeto.tarefas.filter((x) => !x.resumo).map((x) => x.uid))
  for (const { guid, uids } of pares) {
    if (!guidValido(guid)) return falha('Peça inválida.')
    if (uids !== null && (!Array.isArray(uids) || uids.some((u) => !validas.has(u)))) return falha('Tarefa não encontrada no cronograma.')
  }
  for (const { guid, uids } of pares) {
    if (uids === null) delete c.pecas[guid]
    else c.pecas[guid] = [...new Set(uids)]
  }
  return salvo('cronograma', copia(c.pecas))
}

// Guarda o cronograma de agora como linha de base (substitui a anterior, inclusive a do arquivo).
export function salvarLinhaDeBase() {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  const c = cronogramas[obraAtualId]
  if (!c) return falha('Carregue o cronograma antes.')
  c.linhaDeBase = fotografarLinhaDeBase(c.projeto, hojeISO())
  return salvo('cronograma', copia(c.linhaDeBase))
}

// ── Construir e editar o cronograma no app ──
// Começa um cronograma vazio, para montar tarefa a tarefa clicando nas peças do 3D.
export function comecarCronogramaNoApp() {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  if (cronogramas[obraAtualId]) return falha('Esta obra já tem um cronograma. Edite o que está aí, ou remova antes de começar outro.')
  const nome = nomeDaObra()
  cronogramas[obraAtualId] = { arquivo: 'criado no app', projeto: cronogramaVazio(nome), ajustes: {}, pecas: {}, linhaDeBase: null }
  return salvo('cronograma', copia(cronogramas[obraAtualId]))
}

// Cria (uid nulo) ou edita uma tarefa. `guids`: peças (GlobalId) que entram nesta tarefa, sem
// sair das tarefas que já tinham. Grupo (resumo) não tem datas: { nome, grupo: true }.
export function salvarTarefa(uid, dados, { guids = [] } = {}) {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  const c = cronogramas[obraAtualId]
  if (!c) return falha('Carregue ou comece um cronograma antes.')
  const existente = uid && c.projeto.tarefas.find((t) => t.uid === uid)
  if (uid && !existente) return falha('Tarefa não encontrada no cronograma.')
  const ehGrupo = dados.grupo || existente?.resumo
  const invalidos = validarTarefa(ehGrupo ? { ...dados, inicio: '2000-01-01', fim: '2000-01-01', pct: 0 } : dados)
  if (Object.keys(invalidos).length) return falha(Object.values(invalidos)[0])
  try {
    let tarefaUid = uid
    if (uid) c.projeto = editarTarefa(c.projeto, uid, dados)
    else ({ projeto: c.projeto, uid: tarefaUid } = criarTarefa(c.projeto, dados))
    if (guids.length) {
      const modelo = modeloComPartes()
      const ligacoes = modelo ? ligarTarefas(c.projeto, modelo, c.ajustes, c.pecas) : []
      for (const guid of guids) {
        if (!guidValido(guid)) return falha('Peça inválida.')
        const id = modelo?.elementos.find((e) => e.guid === guid)?.id
        const atuais = id ? tarefasDaPeca(ligacoes, id) : (c.pecas[guid] ?? [])
        c.pecas[guid] = [...new Set([...atuais, tarefaUid])]
      }
    }
    return salvo('cronograma', { uid: tarefaUid, cronograma: copia(c) })
  } catch (e) {
    return falha(e.message)
  }
}

// Prazo das peças vindo do orçamento: a tarefa "Serviço · Pavimento" dentro do grupo do
// pavimento ganha estas datas (nasce se faltar) e as peças passam a ser dela. Sem cronograma,
// começa um no app: é assim que o cronograma vai sendo construído peça a peça.
export function agendarPecas(guids, { grupo = null, nome, inicio, fim }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  // Lista vazia vale: cria a tarefa e o engenheiro escolhe as peças tocando no 3D.
  if (!Array.isArray(guids) || guids.some((g) => !guidValido(g))) return falha('Peça inválida.')
  const invalidos = validarTarefa({ nome, inicio, fim, pct: 0 })
  if (Object.keys(invalidos).length) return falha(Object.values(invalidos)[0])
  if (!cronogramas[obraAtualId]) {
    const nomeObra = nomeDaObra()
    cronogramas[obraAtualId] = { arquivo: 'criado no app', projeto: cronogramaVazio(nomeObra), ajustes: {}, pecas: {}, linhaDeBase: null }
  }
  const c = cronogramas[obraAtualId]
  try {
    const r = agendarTarefa(c.projeto, { grupo, nome, inicio, fim })
    c.projeto = r.projeto
    const modelo = modeloComPartes()
    const ligacoes = modelo ? ligarTarefas(c.projeto, modelo, c.ajustes, c.pecas) : []
    for (const guid of guids) {
      const id = modelo?.elementos.find((e) => e.guid === guid)?.id
      const atuais = id ? tarefasDaPeca(ligacoes, id) : (c.pecas[guid] ?? [])
      c.pecas[guid] = [...new Set([...atuais, r.uid])]
    }
    return salvo('cronograma', { uid: r.uid, criada: r.criada, cronograma: copia(c) })
  } catch (e) {
    return falha(e.message)
  }
}

// Apaga a tarefa e tira ela das ligações feitas à mão.
export function apagarTarefaDoCronograma(uid) {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  const c = cronogramas[obraAtualId]
  if (!c) return falha('Carregue ou comece um cronograma antes.')
  try {
    c.projeto = apagarTarefa(c.projeto, uid)
  } catch (e) {
    return falha(e.message)
  }
  delete c.ajustes[uid]
  for (const g of Object.keys(c.pecas)) c.pecas[g] = c.pecas[g].filter((u) => u !== uid)
  return salvo('cronograma', copia(c))
}

export function removerProject() {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  delete cronogramas[obraAtualId]
  return salvo('cronograma', true)
}

// ── MDO: quem fez cada peça do modelo, de quando a quando ──
// Só o engenheiro registra (é dado de medição). No mock fica na memória, por obra, até recarregar.
// Um registro por peça (GlobalId) e por serviço: { guid, servico, equipe: [ids], inicio, fim, concluida, por }.
const execucoes = {}
const exigirMdo = () => exigirContexto() ?? (pode(usuarioAtual.perfil, 'alocar_mdo') ? null : 'Só o engenheiro aloca a mão de obra.')

export function listarFuncionarios() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirMdo()
  if (erro) return falha(erro)
  return ok(copia(daObra(banco.funcionarios).filter((f) => f.ativo)))
}

// Cadastra (sem id) ou edita (com id) um funcionário da obra. ativo: false tira das listas sem
// apagar (os registros antigos continuam com o nome dele).
// precoM3 (opcional): quanto ele recebe por m³; vazio = sem preço (fora da conta do pagamento).
export function salvarFuncionario({ id, nome, funcao, empresa, precoM3 = null, ativo = true, foto }) {
  const erro = exigirMdo()
  if (erro) return falha(erro)
  const invalido = validarFuncionario({ nome, funcao, precoM3 })
  if (invalido) return falha(invalido)
  const preco = String(precoM3 ?? '').trim() === '' ? null : typeof precoM3 === 'number' ? precoM3 : lerPreco(precoM3)
  // foto do carômetro (22/12): a que vem de lerFotosLocais (sobe com a gravação), a que já estava, ou null para tirar
  if (!fotoAceita(foto)) return falha('Foto inválida.')
  const campos = { nome: nome.trim(), funcao: funcao.trim(), empresa: String(empresa ?? '').trim(), precoM3: preco, ativo: Boolean(ativo), ...(foto !== undefined && { foto }) }
  const daObraAtual = daObra(banco.funcionarios)
  const repetido = daObraAtual.find((x) => x.id !== id && x.ativo && x.nome.toLowerCase() === campos.nome.toLowerCase())
  if (repetido) return falha(`${repetido.nome} já está cadastrado nesta obra.`)
  const atual = id ? daObraAtual.find((x) => x.id === id) : null
  if (id && !atual) return falha('Funcionário não encontrado nesta obra.')
  if (atual) Object.assign(atual, campos)
  else banco.funcionarios.push({ id: `fu-${crypto.randomUUID()}`, obra_id: obraAtualId, ...campos })
  return salvo('funcionarios', copia(daObra(banco.funcionarios).filter((x) => x.ativo)))
}

// Foto nova (data:/blob:) ou o link de uma que veio do servidor (caminhoDaFoto o leva de volta ao caminho); nada de endereço de fora.
const fotoAceita = (f) => f == null || (typeof f === 'string' && (/^(data:image\/|blob:)/.test(f) || caminhoDaFoto.has(f)))
// As fotos 3x4 de vários de uma vez (29/12), numa gravação só. fotos: { funcionarioId: link | null (tira) }.
export async function salvarFotosDaEquipe(fotos) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirMdo()
  if (erro) return falha(erro)
  const lista = daObra(banco.funcionarios), pares = Object.entries(fotos ?? {}).map(([id, foto]) => [lista.find((f) => f.id === id && f.ativo), foto])
  if (!pares.length) return falha('Escolha pelo menos uma foto.')
  if (pares.some(([f]) => !f)) return falha('Esse funcionário não está mais na obra.')
  if (pares.some(([, foto]) => foto === undefined || !fotoAceita(foto))) return falha('Foto inválida.')
  for (const [f, foto] of pares) f.foto = foto
  return salvo('funcionarios', true)
}

export function listarExecucoes() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirMdo()
  if (erro) return falha(erro)
  return ok(copia(Object.values(execucoes[obraAtualId] ?? {})))
}

// Registra a equipe, o início, o término e se a peça foi concluída, numa ou em várias peças
// (troca o registro anterior). Equipe vazia sem término apaga o registro da peça.
// quantidades: { guid: m³ produzido } e precoMO: R$ por m³ de mão de obra → valor a pagar de cada peça.
export function registrarExecucao(guids, funcionarioIds, { servico, inicio, fim = null, concluida = false, quantidades = {}, precoMO = null }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirMdo()
  if (erro) return falha(erro)
  if (!Array.isArray(guids) || guids.length === 0 || guids.some((g) => !guidValido(g))) return falha('Peça inválida.')
  const ativos = daObra(banco.funcionarios).filter((f) => f.ativo)
  const daObraIds = new Set(ativos.map((f) => f.id))
  if (!Array.isArray(funcionarioIds) || funcionarioIds.some((id) => !daObraIds.has(id))) return falha('Funcionário não encontrado nesta obra.')
  if (!SERVICOS.includes(servico)) return falha('Escolha o serviço (armação, concretagem ou execução).')
  const invalida = validarExecucao({ inicio, fim, concluida }) ?? guids.map((g) => validarProducao({ quantidade: quantidades[g], preco: precoMO })).find(Boolean)
  if (invalida) return falha(invalida)
  const preco = String(precoMO ?? '').trim() === '' ? null : lerPreco(precoMO)
  const daObraAtual = (execucoes[obraAtualId] ??= {})
  for (const guid of guids) {
    const chave = `${guid}|${servico}`
    if (funcionarioIds.length === 0 && !fim && !concluida) { delete daObraAtual[chave]; continue }
    const quantidade = String(quantidades[guid] ?? '').trim() === '' ? null : lerMedida(quantidades[guid])
    // Funcionário com preço por m³: cada um recebe m³ × o preço dele (guardado como foi na hora:
    // mudar o preço depois não muda medição antiga); a equipe vale a soma.
    const pag = pagamentosDaEquipe(quantidade, ativos.filter((f) => funcionarioIds.includes(f.id)))
    const precoFinal = pag.preco ?? preco
    daObraAtual[chave] = { guid, servico, equipe: [...new Set(funcionarioIds)], inicio, fim: fim || null, concluida: Boolean(concluida), quantidade, precoMO: precoFinal, valor: pag.linhas.length ? pag.total : valorDaMedicao(quantidade, precoFinal), pagamentos: pag.linhas, por: usuarioAtual.nome }
  }
  return depoisDeMarcar(salvo('execucoes_mdo', copia(Object.values(daObraAtual))), guids)
}

// ── Acompanhamento da obra: início e término real de cada peça ──
// Um registro por peça (GlobalId): { guid, inicio, fim, por }. Engenheiro e equipe de campo
// marcam (quem está na obra vê a peça pronta). No mock fica na memória, por obra, até recarregar.
const execucaoObra = {}

export function listarExecucaoObra() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirContexto()
  if (erro) return falha(erro)
  return ok(copia(Object.values(execucaoObra[obraAtualId] ?? {})))
}

// Marca o início e o término (ou só o início) de uma ou várias peças. Datas vazias limpam.
// manterInicio (marcar várias como concluídas ou não): cada peça guarda o início que já tinha;
// concluir sem início usa o término como início; "não concluída" tira só o término (e a hora dele).
// horaInicio/horaFim (HH:MM), m3 (concreto lançado), m3Solicitado e aco (kg) são opcionais; volumes e aço só
// valem para uma peça. Campo não informado (undefined) fica como estava; null ou '' limpa.
export function marcarExecucaoPeca(guids, { inicio, fim = null, manterInicio = false, horaInicio, horaFim, m3, m3Solicitado, aco }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirContexto() ?? (pode(usuarioAtual.perfil, 'acompanhar_obra') ? null : 'Só o engenheiro e a equipe de campo marcam o andamento da obra.')
  if (erro) return falha(erro)
  if (!Array.isArray(guids) || guids.length === 0 || guids.some((g) => !guidValido(g))) return falha('Peça inválida.')
  const daObra = (execucaoObra[obraAtualId] ??= {})
  if (manterInicio) {
    if (fim && !/^\d{4}-\d{2}-\d{2}$/.test(fim)) return falha('Data de término inválida.')
    for (const guid of guids) {
      const ini = daObra[guid]?.inicio ?? inicio ?? fim
      if (!ini) { delete daObra[guid]; continue }
      daObra[guid] = { ...daObra[guid], guid, inicio: fim && ini > fim ? fim : ini, fim: fim || null, horaFim: fim ? daObra[guid]?.horaFim ?? null : null, por: usuarioAtual.nome }
    }
    return depoisDeMarcar(salvo('execucao_obra', copia(Object.values(daObra))), guids)
  }
  const limpar = !inicio && !fim
  if (!limpar) {
    const invalida = validarExecucaoPeca({ inicio, fim, horaInicio, horaFim, m3, m3Solicitado, aco })
    if (invalida) return falha(invalida)
    if ((m3 != null || m3Solicitado != null || aco != null) && guids.length > 1) return falha('Os volumes e o aço são de uma peça só: marque as peças uma por vez.')
  }
  const ou = (novo, antigo) => (novo === undefined ? antigo ?? null : novo === '' ? null : novo)
  for (const guid of guids) {
    const a = daObra[guid]
    if (limpar) delete daObra[guid]
    else daObra[guid] = { guid, inicio, horaInicio: ou(horaInicio, a?.horaInicio), fim: fim || null, horaFim: fim ? ou(horaFim, a?.horaFim) : null, m3: ou(m3, a?.m3), m3Solicitado: ou(m3Solicitado, a?.m3Solicitado), aco: ou(aco, a?.aco), por: usuarioAtual.nome }
  }
  return depoisDeMarcar(salvo('execucao_obra', copia(Object.values(daObra))), guids)
}

// Marcar a peça feita (término no Acompanhamento ou medição concluída) atualiza o % das tarefas
// dela no cronograma: as peças feitas da tarefa, pesadas pelo custo (sem orçamento, por peça).
// Assim a evolução marcada na obra vira o % do cronograma (o que o Project exporta e a aba Execução % mostra).
async function depoisDeMarcar(promessa, guids) {
  const obra = obraAtualId
  const r = await promessa
  if (r.erro) return r
  try {
    return await pctPelasMarcas(obra, guids, r)
  } catch (e) {
    return { data: r.data, erro: `A marcação foi salva, mas o % do cronograma não foi recalculado: ${e.message}` }
  }
}

async function pctPelasMarcas(obra, guids, r) {
  const c = cronogramas[obra]
  const modelo = modeloComPartes(obra)
  if (!c || !modelo) return r
  const ligacoes = ligarTarefas(c.projeto, modelo, c.ajustes, c.pecas)
  const alvo = new Set(modelo.elementos.filter((e) => guids.includes(e.guid)).map((e) => e.id))
  const uids = ligacoes.filter((l) => l.pecas.some((id) => alvo.has(id))).map((l) => l.uid)
  if (!uids.length) return r
  const projeto = comPctDasMarcas(obra, c.projeto, modelo, ligacoes, uids)
  if (projeto === c.projeto) return r
  c.projeto = projeto
  const s = await salvo('cronograma', true, obra)
  return s.erro ? { data: r.data, erro: `A marcação foi salva, mas o % do cronograma não: ${s.erro}` } : r
}

// O cronograma com o % dessas tarefas refeito pelas peças marcadas (o mesmo objeto, se nada muda).
function comPctDasMarcas(obra, original, modelo, ligacoes, uids) {
  const fim = fimRealDasPecas(modelo.elementos, Object.values(execucaoObra[obra] ?? {}), Object.values(execucoes[obra] ?? {}))
  const o = orcamentosModelo[obra]
  const custo = o ? calcularOrcamento({ ...o, medidas: medidasDaObra(obra) }, modelo.elementos).custoPorPecaId : null
  const pcts = pctDasTarefasPelasPecas({ ligacoes, uids, feita: (id) => Boolean(fim[id]), pesoDe: (id) => custo?.[id] ?? 0 })
  let projeto = original
  for (const uid of Object.keys(pcts)) {
    const tarefa = projeto.tarefas.find((x) => String(x.uid) === uid && !x.resumo)
    if (!tarefa) continue
    // O % que a tarefa tinha antes da primeira marcação (do Project, ou digitado) fica guardado
    // como piso: marcar uma peça não derruba uma tarefa que já estava em 60%.
    const piso = tarefa.pctAntesDasMarcas ?? tarefa.pct ?? 0
    const novo = Math.max(piso, pcts[uid])
    if (tarefa.pctAntesDasMarcas == null) projeto = { ...projeto, tarefas: projeto.tarefas.map((x) => (x === tarefa ? { ...x, pctAntesDasMarcas: piso } : x)) }
    if (novo !== tarefa.pct) projeto = editarTarefa(projeto, tarefa.uid, { pct: novo })
  }
  return projeto
}

// ── Grupo de integração: mudar de uma vez as peças de uma tarefa (datas, mover, desvincular, duplicar) ──
// As regras e o resumo que a pessoa confirma saem de planejarMudanca (grupoIntegracao.js). Cada ação
// fica no histórico do cronograma; o desfazer volta tudo o que ela mexeu, só nesta sessão (memória)
// e só se nada mudou depois, para não apagar o que veio em seguida.
const desfazeres = {} // obra → [{ id, antes, depois }], a última por cima
const LIMITE_DESFAZER = 10
const LIMITE_HISTORICO = 200
const retrato = (obra) => { const c = cronogramas[obra]; return JSON.stringify([c.projeto, c.ajustes, c.pecas, execucaoObra[obra] ?? null]) }

export async function mudarGrupo(acao) {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  const obra = obraAtualId
  const c = cronogramas[obra]
  const modelo = modeloComPartes(obra)
  if (!c || !modelo) return falha('Carregue o IFC e o cronograma antes.')
  if (!Array.isArray(acao?.guids) || acao.guids.some((g) => !guidValido(g))) return falha('Peça inválida.')
  const marcadas = execucaoObra[obra] ?? {}
  const feitasAgora = () => fimRealDasPecas(modelo.elementos, Object.values(execucaoObra[obra] ?? {}), Object.values(execucoes[obra] ?? {}))
  let plano
  try {
    plano = planejarMudanca({ cronograma: c, elementos: modelo.elementos, ligacoes: ligarTarefas(c.projeto, modelo, c.ajustes, c.pecas), acao, execucao: marcadas, feitas: feitasAgora(), hoje: hojeISO() })
  } catch (e) { return falha(e.message) }
  if (plano.erro) return falha(plano.erro)
  const antes = retrato(obra)
  if (plano.marcas) {
    const d = (execucaoObra[obra] ??= {})
    for (const [guid, { inicio, fim }] of Object.entries(plano.marcas)) d[guid] = { ...d[guid], guid, inicio, fim, horaFim: fim ? d[guid]?.horaFim ?? null : null, por: usuarioAtual.nome }
    const r = await salvo('execucao_obra', true, obra)
    if (r.erro) return r
  }
  const atual = cronogramas[obra]
  Object.assign(atual, { projeto: plano.projeto, ajustes: plano.ajustes, pecas: plano.pecas })
  const ligacoes = ligarTarefas(atual.projeto, modelo, atual.ajustes, atual.pecas)
  const guidDe = Object.fromEntries(modelo.elementos.map((e) => [e.id, e.guid]))
  const feitas = feitasAgora()
  const refazer = ligacoes.filter((l) => (plano.marcas ? l.pecas.some((id) => plano.marcas[guidDe[id]]) : plano.uids.includes(l.uid))
    && (l.pecas.some((id) => feitas[id]) || atual.projeto.tarefas.find((x) => x.uid === l.uid)?.pctAntesDasMarcas != null)).map((l) => l.uid)
  if (refazer.length) atual.projeto = comPctDasMarcas(obra, atual.projeto, modelo, ligacoes, refazer)
  const id = crypto.randomUUID()
  const { resumo } = plano
  atual.historico = [{
    id, em: agoraLocal(new Date()), por: usuarioAtual.nome, acao: NOME_ACAO[acao.tipo], n: resumo.n, texto: textoDoResumo(acao.tipo, resumo),
    sucessoras: resumo.sucessoras.slice(0, 30).map(({ nome, antes: a, depois: b }) => ({ nome, antes: a, depois: b })), desfeito: null,
  }, ...(atual.historico ?? [])].slice(0, LIMITE_HISTORICO)
  const depois = retrato(obra)
  const r = await salvo('cronograma', true, obra)
  if (r.erro) return plano.marcas ? falha(`As datas reais foram salvas, mas o cronograma não: ${r.erro}`) : r
  desfazeres[obra] = [...(desfazeres[obra] ?? []), { id, antes, depois }].slice(-LIMITE_DESFAZER)
  return ok({ destaque: plano.destaque, resumo })
}

export async function desfazerGrupo() {
  const erro = exigirCronograma()
  if (erro) return falha(erro)
  const obra = obraAtualId
  const ultima = desfazeres[obra]?.at(-1)
  if (!ultima || !cronogramas[obra]) return falha('Não há mudança em massa para desfazer.')
  if (retrato(obra) !== ultima.depois) { delete desfazeres[obra]; return falha('O cronograma ou as marcações mudaram depois dessa ação. Para não apagar a mudança mais nova, o desfazer não foi feito.') }
  const [projeto, ajustes, pecas, marcas] = JSON.parse(ultima.antes)
  if (JSON.stringify(marcas) !== JSON.stringify(execucaoObra[obra] ?? null)) {
    if (marcas) execucaoObra[obra] = marcas
    else delete execucaoObra[obra]
    const r = await salvo('execucao_obra', true, obra)
    if (r.erro) return r
  }
  const c = cronogramas[obra]
  Object.assign(c, { projeto, ajustes, pecas, historico: (c.historico ?? []).map((h) => (h.id === ultima.id ? { ...h, desfeito: { em: agoraLocal(new Date()), por: usuarioAtual.nome } } : h)) })
  const r = await salvo('cronograma', true, obra)
  if (r.erro) return r
  desfazeres[obra].pop()
  return ok(true)
}

// ── Qualidade do concreto na peça ──
// Cada caminhão da concretagem: { id, guid, data, chegada, saida, slump, rompimentos: [{ id, idade, mpa: [CP1, CP2] }] }
// (um rompimento por idade de IDADES_CP; a data sai de concretagem + idade).
// Engenheiro e equipe de campo registram (`registrar_qualidade`). No mock fica na memória, por obra.
const concretagens = {}
const erroQualidade = () => exigirContexto() ?? (pode(usuarioAtual.perfil, 'registrar_qualidade') ? null : 'Só o engenheiro e a equipe de campo registram a qualidade.')

export function listarConcretagens() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirContexto()
  if (erro) return falha(erro)
  return ok(copia(concretagens[obraAtualId] ?? []))
}

// Cria (sem id) ou edita (com id) um caminhão; editar mantém os rompimentos.
export function salvarCaminhao(guid, { id, data, chegada, saida, slump }) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  if (!guidValido(guid)) return falha('Peça inválida.')
  const campos = { data, chegada, saida: saida || null, slump }
  const invalido = validarCaminhao(campos)
  if (invalido) return falha(invalido)
  const lista = (concretagens[obraAtualId] ??= [])
  const atual = id ? lista.find((c) => c.id === id) : null
  if (id && !atual) return falha('Caminhão não encontrado.')
  if (atual) Object.assign(atual, campos, { por: usuarioAtual.nome })
  else lista.push({ id: `cc-${crypto.randomUUID()}`, guid, ...campos, rompimentos: [], por: usuarioAtual.nome })
  return salvo('concretagens', copia(lista))
}

// Grava os MPa dos dois corpos de prova de uma idade; a mesma idade de novo troca os valores (não duplica).
export function registrarRompimento(caminhaoId, { idade, mpa }) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const { caminhao } = acharCaminhao(caminhaoId)
  if (!caminhao) return falha('Caminhão não encontrado.')
  const invalido = validarRompimento({ idade, mpa })
  if (invalido) return falha(invalido)
  const atual = caminhao.rompimentos.find((r) => r.idade === idade)
  if (atual) Object.assign(atual, { mpa: [...mpa], por: usuarioAtual.nome })
  else caminhao.rompimentos.push({ id: `rp-${crypto.randomUUID()}`, idade, mpa: [...mpa], por: usuarioAtual.nome })
  caminhao.rompimentos.sort((a, b) => a.idade - b.idade)
  return salvo('concretagens', copia(concretagens[obraAtualId]))
}

// Apaga um rompimento (com rompimentoId) ou o caminhão inteiro.
export function apagarRegistroConcreto(caminhaoId, rompimentoId = null) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const { caminhao, dono } = acharCaminhao(caminhaoId)
  if (!caminhao) return falha('Caminhão não encontrado.')
  if (rompimentoId) caminhao.rompimentos = caminhao.rompimentos.filter((r) => r.id !== rompimentoId)
  else dono.splice(dono.indexOf(caminhao), 1)
  return salvo('concretagens', copia(lista))
}

// O caminhão pelo id: os antigos (um por peça) ficam na lista; os da concretagem do dia, dentro dela.
function acharCaminhao(id) {
  const lista = concretagens[obraAtualId] ?? []
  const solto = lista.find((c) => c.id === id && !c.pecas)
  if (solto) return { caminhao: solto, dono: lista }
  for (const c of lista) {
    const k = c.caminhoes?.find((x) => x.id === id)
    if (k) return { caminhao: k, dono: c.caminhoes }
  }
  return { caminhao: null, dono: null }
}

// ── Concretagem do dia: várias peças, a classe e o volume pedido, e os caminhões dela ──
// Fica na mesma lista 'concretagens' (é ela que sobe para o servidor); o que a separa dos caminhões
// antigos é ter `pecas`: { id, data, titulo, classe, pedidoM3, concreteira, pecas: [guid], caminhoes: [...] }.
// Cria (sem id) ou edita (com id); editar mantém os caminhões.
export function salvarConcretagemDoDia({ id, numero = '', horaInicio = null, horaFim = null, data, titulo, classe, pedidoM3 = null, concreteira = '', pecas, terminoPrevisto, cargaCaminhao, fckSolicitado, pedidos, finalizada, semPecas = false }) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const guids = [...new Set(pecas ?? [])]
  // vários concretos (pedido do dono, 22/12): o 1º pedido é o fckSolicitado e o volume solicitado é a soma
  // null = quem regravou copiando a concretagem de um concreto só: não mexe
  if (pedidos != null) {
    const inv = validarPedidos(pedidos)
    if (inv) return falha(inv)
    ;({ fckSolicitado, pedidoM3 } = resumoDosPedidos(pedidos))
  }
  const lista = (concretagens[obraAtualId] ??= [])
  const atual = id ? lista.find((c) => c.id === id && ehConcretagemDoDia(c)) : null
  // quem não manda os pedidos (Controle tecnológico) não desfaz os vários concretos
  if (pedidos == null && atual?.pedidos) ({ fckSolicitado, pedidoM3 } = resumoDosPedidos(atual.pedidos))
  // o término já salvo também é conferido contra a data nova (quem edita pelo Controle tecnológico não o manda)
  const invalido = validarConcretagem({ data, classe, pedidoM3, pecas: guids, horaInicio, horaFim, terminoPrevisto: terminoPrevisto === undefined ? atual?.terminoPrevisto : terminoPrevisto, cargaCaminhao, fckSolicitado, finalizada, semPecas: semPecas || (atual && !atual.pecas.length) })
  if (invalido) return falha(invalido)
  if (guids.some((g) => !guidValido(g))) return falha('Peça inválida.')
  const campos = { numero: String(numero ?? '').trim(), horaInicio: horaInicio || null, horaFim: horaFim || null, data, titulo: String(titulo ?? '').trim(), classe: lerClasse(classe), pedidoM3: pedidoM3 ?? null, concreteira: String(concreteira ?? '').trim(), pecas: guids }
  // quem não manda (Controle tecnológico) não apaga
  if (terminoPrevisto !== undefined) campos.terminoPrevisto = terminoPrevisto || null
  if (cargaCaminhao !== undefined) campos.cargaCaminhao = cargaCaminhao ?? null
  if (fckSolicitado !== undefined) campos.fckSolicitado = fckSolicitado ?? null
  if (pedidos != null) campos.pedidos = resumoDosPedidos(pedidos).pedidos
  if (finalizada !== undefined) campos.finalizada = finalizada || null // dia em que se apertou "Finalizar a concretagem" (a hora vai em horaFim)
  if (id && !atual) return falha('Concretagem não encontrada.')
  if (atual && campos.finalizada && foiNaoRealizada({ ...atual, ...campos, finalizada: null })) return falha(NAO_REALIZADA)
  if (atual && !campos.finalizada && faltaJustificarAntesDeRemarcar(atual, data, hojeISO())) return falha(`A concretagem programada para ${formatarData(atual.data)} não aconteceu: registre "Não foi realizada" com a justificativa e a nova data.`)
  if (atual) { mudarDataDaEtapa(lista, atual, data); Object.assign(atual, campos, { por: usuarioAtual.nome }) }
  else lista.push({ id: `cd-${crypto.randomUUID()}`, ...campos, numero: campos.numero || proximoNumeroConcretagem(lista.filter(ehConcretagemDoDia)), caminhoes: [], por: usuarioAtual.nome })
  return salvo('concretagens', copia(lista))
}

const NAO_REALIZADA = 'Esta concretagem está registrada como não realizada: programe uma nova data ou desfaça o registro.'
// A etapa do plano ligada à concretagem acompanha a data programada quando as duas andavam juntas.
function mudarDataDaEtapa(lista, conc, data) {
  for (const e of lista) if (ehEtapaDoPlano(e) && e.concretagemId === conc.id && e.data === conc.data) e.data = data
}

// Programada e não aconteceu (pedido do dono, 18/12): registra o motivo e a justificativa; novaData já reprograma.
export async function registrarNaoRealizada(concretagemId, { motivo, justificativa, novaData = null }) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const conc = lista.find((c) => c.id === concretagemId && ehConcretagemDoDia(c))
  if (!conc) return falha('Concretagem não encontrada.')
  const invalido = validarNaoRealizada(conc, { motivo, justificativa, novaData }, hojeISO())
  if (invalido) return falha(invalido)
  const programada = conc.data
  conc.naoRealizadas = [...(conc.naoRealizadas ?? []), { data: programada, motivo, justificativa: String(justificativa).trim(), em: hojeISO(), por: usuarioAtual.nome }]
  if (novaData) {
    mudarDataDaEtapa(lista, conc, novaData)
    conc.data = novaData
    if (conc.terminoPrevisto && conc.terminoPrevisto < novaData) conc.terminoPrevisto = null
  }
  // "Começar agora" marca só o início das peças: como não aconteceu, elas não ficam "em andamento"
  const iniciadas = conc.pecas.filter((g) => { const x = execucaoObra[obraAtualId]?.[g]; return x && x.inicio === programada && !x.fim && x.m3 == null && x.m3Solicitado == null && x.aco == null })
  const r = await salvo('concretagens', copia(lista))
  if (r.erro || !iniciadas.length) return r
  const rm = await marcarExecucaoPeca(iniciadas, {})
  return rm.erro ? rm : r
}
// Tira o último registro de não realizada e volta à data de antes (só enquanto nada aconteceu).
export function desfazerNaoRealizada(concretagemId) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const conc = lista.find((c) => c.id === concretagemId && ehConcretagemDoDia(c))
  const ultimo = conc?.naoRealizadas?.at(-1)
  if (!ultimo) return falha('Esta concretagem não tem registro de não realizada.')
  if (conc.finalizada || conc.caminhoes.length) return falha('A concretagem já aconteceu depois desse registro: ele fica no histórico.')
  conc.naoRealizadas = conc.naoRealizadas.slice(0, -1)
  mudarDataDaEtapa(lista, conc, ultimo.data)
  conc.data = ultimo.data
  return salvo('concretagens', copia(lista))
}

// Caminhão da concretagem do dia: cria (sem id) ou edita (com id; mantém os rompimentos).
// A classe do caminhão é a da concretagem (que vem do IFC): não se troca; uma classe diferente vai em classeExtra.
export function salvarCaminhaoDoDia(concretagemId, { id, numero, nf, placa, lacre, m3, cps = null, usina, chegada, inicioDescarga, saida, slump, slumpTol = null, abatimentos = [], classeExtra = null, distribuicao = [], classeNota = null, fckNota = null, fckPedido = null, aCaminhoId = null }, hora = null) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const conc = (concretagens[obraAtualId] ?? []).find((c) => c.id === concretagemId && ehConcretagemDoDia(c))
  if (!conc) return falha('Concretagem não encontrada.')
  if (foiNaoRealizada(conc)) return falha(NAO_REALIZADA)
  const campos = { numero: String(numero ?? '').trim(), nf: String(nf ?? '').trim(), cps, placa: String(placa ?? '').trim().toUpperCase(), lacre: String(lacre ?? '').trim(), classe: lerClasse(conc.classe), m3, usina: usina || null, chegada, saida: saida || null, slump, slumpTol: slumpTol ?? null, abatimentos: (abatimentos ?? []).filter((x) => x != null), classeExtra: lerClasse(classeExtra), distribuicao: (distribuicao ?? []).filter((d) => d.m3 > 0).map((d) => ({ guid: d.guid, m3: d.m3 })), classeNota: String(classeNota ?? '').trim() ? (lerClasse(classeNota) ?? String(classeNota).trim()) : null, fckNota: fckNota ?? null }
  // de qual pedido é (só com mais de um concreto pedido)
  const fcks = pedidosDaConcretagem(conc).map((p) => p.fck)
  if (fckPedido != null && !fcks.includes(fckPedido)) return falha('Esse fck não está entre os concretos pedidos nesta concretagem.')
  campos.fckPedido = fcks.length > 1 ? (fckPedido ?? fcks[0]) : null
  const atual = id ? conc.caminhoes.find((c) => c.id === id) : null
  if (id && !atual) return falha('Caminhão não encontrado.')
  campos.inicioDescarga = (inicioDescarga === undefined ? atual?.inicioDescarga : inicioDescarga) || null
  const invalido = validarCaminhaoDoDia(campos, conc.data) ?? validarDistribuicao(campos.distribuicao, campos.m3, conc.pecas)
  if (invalido) return falha(invalido)
  if (conc.caminhoes.some((c) => c.id !== id && c.nf.toLowerCase() === campos.nf.toLowerCase())) return falha(`A nota fiscal ${campos.nf} já está nesta concretagem.`)
  // Lançado ao vivo numa peça só (21/12): sem volume utilizado nem fim, ele acabou de chegar; não conta como lançado nem termina sozinho.
  if (!atual && conc.data === hojeISO() && !campos.saida && !campos.distribuicao.length) campos.nadaLancado = 'chegou'
  else if (atual?.nadaLancado === 'chegou' && campos.saida && !atual.saida) campos.nadaLancado = false // informou o fim: volta a valer o volume da nota
  if (atual) Object.assign(atual, campos, { por: usuarioAtual.nome })
  else conc.caminhoes.push({ id: `cm-${crypto.randomUUID()}`, ...campos, rompimentos: [], por: usuarioAtual.nome })
  if (aCaminhoId) conc.aCaminho = (conc.aCaminho ?? []).filter((c) => c.id !== aCaminhoId) // completou: deixa de estar a caminho
  // Já salvo com todo o volume nas peças: concluído sozinho, como ao zerar pelo Lançar (pedido do dono, 10/12).
  const cam = atual ?? conc.caminhoes.at(-1)
  if (!cam.descarregado && saldoParaLancar(cam, conc) === 0) Object.assign(cam, concluirCaminhao(cam, hora))
  return salvo('concretagens', copia(concretagens[obraAtualId]))
}

// Um caminhão em várias peças (pedido do dono, 09/12): lança m³ de um caminhão já registrado noutra peça.
// A peça entra na concretagem do caminhão (e na etapa dela, se ainda não está em nenhuma); o que sobrar da nota é perda.
export function usarCaminhaoNaPeca(concretagemId, caminhaoId, guid, m3, hora = null) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  if (!guidValido(guid)) return falha('Peça inválida.')
  const lista = concretagens[obraAtualId] ?? []
  const conc = lista.find((c) => c.id === concretagemId && ehConcretagemDoDia(c))
  const cam = conc?.caminhoes.find((c) => c.id === caminhaoId)
  if (!cam) return falha('Caminhão não encontrado.')
  const invalido = validarUsoDoCaminhao(cam, conc, guid, m3)
  if (invalido) return falha(invalido)
  cam.distribuicao = [...distribuicaoDoCaminhao(cam, conc).filter((d) => d.guid !== guid), { guid, m3 }]
  // Zerou: o caminhão fica concluído sozinho, com a hora do lançamento (pedido do dono, 10/12).
  if (!cam.descarregado && saldoParaLancar(cam, conc) === 0) Object.assign(cam, concluirCaminhao(cam, hora))
  if (!conc.pecas.includes(guid)) conc.pecas = [...conc.pecas, guid]
  const etapa = lista.find((e) => ehEtapaDoPlano(e) && e.concretagemId === conc.id)
  if (etapa && !lista.some((e) => ehEtapaDoPlano(e) && e.pecas.includes(guid))) etapa.pecas = [...etapa.pecas, guid]
  return salvo('concretagens', copia(lista))
}

// Altera o volume que o caminhão já lançou no elemento (pedido do dono, 15/12); 0 tira o elemento do caminhão.
export function alterarCaminhaoNaPeca(concretagemId, caminhaoId, guid, m3, hora = null) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const conc = lista.find((c) => c.id === concretagemId && ehConcretagemDoDia(c))
  const cam = conc?.caminhoes.find((c) => c.id === caminhaoId)
  if (!cam) return falha('Caminhão não encontrado.')
  const r = alterarNoElemento(cam, conc, guid, m3, hora)
  if (r.erro) return falha(r.erro)
  conc.caminhoes = conc.caminhoes.map((c) => (c.id === caminhaoId ? { ...r.caminhao, por: usuarioAtual.nome } : c))
  return salvo('concretagens', copia(lista))
}

// Caminhão que saiu da usina (pedido do dono, 21/12): aparece para quem acompanha antes de estar completo. O id vem da
// tela, para salvar enquanto se digita sem duplicar.
export function salvarACaminho(concretagemId, { id, ...k }) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const conc = lista.find((c) => c.id === concretagemId && ehConcretagemDoDia(c))
  if (!conc) return falha('Concretagem não encontrada.')
  if (foiNaoRealizada(conc)) return falha(NAO_REALIZADA)
  const r = lerACaminho({ ...conc.aCaminho?.find((c) => c.id === id), ...k }) // só o que veio muda
  if (r.erro) return falha(r.erro)
  conc.aCaminho = [...(conc.aCaminho ?? []).filter((c) => c.id !== id), { id, ...r.caminhao, por: usuarioAtual.nome }]
  return salvo('concretagens', copia(lista))
}
export function apagarACaminho(concretagemId, id) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const conc = lista.find((c) => c.id === concretagemId && ehConcretagemDoDia(c))
  if (!conc?.aCaminho?.some((c) => c.id === id)) return falha('Caminhão não encontrado.')
  conc.aCaminho = conc.aCaminho.filter((c) => c.id !== id)
  return salvo('concretagens', copia(lista))
}

// Início da descarga com um toque (pedido do dono, 21/12); hora null desfaz.
export function marcarInicioDescarga(concretagemId, caminhaoId, hora) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const cam = lista.find((c) => c.id === concretagemId && ehConcretagemDoDia(c))?.caminhoes.find((c) => c.id === caminhaoId)
  if (!cam) return falha('Caminhão não encontrado.')
  const invalido = problemaDoInicioDescarga(cam, hora)
  if (invalido) return falha(invalido)
  cam.inicioDescarga = hora || null
  return salvo('concretagens', copia(lista))
}

// Caminhão descarregado (pedido do dono, 10/12): o saldo que sobrou sem peça vira perda e o caminhão sai da
// lista "Usar caminhão já lançado". sim = false desfaz.
export function marcarCaminhaoDescarregado(concretagemId, caminhaoId, sim = true, hora = null) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const cam = lista.find((c) => c.id === concretagemId && ehConcretagemDoDia(c))?.caminhoes.find((c) => c.id === caminhaoId)
  if (!cam) return falha('Caminhão não encontrado.')
  const novo = sim ? concluirCaminhao(cam, hora) : desfazerConclusao(cam)
  for (const k of Object.keys(cam)) delete cam[k]
  Object.assign(cam, novo)
  return salvo('concretagens', copia(lista))
}

// ── Plano de concretagem: etapas com peças e partes cortadas (regras em lib/planoConcretagem.js) ──
// Também ficam na lista 'concretagens', marcadas com `plano: true`; uma peça fica numa etapa só.
// Cria (sem id) ou edita (com id) nome e data; `pecas` (opcional) entram na etapa e saem das outras.
export function salvarEtapaDoPlano({ id, nome, data = null, pecas = null, concretagemId }) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const invalido = validarEtapa({ nome, data })
  if (invalido) return falha(invalido)
  if (pecas && pecas.some((g) => !guidValido(g))) return falha('Peça inválida.')
  const lista = (concretagens[obraAtualId] ??= [])
  let etapa = id ? lista.find((c) => c.id === id && ehEtapaDoPlano(c)) : null
  if (id && !etapa) return falha('Etapa não encontrada.')
  if (!etapa) { etapa = { id: `ep-${crypto.randomUUID()}`, plano: true, pecas: [] }; lista.push(etapa) }
  Object.assign(etapa, { nome: String(nome).trim(), data: data || null, por: usuarioAtual.nome }, concretagemId !== undefined ? { concretagemId } : {})
  if (pecas) {
    const etapas = lista.filter(ehEtapaDoPlano)
    porNaEtapa(etapas, etapa.id, pecas).forEach((nova, i) => { etapas[i].pecas = nova.pecas })
  }
  return salvo('concretagens', copia(lista))
}

// Gestão da etapa: programação do dia, checklist de liberação, liberar (só o engenheiro, com o
// checklist completo), prazos e o pós-concretagem. Só os campos informados mudam.
export function atualizarEtapa(id, { programacao, checklist, liberar, prazos, pos } = {}) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const etapa = lista.find((c) => c.id === id && ehEtapaDoPlano(c))
  if (!etapa) return falha('Etapa não encontrada.')
  const invalido = (programacao && validarProgramacao(programacao)) || (checklist && validarChecklist(checklist)) || (prazos && validarPrazos(prazos)) || (pos && validarPos(pos))
  if (invalido) return falha(invalido)
  const novoCheck = checklist ? { ...etapa.checklist, ...checklist } : etapa.checklist
  if (liberar === true) {
    if (!pode(usuarioAtual.perfil, 'editar_modelo')) return falha('Só o engenheiro libera a concretagem.')
    const faltam = pendenciasDaLiberacao(novoCheck).length
    if (faltam) return falha(`Faltam ${faltam} ${faltam === 1 ? 'item' : 'itens'} do checklist para liberar.`)
  }
  if (liberar === false && etapa.concretagemId) return falha('A concretagem desta etapa já foi aberta: não dá para tirar a liberação.')
  if (programacao) etapa.programacao = { ...etapa.programacao, ...programacao }
  if (checklist) {
    etapa.checklist = novoCheck
    // mexer no checklist de uma etapa liberada (e ainda não concretada) tira a liberação
    if (etapa.liberadaEm && !etapa.concretagemId && pendenciasDaLiberacao(novoCheck).length) { delete etapa.liberadaEm; delete etapa.liberadaPor }
  }
  if (prazos) etapa.prazos = { ...etapa.prazos, ...prazos }
  if (pos) etapa.pos = { ...etapa.pos, ...pos }
  if (liberar === true) Object.assign(etapa, { liberadaEm: hojeISO(), liberadaPor: usuarioAtual.nome })
  if (liberar === false) { delete etapa.liberadaEm; delete etapa.liberadaPor }
  return salvo('concretagens', copia(lista))
}

// Tira peças da etapa (as que não estão nela são ignoradas).
// Elementos da concretagem do Plano (pedido do dono, 10/12): põe e tira peças da concretagem e da etapa dela numa
// gravação só. Peça de outra concretagem é recusada; tirar é recusado se algum caminhão já lançou concreto nela.
export function pecasDaConcretagem(concretagemId, { por = [], tirar = [] }) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  if ([...por, ...tirar].some((g) => !guidValido(g))) return falha('Peça inválida.')
  const lista = concretagens[obraAtualId] ?? []
  const conc = lista.find((c) => c.id === concretagemId && ehConcretagemDoDia(c))
  if (!conc) return falha('Concretagem não encontrada.')
  const outra = lista.find((c) => c !== conc && ehConcretagemDoDia(c) && c.pecas.some((g) => por.includes(g)))
  if (outra) return falha(`Uma das peças já está na concretagem nº ${outra.numero || '—'}. Tire de lá primeiro.`)
  const usadas = new Set(conc.caminhoes.flatMap((k) => distribuicaoDoCaminhao(k, conc).map((d) => d.guid)))
  if (tirar.some((g) => usadas.has(g))) return falha('Essa peça já recebeu concreto de um caminhão: corrija o caminhão antes de tirar.')
  const fora = new Set(tirar)
  conc.pecas = [...new Set([...conc.pecas, ...por])].filter((g) => !fora.has(g))
  const etapas = lista.filter(ehEtapaDoPlano)
  const etapa = etapas.find((e) => e.concretagemId === conc.id)
  if (etapa) {
    porNaEtapa(etapas, etapa.id, por).forEach((nova, i) => { etapas[i].pecas = nova.pecas })
    etapa.pecas = etapa.pecas.filter((g) => !fora.has(g))
  }
  return salvo('concretagens', copia(lista))
}

export function tirarDaEtapa(id, guids) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const etapa = lista.find((c) => c.id === id && ehEtapaDoPlano(c))
  if (!etapa) return falha('Etapa não encontrada.')
  const fora = new Set(guids)
  etapa.pecas = etapa.pecas.filter((g) => !fora.has(g))
  return salvo('concretagens', copia(lista))
}

// Apagar a etapa reinicia tudo dela (pedido do dono, 10/12): o Acompanhamento é ligado ao plano, então some a
// etapa, a concretagem ligada a ela e as concretagens só com peças dela (caminhões e CPs juntos), o que foi
// marcado no Acompanhamento nessas peças (início, término, horas, m³, aço) e a equipe/medição delas, para
// lançar de novo. Ficam só as peças e os cortes. Devolve { concretagens, equipes, marcadas } = quantas saíram.
export async function apagarEtapaDoPlano(id) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const etapa = lista.find((c) => c.id === id && ehEtapaDoPlano(c))
  if (!etapa) return falha('Etapa não encontrada.')
  const daEtapa = new Set(etapa.pecas)
  const sai = (c) => c === etapa || (ehConcretagemDoDia(c) && (c.id === etapa.concretagemId || (c.pecas.length > 0 && c.pecas.every((g) => daEtapa.has(g)))))
  const nConc = lista.filter((c) => c !== etapa && sai(c)).length
  const resto = lista.filter((c) => !sai(c))
  lista.splice(0, lista.length, ...resto)
  // primeiro a concretagem (se falhar, a equipe nem é mexida); depois a equipe em aberto
  const r = await salvo('concretagens', copia(lista))
  if (r.erro) return r
  let nEquipes = 0
  const regs = execucoes[obraAtualId]
  if (regs && !exigirMdo()) {
    for (const [k, x] of Object.entries(regs)) if (daEtapa.has(x.guid)) { delete regs[k]; nEquipes++ }
    if (nEquipes) { const rm = await salvo('execucoes_mdo', copia(Object.values(regs))); if (rm.erro) return rm }
  }
  const marcas = execucaoObra[obraAtualId]
  const tirar = marcas ? Object.keys(marcas).filter((g) => daEtapa.has(g)) : []
  if (tirar.length) {
    for (const g of tirar) delete marcas[g]
    // tirar o término muda o % das tarefas dessas peças no cronograma
    const re = await depoisDeMarcar(salvo('execucao_obra', copia(Object.values(marcas))), tirar)
    if (re.erro) return re
  }
  return { ...r, apagado: { concretagens: nConc, equipes: nEquipes, marcadas: tirar.length } }
}

// Apaga a concretagem do dia inteira (com os caminhões e corpos de prova).
export function apagarConcretagemDoDia(concretagemId) {
  if (!USAR_MOCK) return semBanco()
  const erro = erroQualidade()
  if (erro) return falha(erro)
  const lista = concretagens[obraAtualId] ?? []
  const i = lista.findIndex((c) => c.id === concretagemId && ehConcretagemDoDia(c))
  if (i < 0) return falha('Concretagem não encontrada.')
  lista.splice(i, 1)
  return salvo('concretagens', copia(lista))
}

// ── Canteiro da simulação 4D: portão e pilhas de material (posição no 3D, entregas e consumo) ──
// Só o engenheiro monta (é parte do planejamento). Posições em coordenadas do 3D (x, z no chão).
const canteiros = {}
const CANTEIRO_VAZIO = { portao: null, materiais: [] }
const ponto = (p) => (p && Number.isFinite(p.x) && Number.isFinite(p.z) ? { x: p.x, z: p.z } : null)

export function obterCanteiro() {
  const erro = exigirContexto()
  if (erro) return falha(erro)
  return ok(copia(canteiros[obraAtualId] ?? CANTEIRO_VAZIO))
}

export function salvarCanteiro({ portao = null, materiais = [] }) {
  const erro = exigirContexto() ?? (pode(usuarioAtual.perfil, 'editar_cronograma') ? null : 'Só o engenheiro monta o canteiro da simulação.')
  if (erro) return falha(erro)
  for (const m of materiais) {
    const invalido = validarMaterialCanteiro(m)
    if (invalido) return falha(`${m.nome || 'Material'}: ${invalido}`)
  }
  canteiros[obraAtualId] = {
    portao: ponto(portao),
    materiais: materiais.map((m) => ({
      id: m.id || `mt-${crypto.randomUUID()}`, nome: m.nome.trim(), unidade: m.unidade.trim(), posicao: ponto(m.posicao),
      entregas: (m.entregas ?? []).map((e) => ({ data: e.data, quantidade: Number(e.quantidade) })).sort((a, b) => a.data.localeCompare(b.data)),
      consumo: m.consumo?.uid != null && m.consumo.uid !== '' ? { uid: m.consumo.uid, quantidade: Number(m.consumo.quantidade) } : null,
    })),
  }
  return salvo('canteiro', copia(canteiros[obraAtualId]))
}

// ── Carômetro (pedido do dono, 22/12): onde cada funcionário está trabalhando, no 3D ──
// Regras em carometro.js. Só quem aloca a mão de obra (engenheiro); quem só acompanha não vê (foto e nome de gente).
const carometros = {}
// A parte que quem acompanha lê (nome, função, foto e equipe das peças em aberto; publicoDoCarometro), refeita a cada mudança
// de equipe, de funcionário ou do carômetro. Devolve o carômetro com ela.
const comPublico = (obra, car) => ({ alocacoes: [], ocultos: [], ...car, publico: publicoDoCarometro(banco.funcionarios.filter((f) => f.obra_id === obra), Object.values(execucoes[obra] ?? {}), car?.alocacoes ?? []) })
function atualizarPublicoDoCarometro(obra) {
  const novo = comPublico(obra, carometros[obra])
  if (JSON.stringify(novo.publico) === JSON.stringify(carometros[obra]?.publico ?? { pessoas: [], abertos: [] })) return
  carometros[obra] = novo
  return salvo('carometro', copia(novo), obra)
}
export function obterCarometro() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirMdo()
  if (erro) return falha(erro)
  atualizarPublicoDoCarometro(obraAtualId) // carômetro de antes (sem a parte de quem acompanha) ganha agora
  return ok(copia({ alocacoes: [], ocultos: [], ...carometros[obraAtualId] }))
}
// lugar: { pavimento, local, frente, uid } de onde ficou (a atividade aberta da pessoa vai junto; a lib decide o que muda).
// Com o texto da atividade, quem não tem nenhuma aberta já começa essa agora (soLugar: só muda de lugar, não começa nada).
export async function salvarAlocacao({ funcionarioIds, guids = [], ponto: p = null, atividade = '', lugar = {}, soLugar = false }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirMdo()
  if (erro) return falha(erro)
  const invalido = validarAlocacao({ funcionarioIds, guids, ponto: p }, daObra(banco.funcionarios))
  if (invalido) return falha(invalido)
  const doModelo = new Set(modeloComPartes()?.elementos.map((e) => e.guid).filter(Boolean) ?? [])
  if (guids.some((g) => !doModelo.has(g))) return falha('Alguma peça escolhida não está no modelo da obra.')
  const atual = carometros[obraAtualId]?.alocacoes ?? []
  carometros[obraAtualId] = comPublico(obraAtualId, { ...carometros[obraAtualId], alocacoes: alocar(atual, { funcionarioIds, guids, ponto: p, atividade }, { hoje: hojeISO(), por: usuarioAtual.nome }) })
  const obra = obraAtualId
  const r = await salvo('carometro', copia(carometros[obra]), obra)
  if (r.erro) return r
  const agora = momento(), onde = { ...lugar, guids, ponto: p }
  let mudou = false
  for (const id of funcionarioIds) {
    const i = banco.atividades.findIndex((a) => a.obra_id === obra && a.funcionarioId === id && estaAberta(a, agora))
    if (i >= 0) { banco.atividades[i] = levarParaOLugar(banco.atividades[i], onde); mudou = true; continue }
    if (soLugar || !String(atividade ?? '').trim()) continue
    const nova = novaAtividade({ id: `at-${crypto.randomUUID()}`, funcionarioId: id, data: agora.slice(0, 10), inicio: agora.slice(11, 16), descricao: atividade, ...onde, localSugerido: lugar.local ?? '', frenteSugerida: lugar.frente ?? '' }, obra)
    if (validarAtividade(nova, banco.atividades.filter((a) => a.obra_id === obra), agora)) continue // tem uma sem término ou programada nesse horário: só o lugar muda
    banco.atividades.push(nova); mudou = true
  }
  if (!mudou) return r
  const ra = await salvo('funcionarios', true, obra)
  return ra.erro ? { ...ra, erro: `O lugar foi salvo, mas a atividade não: ${ra.erro}` } : r
}
export function tirarAlocacao(funcionarioIds) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirMdo()
  if (erro) return falha(erro)
  // quem veio da equipe de uma concretagem fica escondido do carômetro (a equipe da concretagem não muda)
  const daConc = alocacoesDasConcretagens(concretagens[obraAtualId] ?? [], Object.values(execucoes[obraAtualId] ?? {}), hojeISO())
  carometros[obraAtualId] = comPublico(obraAtualId, tirarDoCarometro(carometros[obraAtualId], funcionarioIds, daConc))
  return salvo('carometro', copia(carometros[obraAtualId]))
}

// ── Atividades da equipe (pedido do dono, 29/12) ── regras em atividadesEquipe.js. Moram na linha 'funcionarios' do
// servidor: quem só acompanha lê a do carômetro, e observação sobre gente não pode ir para ele.
// shortcut: a linha sobe inteira a cada gravação; com uns 10 mil registros (anos de obra) passar para tabela própria.
function novaAtividade(campos, obra) {
  const f = banco.funcionarios.find((x) => x.id === campos.funcionarioId && x.obra_id === obra)
  return { ...montarAtividade({}, campos), obra_id: obra, nome: f?.nome ?? '', funcao: f?.funcao ?? '', criado_por: usuarioAtual.nome } // nome e função ficam: o histórico vale depois que a pessoa sai
}
export function listarAtividades() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirMdo()
  if (erro) return falha(erro)
  return ok(copia(daObra(banco.atividades)))
}
// Cria (o id vem da tela: salvar sozinho duas vezes não duplica) ou muda os campos informados.
const CAMPOS_ATIVIDADE = ['data', 'inicio', 'fim', 'descricao', 'local', 'localSugerido', 'frente', 'frenteSugerida', 'uid', 'pavimento', 'observacoes', 'guids', 'ponto']
export async function salvarAtividade({ id, funcionarioId, ...resto }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirMdo()
  if (erro) return falha(erro)
  if (typeof id !== 'string' || !id) return falha('Atividade inválida.')
  const campos = Object.fromEntries(CAMPOS_ATIVIDADE.filter((c) => resto[c] !== undefined).map((c) => [c, resto[c]]))
  const lista = daObra(banco.atividades), atual = lista.find((a) => a.id === id)
  if (!atual && !daObra(banco.funcionarios).some((f) => f.id === funcionarioId && f.ativo)) return falha('Esse funcionário não está mais na obra.')
  const nova = atual ? montarAtividade(atual, campos) : novaAtividade({ id, funcionarioId, ...campos }, obraAtualId)
  const invalido = validarAtividade(nova, lista, momento())
  if (invalido) return falha(invalido)
  if (atual) banco.atividades[banco.atividades.indexOf(atual)] = nova
  else banco.atividades.push(nova)
  return salvo('funcionarios', copia(nova))
}
// acao: 'pausar' | 'retomar' | 'concluir', agora.
export async function mudarAtividade(id, acao) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirMdo()
  if (erro) return falha(erro)
  const atual = daObra(banco.atividades).find((a) => a.id === id), agora = momento()
  if (!atual) return falha('Atividade não encontrada nesta obra.')
  if (!estaAberta(atual, agora)) return falha('Essa atividade não está em andamento.')
  const nova = montarAtividade(atual, acaoNaAtividade(atual, acao, agora))
  const invalido = validarAtividade(nova, daObra(banco.atividades), agora)
  if (invalido) return falha(acao === 'concluir' ? `${invalido} Toque em Editar e informe o término.` : invalido)
  banco.atividades[banco.atividades.indexOf(atual)] = nova
  return salvo('funcionarios', copia(nova))
}
export async function excluirAtividade(id) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirMdo()
  if (erro) return falha(erro)
  const i = banco.atividades.findIndex((a) => a.id === id && a.obra_id === obraAtualId)
  if (i < 0) return falha('Atividade não encontrada nesta obra.')
  banco.atividades.splice(i, 1)
  return salvo('funcionarios', true)
}

// ── Orçamento construído pelo modelo ──
// Itens (serviço, unidade, preço) ligados às peças (GlobalId). Só o engenheiro (tem valores).
// No mock fica na memória, por obra, até recarregar a página.
const orcamentosModelo = {}
const itemDaObra = (id) => orcamentosModelo[obraAtualId]?.itens.find((it) => it.id === id)

export function obterOrcamentoModelo() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  const o = orcamentosModelo[obraAtualId]
  // As medidas digitadas à mão (dados da peça) entram na conta do orçamento.
  return ok(o ? copia({ ...o, medidas: medidasDaObra() }) : null)
}

// porTipo: começa com um item por tipo de peça do IFC, já ligado às peças. Senão, vazio.
export function comecarOrcamentoModelo({ porTipo = false } = {}) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  if (orcamentosModelo[obraAtualId]) return falha('Esta obra já tem um orçamento pelo modelo.')
  if (porTipo && !modeloDaObra()) return falha('Carregue o IFC antes.')
  orcamentosModelo[obraAtualId] = porTipo ? itensPorTipo(modeloComPartes().elementos) : { itens: [], pecas: {} }
  return salvo('orcamento_modelo', copia(orcamentosModelo[obraAtualId]))
}

// Cria (id nulo) ou edita um item. guids: peças que entram no item, sem sair dos itens que já tinham.
// Sem orçamento ainda, o primeiro item criado começa um vazio (a peça tocada no 3D já vira item).
export function salvarItemOrcamento(id, dados, { guids = [] } = {}) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  if (!orcamentosModelo[obraAtualId] && id) return falha('Item não encontrado no orçamento.')
  const o = (orcamentosModelo[obraAtualId] ??= { itens: [], pecas: {} })
  const invalidos = validarItem(dados)
  if (Object.keys(invalidos).length) return falha(Object.values(invalidos)[0])
  if (guids.some((g) => !guidValido(g))) return falha('Peça inválida.')
  const { material, maoDeObra } = precosDoItem(dados)
  const avulsa = String(dados.quantidadeAvulsa ?? '').trim() === '' ? 0 : lerPreco(dados.quantidadeAvulsa)
  const limpo = { codigo: String(dados.codigo ?? '').trim(), descricao: dados.descricao.trim(), unidade: dados.unidade, material, maoDeObra, quantidadeAvulsa: avulsa }
  // Mesmo serviço na mesma unidade é o mesmo item: evita a duplicata do botão clicado duas vezes.
  const repetido = o.itens.find((it) => it.id !== id && it.unidade === limpo.unidade && it.descricao.toLowerCase() === limpo.descricao.toLowerCase())
  if (repetido) return falha(`Já existe o item "${repetido.descricao}" em ${repetido.unidade}. Use "Pôr num item que já existe".`)
  let item
  if (id) {
    item = itemDaObra(id)
    if (!item) return falha('Item não encontrado no orçamento.')
    if (item.concreto && limpo.unidade !== 'm³') return falha('O item concreto é em m³: o preço é por metro cúbico.')
    Object.assign(item, limpo)
    delete item.preco // item antigo, de preço único: agora vale material + mão de obra
  } else {
    item = { id: `it-${crypto.randomUUID()}`, ...limpo }
    o.itens.push(item)
  }
  for (const g of guids) o.pecas[g] = [...new Set([...(o.pecas[g] ?? []), item.id])]
  return salvo('orcamento_modelo', { id: item.id, orcamento: copia(o) })
}

// Item concreto (pedido do dono, 18/12): preço por m³, já ligado às peças (guids) da classe; classe null = as peças sem
// preço próprio; slump (S100, S160…) tem preço separado. Sem guids: só o preço (o caminhão daquele slump usa ele).
// Incluir de novo a mesma classe e slump troca o preço; um item da planilha com o mesmo nome vira o do concreto.
export function salvarConcreto({ classe = null, slump = null, preco, guids = [] }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores() ?? validarPrecoConcreto(preco)
  if (erro) return falha(erro)
  if (classe && lerClasse(classe) !== classe) return falha('Classe do concreto inválida (ex.: C30).')
  if (slump && !CLASSES_SLUMP.some((c) => c.id === slump)) return falha('Escolha o slump da lista (ex.: S100).')
  if (!Array.isArray(guids) || guids.some((g) => !guidValido(g))) return falha('Peça inválida.')
  if (!guids.length && !slump && !classe && !itemDoConcreto(orcamentosModelo[obraAtualId]?.itens, classe, slump)) return falha('Nenhuma peça de concreto para este item.')
  orcamentosModelo[obraAtualId] = incluirConcreto(orcamentosModelo[obraAtualId], { classe, slump, preco, guids }, `it-${crypto.randomUUID()}`)
  return salvo('orcamento_modelo', copia(orcamentosModelo[obraAtualId]))
}

// Itens vindos da planilha da empresa. Mesmo serviço na mesma unidade de um item que já existe
// atualiza os preços dele (reimportar não duplica); o resto entra novo. ligacoes: { índice do
// item: [guid] } peças a ligar (a sugestão por tipo, conferida na tela). Sem orçamento, começa um.
export function importarPlanilhaOrcamento(itens, { ligacoes = {} } = {}) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  if (!Array.isArray(itens) || itens.length === 0) return falha('A planilha não tem itens para importar.')
  for (const it of itens) {
    const invalidos = validarItem(it)
    if (Object.keys(invalidos).length) return falha(`${it.descricao || 'Item sem descrição'}: ${Object.values(invalidos)[0]}`)
  }
  const guids = Object.values(ligacoes).flat()
  if (guids.some((g) => !guidValido(g))) return falha('Peça inválida.')
  const o = (orcamentosModelo[obraAtualId] ??= { itens: [], pecas: {} })
  let criados = 0
  let atualizados = 0
  const pecasLigadas = new Set()
  itens.forEach((it, i) => {
    const { material, maoDeObra } = precosDoItem(it)
    const limpo = { codigo: String(it.codigo ?? '').trim(), descricao: it.descricao.trim(), unidade: it.unidade, material, maoDeObra, quantidadePlanilha: Number.isFinite(it.quantidadePlanilha) ? it.quantidadePlanilha : null, daPlanilha: true }
    // kg e verba: o modelo não tem essa medida, então a quantidade da planilha vale como "fora do modelo".
    if (!medidaDaUnidade(limpo.unidade) && limpo.unidade !== 'un' && limpo.quantidadePlanilha != null) limpo.quantidadeAvulsa = limpo.quantidadePlanilha
    let item = o.itens.find((x) => x.unidade === limpo.unidade && x.descricao.toLowerCase() === limpo.descricao.toLowerCase())
    if (item) { Object.assign(item, limpo); delete item.preco; atualizados++ } else { item = { id: `it-${crypto.randomUUID()}`, quantidadeAvulsa: 0, ...limpo }; o.itens.push(item); criados++ }
    for (const g of ligacoes[i] ?? []) { o.pecas[g] = soUmConcreto(o.itens, [...new Set([...(o.pecas[g] ?? []), item.id])]); pecasLigadas.add(g) }
  })
  return salvo('orcamento_modelo', { criados, atualizados, pecasLigadas: pecasLigadas.size, orcamento: copia({ ...o, medidas: medidasDaObra() }) })
}

// Liga um item às peças tocadas, sem tirar os itens que elas já tinham.
export function adicionarItemAsPecas(itemId, guids) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  const o = orcamentosModelo[obraAtualId]
  if (!o || !itemDaObra(itemId)) return falha('Item não encontrado no orçamento.')
  if (!Array.isArray(guids) || guids.length === 0 || guids.some((g) => !guidValido(g))) return falha('Peça inválida.')
  for (const g of guids) o.pecas[g] = soUmConcreto(o.itens, [...new Set([...(o.pecas[g] ?? []), itemId])])
  return salvo('orcamento_modelo', copia(o))
}

export function apagarItemOrcamento(id) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  const o = orcamentosModelo[obraAtualId]
  if (!o || !itemDaObra(id)) return falha('Item não encontrado no orçamento.')
  o.itens = o.itens.filter((it) => it.id !== id)
  for (const g of Object.keys(o.pecas)) o.pecas[g] = o.pecas[g].filter((x) => x !== id)
  return salvo('orcamento_modelo', copia(o))
}

// Itens de uma peça (troca a lista). [] = a peça fica fora do orçamento.
export function ligarPecaOrcamento(guid, itemIds) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  const o = orcamentosModelo[obraAtualId]
  if (!o) return falha('Comece o orçamento pelo modelo antes.')
  if (!guidValido(guid)) return falha('Peça inválida.')
  if (!Array.isArray(itemIds) || itemIds.some((id) => !itemDaObra(id))) return falha('Item não encontrado no orçamento.')
  o.pecas[guid] = soUmConcreto(o.itens, [...new Set(itemIds)])
  return salvo('orcamento_modelo', copia(o))
}

// ── Dados da peça editados no app ──
// O IFC é só lido. Parâmetros corrigidos ou acrescentados e medidas digitadas à mão (volume,
// área, comprimento) ficam por peça (GlobalId): { parametros: { "Conjunto::Nome": valor }, medidas }.
// Só o engenheiro edita. No mock fica na memória, por obra, até recarregar.
const pecasDoApp = {}
const exigirEdicaoPeca = () => exigirContexto() ?? (pode(usuarioAtual.perfil, 'editar_modelo') ? null : 'Só o engenheiro edita os dados das peças.')
const medidasDaObra = (obra = obraAtualId) => Object.fromEntries(Object.entries(pecasDoApp[obra] ?? {}).filter(([, p]) => Object.keys(p.medidas ?? {}).length).map(([g, p]) => [g, p.medidas]))
function mexerNaPeca(guid, mudar) {
  const daObra = (pecasDoApp[obraAtualId] ??= {})
  const p = daObra[guid] ?? { parametros: {}, medidas: {} }
  mudar(p)
  if (Object.keys(p.parametros).length || Object.keys(p.medidas).length || p.partes) daObra[guid] = p
  else delete daObra[guid]
  return salvo('pecas_app', copia(daObra))
}

export function obterDadosDasPecas() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirContexto()
  if (erro) return falha(erro)
  return ok(copia(pecasDoApp[obraAtualId] ?? {}))
}

// Parâmetro corrigido (conjunto do IFC) ou novo (CONJUNTO_APP). Valor null apaga a edição:
// o parâmetro do IFC volta ao valor original e o acrescentado some.
export function salvarParametroPeca(guid, { conjunto, nome, valor }) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirEdicaoPeca()
  if (erro) return falha(erro)
  if (!guidValido(guid)) return falha('Peça inválida.')
  if (!String(conjunto ?? '').trim()) return falha('Parâmetro inválido.')
  // Dado do IFC não se altera (pedido do dono, 09/12): só os parâmetros acrescentados no app; apagar correção antiga pode.
  if (String(conjunto).trim() !== CONJUNTO_APP && valor != null) return falha('Dado do IFC não pode ser alterado. Acrescente um parâmetro novo, se precisar.')
  const invalido = validarParametro({ nome, valor })
  if (invalido) return falha(invalido)
  const chave = chaveParametro(String(conjunto).trim(), String(nome).trim())
  return mexerNaPeca(guid, (p) => { if (valor == null) delete p.parametros[chave]; else p.parametros[chave] = String(valor).trim() })
}

// Medida da peça digitada à mão (volume para m³, área para m², comprimento para m), por cima
// da do IFC; vale no orçamento. Valor vazio volta para a do IFC.
// Divide a peça em partes por porcentagem ([50, 50], [30, 70]…); null desfaz. Cada parte herda as
// tarefas e os itens do orçamento da peça e a medida digitada nela, na proporção. Não divide peça que
// já tem execução, medição ou concreto lançado (o registro ficaria sem dono), nem desfaz se as partes têm.
// Corte com o mouse no 3D (trim): corte = { regioes: [caixas de 0 a 1] } (ou o antigo { eixo, em }); a %
// de cada parte sai do tamanho da caixa. O 3D corta o desenho e mostra cada parte sozinha. As mesmas
// travas de dividirPeca. pcts: a % de cada parte pela área cortada (o 3D mede); sem ela, pela caixa.
export function cortarPeca(guid, corte, pcts = null) {
  const invalido = validarCorte(corte)
  if (invalido) return falha(invalido)
  const regioes = regioesDoCorte(corte).map((g) => ({ x: [...g.x], y: [...g.y], z: [...g.z] }))
  const porArea = pcts && pcts.length === regioes.length && !validarDivisao(pcts) ? pcts : null
  return dividirPeca(guid, porArea ?? pctsDoCorte({ regioes }), { corte: { regioes } })
}

export async function dividirPeca(guid, pcts, { corte = null } = {}) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirEdicaoPeca()
  if (erro) return falha(erro)
  if (!/^[0-9A-Za-z_$]{22}$/.test(String(guid))) return falha('Peça inválida (uma parte não se divide de novo).')
  const obra = obraAtualId
  if (!modeloDaObra(obra)?.elementos.some((e) => e.guid === guid)) return falha('Peça não encontrada no IFC.')
  const atual = pecasDoApp[obra]?.[guid]?.partes ?? null
  if (pcts != null) {
    const invalido = validarDivisao(pcts)
    if (invalido) return falha(invalido)
  } else if (!atual) return ok(null)
  const daPeca = (g) => g === guid || guidDaPeca(g) === guid
  const execs = Object.values(execucoes[obra] ?? {})
  const listaConc = concretagens[obra] ?? []
  const temRegistro = (g) => execs.some((x) => x.guid === g) || (execucaoObra[obra] ?? {})[g] != null || listaConc.some((x) => x.guid === g || (ehConcretagemDoDia(x) && (x.pecas.includes(g) || x.caminhoes?.some((cam) => cam.distribuicao?.some((d) => d.guid === g)))))
  const partesAntes = atual ? atual.map((_, i) => `${guid}~p${i + 1}`) : []
  const partesNovas = (pcts ?? []).map((_, i) => `${guid}~p${i + 1}`)
  const daObra = (pecasDoApp[obra] ??= {})
  // Dividir de novo (pedido do dono, 10/12): a parte que não foi cortada continua a mesma, com o que já foi
  // lançado nela (concretagem, caminhão, acompanhamento, medição); só a parte que tem lançamento não se corta.
  const { origem, iguais } = atual && pcts ? origemDasPartes({ pcts: atual, corte: daObra[guid]?.corte ?? null }, { pcts, corte }) : { origem: null, iguais: {} }
  if (!atual && temRegistro(guid)) return falha('Esta peça já tem execução, medição ou concreto lançado. Divida antes de lançar (ou apague os registros).')
  const presas = partesAntes.map((g, i) => (temRegistro(g) && !iguais[i + 1] ? i + 1 : null)).filter(Boolean)
  if (presas.length) {
    return falha(!pcts
      ? 'As partes já têm execução, medição ou concreto lançado: apague esses registros antes de voltar a peça inteira.'
      : `A parte ${presas.join(', ')} já tem execução, medição ou concreto lançado e não pode ser cortada. Corte as outras partes.`)
  }
  // Parte antiga que ficou inteira → o nome novo dela (a numeração muda quando entra um corte antes).
  const ren = Object.fromEntries(Object.entries(iguais).map(([a, n]) => [`${guid}~p${a}`, `${guid}~p${n}`]))
  const novoNome = (g) => ren[g] ?? g
  const inteira = daObra[guid] ?? { parametros: {}, medidas: {} }
  const medidasBase = atual ? daObra[partesAntes[0]]?.medidasInteira ?? {} : inteira.medidas ?? {}
  const parametrosAntes = Object.fromEntries(partesAntes.map((g) => [g, daObra[g]?.parametros ?? {}]))
  // Ligações: cada parte nova herda as da parte de onde veio; sem origem, a soma das partes (ou a da peça inteira).
  // Parte sem ligação própria fica sem (vale o nome): [] desligaria do cronograma.
  const herdar = (mapa) => {
    if (!mapa) return false
    const uniao = () => { const com = partesAntes.filter((g) => mapa[g] != null); return com.length ? [...new Set(com.flatMap((g) => mapa[g]))] : null }
    const novas = pcts ? partesNovas.map((_, j) => (!atual ? mapa[guid] ?? null : origem?.[j] ? mapa[`${guid}~p${origem[j]}`] ?? null : uniao())) : null
    const volta = pcts ? null : uniao()
    const tinha = guid in mapa || partesAntes.some((g) => g in mapa)
    for (const g of partesAntes) delete mapa[g]
    if (pcts) { delete mapa[guid]; partesNovas.forEach((g, j) => { if (novas[j] != null) mapa[g] = [...novas[j]] }) }
    else if (volta != null) mapa[guid] = volta
    return tinha || Boolean(pcts ? novas.some((x) => x != null) : volta != null)
  }
  const c = cronogramas[obra]
  const o = orcamentosModelo[obra]
  const mudouCrono = herdar(c?.pecas)
  const mudouOrc = herdar(o?.pecas)
  for (const g of partesAntes) delete daObra[g]
  if (pcts) {
    inteira.partes = pcts
    if (corte) inteira.corte = corte
    else delete inteira.corte
    pcts.forEach((pct, i) => {
      const medidas = Object.fromEntries(Object.entries(medidasBase).map(([m, v]) => [m, Math.round(v * pct / 100 * 1e6) / 1e6]))
      const parametros = origem?.[i] ? { ...parametrosAntes[`${guid}~p${origem[i]}`] } : {} // o que foi acrescentado na parte vai junto
      if (Object.keys(medidas).length || Object.keys(parametros).length) daObra[partesNovas[i]] = { parametros, medidas, medidasInteira: medidasBase }
    })
    inteira.medidas = {}
  } else {
    delete inteira.partes
    delete inteira.corte
    inteira.medidas = { ...medidasBase }
  }
  if (Object.keys(inteira.parametros).length || Object.keys(inteira.medidas).length || inteira.partes) daObra[guid] = inteira
  else delete daObra[guid]
  // A divisão sobe primeiro: se a rede cair depois, as partes existem e a ligação pelo nome continua valendo.
  const r = await salvo('pecas_app', copia(daObra), obra)
  if (r.erro) return r
  if (mudouCrono) { const rc = await salvo('cronograma', copia(c), obra); if (rc.erro) return { ...rc, erro: `A divisão foi salva, mas as tarefas não passaram para as partes: ${rc.erro}` } }
  if (mudouOrc) { const ro = await salvo('orcamento_modelo', copia(o), obra); if (ro.erro) return { ...ro, erro: `A divisão foi salva, mas os itens do orçamento não passaram para as partes: ${ro.erro}` } }
  // Lançamentos das partes que ficaram inteiras passam para o nome novo delas.
  if (Object.keys(ren).length) {
    const mdo = execucoes[obra] ?? {}
    if (Object.values(mdo).some((x) => ren[x.guid])) {
      execucoes[obra] = Object.fromEntries(Object.values(mdo).map((x) => { const g = novoNome(x.guid); return [`${g}|${x.servico}`, { ...x, guid: g }] }))
      const rm = await salvo('execucoes_mdo', copia(Object.values(execucoes[obra])), obra)
      if (rm.erro) return { ...rm, erro: `A divisão foi salva, mas as medições não passaram para as partes: ${rm.erro}` }
    }
    const ex = execucaoObra[obra] ?? {}
    if (Object.keys(ex).some((g) => ren[g])) {
      execucaoObra[obra] = Object.fromEntries(Object.values(ex).map((x) => { const g = novoNome(x.guid); return [g, { ...x, guid: g }] }))
      const re = await salvo('execucao_obra', copia(Object.values(execucaoObra[obra])), obra)
      if (re.erro) return { ...re, erro: `A divisão foi salva, mas o acompanhamento não passou para as partes: ${re.erro}` }
    }
  }
  // Concretagens e plano de concretagem: a parte que ficou leva o nome novo; a cortada vira as partes que saíram dela.
  const paraNovas = !atual ? { [guid]: partesNovas } : origem && !origem.includes(null) ? Object.fromEntries(partesAntes.map((g, i) => [g, partesNovas.filter((_, j) => origem[j] === i + 1)])) : null
  let mudouConc = false
  for (const x of listaConc) {
    if (x.guid && ren[x.guid]) { x.guid = ren[x.guid]; mudouConc = true }
    if (ehConcretagemDoDia(x)) {
      if (x.pecas.some((g) => ren[g])) { x.pecas = x.pecas.map(novoNome); mudouConc = true }
      for (const cam of [...(x.caminhoes ?? []), ...(x.aCaminho ?? [])]) if (cam.distribuicao?.some((d) => ren[d.guid])) { cam.distribuicao = cam.distribuicao.map((d) => ({ ...d, guid: novoNome(d.guid) })); mudouConc = true }
    }
  }
  const etapas = listaConc.filter(ehEtapaDoPlano)
  if (etapas.some((e) => e.pecas.some(daPeca))) {
    if (paraNovas && pcts) for (const e of etapas) e.pecas = [...new Set(e.pecas.flatMap((g) => (daPeca(g) ? paraNovas[g] ?? [] : [g])))]
    else trocarPecasDivididas(etapas, guid, partesNovas).forEach((nova, i) => { etapas[i].pecas = nova.pecas })
    mudouConc = true
  }
  if (mudouConc) {
    const rp = await salvo('concretagens', copia(listaConc), obra)
    if (rp.erro) return { ...rp, erro: `A divisão foi salva, mas as concretagens não passaram para as partes: ${rp.erro}` }
  }
  return r
}

export function salvarMedidaPeca(guid, unidade, valor) {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirEdicaoPeca()
  if (erro) return falha(erro)
  if (!guidValido(guid)) return falha('Peça inválida.')
  const m = medidaDaUnidade(unidade)
  if (!m) return falha('Essa unidade não tem medida no modelo.')
  const vazio = String(valor ?? '').trim() === ''
  const n = vazio ? null : lerMedida(valor)
  if (!vazio && (!Number.isFinite(n) || n < 0)) return falha(`${NOME_MEDIDA[m]}: um número igual ou maior que zero.`)
  // Dado do IFC não se altera (09/12): só digita a medida que o IFC não traz.
  const el = modeloComPartes()?.elementos.find((e) => e.guid === guid)
  if (!vazio && !el) return falha('Peça não encontrada no modelo da obra.')
  if (!vazio && Number.isFinite(el[m])) return falha(`${NOME_MEDIDA[m]} vem do IFC e não pode ser alterado.`)
  return mexerNaPeca(guid, (p) => { if (vazio) delete p.medidas[m]; else p.medidas[m] = n })
}

export function removerOrcamentoModelo() {
  if (!USAR_MOCK) return semBanco()
  const erro = exigirValores()
  if (erro) return falha(erro)
  delete orcamentosModelo[obraAtualId]
  return salvo('orcamento_modelo', true)
}

// ── Guardar o 4D-5D no servidor ──
// Cada assunto da obra é uma linha de obra_estado com o mesmo objeto da memória. Depois de cada
// gravação que deu certo aqui, a linha inteira sobe, uma de cada vez e na ordem (fila por assunto).
// Se o servidor recusar, a memória volta a ser a do servidor: a tela nunca mostra como salvo o que
// não foi. Se outro aparelho salvou o mesmo assunto depois que esta obra abriu, o servidor recusa
// (a linha mudou de versão) em vez de um apagar o que o outro fez.
const porObra = (guarda) => ({ ler: (o) => guarda[o], por: (o, v) => { if (v == null) delete guarda[o]; else guarda[o] = v } })
const deListas = (nomes) => ({
  ler: (o) => {
    const v = Object.fromEntries(nomes.map((n) => [n, banco[n].filter((x) => x.obra_id === o)]))
    return Object.values(v).some((l) => l.length) ? v : null
  },
  por: (o, v) => { for (const n of nomes) banco[n] = banco[n].filter((x) => x.obra_id !== o).concat(v?.[n] ?? []) },
})
const GUARDAS = {
  precos: porObra(precos), cronograma: porObra(cronogramas), execucao_obra: porObra(execucaoObra), concretagens: porObra(concretagens),
  execucoes_mdo: porObra(execucoes), orcamento_modelo: porObra(orcamentosModelo), pecas_app: porObra(pecasDoApp),
  canteiro: porObra(canteiros), carometro: porObra(carometros), funcionarios: deListas(['funcionarios', 'atividades']), diarios: deListas(['diarios']), pendencias: deListas(['pendencias']),
  fvs: deListas(['modelosFvs', 'vistoriasFvs', 'naoConformidades']), plantas: deListas(['plantasVisuais', 'plantaEtapas', 'plantaMarcacoes']),
}
// Quem só acompanha baixa só estes assuntos: preço, orçamento e mão de obra nem chegam ao aparelho (a RLS repete isso).
const ASSUNTOS_DE_QUEM_ACOMPANHA = ['ifcs', 'concretagens', 'pecas_app', 'cronograma', 'execucao_obra', 'carometro']
const assuntosDoUsuario = () => (usuarioAtual?.perfil === 'cliente' ? ASSUNTOS_DE_QUEM_ACOMPANHA : ['ifcs', ...Object.keys(GUARDAS)])
const CONFLITO = 'Outro aparelho salvou esta parte depois que você abriu a obra. Aperte F5 para ver o mais novo e faça de novo.'
const versao = {} // "obra|assunto" → atualizado_em da linha no servidor (null = não existe)
const noServidor = {} // "obra|assunto" → texto JSON da linha no servidor
const ifcsNoServidor = {} // obra → lista de IFCs (com texto e modelo) como está no servidor
const fila = {}
const falhas = {}
const semTexto = (lista) => (lista?.length ? lista.map(({ id, arquivo, disciplina, caminho, soVer }) => ({ id, arquivo, disciplina, caminho, ...(soVer ? { soVer } : {}) })) : null)

// erro: o de qualquer assunto que falhou por último e ainda não salvou depois (um por assunto).
const situacao = { pendentes: 0, salvoEm: null, erro: null, novidade: false, atualizadoDeFora: false }
const errosPorAssunto = {}
let gravacoes = 0 // quantas gravações começaram: a recarga desiste se alguma começou no meio dela
const ouvintes = new Set()
const contar = () => {
  situacao.erro = Object.values(errosPorAssunto)[0] ?? null
  ouvintes.forEach((fn) => fn({ ...situacao }))
}
// A tela se inscreve para saber se está salvando, quando salvou por último e se deu erro.
export function ouvirSalvamento(fn) {
  ouvintes.add(fn)
  fn({ ...situacao })
  return () => ouvintes.delete(fn)
}

function salvo(chave, data, obra = obraAtualId) {
  // mudou a equipe ou um funcionário: quem acompanha precisa ver a equipe certa no 3D (o carômetro sobe junto)
  if (chave === 'execucoes_mdo' || chave === 'funcionarios') atualizarPublicoDoCarometro(obra)
  if (!nuvem()) return ok(data)
  const k = `${obra}|${chave}`
  const atual = chave === 'ifcs' ? semTexto(ifcsDaObra[obra]) : GUARDAS[chave].ler(obra)
  const texto = atual == null ? null : JSON.stringify(atual) // a foto é tirada agora, na ordem das gravações
  const listaIfcs = ifcsDaObra[obra]
  gravacoes++
  situacao.pendentes++
  situacao.atualizadoDeFora = false
  contar()
  const falhasAntes = falhas[k] ?? 0
  const vez = (fila[k] ?? Promise.resolve()).then(() => ((falhas[k] ?? 0) !== falhasAntes ? 'Não salvou: a gravação anterior falhou. Confira e faça de novo.' : enviar(obra, chave, texto)))
  fila[k] = vez
  return vez.then((erro) => {
    situacao.pendentes--
    if (erro) errosPorAssunto[k] = `${erro} A última mudança não ficou salva: refaça.`
    else { delete errosPorAssunto[k]; situacao.salvoEm = agoraLocal(new Date()).slice(11, 16) }
    contar()
    if (!erro) {
      if (chave === 'ifcs') ifcsNoServidor[obra] = listaIfcs
      return { data, erro: null }
    }
    falhas[k] = (falhas[k] ?? 0) + 1
    if (chave === 'ifcs') { ifcsDaObra[obra] = ifcsNoServidor[obra]; delete juntados[obra] } else GUARDAS[chave].por(obra, noServidor[k] == null ? null : JSON.parse(noServidor[k]))
    return { data: null, erro }
  })
}

async function enviar(obra, chave, texto) {
  const k = `${obra}|${chave}`
  const v = versao[k]
  try {
    const tabela = () => servidor.from('obra_estado')
    let r
    if (texto == null) {
      const q = tabela().delete().eq('obra_id', obra).eq('chave', chave)
      r = await (v ? q.eq('atualizado_em', v) : q).select('chave')
      if (!r.error && v && !r.data?.length) return CONFLITO
    } else if (v) {
      r = await tabela().update({ dados: await subirFotos(obra, JSON.parse(texto)) }).eq('obra_id', obra).eq('chave', chave).eq('atualizado_em', v).select('atualizado_em')
      if (!r.error && !r.data?.length) return CONFLITO
    } else {
      r = await tabela().insert({ obra_id: obra, chave, dados: await subirFotos(obra, JSON.parse(texto)) }).select('atualizado_em')
      if (r.error?.code === '23505') return CONFLITO
    }
    if (r.error) return `Não salvou no servidor (${r.error.message}). Confira a internet e tente de novo.`
    versao[k] = texto == null ? null : r.data[0].atualizado_em
    noServidor[k] = texto
    if (servidor.channel && ASSUNTOS_DE_QUEM_ACOMPANHA.includes(chave)) sinalizar(servidor, obra)
    return null
  } catch (e) {
    return `Não salvou no servidor (${e.message}). Confira a internet e tente de novo.`
  }
}

// Foto (o link blob: que lerFotosLocais cria, já encolhida, ou um data:image/…) vira arquivo na pasta "fotos" da obra e,
// na linha, "foto:<caminho>". Ao abrir a obra, o caminho vira um link temporário (7 dias), guardado
// aqui para a próxima gravação voltar ao caminho sem subir a foto de novo.
const caminhoDaFoto = new Map() // data URL ou link → caminho na pasta
const PREFIXO_FOTO = 'foto:'
const EXT_FOTO = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } // os mesmos da pasta no servidor
const LIMITE_FOTO = 20 * 1024 * 1024
function trocarTextos(valor, troca) {
  if (typeof valor === 'string') return troca(valor)
  if (Array.isArray(valor)) return valor.map((x) => trocarTextos(x, troca))
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([k, x]) => [k, trocarTextos(x, troca)]))
  return valor
}
async function subirFotos(obra, valor) {
  const novas = new Set()
  trocarTextos(valor, (s) => { if ((s.startsWith('data:image/') || s.startsWith('blob:')) && !caminhoDaFoto.has(s)) novas.add(s); return s })
  // a foto nova do funcionário vai em duas linhas ao mesmo tempo (funcionarios e carometro): sobe uma vez só
  for (const s of novas) {
    if (!subindo.has(s)) subindo.set(s, subirFoto(obra, s).finally(() => subindo.delete(s)))
    await subindo.get(s)
  }
  return trocarTextos(valor, (s) => (caminhoDaFoto.has(s) ? PREFIXO_FOTO + caminhoDaFoto.get(s) : s))
}
const subindo = new Map() // foto → a subida em andamento
async function subirFoto(obra, s) {
  const blob = await (await fetch(s)).blob()
  const ext = EXT_FOTO[blob.type]
  if (!ext) throw new Error('a imagem precisa ser JPG, PNG ou WebP')
  if (blob.size > LIMITE_FOTO) throw new Error('a imagem passa de 20 MB')
  const caminho = `${obra}/${crypto.randomUUID()}.${ext}`
  const { error } = await servidor.storage.from('fotos').upload(caminho, blob, { cacheControl: '31536000', contentType: blob.type })
  if (error) throw new Error(`a foto não subiu (${error.message})`)
  caminhoDaFoto.set(s, caminho)
}
const linkDaFoto = new Map() // caminho → { link, em }
// guardados: usa o link que o aparelho já tem (a tela ao vivo relê a cada caminhão; link novo baixaria a foto de novo).
async function abrirFotos(linhas, { guardados = false } = {}) {
  const caminhos = new Set()
  trocarTextos(linhas, (s) => { if (s.startsWith(PREFIXO_FOTO)) caminhos.add(s.slice(PREFIXO_FOTO.length)); return s })
  if (!caminhos.size) return
  const link = {}
  if (guardados) for (const c of caminhos) if (Date.now() - (linkDaFoto.get(c)?.em ?? 0) < 6 * 24 * 3600e3) link[c] = linkDaFoto.get(c).link
  const faltam = [...caminhos].filter((c) => !link[c])
  if (faltam.length) {
    const { data, error } = await servidor.storage.from('fotos').createSignedUrls(faltam, 7 * 24 * 3600)
    // quem só acompanha continua sem as fotos (iniciais): foto não impede de ver a obra
    if (error && usuarioAtual?.perfil !== 'cliente') throw new Error(`as fotos não abriram (${error.message})`)
    for (const x of data ?? []) if (x.signedUrl) { link[x.path] = x.signedUrl; linkDaFoto.set(x.path, { link: x.signedUrl, em: Date.now() }); caminhoDaFoto.set(x.signedUrl, x.path) }
  }
  for (const r of linhas) r.dados = trocarTextos(r.dados, (s) => (s.startsWith(PREFIXO_FOTO) ? link[s.slice(PREFIXO_FOTO.length)] ?? s : s))
}

// "Salvar agora": manda o que estiver diferente do servidor (normalmente nada, porque cada mudança
// já sobe na hora). Não apaga o aviso de erro: o que não salvou voltou atrás e precisa ser refeito.
export async function salvarTudo() {
  if (!nuvem()) return falha('Sem o servidor ligado, nada é guardado: tudo fica só neste computador.')
  const obra = obraAtualId
  const diferente = (c) => {
    const atual = c === 'ifcs' ? semTexto(ifcsDaObra[obra]) : GUARDAS[c].ler(obra)
    return (atual == null ? null : JSON.stringify(atual)) !== (noServidor[`${obra}|${c}`] ?? null)
  }
  const rs = await Promise.all(['ifcs', ...Object.keys(GUARDAS)].filter(diferente).map((c) => salvo(c, true, obra)))
  if (!rs.length) { situacao.salvoEm = agoraLocal(new Date()).slice(11, 16); contar() }
  return rs.find((x) => x.erro) ?? ok(true)
}

// "Ok" no aviso de erro: a pessoa viu que precisa refazer a mudança.
export function dispensarErroDeSalvamento() {
  for (const k of Object.keys(errosPorAssunto)) delete errosPorAssunto[k]
  contar()
}

// Outro aparelho salvou algo desta obra depois que ela abriu aqui? (Pergunta só as versões:
// é leve.) Com gravação daqui ainda em andamento, responde que não, para não atrapalhar.
export async function temNovidadeNoServidor() {
  if (!nuvem() || !obraAtualId || situacao.pendentes) return false
  const o = obraAtualId
  const { data, error } = await servidor.from('obra_estado').select('chave, atualizado_em').eq('obra_id', o)
  if (error) return false
  const noServidorAgora = Object.fromEntries(data.map((x) => [x.chave, x.atualizado_em]))
  return assuntosDoUsuario().some((c) => (noServidorAgora[c] ?? null) !== (versao[`${o}|${c}`] ?? null))
}

// Tela de quem acompanha, ao vivo: lê só o que mudou. 'nada' | 'leve' (concretagens, já na memória) | 'completa' (mudou o
// modelo ou o corte das peças: precisa abrir a obra de novo).
export async function lerNovidades() {
  if (!nuvem() || !obraAtualId) return ok('nada')
  const o = obraAtualId
  const antes = gravacoes
  const linhas = () => servidor.from('obra_estado')
  const { data, error } = await linhas().select('chave, atualizado_em').eq('obra_id', o).in('chave', ASSUNTOS_DE_QUEM_ACOMPANHA)
  if (error) return falha(error.message)
  const agora = Object.fromEntries(data.map((x) => [x.chave, x.atualizado_em]))
  const mudou = ASSUNTOS_DE_QUEM_ACOMPANHA.filter((c) => (agora[c] ?? null) !== (versao[`${o}|${c}`] ?? null))
  if (!mudou.length) return ok('nada')
  // concretagens e carômetro (a equipe andando) mudam o tempo todo: lê só eles; o resto pede abrir a obra de novo
  if (mudou.some((c) => c !== 'concretagens' && c !== 'carometro')) return ok('completa')
  const r = await linhas().select('chave, dados, atualizado_em').eq('obra_id', o).in('chave', mudou)
  if (r.error) return falha(r.error.message)
  try { await abrirFotos(r.data, { guardados: true }) } catch (e) { return falha(e.message) }
  if (o !== obraAtualId || gravacoes !== antes || situacao.pendentes) return falha('Há uma gravação em andamento.')
  for (const c of mudou) {
    const linha = r.data.find((x) => x.chave === c)
    versao[`${o}|${c}`] = linha?.atualizado_em ?? null
    noServidor[`${o}|${c}`] = linha ? JSON.stringify(linha.dados) : null
    GUARDAS[c].por(o, linha?.dados ?? null)
  }
  avisarNovidade(false)
  return ok('leve')
}
// Fica ouvindo as mudanças da obra aberta; devolve a função que para de ouvir.
export function ouvirMudancas(aoMudar, aoLigar) {
  return servidor?.channel && obraAtualId ? ouvir(servidor, obraAtualId, aoMudar, aoLigar) : () => {}
}

// Outro aparelho salvou: a tela oferece "Atualizar" (não troca sozinha, para não perder o que se
// está fazendo). Depois de atualizar, avisa que os dados são os do outro aparelho.
export function avisarNovidade(tem) {
  situacao.novidade = tem
  contar()
}
export function marcarAtualizadoDeFora() {
  situacao.novidade = false
  situacao.atualizadoDeFora = true
  dispensarErroDeSalvamento()
}

// Ao abrir a obra: traz do servidor o que foi guardado (e os IFCs da pasta da obra). Só troca
// a memória quando tudo chegou: com falha no meio, nada muda.
// Um dos arquivos que o computador grava ao lado do IFC: do aparelho, senão do servidor (e guarda no aparelho).
// Sem ele (ou com falha), null: o aparelho lê o IFC como antes.
async function baixarAoLado(caminho, comoGuardar) {
  try {
    const guardado = await lerDoAparelho(caminho)
    if (guardado != null) return guardado
    const { data: arquivo, error } = await servidor.storage.from('ifc').download(caminho)
    if (error || !arquivo) return null
    const valor = comoGuardar(await descomprimirBytes(arquivo))
    await guardarNoAparelho(caminho, valor)
    return valor
  } catch {
    return null
  }
}
const baixarLeve = async (caminho) => {
  const b = caminho ? await baixarAoLado(caminhoLeve(caminho), (bytes) => bytes) : null
  const bytes = b ? new Uint8Array(b) : null
  return ehMalhaLeve(bytes) ? bytes : null // arquivo estragado: o aparelho lê o IFC
}
// O modelo lido por uma versão antiga do leitor não vale: o aparelho lê o IFC e o computador grava de novo.
async function baixarModeloLido(caminho) {
  const texto = await baixarAoLado(caminhoModelo(caminho), (bytes) => new TextDecoder().decode(bytes))
  try {
    const g = typeof texto === 'string' ? JSON.parse(texto) : null
    return g?.versao === VERSAO_LEITOR && g.modelo?.elementos ? g.modelo : null
  } catch {
    return null
  }
}

// shortcut: o IFC é baixado a cada abertura; guardar no aparelho (IndexedDB) quando pesar na conta.
export async function carregarDadosDaObra() {
  if (!nuvem() || !obraAtualId) return ok(true)
  const o = obraAtualId
  const gravacoesAntes = gravacoes
  try {
    const { data, error } = await servidor.from('obra_estado').select('chave, dados, atualizado_em').eq('obra_id', o).in('chave', assuntosDoUsuario())
    if (error) return falha(`Não deu para abrir os dados da obra: ${error.message}`)
    const linhas = Object.fromEntries(data.map((r) => [r.chave, r]))
    await abrirFotos(data)
    const lista = []
    for (const m of linhas.ifcs?.dados ?? []) {
      if (m.soVer && usuarioAtual?.perfil === 'cliente') continue // quem acompanha não desenha as outras disciplinas
      // Abrir rápido (22/12): com a versão leve do 3D e o modelo já lido, o IFC nem é baixado nem lido.
      const leve = await baixarLeve(m.caminho)
      const lido = leve && await baixarModeloLido(m.caminho)
      if (lido) { lista.push({ ...m, texto: null, modelo: lido, leve, modeloGuardado: true, carga: ++cargas }); continue }
      let texto = await lerDoAparelho(m.caminho)
      if (texto == null) {
        const { data: arquivo, error: e } = await servidor.storage.from('ifc').download(m.caminho)
        if (e) return falha(`Não deu para baixar o IFC "${m.arquivo}": ${e.message}`)
        texto = m.caminho.endsWith('.gz') ? await descomprimir(arquivo) : await arquivo.text() // os antigos subiram sem compressão
        await guardarNoAparelho(m.caminho, texto)
      }
      lista.push({ ...m, texto, modelo: lerIfc(texto), leve, modeloGuardado: false, carga: ++cargas })
    }
    if (gravacoes !== gravacoesAntes || situacao.pendentes) return falha('Há uma gravação em andamento: atualize de novo em seguida.')
    for (const chave of ['ifcs', ...Object.keys(GUARDAS)]) {
      const linha = linhas[chave]
      versao[`${o}|${chave}`] = linha?.atualizado_em ?? null
      noServidor[`${o}|${chave}`] = linha ? JSON.stringify(linha.dados) : null
      if (chave === 'ifcs') continue
      GUARDAS[chave].por(o, linha?.dados ?? null)
    }
    if (lista.length) ifcsDaObra[o] = lista
    else delete ifcsDaObra[o]
    ifcsNoServidor[o] = ifcsDaObra[o]
    delete juntados[o]
    return ok(true)
  } catch (e) {
    return falha(`Não deu para abrir os dados da obra: ${e.message}`)
  }
}
