// Qualidade — aba FVS: numeração, progresso e conformidade, NCs e o fluxo de tratamento, modelos.
import {
  itensNumerados, progressoVistoria, conformidadeGeral, proximoCodigo, conferirAcaoNc, textoTimeline, diasEmAberto,
  validarNc, validarModeloFvs, limparModeloFvs, agoraLocal, formatarQuando,
} from '../src/lib/qualidade.js'
import { criarMock } from '../src/lib/mockData.js'
import {
  definirUsuarioAtual, definirObraAtual, entrarComoDemo, listarFvs, iniciarVistoria, responderItem, registrarNc,
  finalizarVistoria, mudarStatusNc, salvarModeloFvs,
} from '../src/lib/dados.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const hoje = '2026-11-27'
const mock = criarMock(hoje)
const imper = mock.modelosFvs[0]
const cer = mock.modelosFvs[1]
const [vf1, vf2] = mock.vistoriasFvs

conferir('itens numerados por grupo', itensNumerados(imper.grupos).map((i) => i.numero), ['1.1', '1.2', '1.3', '2.1', '2.2', '2.3', '2.4', '3.1', '3.2', '3.3'])
conferir('vistoria concluída: 8 OK, 2 NC, 80%', progressoVistoria(imper.grupos, vf1.respostas), { total: 10, ok: 8, nc: 2, na: 0, verificados: 10, pendentes: 0, conformidade: 80 })
conferir('vistoria em andamento: N.A. fora da conta, 50%', progressoVistoria(cer.grupos, vf2.respostas), { total: 7, ok: 2, nc: 2, na: 1, verificados: 5, pendentes: 2, conformidade: 50 })
conferir('sem OK nem NC, conformidade fica vazia', progressoVistoria(cer.grupos, { 'f2-1': 'na' }).conformidade, null)
conferir('conformidade geral soma as vistorias (10 OK de 14)', conformidadeGeral([vf1, vf2], (v) => mock.modelosFvs.find((m) => m.id === v.modelo_id).grupos), 71)
conferir('próximo código de NC', proximoCodigo(mock.naoConformidades, 'NC-'), 'NC-005')
conferir('próximo código de modelo', proximoCodigo(mock.modelosFvs, 'FVS-'), 'FVS-03')
conferir('primeiro código sem nada', proximoCodigo([], 'NC-'), 'NC-001')

conferir('aberta pode ser encaminhada', conferirAcaoNc({ status: 'aberta' }, 'encaminhar'), null)
conferir('aberta não pode ser fechada direto', conferirAcaoNc({ status: 'aberta' }, 'aprovar', { engenheiro: true }), 'Essa mudança de situação não é permitida.')
conferir('equipe de campo não aprova', conferirAcaoNc({ status: 'corrigida' }, 'aprovar', { engenheiro: false }), 'Só o engenheiro aprova ou reprova a correção.')
conferir('reprovar pede motivo', conferirAcaoNc({ status: 'corrigida' }, 'reprovar', { engenheiro: true, motivo: ' ' }), 'Diga por que a correção foi reprovada.')
conferir('fechada não muda mais', conferirAcaoNc({ status: 'fechada' }, 'encaminhar'), 'Essa mudança de situação não é permitida.')
conferir('texto da reprovação na linha do tempo', textoTimeline('reprovar', 'Paulo Mendes', { motivo: 'canto 2 com falha' }), 'Reprovada por Paulo Mendes: canto 2 com falha; volta para correção')
conferir('dias em aberto de NC aberta', diasEmAberto(mock.naoConformidades[3], hoje), 1)
conferir('dias em aberto de NC fechada param no fechamento', diasEmAberto(mock.naoConformidades[0], hoje), 6)
conferir('hora local na linha do tempo', agoraLocal(new Date(2026, 10, 27, 14, 8)), '2026-11-27 14:08')
conferir('formato curto da linha do tempo', formatarQuando('2026-05-24 14:18'), '24/05 14:18')

conferir('NC vazia pede descrição, severidade e responsável', Object.keys(validarNc({})).sort(), ['descricao', 'responsavel', 'severidade'])
const modeloRuim = { codigo: '', nome: '', categoria: 'X', grupos: [{ nome: 'Execução', itens: [{ id: 'a', titulo: '  ' }] }] }
conferir('modelo inválido', Object.keys(validarModeloFvs(modeloRuim)).sort(), ['categoria', 'codigo', 'grupo_0', 'nome'])
conferir('modelo sem grupo', validarModeloFvs({ codigo: 'FVS-03', nome: 'X', categoria: 'Estrutura', grupos: [] }).grupos, 'Crie pelo menos um grupo de itens.')
conferir('limpar tira item em branco', limparModeloFvs({ codigo: ' FVS-03 ', nome: 'Forma', categoria: 'Estrutura', grupos: [{ nome: ' Execução ', itens: [{ id: 'a', titulo: ' Prumo ' }, { id: 'b', titulo: '' }] }] }).grupos,
  [{ nome: 'Execução', itens: [{ id: 'a', titulo: 'Prumo' }] }])

// Camada de dados
const campo = (await entrarComoDemo('campo')).data
definirUsuarioAtual(campo); definirObraAtual('o1')
const fvs = (await listarFvs()).data
conferir('equipe de campo lê modelos, vistorias e NCs da obra', [fvs.modelos.length, fvs.vistorias.length, fvs.ncs.length], [2, 2, 4])
const v = (await iniciarVistoria({ modelo_id: 'fvs2', ambiente: 'Banheiro · Apto 94 · 9º' })).data
conferir('vistoria nova nasce em andamento, com cópia dos itens do modelo', [v.status, v.grupos.length, v.vistoriado_por], ['em_andamento', 2, campo.nome])
conferir('vistoria sem ambiente é recusada', (await iniciarVistoria({ modelo_id: 'fvs2', ambiente: ' ' })).erro, 'Diga o ambiente (ex.: Banheiro social · Térreo).')
conferir('não finaliza com item pendente', (await finalizarVistoria(v.id)).erro, 'Ainda há 7 itens sem resposta.')
for (const it of ['f2-1', 'f2-2', 'f2-3', 'f2-4', 'f2-5', 'f2-6']) await responderItem(v.id, it, 'ok')
conferir('NC só entra pelo registro da não conformidade', (await responderItem(v.id, 'f2-7', 'nc')).erro, 'Para marcar NC, registre a não conformidade.')
const nc = await registrarNc(v.id, 'f2-7', { descricao: 'Rejunte com falhas', solucao: 'Refazer', severidade: 'media', responsavel: 'Pedra Firme (fictícia)', fotos: [] })
conferir('NC nova: código, item marcado e linha do tempo', [nc.data.nc.codigo, nc.data.vistoria.respostas['f2-7'], nc.data.nc.timeline[0].texto], ['NC-005', 'nc', `Aberta por ${campo.nome}`])
conferir('item com NC registrada não troca de resposta', (await responderItem(v.id, 'f2-7', 'ok')).erro, 'Este item tem a NC-005; trate a não conformidade na lista de NCs.')
const fin = await finalizarVistoria(v.id)
conferir('finaliza sem pendentes', [fin.erro, fin.data.status], [null, 'concluida'])
conferir('vistoria concluída fica travada', (await responderItem(v.id, 'f2-1', 'na')).erro, 'Vistoria concluída: só leitura.')
conferir('encaminhar registra na linha do tempo', (await mudarStatusNc(nc.data.nc.id, 'encaminhar')).data.timeline.at(-1).texto, `Encaminhada à Pedra Firme (fictícia) por ${campo.nome}`)
await mudarStatusNc(nc.data.nc.id, 'corrigir')
conferir('equipe de campo não aprova', (await mudarStatusNc(nc.data.nc.id, 'aprovar')).erro, 'Só o engenheiro aprova ou reprova a correção.')
conferir('equipe de campo não cria modelo', (await salvarModeloFvs({ codigo: 'FVS-03', nome: 'X', categoria: 'Estrutura', grupos: [{ nome: 'E', itens: [{ id: 'z', titulo: 'a' }] }] })).erro, 'Só o engenheiro edita os modelos de FVS.')
const eng = (await entrarComoDemo('engenheiro')).data
definirUsuarioAtual(eng)
const rep = await mudarStatusNc(nc.data.nc.id, 'reprovar', { motivo: 'juntas abertas no canto' })
conferir('reprovar volta para encaminhada', [rep.data.status, rep.data.timeline.at(-1).texto], ['encaminhada', `Reprovada por ${eng.nome}: juntas abertas no canto; volta para correção`])
await mudarStatusNc(nc.data.nc.id, 'corrigir')
const fechada = await mudarStatusNc(nc.data.nc.id, 'aprovar')
conferir('aprovar fecha e guarda a data', [fechada.data.status, !!fechada.data.fechada_em], ['fechada', true])
const novoModelo = await salvarModeloFvs({ codigo: 'FVS-03', nome: 'Fôrmas de pilar', categoria: 'Estrutura', grupos: [{ nome: 'Execução', itens: [{ id: '', titulo: 'Prumo conferido' }, { id: '', titulo: '' }] }] })
conferir('engenheiro cria modelo; itens em branco saem e ganham id', [novoModelo.erro, novoModelo.data.versao, novoModelo.data.grupos[0].itens.length, !!novoModelo.data.grupos[0].itens[0].id], [null, 1, 1, true])
const editado = await salvarModeloFvs({ ...novoModelo.data, nome: 'Fôrmas de pilar e viga' })
conferir('editar sobe a versão', [editado.data.versao, editado.data.nome], [2, 'Fôrmas de pilar e viga'])
conferir('código repetido é recusado', (await salvarModeloFvs({ codigo: 'FVS-01', nome: 'Outro', categoria: 'Estrutura', grupos: [{ nome: 'E', itens: [{ id: '', titulo: 'a' }] }] })).erro, 'Já existe um modelo com o código FVS-01.')
definirObraAtual('o2')
const fvs2 = (await listarFvs()).data
conferir('obra 2 sem FVS (estado vazio)', [fvs2.modelos.length, fvs2.vistorias.length, fvs2.ncs.length], [0, 0, 0])

console.log(`${ok}/${tot} — qualidade: FVS`)
process.exit(ok === tot ? 0 : 1)
