import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Cabecalho, Cronometro, Estados, Folha, Icone, Selo, useCarregar, useAviso } from '../components/index.jsx'
import {
  mudarGrupo, desfazerGrupo, alterarCaminhaoNaPeca, usarCaminhaoNaPeca, marcarCaminhaoDescarregado, marcarInicioDescarga, salvarACaminho, apagarACaminho, ajustarLigacao, apagarItemOrcamento, apagarTarefaDoCronograma, buscarVarios, comecarOrcamentoModelo, adicionarItemAsPecas, agendarPecas, importarPlanilhaOrcamento, ligarPecaOrcamento, listarExecucaoObra, marcarExecucaoPeca, obterOrcamentoModelo, salvarItemOrcamento, salvarMedidaPeca, obterDadosDasPecas, salvarParametroPeca, dividirPeca, cortarPeca, listarExecucoes, listarFuncionarios, comecarCronogramaNoApp, importarCronogramaPdf, importarCronogramaCsv, ligarPeca, ligarPecas, salvarLinhaDeBase, salvarTarefa, carregarIfcExemplo, carregarProjectExemplo, definirDisciplinaIfc, importarIfc, removerIfc, zerarObra4D, importarProject, listarFrentes,
  listarPavimentos, obterArquivosComDisciplinas, definirUsoIfc, obterModeloIfc, obterPrecos, obterProject, removerProject,
  apagarRegistroConcreto, listarConcretagens, registrarRompimento, salvarCaminhao, obterCanteiro, salvarCanteiro,
  salvarVersaoLeve, obterCarometro, listarAtividades, salvarAtividade, mudarAtividade, excluirAtividade, salvarAlocacao, salvarFotosDaEquipe, tirarAlocacao, apagarConcretagemDoDia, pecasDaConcretagem, salvarCaminhaoDoDia, salvarConcretagemDoDia, salvarConcreto, registrarNaoRealizada, desfazerNaoRealizada, apagarEtapaDoPlano, atualizarEtapa, salvarEtapaDoPlano, tirarDaEtapa,
} from '../lib/dados.js'
import { estiloDaExecucao, execucaoPeloCronograma, projetoPeloMarcado } from '../lib/execucaoCronograma.js'
import { caminhoCritico } from '../lib/caminhoCritico.js'
import { montarSimulacao4D, proximoInstante, dataDigitadaVale, dataDoNum, etapaNaData, indiceDaData, caminhaoNoInstante, CORES_MATERIAL, rotuloDoInstante, saldoDoMaterial, situacaoNaSimulacao, validarMaterialCanteiro } from '../lib/simulacao.js'
import { DE_NAVEGAR, VISTA_LIMPA, isolar, lerAtalho, novaSelecao, ocultar, vistaAlterada } from '../lib/operacao3d.js'
import { cortarEm, cortesDoModelo, envolverDesenho, lerPartes, parteDoToque, partesIguais, regioesDoCorte, validarDivisao } from '../lib/divisaoPecas.js'
import { classeDaPeca, htmlConcretoPorClasse, SEM_CLASSE, volumePorClasse, volumePorClasseEAndar } from '../lib/classeConcreto.js'
import { CHECKLIST_LIBERACAO, CORES_ETAPAS, FASES, METODOS_CURA, PROGRAMACAO_PADRAO, avisosDoPlano, classeSugerida, ehEtapaDoPlano, etapaDasPecas, pendenciasDaLiberacao, prazosDaEtapa, programacaoDoDia, proximoNome, resumoDaEtapa, situacaoDaEtapa, validarEtapa } from '../lib/planoConcretagem.js'
import { pedidosDaConcretagem, validarPedidos, fckDoCaminhao, faseDoCaminhao, lerACaminho, MOTIVOS_NAO_REALIZADA, historicoNaoRealizada, podeRegistrarNaoRealizada, problemaDaNovaData, textoDaFalha, situacaoProgramada, validarNaoRealizada, faixaDoAbatimento, toleranciaAbatimento, diaDoConcretoCompleto, problemaDoTermino, terminoSugerido, alterarNoElemento, caminhaoZerou, inicioDaConcretagem, temposDoCaminhao, passouDoProjeto, caminhoesNoElemento, caminhoesParaLancar, distribuicaoDoCaminhao, saldoParaLancar, somarNoBloco, duracaoDaConcretagem, saldoDaDigitacao, fckDaClasse, caminhoesDoPedido, perdaDoCaminhao, alertasDoCaminhao, concretagensPor, htmlResumoDasConcretagens, juntarRelatorios, resumoDasConcretagens, COR_CONCRETO, COR_VARIOS_CAMINHOES, CPS_PADRAO, pecasComLancamentoConcluido, pecasComVariosCaminhoes, proximoNumeroConcretagem, lancadoPorPeca, preencherNaOrdem, validarDistribuicao, volumesPorElemento, cpsDoCaminhao, cpsVencidos, ehConcretagemDoDia, htmlRelatorioConcretagem, lerClasse, resumoDaConcretagem, situacaoDasPecasConcretadas, textoMinutos, validarCaminhaoDoDia, validarConcretagem } from '../lib/concretagem.js'
import { guidDaPeca, idNoDesenho } from '../lib/divisaoPecas.js'
import { aceitaConcreto, dataDoRompimento, IDADES_CP, lerNumero, resultadoDaIdade, situacaoDoCP, situacaoQualidade, tempoNaObra, validarCaminhao, validarRompimento } from '../lib/qualidadeConcreto.js'
import { diasEntre, formatarData, formatarDataCompleta, formatarMes, hojeISO, somarDias } from '../lib/datas.js'
import { formatarPreco, formatarReais, formatarReaisCurto } from '../lib/formato.js'
import { custoDoConcreto, gastoDoPlano, nomeDoConcreto, precosDoConcreto } from '../lib/custoConcreto.js'
import { CustoDoConcreto, ItemConcreto } from '../components/custoConcreto.jsx'
import { useObra } from '../lib/ObraContext.jsx'
import { CONJUNTO_APP, CORES_TIPO, COR_SEM_TIPO, fichaDoElemento, pavimentosEmOrdem, pavimentosNaVista, parametrosComEdicoes, parametrosDoElemento, validarParametro } from '../lib/modelo3d.js'
import { MedicaoDaPeca, MedicaoDeVarias, RelatorioDaMedicao } from '../components/medicaoPeca.jsx'
import { GrupoDeIntegracao, HistoricoDoGrupo } from '../components/grupoIntegracao.jsx'
import { grupoAberto, trechoDaPeca } from '../lib/grupoIntegracao.js'
import { AbaPessoal, AbaPlanejamento } from '../components/pessoalPlanejamento.jsx'
import { AbaCarometro } from '../components/carometro.jsx'
import { arrastarRosto, BandejaDeRostos, DescricaoDaAtividade, EquipeRegistrada } from '../components/atividadeEquipe.jsx'
import { FotosDaEquipe } from '../components/fotosEquipe.jsx'
import { equipeNaData, momento, SITUACOES_COLABORADOR, situacaoDaAtividade as situacaoDoRegistro, situacaoDoColaborador } from '../lib/atividadesEquipe.js'
import { alfinetes, corDoFuncionario, alocacoesDasConcretagens, alocacoesValidas, juntarAlocacoes, noBlocoAtual, pecasDoCarometro, resumoDoCarometro } from '../lib/carometro.js'
import { detectarColunas, itensDaPlanilha, lerPlanilha, sugerirItemParaPeca, sugerirLigacoes, tipoDaDescricao } from '../lib/planilhaOrcamento.js'
import { DISCIPLINAS, modeloDaPeca } from '../lib/federacao.js'
import { grupoDaClasse, mesmaPeca } from '../lib/incompatibilidades.js'
import { RealidadeAumentada } from '../components/realidadeAumentada.jsx'
import { AbaIncompatibilidades, COR_A, COR_B } from '../components/incompatibilidades.jsx'
import { alternarEtapa, etapaMarcada, etapasDoAndar, nomeDasEtapas, pecasDosTiposNoAndar } from '../lib/etapasObra.js'
import { cronogramaParaXml, htmlCronogramaGantt } from '../lib/relatorioCronograma.js'
import { registrosPorPeca, servicoDoRegistro, situacaoDosServicos, situacaoMdo, totalMedido } from '../lib/mdo.js'
import { htmlControleTecnologico } from '../lib/relatorioControleTecnologico.js'
import { contarPorSituacao, fimRealDasPecas, inicioRealDasPecas, percentualExecutado, situacaoDaPeca, validarExecucaoPeca } from '../lib/acompanhamentoObra.js'
import { volumeDeProjeto } from '../lib/lancamentoConcreto.js'
import { separarPelaIntegracao, CORES_ATIVIDADE, ganttDaAtividade, linhasDoGantt, posicaoNaRegua, resumoDoGantt, situacaoDaAtividade } from '../lib/gantt.js'
import { nomeSugerido, validarTarefa } from '../lib/cronogramaEdicao.js'
import { calcularOrcamento, comMedidas, custosDaPeca, itensDaPeca, medidaDaUnidade, NOME_MEDIDA, UNIDADE_DA_MEDIDA, UNIDADES_COM_MEDIDA, precosDoItem, precoUnitario, sugestaoDeItem, UNIDADES_ITEM, validarItem } from '../lib/orcamentoModelo.js'
import { acompanhamento, custoAteMes, estadoNoMes, estiloDaPeca, mesesDoCronograma, SITUACOES, COR_DESTAQUE } from '../lib/obra3d.js'
import { montarOrcamento4D, TIPOS } from '../lib/orcamento4d.js'
import {
  cronogramaDasPecas, custoAteData, custoPorTarefa, desvioDaTarefa, ligarTarefas, resumoDaLigacao, semanasDoProjeto,
  companheirasDaPeca, tarefasDaPeca, tarefasNaData, SEM_PAVIMENTO, curvaS, executadoNaoExecutado, executadoXProjetado, pendenciasDaLigacao,
  CORES_4D, estiloDoAvanco, pesoNaTarefa, situacaoNoAvanco, SITUACOES_AVANCO,
} from '../lib/project.js'
import { percentual } from '../lib/regras.js'

// Tela inicial do engenheiro: a obra em 3D e, ao lado, o orçamento, o cronograma e o
// acompanhamento pintando o modelo. É o 4D: o custo e o prazo em cima do prédio.
// Com o cronograma do MS Project carregado, o 4D passa a ser peça por peça.
export function Obra3D({ goto }) {
  const { obra } = useObra()
  const avisar = useAviso()
  const { carregando, erro, data, recarregar } = useCarregar(() => buscarVarios({
    modelo: obterModeloIfc, texto: obterArquivosComDisciplinas, precos: obterPrecos, pavimentos: listarPavimentos, frentes: listarFrentes, cronograma: obterProject, orcamentoModelo: obterOrcamentoModelo,
    pecasApp: obterDadosDasPecas, funcionarios: listarFuncionarios, execucoes: listarExecucoes, execucaoObra: listarExecucaoObra, concretagens: listarConcretagens, canteiro: obterCanteiro, carometro: obterCarometro, atividades: listarAtividades,
  }))
  const [lendo, setLendo] = useState(false)
  const [soModelo, setSoModelo] = useState(false) // abrir sem cronograma, se a pessoa quiser
  const [ajudaMpp, setAjudaMpp] = useState(null) // nome do .mpp escolhido: mostra como salvar em XML

  async function ler(promessa, aoLer) {
    setLendo(true)
    const r = await promessa
    setLendo(false)
    if (r.erro) return avisar(r.erro)
    aoLer(r.data)
    recarregar()
  }
  function escolher(e, extensao, aoEscolher) {
    const arquivo = e.target.files?.[0]
    e.target.value = '' // deixa escolher o mesmo arquivo de novo
    if (!arquivo) return
    if (extensao === EXT_CRONOGRAMA && /\.mpp$/i.test(arquivo.name)) return setAjudaMpp(arquivo.name)
    if (!extensao.test(arquivo.name)) return avisar(extensao === EXT_IFC ? 'Escolha um arquivo .ifc' : 'Escolha o cronograma do MS Project (.mpp ou .xml) ou em .pdf')
    aoEscolher(arquivo)
  }
  const aoLerIfc = (m) => avisar(`IFC lido: ${m.elementos.length} elementos em ${m.pavimentos.length} pavimentos`)
  const aoLerProject = (c) => avisar(`Cronograma lido${c.projeto.fonte === 'pdf' ? ' do PDF' : c.projeto.fonte === 'csv' ? ' do CSV' : ''}: ${c.projeto.tarefas.length} tarefas${data?.modelo ? ' · abrindo o 4D/5D' : ''}`)
  const carga = {
    lendo,
    // versão leve do 3D para o celular (22/12): gravada em silêncio; só avisa quando deu certo
    versaoLeve: async (id, bytes) => { const r = await salvarVersaoLeve(id, bytes); if (r.data === true) avisar('✓ Versão leve do 3D guardada: o celular já consegue abrir o modelo') },
    escolherIfc: (e) => escolher(e, EXT_IFC, (a) => ler(a.text().then((t) => importarIfc(t, a.name)), aoLerIfc)),
    exemploIfc: () => ler(carregarIfcExemplo(), aoLerIfc),
    // Outra disciplina (pedido do dono, 29/12): abre por cima, só para ver no 3D, sem mexer no cronograma nem no orçamento.
    abrirDisciplina: (e, disciplina) => escolher(e, EXT_IFC, (a) => ler(a.text().then((t) => importarIfc(t, a.name, { soVer: true, disciplina })), () => avisar(`✓ ${DISCIPLINAS[disciplina]} aberta no 3D. Veja a aba Incompatibilidades`))),
    usoIfc: (id, contar) => ler(definirUsoIfc(id, contar), () => avisar(contar ? 'O arquivo passou a contar no cronograma e no orçamento' : 'O arquivo ficou só para ver no 3D')),
    disciplinaIfc: (id, d) => ler(definirDisciplinaIfc(id, d), () => avisar(`Disciplina: ${DISCIPLINAS[d]}`)),
    removerIfc: (id, nome) => window.confirm(`Tirar o arquivo "${nome}" da obra? As ligações voltam se ele for carregado de novo.`) && ler(removerIfc(id), () => avisar('Arquivo tirado da obra')),
    // Começar a obra do zero (a confirmação "digite ZERAR" fica na própria tela, em ZerarObra).
    zerar: () => ler(zerarObra4D(), () => avisar('Obra zerada: carregue o IFC e o cronograma da obra real')),
    escolherProject: (e) => escolher(e, EXT_CRONOGRAMA, (a) => ler(/\.pdf$/i.test(a.name) ? lerCronogramaPdf(a) : /\.csv$/i.test(a.name) ? lerTextoCsv(a).then((t) => importarCronogramaCsv(t, a.name)) : a.text().then((t) => importarProject(t, a.name)), aoLerProject)),
    exemploPdf: () => ler(fetch('/exemplo-cronograma.pdf').then((r) => r.blob()).then((b) => lerCronogramaPdf(new File([b], 'exemplo-cronograma.pdf (fictício)'))), aoLerProject),
    exemploProject: () => ler(carregarProjectExemplo(), aoLerProject),
    removerProject: () => ler(removerProject(), () => avisar('Cronograma removido')),
    salvarBase: () => ler(salvarLinhaDeBase(), () => avisar('Linha de base guardada: os desvios passam a contar a partir de hoje')),
    ajustar: async (uid, ajuste) => { const r = await ajustarLigacao(uid, ajuste); if (r.erro) return avisar(r.erro); recarregar() },
    ligarPeca: async (guid, uids, aviso) => { const r = await ligarPeca(guid, uids); if (r.erro) return avisar(r.erro); if (aviso) avisar(aviso); recarregar() },
    // Várias peças numa tarefa de uma vez (Integração começando pela peça): um recarregamento só.
    ligarPecasATarefa: async (pecasAtuais, uid, nome) => { // uid: uma tarefa ou várias (lista)
      const novos = [uid].flat()
      const r = await ligarPecas(pecasAtuais.map(({ guid, atuais }) => ({ guid, uids: [...new Set([...atuais, ...novos])] })))
      if (r.erro) { avisar(r.erro); recarregar(); return r }
      avisar(`✓ ${pecasAtuais.length} ${pecasAtuais.length === 1 ? 'peça integrada' : 'peças integradas'} ao cronograma em "${nome}": no 3D ficam em laranja`)
      recarregar()
      return { erro: null }
    },
    // Tira as peças de todas as tarefas ([] = sem tarefa, ganha também da ligação pelo nome).
    desligarPecas: async (guids) => {
      const r = await ligarPecas(guids.map((guid) => ({ guid, uids: [] })))
      if (r.erro) { avisar(r.erro); recarregar(); return r }
      avisar(`✓ ${guids.length} ${guids.length === 1 ? 'peça desligada' : 'peças desligadas'} do cronograma: no 3D ficam vermelhas`)
      recarregar()
      return { erro: null }
    },
    // Mudança em massa no grupo de integração e o desfazer dela (a ação inteira de uma vez).
    mudarGrupo: async (acao) => { const r = await mudarGrupo(acao); if (!r.erro) avisar(`✓ ${r.data.resumo.n} ${r.data.resumo.n === 1 ? 'elemento atualizado' : 'elementos atualizados'} no cronograma · Ctrl+Z desfaz`); recarregar(); return r },
    desfazerGrupo: async () => { const r = await desfazerGrupo(); avisar(r.erro ?? '✓ Mudança em massa desfeita'); recarregar() },
    comecar: () => ler(comecarCronogramaNoApp(), () => avisar('Cronograma novo começado: toque numa peça para criar a primeira tarefa')),
    // Devolve o resultado para a janela saber se deu certo (e não limpar o que foi digitado).
    salvarTarefa: async (uid, dados, opcoes) => { const r = await salvarTarefa(uid, dados, opcoes); if (r.erro) avisar(r.erro); else { avisar(uid ? 'Tarefa salva' : 'Tarefa criada'); recarregar() } return r },
    apagarTarefa: async (uid) => { const r = await apagarTarefaDoCronograma(uid); if (r.erro) return avisar(r.erro); avisar('Tarefa apagada'); recarregar() },
    comecarOrcamento: (porTipo) => ler(comecarOrcamentoModelo({ porTipo }), () => avisar(porTipo ? 'Orçamento começado com um item por tipo de peça' : 'Orçamento vazio começado: toque numa peça para criar o primeiro item')),
    salvarItem: async (id, dados, opcoes) => {
      const r = await salvarItemOrcamento(id, dados, opcoes); if (r.erro) avisar(r.erro); else { avisar(id ? 'Item salvo' : 'Item criado'); recarregar() } return r },
    salvarConcreto: async (d) => { const r = await salvarConcreto(d); if (r.erro) return r; avisar(`✓ ${nomeDoConcreto(d.classe, d.slump)} no orçamento`); recarregar(); return r },
    apagarItem: async (id) => { const r = await apagarItemOrcamento(id); if (r.erro) return avisar(r.erro); avisar('Item apagado'); recarregar() },
    salvarMedida: async (guid, unidade, valor) => { const r = await salvarMedidaPeca(guid, unidade, valor); if (r.erro) avisar(r.erro); else { avisar(String(valor).trim() ? 'Medida da peça salva' : 'Voltou à medida do IFC'); recarregar() } return r },
    cortar: async (guid, corte, pcts) => { const r = await cortarPeca(guid, corte, pcts); if (r.erro) avisar(r.erro); else { avisar(`✓ Peça cortada em ${corte.regioes.length} partes`); recarregar() } return r },
    dividir: async (guid, pcts) => { const r = await dividirPeca(guid, pcts); if (r.erro) avisar(r.erro); else { avisar(pcts ? `✓ Peça dividida em ${pcts.length} partes` : 'A peça voltou a ser inteira'); recarregar() } return r },
    salvarParametro: async (guid, p) => { const r = await salvarParametroPeca(guid, p); if (r.erro) avisar(r.erro); else { avisar(p.valor == null ? 'Parâmetro voltou ao do IFC' : 'Parâmetro salvo'); recarregar() } return r },
    mdoSalva: (msg) => { avisar(msg); recarregar() },
    alocar: async (campos) => { const r = await salvarAlocacao(campos); if (r.erro) { avisar(r.erro); return false } avisar(`✓ ${campos.funcionarioIds.length === 1 ? 'Funcionário alocado' : `${campos.funcionarioIds.length} funcionários alocados`} no 3D`); recarregar(); return true },
    tirarDoLugar: async (ids, nome) => { const r = await tirarAlocacao(ids); avisar(r.erro ?? `${nome} saiu do carômetro`); if (!r.erro) recarregar() },
    fotosDaEquipe: async (fotos) => { const r = await salvarFotosDaEquipe(fotos); if (!r.erro) { avisar(Object.keys(fotos).length === 1 ? '✓ Foto salva' : '✓ Fotos salvas'); recarregar() } return r },
    // Atividades da equipe (29/12): a aba lateral mostra o próprio erro e pede a releitura quando convém.
    salvarAtividade: (c) => salvarAtividade(c),
    mudarAtividade: async (id, acao) => { const r = await mudarAtividade(id, acao); if (!r.erro) { avisar({ pausar: 'Atividade pausada', retomar: 'Atividade retomada', concluir: '✓ Atividade concluída' }[acao]); recarregar() } return r },
    excluirAtividade: async (id) => { const r = await excluirAtividade(id); if (!r.erro) { avisar('Atividade excluída'); recarregar() } return r },
    porNoLugar: async (campos, nome) => { const r = await salvarAlocacao(campos); avisar(r.erro ?? `✓ ${nome} em ${campos.lugar.local}`); recarregar(); return !r.erro },
    // Enquanto se digita, não relê a tela (o formulário está aberto); quem chama relê ao fechar.
    aCaminho: (concId, k) => salvarACaminho(concId, k),
    reler: () => recarregar(),
    apagarACaminho: async (concId, id) => { const r = await apagarACaminho(concId, id); avisar(r.erro ?? 'Caminhão a caminho apagado'); if (!r.erro) recarregar() },
    inicioDescarga: async (concId, camId, hora) => { const r = await marcarInicioDescarga(concId, camId, hora); avisar(r.erro ?? (hora ? `✓ Descarga iniciada às ${hora}` : 'Início da descarga desfeito')); if (!r.erro) recarregar(); return r },
    descarregado: async (concId, camId, sim, aviso) => { const r = await marcarCaminhaoDescarregado(concId, camId, sim, new Date().toTimeString().slice(0, 5)); avisar(r.erro ?? aviso); if (!r.erro) recarregar(); return r },
    usarCaminhao: async (concId, camId, guid, m3) => { const r = await usarCaminhaoNaPeca(concId, camId, guid, m3, new Date().toTimeString().slice(0, 5)); if (r.erro) avisar(r.erro); else {
      const conc = r.data?.find((c) => c.id === concId), cam = conc?.caminhoes?.find((c) => c.id === camId)
      avisar(`✓ Lançado: a peça tem ${String(m3).replace('.', ',')} m³ deste caminhão${cam && caminhaoZerou(cam, conc) ? ` · o caminhão NF ${cam.nf} zerou e foi concluído` : ''}`); recarregar()
    } return r },
    alterarCaminhao: async (concId, camId, guid, m3, aviso) => { const r = await alterarCaminhaoNaPeca(concId, camId, guid, m3, new Date().toTimeString().slice(0, 5)); avisar(r.erro ?? aviso); if (!r.erro) recarregar(); return r },
    salvarCanteiro: async (c, msg) => { const r = await salvarCanteiro(c); if (r.erro) avisar(r.erro); else { avisar(msg); recarregar() } return r },
    registrarRompimento: async (id, x) => { const r = await registrarRompimento(id, x); if (r.erro) return r; avisar(`Rompimento de ${x.idade} dias registrado`); recarregar(); return r },
    // Caminhão + corpos de prova de uma vez (formulário do caminhão): grava tudo, depois um aviso só.
    salvarConcretagem: async (guid, c, cps) => {
      const r = await salvarCaminhao(guid, c)
      if (r.erro) return r
      const id = c.id ?? r.data.at(-1).id
      for (const x of cps) {
        const rr = await registrarRompimento(id, x)
        if (rr.erro) { recarregar(); return rr }
      }
      avisar(cps.length ? `Caminhão e ${cps.length} ${cps.length === 1 ? 'idade' : 'idades'} de corpo de prova salvos` : c.id ? 'Caminhão atualizado' : 'Caminhão registrado')
      recarregar()
      return r
    },
    // Concretagem do dia (várias peças) e os caminhões dela, com os corpos de prova de uma vez.
    salvarConcDia: async (c) => { const r = await salvarConcretagemDoDia(c); if (r.erro) return r; avisar(c.id ? 'Concretagem salva' : `✓ Concretagem aberta com ${c.pecas.length} ${c.pecas.length === 1 ? 'peça' : 'peças'}`); recarregar(); return r },
    naoRealizada: async (id, dados) => { const r = await registrarNaoRealizada(id, dados); if (r.erro) return r; avisar(dados.novaData ? `Registrada como não realizada e remarcada para ${formatarData(dados.novaData)}` : 'Concretagem registrada como não realizada'); recarregar(); return r },
    desfazerNaoRealizada: async (id) => { const r = await desfazerNaoRealizada(id); if (r.erro) return r; avisar('Registro de não realizada desfeito'); recarregar(); return r },
    pecasConc: async (id, mudar, msg) => { const r = await pecasDaConcretagem(id, mudar); if (r.erro) return r; avisar(msg); recarregar(); return r },
    // Plano de concretagem: etapas com as peças e partes.
    salvarEtapa: async (e, msg) => { const r = await salvarEtapaDoPlano(e); if (r.erro) return r; if (msg) avisar(msg); recarregar(); return r },
    atualizarEtapa: async (id, campos, msg) => { const r = await atualizarEtapa(id, campos); if (r.erro) return r; if (msg) avisar(msg); recarregar(); return r },
    tirarDaEtapa: async (id, guids) => { const r = await tirarDaEtapa(id, guids); if (r.erro) return avisar(r.erro); avisar(`${guids.length} ${guids.length === 1 ? 'peça tirada' : 'peças tiradas'} da etapa`); recarregar() },
    apagarEtapa: async (id) => {
      const r = await apagarEtapaDoPlano(id); if (r.erro) return avisar(r.erro)
      const a = r.apagado ?? {}
      const partes = [a.concretagens && `${a.concretagens} ${a.concretagens === 1 ? 'concretagem' : 'concretagens'} (caminhões e CPs)`, a.marcadas && `o acompanhamento de ${a.marcadas} ${a.marcadas === 1 ? 'peça' : 'peças'}`, a.equipes && `${a.equipes} ${a.equipes === 1 ? 'registro de equipe' : 'registros de equipe'}`].filter(Boolean)
      avisar(`✓ Etapa apagada${partes.length ? ` com ${partes.length > 1 ? `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}` : partes[0]}` : ''}. Pode lançar de novo.`); recarregar()
    },
    apagarConcDia: async (id) => { const r = await apagarConcretagemDoDia(id); if (r.erro) return avisar(r.erro); avisar('Concretagem apagada'); recarregar() },
    // Os CPs (rompimentos) não entram pelo formulário do caminhão (pedido do dono, 10/12): só no Controle tecnológico.
    salvarCamDia: async (concId, k) => {
      const r = await salvarCaminhaoDoDia(concId, k, new Date().toTimeString().slice(0, 5))
      if (r.erro) return r
      avisar(k.id ? 'Caminhão atualizado' : `Caminhão NF ${k.nf} registrado`)
      recarregar()
      return r
    },
    apagarConcreto: async (id, rompId) => { const r = await apagarRegistroConcreto(id, rompId); if (r.erro) return avisar(r.erro); avisar(rompId ? 'Rompimento apagado' : 'Caminhão apagado'); recarregar() },
    // Várias peças concluídas (com o término) ou "não concluídas" (tira o término), cada uma com o início que já tinha.
    // Finalizar a concretagem marca as peças dela executadas (início = dia da concretagem): Execução %, Cronograma e Gantt atualizam.
    marcarConcretagem: async (guids, inicio, fim) => {
      if (!guids.length) return { erro: null }
      const r = await marcarExecucaoPeca(guids, { inicio, fim, manterInicio: true })
      if (r.erro) avisar(r.erro)
      recarregar()
      return r
    },
    concluirPecas: async (guids, fim) => { const r = await marcarExecucaoPeca(guids, { fim, manterInicio: true }); if (r.erro) avisar(r.erro); else { avisar(fim ? `${guids.length} ${guids.length === 1 ? 'peça concluída' : 'peças concluídas'} em ${formatarData(fim)}` : `${guids.length} ${guids.length === 1 ? 'peça marcada' : 'peças marcadas'} como não concluída${guids.length === 1 ? '' : 's'}`); recarregar() } return r },
    // Liga o item às peças e põe o prazo no cronograma, num toque só.
    ligarItemComPrazo: async (itemId, guids, prazo) => {
      const l = await adicionarItemAsPecas(itemId, guids)
      if (l.erro) { avisar(l.erro); return l }
      const a = await agendarPecas(guids, prazo)
      if (a.erro) avisar(`Peças ligadas ao item, mas o prazo não foi salvo: ${a.erro}`)
      else avisar(`${guids.length} ${guids.length === 1 ? 'peça ligada' : 'peças ligadas'} ao item · "${prazo.nome}" ${formatarData(prazo.inicio)} a ${formatarData(prazo.fim)} no cronograma`)
      recarregar()
      return a
    },
    importarPlanilha: async (itens, opcoes) => { const r = await importarPlanilhaOrcamento(itens, opcoes); if (r.erro) avisar(r.erro); else { avisar(`Planilha importada: ${r.data.criados} itens novos, ${r.data.atualizados} atualizados, ${r.data.pecasLigadas} peças ligadas`); recarregar() } return r },
    agendar: async (guids, prazo) => { const r = await agendarPecas(guids, prazo); if (r.erro) avisar(r.erro); else { avisar(r.data.criada ? `Tarefa "${prazo.nome}" criada no cronograma` : `Datas de "${prazo.nome}" atualizadas no cronograma`); recarregar() } return r },
    ligarPecaOrc: async (guid, ids) => { const r = await ligarPecaOrcamento(guid, ids); if (r.erro) return avisar(r.erro); recarregar() },
    avisar,
  }

  return (
    <>
      {data?.modelo && data.texto && (data.cronograma || soModelo)
        ? <div className="o3d-topo"><span className="rotulo">Infinity 4D-5D</span><b>{obra?.nome}</b><button className="link" onClick={() => goto('inicio')}>Painel do dia</button></div>
        : <Cabecalho rotulo="Infinity 4D - 5D" titulo={obra?.nome} acao={<button className="link" onClick={() => goto('inicio')}>Painel do dia</button>} />}
      <Estados carregando={carregando} erro={erro} tentar={recarregar}>
        {data && !(data.modelo && data.texto && (data.cronograma || soModelo)) && <Abertura data={data} carga={carga} seguir={() => setSoModelo(true)} />}
        {data?.modelo && data.texto && (data.cronograma || soModelo) && <Painel3D key={data.texto.map((a) => a.carga).join()} data={data} goto={goto} carga={carga} nomeObra={obra?.nome ?? ''} />}
        {ajudaMpp && <AjudaMpp arquivo={ajudaMpp} aoFechar={() => setAjudaMpp(null)} />}
      </Estados>
    </>
  )
}
const EXT_IFC = /\.ifc$/i
const EXT_CRONOGRAMA = /\.(xml|pdf|mpp|csv)$/i

// CSV do Excel em português costuma vir em Windows-1252 (acentos quebram em UTF-8): se o UTF-8
// trouxer o caractere de erro, lê de novo nessa codificação.
async function lerTextoCsv(arquivo) {
  const bytes = await arquivo.arrayBuffer()
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  return utf8.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(bytes) : utf8
}

// PDF: a pdfjs-dist só carrega aqui, quando alguém escolhe um PDF.
async function lerCronogramaPdf(arquivo) {
  try {
    const { textoDoPdf } = await import('../components/lerPdf.js')
    return importarCronogramaPdf(await textoDoPdf(arquivo), arquivo.name)
  } catch {
    return { data: null, erro: 'Não deu para abrir este PDF. Confira se ele abre no computador e se não tem senha.' }
  }
}

// Abas do Painel 4D/5D, na ordem do dia a dia: acompanhar, medir, orçar, programar; arquivos no fim.
// Ordem pedida pelo dono (08/12): Integração, IFC, Execução %, Cronograma, Plano de concretagem, Acompanhamento e o resto.
const ABAS = { integracao: 'Integração', propriedades: 'IFC', execucao: 'Execução %', cronograma: 'Cronograma', plano: 'Plano de concretagem', acompanhamento: 'Acompanhamento', pessoal: 'Pessoal', carometro: 'Carômetro', medicao: 'Medição', qualidade: 'Controle tecnológico', orcamento: 'Orçamento', simulacao: 'Simulação', incompat: 'Incompatibilidades', ifc: 'Arquivos' }

function Painel3D({ data, goto, carga, nomeObra }) {
  const hoje = hojeISO()
  const area = useRef(null)
  const viz = useRef(null)
  const [estado, setEstado] = useState('montando') // montando | pronto | erro
  const [aba, setAba] = useState(data.cronograma?.projeto ? 'execucao' : 'ifc')
  const [tarefaVista, setTarefaVista] = useState(null) // 5D: tarefa escolhida na lista de custo
  const [itemVisto, setItemVisto] = useState(null) // orçamento: item escolhido na lista
  const [pavEscolhido, setPavEscolhido] = useState(null)
  const [sel, setSel] = useState(null)
  const [dividindo, setDividindo] = useState(false)
  const [cortando, setCortando] = useState(null) // { id da peça inteira, guid, eixo }
  const vizBase = useRef(null)
  const [fichaAberta, setFichaAberta] = useState(false)
  const [conferindo, setConferindo] = useState(false)
  const [tarefaFixa, setTarefaFixa] = useState(null) // modo "ligar várias": cada peça tocada entra ou sai desta tarefa
  const [etapaVista, setEtapaVista] = useState(null) // ids das peças da etapa escolhida em "Etapa no andar" (acesas no 3D)
  const [itemFixo, setItemFixo] = useState(null) // modo "ligar peças ao item" do orçamento
  const [painel, setPainel] = useState(true) // o conteúdo do ambiente fica sempre aberto embaixo do 3D
  const painelRef = useRef(null)
  const faixaRef = useRef(null) // faixa "Ligando…" em cima do 3D
  const [importando, setImportando] = useState(false) // janela de importar a planilha orçamentária
  const [arquivosEscondidos, setArquivosEscondidos] = useState(() => new Set()) // ids m1, m2… fora do 3D
  const [andar, setAndar] = useState('') // vista por andar: '' = prédio inteiro
  const [modoSel, setModoSel] = useState(false) // várias peças: true = pelo botão (cada toque põe ou tira); 'mouse' = por Ctrl ou janela, como no Revit (o próximo clique troca a seleção)
  const [concAcomp, setConcAcomp] = useState(null) // concretagem escolhida pela etapa no Acompanhamento (pedido do dono, 10/12)
  const fecharAcomp = useCallback(() => setConcAcomp(null), [])
  const [acrescentar, setAcrescentar] = useState(null) // concretagem que recebe elementos de última hora no Acompanhamento (pedido do dono, 22/12)
  const [concVista, setConcVista] = useState(null) // concretagem do dia aberta: o 3D acende as peças dela
  const [selecionados, setSelecionados] = useState(() => new Set()) // ids das peças selecionadas
  const [pontoCaro, setPontoCaro] = useState(null) // carômetro: o ponto marcado no 3D, antes de alocar
  const [pegandoPonto, setPegandoPonto] = useState(false) // carômetro: esperando o toque no 3D
  const [fichaCaro, setFichaCaro] = useState(null) // carômetro: { id, vez } de quem está com a aba lateral aberta
  const [vendoFotos, setVendoFotos] = useState(false) // a janela das fotos 3x4 da equipe
  const [marcandoDe, setMarcandoDe] = useState(null) // carômetro: id de quem espera o toque no 3D
  const [agora, setAgora] = useState(() => momento()) // anda de minuto em minuto no carômetro (só a tela; não consulta nada)
  useEffect(() => {
    if (aba !== 'carometro') return undefined
    setAgora(momento())
    const t = setInterval(() => setAgora(momento()), 30000)
    return () => clearInterval(t)
  }, [aba, data])
  const [livre, setLivre] = useState(false) // arrastar no 3D contorna as peças à mão (pedido do dono, 10/12)
  const letra = useRef('') // primeira letra de um atalho (ZF, HH…)
  const comando3d = useRef(null)
  const aoMenu = useRef(null)
  const [vistaTemp, setVistaTemp] = useState(VISTA_LIMPA) // ocultar/isolar temporário do Revit
  // Grupo de integração (pedido do dono, 12/12): desmarcados da tarefa `uid`, a ação aberta e se o 3D mostra o grupo.
  const [foraDoGrupo, setForaDoGrupo] = useState({ uid: null, guids: new Set() })
  const [acaoGrupo, setAcaoGrupo] = useState(null)
  const [corGrupo, setCorGrupo] = useState(true)
  const [piscando, setPiscando] = useState(null) // uid da tarefa que acabou de mudar
  const aoDuplo = useRef(null)
  const [menu, setMenu] = useState(null) // menu do botão direito: { x, y }
  const [modoAndar, setModoAndar] = useState('so') // 'so' = só o andar; 'ate' = até o andar (corte)
  const [tocando, setTocando] = useState(false) // simulação 4D tocando (aba Simulação)
  const [simIdx, setSimIdx] = useState(0) // posição na régua da simulação
  const [simModo, setSimModo] = useState('plano') // 'plano' = pelo cronograma; 'real' = pelo que foi marcado feito na obra
  const [simVel, setSimVel] = useState(7) // 1 = passo a passo (dia a dia e os caminhões de 10 em 10 min); 7 = uma semana por passo; 30 = um mês
  const [uidAtiv, setUidAtiv] = useState(null) // aba Cronograma: atividade escolhida no Gantt da peça (null = a primeira tarefa da peça)
  const [dataAtiv, setDataAtiv] = useState(null) // dia da régua do Gantt da atividade
  const [tocandoAtiv, setTocandoAtiv] = useState(false)
  // Camadas do IFC (pedido do dono, 10/12): cada tipo de peça preenchido, em grade ou escondido. tipo → 'grade' | 'oculta'
  const [camadas, setCamadas] = useState({})
  const [verCamadas, setVerCamadas] = useState(false)
  // Incompatibilidades entre disciplinas (pedido do dono, 29/12): null | { pct } | { lista, longe }; não é gravado.
  const [buscaInc, setBuscaInc] = useState(null)
  const [parInc, setParInc] = useState('')
  const [repetidasInc, setRepetidasInc] = useState(false)
  const [incVista, setIncVista] = useState(null) // id do cruzamento mostrado no 3D
  const [novoCam, setNovoCam] = useState(null) // Acompanhamento: formulário de caminhão novo aberto neste elemento
  const [caminhando, setCaminhando] = useState('') // andar dentro do modelo (pedido do dono, 10/12): '' | 'esperando' (clique no piso) | 'andando'
  const [pinturaCrono, setPinturaCrono] = useState('executado') // 3D da aba Cronograma: 'executado' (verde feito, vermelho falta) ou 'plano' (na data da régua)
  const [ocultarSemPeca, setOcultarSemPeca] = useState(() => lembrado(CHAVE_SO_INTEGRADAS)) // Cronograma só com as tarefas integradas (pedido do dono, 17/12); fica guardado no aparelho
  const [verTodas, setVerTodas] = useState(false) // com peça tocada: o grupo dela; "ver tudo" mostra o cronograma inteiro
  const [marcando, setMarcando] = useState(null) // 'portao' ou id do material: o próximo toque no chão marca o lugar
  const aoTocar = useRef(null)

  // Contas do painel: feitas uma vez quando os dados mudam (depois de salvar algo), e não a cada
  // toque, troca de aba ou de semana. Com milhares de peças, é o que deixa a tela leve.
  const base = useMemo(() => {
    const orc = montarOrcamento4D({ modelo: data.modelo, precos: data.precos, pavimentosObra: data.pavimentos, frentesObra: data.frentes })
    const porId = Object.fromEntries(data.modelo.elementos.map((e) => [e.id, e]))
    const projeto = data.cronograma?.projeto ?? null
    // O cronograma do Project, quando houver: ligação tarefa ↔ peças e as datas de cada peça.
    const ligacoes = projeto ? ligarTarefas(projeto, data.modelo, data.cronograma.ajustes, data.cronograma.pecas) : []
    const pecas = projeto ? cronogramaDasPecas(projeto, ligacoes) : {}
    const orcMod = data.orcamentoModelo ? calcularOrcamento(data.orcamentoModelo, data.modelo.elementos) : null
    const custoPeca = orcMod?.custoPorPecaId ?? null
    const execPorGuid = Object.fromEntries((data.execucaoObra ?? []).map((x) => [x.guid, x]))
    const mdoPorGuid = registrosPorPeca(data.execucoes ?? [])
    const concretoPorGuid = (data.concretagens ?? []).filter((c) => c.guid).reduce((m, c) => { (m[c.guid] ??= []).push(c); return m }, {})
    const situacaoExec = (e) => situacaoDaPeca(execPorGuid[e.guid], pecas[e.id], hoje, { medicaoConcluida: situacaoMdo(mdoPorGuid[e.guid], e) === 'concluida' })
    const fimReal = fimRealDasPecas(data.modelo.elementos, data.execucaoObra ?? [], data.execucoes ?? [])
    const inicioReal = inicioRealDasPecas(data.modelo.elementos, data.execucaoObra ?? [], data.execucoes ?? [])
    const semanas = projeto ? semanasDoProjeto(projeto) : []
    const elevPav = Object.fromEntries(data.modelo.pavimentos.map((p) => [p.id, p.elevacao ?? 0]))
    const execucaoDas = (tarefas) => execucaoPeloCronograma({ soMarcadas: true, tarefas, ligacoes, elevacaoDe: (id) => elevPav[porId[id]?.pavimentoId] ?? 0, pesoDe: (id) => custoPeca?.[id] ?? 0, andarDe: (id) => porId[id]?.pavimentoId ?? null, feita: (id) => Boolean(fimReal[id]), andamento: (id) => Boolean(inicioReal[id]) && !fimReal[id] })
    return {
      execucaoDas, integracao: projeto ? separarPelaIntegracao(projeto.tarefas, ligacoes) : null,
      orc, porId, projeto, ligacoes, pecas, orcMod, custoPeca, execPorGuid, mdoPorGuid, concretoPorGuid, situacaoExec, fimReal, inicioReal, semanas,
      linhas: acompanhamento(orc.pavimentos, data.frentes, hoje),
      meses: mesesDoCronograma(orc.pavimentos),
      nomePav: Object.fromEntries(data.modelo.pavimentos.map((p) => [p.id, p.nome])),
      nomeTarefa: Object.fromEntries((projeto?.tarefas ?? []).map((x) => [x.uid, [...x.acima, x.nome].join(' › ')])),
      custos: projeto ? custoPorTarefa(ligacoes, data.modelo.elementos, data.precos, custoPeca) : null,
      pctObra: percentualExecutado(data.modelo.elementos, (e) => situacaoExec(e) === 'concluido', custoPeca),
      contagem: contarPorSituacao(data.modelo.elementos, situacaoExec),
      medidasApp: Object.fromEntries(Object.entries(data.pecasApp ?? {}).map(([g, p]) => [g, p.medidas])),
      concDia: (data.concretagens ?? []).filter(ehConcretagemDoDia).sort((a, b) => b.data.localeCompare(a.data)),
      etapasPlano: (data.concretagens ?? []).filter(ehEtapaDoPlano),
      porGuidEl: Object.fromEntries(data.modelo.elementos.filter((e) => e.guid).map((e) => [e.guid, e])),
      pendencias: projeto ? pendenciasDaLigacao(projeto, ligacoes, data.modelo) : null,
      ligadas: new Set(ligacoes.flatMap((l) => l.pecas)),
      // Caminho crítico (folga zero, como o MS Project) e as peças das tarefas críticas, para o 3D.
      critico: projeto ? (() => {
        const c = caminhoCritico(projeto.tarefas)
        return { ...c, pecas: new Set(ligacoes.filter((l) => c.criticas.has(l.uid)).flatMap((l) => l.pecas)) }
      })() : null,
      // O Cronograma mostra só o que foi marcado como executado (o % do arquivo não conta).
      projetoMarcado: projeto ? projetoPeloMarcado(projeto, { ligacoes, feita: (id) => Boolean(fimReal[id]), pesoDe: (id) => custoPeca?.[id] ?? 0 }) : null,
      execCron: projeto ? execucaoDas(projeto.tarefas) : null,
      curva: projeto ? curvaS({ semanas, elementos: data.modelo.elementos, pecas, precos: data.precos, custoPeca, fimReal, hoje }) : null,
      // Executado × projetado até hoje, da obra e de cada tarefa (muda na hora em que se marca uma peça).
      execProj: projeto ? executadoXProjetado({ projeto, ligacoes, elementos: data.modelo.elementos, pecas, precos: data.precos, custoPeca, inicioReal, fimReal, data: hoje }) : null,
    }
  }, [data, hoje])
  const {
    orc, porId, projeto, ligacoes, pecas, orcMod, custoPeca, mdoPorGuid, concretoPorGuid, fimReal, inicioReal, semanas,
    linhas, meses, nomePav, nomeTarefa, custos, pctObra, contagem, medidasApp, concDia, etapasPlano, porGuidEl, pendencias, ligadas, curva, execProj, execCron, projetoMarcado, critico, integracao, execucaoDas,
  } = base
  // Com as não integradas ocultas, a aba Cronograma (lista, régua, % da obra e 3D) conta só as tarefas com peça.
  // Sem nenhuma integrada não há o que mostrar: vale o cronograma inteiro.
  const soIntegradas = ocultarSemPeca && Boolean(integracao?.integradas.length)
  const uidsIntegradas = useMemo(() => new Set(integracao?.integradas.map((t) => t.uid)), [integracao])
  const execVista = useMemo(() => (soIntegradas ? execucaoDas(integracao.integradas) : execCron), [soIntegradas, execucaoDas, integracao, execCron])
  const projVista = soIntegradas ? { ...execProj, tarefas: execProj.tarefas.filter((x) => uidsIntegradas.has(x.uid)) } : execProj
  const alternarSemPeca = () => {
    setUidAtiv(null); setTocandoAtiv(false); lembrar(CHAVE_SO_INTEGRADAS, !ocultarSemPeca); setOcultarSemPeca(!ocultarSemPeca)
  }
  const execPorGuid = base.execPorGuid
  // Volume e área (digitados na peça, senão os do IFC) da peça tocada e da soma da seleção, por cima do 3D.
  const medidasDe = (e) => { const m = comMedidas(e, medidasApp); return { v: m.volume ?? null, a: m.area ?? null } }
  const txtMedidas = (v, a) => [v != null && `${v.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} m³`, a != null && `${a.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m²`].filter(Boolean).join(' · ')
  const infoPeca = (() => { const e = sel && porId[sel.id]; if (!e) return null; const m = medidasDe(e); const t = txtMedidas(m.v, m.a); return t ? `${e.nome || TIPOS[e.tipo]?.nome || 'Peça'} · ${t}` : null })()
  const infoSel = (() => {
    if (!modoSel || !selecionados.size) return null
    let v = 0, a = 0, temV = false, temA = false
    for (const id of selecionados) { const e = porId[id]; if (!e) continue; const m = medidasDe(e); if (m.v != null) { v += m.v; temV = true } if (m.a != null) { a += m.a; temA = true } }
    return `${selecionados.size} ${selecionados.size === 1 ? 'peça' : 'peças'} · ${txtMedidas(temV ? Math.round(v * 1000) / 1000 : null, temA ? Math.round(a * 100) / 100 : null) || 'sem medidas'}`
  })()
  const volumeDoGuid = (g) => (porGuidEl[g] ? volumeDeProjeto(porGuidEl[g], medidasApp[g]) : null)
  const sitConcDia = useMemo(() => situacaoDasPecasConcretadas(concDia), [concDia])
  const variosCaminhoes = useMemo(() => pecasComVariosCaminhoes(concDia), [concDia]) // magenta no 3D (pedido do dono, 08/12)
  // Lançamento concluído (pedido do dono, 10/12): lançado chegou ao projeto ou término marcado; no Plano e no Acompanhamento fica cor de concreto.
  const lancConcluido = useMemo(() => pecasComLancamentoConcluido(concDia, volumeDoGuid), [concDia, data])
  const concretoPronto = (id) => Boolean(porId[id]?.guid) && aceitaConcreto(porId[id]) && (lancConcluido.has(porId[id].guid) || Boolean(fimReal[id]))
  const concAberta = concDia.find((c) => c.id === concVista) ?? null
  const etapaDoGuid = useMemo(() => etapaDasPecas(etapasPlano), [etapasPlano])
  const corEtapa = Object.fromEntries(etapasPlano.map((e, i) => [e.id, CORES_ETAPAS[i % CORES_ETAPAS.length]]))
  const classeDoGuid = (g) => { const e = porGuidEl[g]; return e ? classeDaPeca(e, data.modelo.parametros?.[e.id], data.pecasApp?.[g]?.parametros ?? data.pecasApp?.[guidDaPeca(g)]?.parametros) : null }
  // Custo do concreto (pedido do dono, 18/12): programado pelo volume do IFC e lançado pelos caminhões; null sem preço no orçamento.
  const precosConcreto = useMemo(() => precosDoConcreto(data.orcamentoModelo), [data])
  const custoDe = (guids, concs) => (precosConcreto ? custoDoConcreto(guids, concs, { precos: precosConcreto, volumeDe: volumeDoGuid }) : null)
  const gastoDe = (concs) => (precosConcreto ? gastoDoPlano(concs, { precos: precosConcreto, volumeDe: volumeDoGuid }) : null)
  const guidsDaConc = new Set(concAberta?.pecas ?? [])
  const mesAtual = hoje.slice(0, 7)
  const [mes, setMes] = useState(() => meses.filter((m) => m <= mesAtual).at(-1) ?? meses[0] ?? mesAtual)
  const guidsDoItem = new Set(Object.entries(data.orcamentoModelo?.pecas ?? {}).filter(([, ids]) => ids.includes(itemVisto)).map(([g]) => g))
  const pecasDaVista = new Set(ligacoes.find((l) => l.uid === tarefaVista)?.pecas ?? [])
  const guidsDaTarefa = (uid) => (ligacoes.find((l) => l.uid === uid)?.pecas ?? []).map((id) => porId[id]?.guid).filter(Boolean)
  const tarefasParaMedicao = (e) => tarefasDaPeca(ligacoes, e.id).map((uid) => ({ uid, nome: nomeTarefa[uid] ?? '', guids: guidsDaTarefa(uid) })).filter((x) => x.guids.length > 1)
  // Relatório de controle tecnológico do elemento: foto 3D, caminhões, corpos de prova e quem concretou.
  function relatorioControle(e) {
    const janela = window.open('', '_blank')
    if (!janela) return carga.avisar('O navegador bloqueou a janela do relatório. Libere as janelas deste site e tente de novo.')
    const porFunc = Object.fromEntries((data.funcionarios ?? []).map((x) => [x.id, x]))
    const ids = [...new Set((mdoPorGuid[e.guid] ?? []).filter((r) => servicoDoRegistro(r, e) === 'Concretagem').flatMap((r) => r.equipe))]
    const equipe = ids.map((id) => porFunc[id]).filter(Boolean).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    janela.document.write(htmlControleTecnologico({
      obra: nomeObra, peca: { tipo: TIPOS[e.tipo]?.nome ?? e.tipo, nome: e.nome || 'sem nome', andar: nomePav[e.pavimentoId] ?? '—', volumeIfc: volumeDeProjeto(e, medidasApp[e.guid]) },
      foto: viz.current?.foto(e.id) ?? null, caminhoes: concretoPorGuid[e.guid] ?? [], execucao: execPorGuid[e.guid] ?? null, equipe, hoje, geradoEm: new Date().toLocaleString('pt-BR'),
    }))
    janela.document.close()
    setTimeout(() => { janela.focus(); janela.print() }, 600)
  }
  // Relatório da concretagem do dia: foto 3D das peças dela, caminhões, corpos de prova e aceite pelo fck.
  // Uma concretagem ou várias (relatório por nº ou por data): uma página por concretagem.
  async function garantirConcretagem(guid, classe, inicio) {
    // 1º caminhão lançado direto na peça: põe a peça numa etapa (se não estiver) e abre a concretagem do dia.
    let etapa = etapasPlano.find((e) => e.pecas.includes(guid))
    if (!etapa) {
      const r = await carga.salvarEtapa({ nome: proximoNome(etapasPlano), data: inicio.data, pecas: [guid] })
      if (r.erro) return r
      etapa = r.data.filter(ehEtapaDoPlano).at(-1)
    }
    const ja = concDia.find((c) => c.id === etapa.concretagemId)
    if (ja) return { id: ja.id }
    const r = await carga.salvarConcDia({ pedidoM3: null, ...inicio, classe, titulo: etapa.nome, pecas: etapa.pecas })
    if (r.erro) return r
    const nova = r.data.filter(ehConcretagemDoDia).at(-1)
    const r2 = await carga.salvarEtapa({ id: etapa.id, nome: etapa.nome, data: etapa.data, concretagemId: nova.id })
    return r2.erro ? r2 : { id: nova.id }
  }

  // Plano (pedido do dono, 10/12): a concretagem nasce sem peça, com uma etapa só dela; os elementos vêm depois.
  async function criarConcretagemDoPlano(classe, dados) {
    const nome = proximoNome(etapasPlano)
    const rc = await salvarConcretagemDoDia({ ...dados, classe, titulo: nome, pecas: [], semPecas: true })
    if (rc.erro) return rc
    const nova = rc.data.filter(ehConcretagemDoDia).at(-1)
    const r = await carga.salvarEtapa({ nome, data: dados.data, concretagemId: nova.id }, `✓ Concretagem nº ${nova.numero} criada. Agora escolha os elementos.`)
    return r.erro ? r : { id: nova.id }
  }

  function relatorioConcretagem(concOuLista) {
    const janela = window.open('', '_blank')
    if (!janela) return carga.avisar('O navegador bloqueou a janela do relatório. Libere as janelas deste site e tente de novo.')
    janela.document.write(juntarRelatorios([concOuLista].flat().map(htmlDaConcretagem)))
    janela.document.close()
    setTimeout(() => { janela.focus(); janela.print() }, 600)
  }
  // Todas as concretagens numa tabela (por nº ou data, período opcional); com "completo", o relatório de cada uma depois.
  function relatorioDeTodas({ ordem, de, ate, completo }) {
    const resumo = resumoDasConcretagens(concDia, volumeDoGuid, { ordem, de, ate, hoje })
    if (!resumo.linhas.length) return carga.avisar('Nenhuma concretagem nesse período.')
    const janela = window.open('', '_blank')
    if (!janela) return carga.avisar('O navegador bloqueou a janela do relatório. Libere as janelas deste site e tente de novo.')
    const ids = resumo.linhas.map((l) => l.id)
    const capa = htmlResumoDasConcretagens({ obra: nomeObra, resumo, ordem, de, ate, gasto: gastoDe(concDia.filter((c) => ids.includes(c.id))), geradoEm: new Date().toLocaleString('pt-BR') })
    janela.document.write(completo ? juntarRelatorios([capa, ...ids.map((id) => htmlDaConcretagem(concDia.find((c) => c.id === id)))]) : capa)
    janela.document.close()
    setTimeout(() => { janela.focus(); janela.print() }, 600)
  }
  function htmlDaConcretagem(conc) {
    const guids = new Set(conc.pecas)
    const andar = porGuidEl[conc.pecas[0]]?.pavimentoId
    const foto = viz.current?.fotoDoConjunto((id) => guids.has(porId[id]?.guid) || (andar != null && porId[id]?.pavimentoId === andar),
      (id) => (guids.has(porId[id]?.guid) ? { cor: COR_SELECIONADA, opacidade: 1 } : { cor: '#C9D0CC', opacidade: 0.25 })) ?? null
    const pecasRel = conc.pecas.map((g) => porGuidEl[g]).filter(Boolean).map((e) => ({ guid: e.guid, tipo: TIPOS[e.tipo]?.nome ?? e.tipo, nome: e.nome || 'sem nome', andar: nomePav[e.pavimentoId] ?? '—', volume: volumeDoGuid(e.guid),
      volumeIfc: e.volume ?? null, volumeDigitado: e.volume == null ? medidasApp[e.guid]?.volume ?? null : null,
      classeIfc: classeDaPeca(e, data.modelo.parametros?.[e.id], null), classeDigitada: (() => { const man = data.pecasApp?.[e.guid]?.parametros ?? data.pecasApp?.[guidDaPeca(e.guid)]?.parametros; return man ? classeDaPeca({}, null, man) : null })() }))
    return htmlRelatorioConcretagem({ obra: nomeObra, conc, pecas: pecasRel, resumo: resumoDaConcretagem(conc, volumeDoGuid), foto, hoje, gasto: gastoDe([conc]), geradoEm: new Date().toLocaleString('pt-BR') })
  }
  // Medição de produção: o m³ da peça (IFC ou digitado) e a mão de obra por m³ do item em m³ do orçamento.
  const producaoDa = (e) => {
    const item = data.orcamentoModelo ? itensDaPeca(data.orcamentoModelo, e).find((i) => i.unidade === 'm³') : null
    const mo = item ? precosDoItem(item).maoDeObra : 0
    return { volumeDe: (p) => comMedidas(p, medidasApp).volume ?? null, precoMO: mo > 0 ? mo : null }
  }
  const sim = useMemo(() => (projeto ? montarSimulacao4D({
    real: simModo === 'real', tarefas: projeto.tarefas, pecas, elementos: data.modelo.elementos, pavimentos: data.modelo.pavimentos, inicioReal, fimReal,
    diaConcreto: diaDoConcretoCompleto(concDia, lancConcluido), caminhoes: (data.concretagens ?? []).filter((c) => c.data && c.chegada), hoje,
  }) : null), [base, simModo, concDia, lancConcluido])
  const instanteSim = sim?.instantes[Math.min(simIdx, sim.instantes.length - 1)] ?? null
  const tSim = instanteSim?.t ?? 0
  const [dataEscolhida, setDataEscolhida] = useState(null)
  const dataProj = semanas.includes(dataEscolhida) ? dataEscolhida : (semanas.filter((d) => d <= hoje).at(-1) ?? semanas[0] ?? hoje)
  // Avanço na data da régua da aba Cronograma: plano + real de cada peça, para pintar o 3D.
  const situacaoAvanco = (e) => situacaoNoAvanco({ planejado: pecas[e.id] ?? null, inicioReal: inicioReal[e.id] ?? null, fimReal: fimReal[e.id] ?? null, data: dataProj, hoje })
  const contagemAvanco = useMemo(() => (projeto ? data.modelo.elementos.reduce((c, e) => { const s = situacaoAvanco(e); c[s] = (c[s] ?? 0) + 1; return c }, {}) : {}), [base, dataProj])

  // Simulação 4D: a régua anda sozinha (0,15 s por passo) até o fim (só a tela; não consulta nada).
  useEffect(() => {
    if (!tocando || !sim?.instantes.length) return undefined
    const passo = setInterval(() => setSimIdx((i) => proximoInstante(sim.instantes, i, simVel)), 150)
    return () => clearInterval(passo)
  }, [tocando, simVel, sim])
  useEffect(() => { if (tocando && sim && simIdx >= sim.instantes.length - 1) setTocando(false) }, [simIdx, tocando, sim])
  // Esc tira a seleção do 3D (pedido do dono, 11/12): a peça tocada e as selecionadas. Caminhando, o Esc é para sair do boneco;
  // dentro de um campo, é do campo.
  useEffect(() => {
    if (caminhando) return
    const aoTeclar = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '') || e.ctrlKey || e.metaKey || e.altKey) return
      if (document.querySelector('.folha')) return // com uma janela aberta, o teclado é dela
      if (e.key === 'Escape') { setMenu(null); setSel(null); setSelecionados(new Set()); setModoSel((m) => (m === 'mouse' ? false : m)); return }
      const { comando, antes } = lerAtalho(letra.current, e.key) // ZF, HH, HI… como no Revit
      letra.current = antes
      if (comando) comando3d.current?.(comando)
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [caminhando])
  useEffect(() => {
    if (!menu) return
    const fechar = (e) => { if (!e.target.closest?.('.o3d-menu')) setMenu(null) }
    window.addEventListener('pointerdown', fechar); window.addEventListener('wheel', fechar)
    return () => { window.removeEventListener('pointerdown', fechar); window.removeEventListener('wheel', fechar) }
  }, [menu])
  function simular() {
    if (tocando) return setTocando(false)
    if (!sim?.instantes.length) return
    if (simIdx >= sim.instantes.length - 1) setSimIdx(0) // terminou: recomeça do início da obra
    setAba('simulacao'); setPainel(true); setTocando(true)
  }

  useEffect(() => {
    let vivo = true
    import('../components/visualizador3d.js')
      .then(({ criarVisualizador }) => criarVisualizador(area.current, {
        arquivos: data.texto,
        corDe: (id) => (porId[id] ? CORES_TIPO[porId[id].tipo] ?? COR_SEM_TIPO : null),
        transparente: (id) => porId[id]?.tipo === 'janela',
        corSelecao: COR_ESCOLHIDA,
        conteudoDaTela: '.o3d-painel, .gat, .o3d-selecao, .o3d-camadas, .o3d-menu, .caro-lateral',
        aoSelecionar: (id, info, mods) => aoTocar.current?.(id, info, mods),
        aoDuplo: (id, info) => aoDuplo.current?.(id, info),
        aoMenu: (id, info, onde) => aoMenu.current?.(id, info, onde),
      }))
      .then((v) => {
        if (!vivo) return v.destruir()
        vizBase.current = v; viz.current = envolverDesenho(v, data.modelo.elementos); setEstado('pronto')
        // IFC aberto sem a versão leve: o computador a prepara e guarda, para o celular abrir o 3D sem ler o IFC
        const faltam = (data.texto ?? []).filter((a) => !a.leve || !a.modeloGuardado)
        if (faltam.length) setTimeout(() => { for (const a of faltam) { if (!vivo || vizBase.current !== v) return; const b = a.leve ? null : v.versaoLeve(a.prefixo); if (b || a.leve) carga.versaoLeve(a.id, b) } }, 1500)
      })
      .catch(() => { if (vivo) setEstado('erro') })
    return () => { vivo = false; vizBase.current?.destruir(); vizBase.current = null; viz.current = null }
  }, [])
  // Peça dividida em partes (divisaoPecas.js): o 3D conhece a peça inteira; o envoltório traduz.
  useEffect(() => {
    if (!vizBase.current) return
    vizBase.current.cortes(cortesDoModelo(data.modelo.elementos)) // as cortadas (trim) o 3D desenha em partes
    viz.current = envolverDesenho(vizBase.current, data.modelo.elementos)
    viz.current.selecionar(sel?.id ?? null) // as partes foram refeitas: a seleção volta a acender
  }, [data.modelo, estado])
  const modelosSoVer = useMemo(() => new Set((data.modelo.modelos ?? []).filter((m) => m.soVer).map((m) => m.id)), [data.modelo])
  const soParaVer = (id) => modelosSoVer.has(modeloDaPeca(id)) // peça de outra disciplina, aberta só para ver
  const tipoDaPeca = (id) => (soParaVer(id) ? `ifc:${modeloDaPeca(id)}` : (porId[id] ?? porId[String(id).split('~')[0]])?.tipo ?? '')
  const chaveCamadas = JSON.stringify(camadas)
  async function procurarIncompatibilidades(as, bs, folga) {
    if (!vizBase.current) return carga.avisar('Espere o 3D terminar de abrir.')
    setIncVista(null); setParInc(''); setSel(null); setBuscaInc({ pct: 0 })
    const soDesenho = new Set(data.modelo.soDesenho ?? []) // a estrutura repetida da arquitetura já saiu do 3D
    const de = (ms) => (id) => ms.includes(modeloDaPeca(id)) && !soDesenho.has(id)
    let r
    try { r = await vizBase.current.cruzamentos(de(as), de(bs), folga, (pct) => setBuscaInc({ pct })) } catch { setBuscaInc(null); return carga.avisar('Não deu para comparar as disciplinas. Tente de novo.') }
    if (r) setBuscaInc(r)
  }
  const inc = useMemo(() => {
    const vista = pavimentosNaVista(data.modelo.pavimentos, andar, modoAndar)
    const pavDe = (id) => (porId[id] ?? porId[`${id}~p1`])?.pavimentoId ?? data.modelo.referencias?.[id] ?? null
    const noAndar = (buscaInc?.lista ?? []).map((x) => {
      const pav = pavDe(x.a) ?? pavDe(x.b), [gA, gB] = [grupoDaClasse(x.classeA, TIPOS), grupoDaClasse(x.classeB, TIPOS)]
      return { ...x, id: `${x.a}|${x.b}`, pav, andar: nomePav[pav] ?? 'Sem pavimento', par: `${gA} × ${gB}`, nomeA: x.nomeA || gA, nomeB: x.nomeB || gB, repetida: mesmaPeca(x.classeA, x.classeB) }
    }).filter((x) => !vista || vista.has(x.pav))
    const todos = repetidasInc ? noAndar : noAndar.filter((x) => !x.repetida)
    const itens = todos.filter((x) => !parInc || x.par === parInc)
    const vista1 = itens.find((x) => x.id === incVista) ?? null
    const acesos = vista1 ? [vista1] : itens
    return { todos, itens, repetidas: noAndar.filter((x) => x.repetida).length, vista: vista1, ladoA: new Set(acesos.map((x) => x.a)), ladoB: new Set(acesos.map((x) => x.b)) }
  }, [buscaInc, data, porId, andar, modoAndar, parInc, repetidasInc, incVista])
  useEffect(() => { if (aba === 'incompat' && inc.vista) vizBase.current?.focarEm(inc.vista.ponto) }, [aba, inc.vista?.id])
  useEffect(() => { vizBase.current?.modoGrades((id) => camadas[tipoDaPeca(id)] === 'grade') }, [chaveCamadas, estado, data.modelo])
  // Ferramenta de corte (trim): o plano segue o mouse na peça; o toque corta ali.
  useEffect(() => {
    if (!vizBase.current) return
    if (!cortando) { vizBase.current.modoCortar(null); return }
    const atual = data.pecasApp?.[cortando.guid]?.corte ?? null
    const eixo = vizBase.current.modoCortar(cortando.id, cortando.eixo, async ({ eixo: e, em, ponto }) => {
      // O corte divide só a parte onde se clicou, em qualquer direção.
      const corte = cortarEm(atual, e, em, ponto)
      if (!corte) return carga.avisar('Clique em cima da parte que quer cortar (parte fina demais nessa direção não se corta mais).')
      // Um corte por vez: sai do modo de corte já no clique (outro clique enquanto salva cortava por cima do anterior).
      vizBase.current?.modoCortar(null); setCortando(null)
      const r = await carga.cortar(cortando.guid, corte, vizBase.current?.pctsDoCorte(cortando.id, corte.regioes) ?? null)
      if (!r.erro) setSel({ id: `${cortando.id}~p1`, info: sel?.info ?? null })
    }, regioesDoCorte(atual))
    if (eixo && eixo !== cortando.eixo) setCortando({ ...cortando, eixo })
  }, [cortando, estado, data])

  // A estrutura repetida da arquitetura (só desenho) sai do 3D, senão pisca em cima da do TQS.
  const naVista = useMemo(() => {
    const soDesenho = new Set(data.modelo.soDesenho ?? [])
    const vista = pavimentosNaVista(data.modelo.pavimentos, andar, modoAndar)
    const ocultas = new Set(vistaTemp.ocultas), isoladas = vistaTemp.isoladas && new Set(vistaTemp.isoladas)
    return (id) => !soDesenho.has(id) && !arquivosEscondidos.has(modeloDaPeca(id)) && (!vista || vista.has(porId[id]?.pavimentoId ?? data.modelo.referencias?.[id])) && camadas[tipoDaPeca(id)] !== 'oculta'
      && !ocultas.has(id) && (!isoladas || isoladas.has(id))
  }, [data, porId, arquivosEscondidos, andar, modoAndar, chaveCamadas, vistaTemp])
  // Seleção atual e os comandos do Revit (atalhos de teclado e menu do botão direito).
  const escolhidas = modoSel ? [...selecionados] : sel ? [sel.id] : []
  function escolher(ids) { // nenhuma, uma (abre a peça) ou várias
    setUidAtiv(null); setTocandoAtiv(false); setVerTodas(false)
    setModoSel(ids.length > 1 ? 'mouse' : false)
    setSelecionados(new Set(ids.length > 1 ? ids : []))
    setSel(ids.length === 1 ? { id: ids[0], info: null } : null)
  }
  function comandar(comando) {
    if (DE_NAVEGAR.includes(comando)) return viz.current?.navegar(comando)
    if (comando === 'restaurar') return setVistaTemp(VISTA_LIMPA)
    if (!escolhidas.length) return carga.avisar('Selecione uma peça no 3D primeiro.')
    if (comando.startsWith('grupo')) return abrirGrupo(escolhidas[0], { grupoDatas: 'datas', grupoMover: 'mover' }[comando] ?? null)
    const tipos = new Set(escolhidas.map(tipoDaPeca))
    const doTipo = data.modelo.elementos.filter((e) => tipos.has(e.tipo ?? '')).map((e) => e.id)
    if (comando === 'iguais') {
      const chave = (e) => `${e.tipo}|${e.nome}`
      const chaves = new Set(escolhidas.map((id) => porId[id]).filter(Boolean).map(chave))
      const iguais = data.modelo.elementos.filter((e) => e.guid && chaves.has(chave(e)) && naVista(e.id)).map((e) => e.id)
      return iguais.length ? escolher(iguais) : undefined
    }
    if (comando === 'isolar') return setVistaTemp((v) => isolar(v, escolhidas))
    if (comando === 'isolarTipo') return setVistaTemp((v) => isolar(v, [...escolhidas, ...doTipo]))
    setVistaTemp((v) => ocultar(v, comando === 'ocultarTipo' ? [...escolhidas, ...doTipo] : escolhidas))
    escolher([])
  }
  function abrirGrupo(id, acao = null, uid = null, guidsFora = []) {
    if (!projeto) return carga.avisar('Carregue o cronograma primeiro.')
    if (!porId[id]?.guid || !tarefasDaPeca(ligacoes, id).length) return carga.avisar('Este elemento ainda não está integrado a nenhuma tarefa.')
    escolher([id]); setUidAtiv(uid); setTarefaFixa(null); setItemFixo(null)
    setForaDoGrupo({ uid, guids: new Set(guidsFora) }); setCorGrupo(true); setAcaoGrupo(acao)
    setAba('cronograma'); setPainel(true); setTocando(false); setMarcando(null)
    setTimeout(() => document.getElementById('grupo-integracao')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }
  // Integração → Cronograma (pedido do dono, 15/12): a tarefa fica escolhida na aba Cronograma, com as peças dela acesas no 3D.
  const marcarTarefa = (uid) => { setUidAtiv(uid); setCorGrupo(true); setTocandoAtiv(false); setAcaoGrupo(null) }
  function escolherTarefa(uid) {
    marcarTarefa(uid)
    const dela = ligacoes.find((l) => l.uid === uid)?.pecas ?? []
    if (andar && dela.length && !dela.some(naVista)) setAndar('') // as peças são de outro andar: mostra o prédio inteiro
  }
  function verNoCronograma(uid) {
    escolher([]); escolherTarefa(uid)
    setAba('cronograma'); setTocando(false); setMarcando(null)
    setTimeout(() => document.querySelector('.gat')?.scrollIntoView({ block: 'end' }), 60) // pelo fim: o 3D fica preso no alto
  }
  async function aplicarNoGrupo(acao) {
    const r = await carga.mudarGrupo(acao)
    if (r.erro) return r
    setAcaoGrupo(null); setForaDoGrupo({ uid: null, guids: new Set() })
    setUidAtiv(r.data.destaque); setPiscando(r.data.destaque)
    return r
  }
  useEffect(() => { // a linha da tarefa que mudou pisca por 2 segundos
    if (!piscando) return undefined
    const fim = setTimeout(() => setPiscando(null), 2000)
    return () => clearTimeout(fim)
  }, [piscando])
  const podeDesfazer = Boolean(data.cronograma?.podeDesfazer)
  const desfazerRef = useRef(null)
  useEffect(() => { desfazerRef.current = podeDesfazer ? carga.desfazerGrupo : null })
  useEffect(() => {
    const aoTeclar = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z' || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '') || document.querySelector('.folha') || !desfazerRef.current) return
      e.preventDefault()
      const desfazer = desfazerRef.current
      desfazerRef.current = null // segurar a tecla não desfaz duas
      desfazer()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [])
  useEffect(() => {
    comando3d.current = comandar
    // Dois cliques: o grupo todo. No Cronograma ele já está no painel (remarca todos); nas outras abas vira seleção no 3D.
    aoDuplo.current = (id3d) => {
      if (tarefaFixa || itemFixo || modoSel === true || !projeto) return
      const id = sel && idNoDesenho(sel.id) === idNoDesenho(id3d) ? sel.id : viz.current?.partes[id3d]?.[0] ?? id3d
      const grupo = [id, ...companheirasDaPeca(ligacoes, id)].filter((x) => porId[x]?.guid)
      if (!tarefasDaPeca(ligacoes, id).length) return carga.avisar('Este elemento ainda não está integrado a nenhuma tarefa.')
      if (aba === 'cronograma') return abrirGrupo(id)
      escolher(grupo)
    }
    aoMenu.current = (id3d, info, onde) => { // no Revit, o botão direito numa peça fora da seleção a seleciona
      const ids = id3d ? viz.current?.partes[id3d] ?? [id3d] : []
      if (modoSel !== true && !tarefaFixa && !itemFixo && ids.length && !ids.some((i) => escolhidas.includes(i))) { escolher([]); setSel({ id: ids[0], info }) }
      setMenu(onde)
    }
  })

  // O 3D chama aoTocar a cada toque; no modo "ligar várias", a peça entra ou sai da tarefa.
  useEffect(() => {
    aoTocar.current = (id3d, info, mods) => {
      const partes = viz.current?.partes ?? {}
      // Como no Revit: Ctrl junta, Shift tira, clique sozinho troca a seleção e no vazio limpa.
      if ((mods?.somar || mods?.tirar) && modoSel !== true && !tarefaFixa && !itemFixo) {
        if (!id3d) return
        const ids = partes[id3d] ?? [id3d]
        const doGrupo = grupo ? ids.filter((i) => grupo.ids.has(i)).map((i) => porId[i].guid) : []
        if (doGrupo.length) { // com o grupo aberto, Ctrl + clique marca e desmarca dentro dele
          const n = new Set(grupo.fora)
          const marcar = mods.somar && doGrupo.every((g) => n.has(g))
          for (const g of doGrupo) if (marcar) n.delete(g); else n.add(g)
          return setForaDoGrupo({ uid: grupo.uid, guids: n })
        }
        if (!porId[ids[0]]?.guid) return carga.avisar(`Esta peça (${info?.classe ?? 'sem tipo'}) ${porQueNaoEntra(data.modelo, ids[0])}.`)
        return escolher(novaSelecao(escolhidas, ids, mods))
      }
      if (modoSel === 'mouse') { setModoSel(false); setSelecionados(new Set()) }
      if (modoSel === true) {
        if (!id3d) return
        if (mods?.tirar) return setSelecionados((s) => new Set(novaSelecao([...s], partes[id3d] ?? [id3d], mods)))
        if (partes[id3d]) { // peça dividida: põe a próxima parte que falta; com todas, tira todas
          return setSelecionados((s) => { const n = new Set(s); const falta = partes[id3d].find((p) => !n.has(p)); if (falta) n.add(falta); else for (const p of partes[id3d]) n.delete(p); return n })
        }
        const id = id3d
        if (!porId[id]?.guid) return carga.avisar(`Esta peça (${info?.classe ?? 'sem tipo'}) ${porQueNaoEntra(data.modelo, id)}.`)
        return setSelecionados((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
      }
      const id = id3d ? parteDoToque(id3d, sel?.id, partes) : id3d // tocar de novo na peça dividida passa para a outra parte
      setSel(id ? { id, info } : null)
      setUidAtiv(null); setTocandoAtiv(false); setVerTodas(false); setCorGrupo(true); setAcaoGrupo(null)
      if (id && !tarefaFixa && !itemFixo) { setPainel(true); if (aba === 'ifc') setAba('acompanhamento') }
      if (itemFixo && id) {
        if (!porId[id]?.guid) return carga.avisar('Esta peça não entra no orçamento (o tipo dela ainda não é reconhecido).')
        const guid = porId[id].guid
        const ids = data.orcamentoModelo?.pecas[guid] ?? []
        return carga.ligarPecaOrc(guid, ids.includes(itemFixo) ? ids.filter((x) => x !== itemFixo) : [...ids, itemFixo])
      }
      if (!tarefaFixa || !id) return
      if (!porId[id]?.guid) return carga.avisar(`Esta peça (${info?.classe ?? 'classe desconhecida'}) ${porQueNaoEntra(data.modelo, id)}.`)
      const atuais = tarefasDaPeca(ligacoes, id)
      const tirar = atuais.includes(tarefaFixa)
      carga.ligarPeca(porId[id].guid, tirar ? atuais.filter((u) => u !== tarefaFixa) : [...atuais, tarefaFixa], tirar ? `Peça tirada de "${nomeTarefa[tarefaFixa]}"` : `✓ Peça integrada ao cronograma em "${nomeTarefa[tarefaFixa]}"`)
    }
  })

  // Cada aba pinta o modelo do seu jeito (regras em lib/obra3d.js e lib/project.js).
  // No modo "ligar várias", as peças da tarefa ficam verdes e o resto apaga, para ver o que já entrou.
const naCrono = aba === 'cronograma' && Boolean(projeto)
  const uidDaPeca = naCrono && sel ? tarefasDaPeca(ligacoes, sel.id)[0] ?? null : null
  const uidAtivo = naCrono ? uidAtiv ?? uidDaPeca : null
  // O grupo aberto: a tarefa escolhida no cronograma (ou a da peça tocada), as peças dela e as desmarcadas.
  const grupo = useMemo(() => {
    const aberto = naCrono && !modoSel && !tarefaFixa ? grupoAberto(ligacoes, { idPeca: porId[sel?.id]?.guid ? sel.id : null, uid: uidAtiv }) : null
    const ids = new Set(aberto?.pecas.filter((id) => porId[id]?.guid))
    if (!ids.size) return null
    const { uid, uids } = aberto
    return { uid, uids, ids, fora: foraDoGrupo.uid === uid ? foraDoGrupo.guids : new Set() }
  }, [naCrono, sel, modoSel, tarefaFixa, uidAtiv, foraDoGrupo, ligacoes, porId])
  const grupoNo3D = grupo && corGrupo && !tocandoAtiv && !(etapaVista?.size > 1) ? grupo : null
  const todasAtiv = verTodas || uidDaPeca == null // sem peça tocada (ou peça sem tarefa): o cronograma inteiro
  const ganttAtiv = useMemo(() => (naCrono ? ganttDaAtividade({ tarefas: soIntegradas ? projetoMarcado.tarefas.filter((t) => uidsIntegradas.has(t.uid)) : projetoMarcado.tarefas, uid: uidAtivo, todas: todasAtiv }) : null), [naCrono, uidAtivo, todasAtiv, projetoMarcado, soIntegradas, uidsIntegradas])
  const diaAtiv = ganttAtiv ? (dataAtiv && dataAtiv >= ganttAtiv.inicio && dataAtiv <= ganttAtiv.fim ? dataAtiv : hoje < ganttAtiv.inicio ? ganttAtiv.inicio : hoje > ganttAtiv.fim ? ganttAtiv.fim : hoje) : null
  const tarefaDaPecaAtiv = useMemo(() => {
    if (!ganttAtiv) return {}
    const m = {}
    for (const l of ligacoes) { const x = ganttAtiv.linhas.find((y) => y.uid === l.uid); if (x) for (const id of l.pecas) m[id] ??= x }
    return m
  }, [ganttAtiv, ligacoes])
  // Simulação do Gantt da atividade: um dia a cada 0,5 s até o fim da régua (só a tela).
  useEffect(() => {
    if (!tocandoAtiv || !ganttAtiv) return undefined
    const passo = setInterval(() => setDataAtiv((d) => {
      const atual = d && d >= ganttAtiv.inicio && d <= ganttAtiv.fim ? d : ganttAtiv.inicio
      return atual >= ganttAtiv.fim ? atual : somarDias(atual, 1)
    }), 500)
    return () => clearInterval(passo)
  }, [tocandoAtiv, ganttAtiv])
  useEffect(() => { if (tocandoAtiv && ganttAtiv && diaAtiv >= ganttAtiv.fim) setTocandoAtiv(false) }, [diaAtiv, tocandoAtiv, ganttAtiv])
  // Integração: tocar numa peça integrada acende as outras da mesma etapa (pedido do dono, 14/12).
  const juntas = useMemo(() => new Set(aba === 'integracao' && projeto && sel && !modoSel ? companheirasDaPeca(ligacoes, sel.id) : []), [aba, projeto, sel, modoSel, ligacoes])
  const pecasDaFixa = new Set(ligacoes.find((l) => l.uid === tarefaFixa)?.pecas ?? [])
  // Carômetro (22/12): quem está onde; a região acende na cor da pessoa e o alfinete fica no ponto (ou em cima da região).
  const caro = useMemo(() => {
    // as alocadas à mão e, para quem não tem, a da equipe da concretagem do dia (pedido do dono, 22/12)
    const daConc = alocacoesDasConcretagens(data.concretagens ?? [], data.execucoes ?? [], hojeISO())
    // a equipe da concretagem anda de bloco em bloco conforme o concreto é lançado (pedido do dono, 22/12)
    const validas = alocacoesValidas(noBlocoAtual(juntarAlocacoes(data.carometro?.alocacoes, daConc, data.carometro?.ocultos), lancConcluido), data.funcionarios ?? [])
    // a borda da foto: a situação de cada um (a equipe da concretagem que já começou está em andamento)
    const concDe = Object.fromEntries(daConc.map((a) => [a.funcionarioId, (data.concretagens ?? []).find((c) => c.id === a.origem)]))
    const situacaoDe = Object.fromEntries((data.funcionarios ?? []).map((f) => [f.id, situacaoDoColaborador(f.id, data.atividades ?? [], agora, concDe[f.id] ?? null)]))
    for (const a of validas) a.borda = SITUACOES_COLABORADOR[situacaoDe[a.funcionarioId].situacao].cor
    return { situacaoDe, lugarDe: Object.fromEntries(validas.map((a) => [a.funcionarioId, a])), validas, pecas: pecasDoCarometro(validas), resumo: resumoDoCarometro(validas, data.funcionarios ?? [], (g) => nomePav[porGuidEl[g]?.pavimentoId] ?? null) }
  }, [data, lancConcluido, agora])
  // O lugar em palavras: a peça, o andar e a frente de serviço (a tarefa do cronograma que vale hoje para ela).
  function descreverLugar(guids, ponto) {
    const e = porGuidEl[guids[0]]
    const tarefas = e && projeto ? tarefasDaPeca(ligacoes, e.id).map((u) => projeto.tarefas.find((t) => t.uid === u)).filter(Boolean) : []
    const t = tarefas.find((x) => x.inicio <= hoje && hoje <= x.fim) ?? tarefas[0]
    return { guids, ponto: ponto ?? null, pavimento: e ? nomePav[e.pavimentoId] ?? '' : '', local: e ? `${nomeDaPeca(e, nomePav)}${guids.length > 1 ? ` e mais ${guids.length - 1}` : ''}` : 'Ponto marcado no 3D', frente: t?.nome ?? '', uid: t?.uid ?? null }
  }
  const nomeDoFunc = (id) => data.funcionarios?.find((f) => f.id === id)?.nome ?? ''
  // Pôs (ou mudou) a foto num lugar do 3D: grava na hora; quem não tem atividade aberta já abre a aba lateral.
  async function porNoLugar(id, lugar) {
    setMarcandoDe(null)
    const peca = lugar.id ? porId[parteDoToque(lugar.id, null, viz.current?.partes ?? {})] : null
    const antes = caro.lugarDe[id]
    // dentro da região que já era dela, só o ponto muda
    const guids = !peca?.guid ? [] : antes && !antes.origem && antes.guids.includes(peca.guid) ? antes.guids : [peca.guid]
    const onde = descreverLugar(peca?.guid ? [peca.guid, ...guids.filter((g) => g !== peca.guid)] : [], lugar.ponto)
    const { guids: gs, ponto, ...palavras } = onde
    const ok = await carga.porNoLugar({ funcionarioIds: [id], guids: gs, ponto, atividade: antes?.origem ? '' : data.carometro?.alocacoes.find((a) => a.funcionarioId === id)?.atividade ?? '', lugar: palavras, soLugar: true }, nomeDoFunc(id))
    if (ok && !['andamento', 'pausada'].includes(caro.situacaoDe[id]?.situacao)) abrirFichaCaro(id)
  }
  function soltarRosto(id, e, noQuadro) {
    const lugar = noQuadro ? vizBase.current?.lugarEm(e) : null
    if (!lugar) return carga.mdoSalva('Solte a foto dentro do quadro do 3D.')
    porNoLugar(id, lugar)
  }
  function abrirFichaCaro(id, atividadeId = null) { setFichaCaro({ id, atividadeId, vez: Date.now() }) }
  const fecharFichaCaro = useCallback(() => setFichaCaro(null), [])
  const gestosCaro = useRef(null)
  useEffect(() => { gestosCaro.current = { soltarRosto, abrirFichaCaro } })
  useEffect(() => { if (aba !== 'carometro') { setFichaCaro(null); setMarcandoDe(null) } }, [aba])
  // Os rostos do 3D: arrastar muda o lugar, tocar abre a aba lateral.
  useEffect(() => {
    if (estado !== 'pronto') return
    vizBase.current?.modoRostos(aba !== 'carometro' ? null : (id, e) => {
      const f = data.funcionarios?.find((x) => x.id === id)
      if (f) arrastarRosto(e, { f, situacao: caro.situacaoDe[id]?.situacao }, { soltar: (...x) => gestosCaro.current.soltarRosto(...x), clicar: (x) => gestosCaro.current.abrirFichaCaro(x) })
    })
  }, [estado, aba, caro, data])
  // Simulação 4D: quem trabalhou no dia da régua, no lugar onde estava.
  const equipeSim = useMemo(() => (aba === 'simulacao' && instanteSim ? equipeNaData(data.atividades ?? [], dataDoNum(instanteSim.t), instanteSim.hora, momento()) : []), [aba, instanteSim, data])
  const guidsCaro = modoSel ? [...selecionados].map((id) => porId[id]?.guid).filter(Boolean) : porId[sel?.id]?.guid ? [porId[sel.id].guid] : []
  useEffect(() => {
    const v = vizBase.current
    if (!v) return
    if (aba === 'incompat' && inc.vista) { const [x, y, z] = inc.vista.ponto; return v.alfinetes([{ id: 'cruzamento', x, y, z, cor: '#FF3B3B', texto: '!', nome: '' }]) }
    if (aba !== 'carometro' && aba !== 'simulacao') { v.alfinetes([]); return }
    const centro = (g) => (porGuidEl[g] ? v.centroDe(String(porGuidEl[g].id).split('~')[0]) : null) // parte de peça: o desenho é da peça inteira
    if (aba === 'simulacao') {
      const pessoa = (a) => data.funcionarios?.find((f) => f.id === a.funcionarioId) ?? { nome: a.nome }
      const agoraMesmo = momento()
      return v.alfinetes(alfinetes(equipeSim.map((a) => ({ ...a, funcionario: pessoa(a), cor: corDoFuncionario(a.funcionarioId), borda: SITUACOES_COLABORADOR[situacaoDoRegistro(a, agoraMesmo)]?.cor })), centro))
    }
    const lista = alfinetes(caro.validas, centro)
    if (pontoCaro) lista.push({ id: 'novo', ...pontoCaro, cor: '#FFFFFF', texto: '+', nome: 'aqui' })
    v.alfinetes(lista)
  }, [estado, aba, caro, pontoCaro, equipeSim, inc])
  const guidsDoFixo = new Set(Object.entries(data.orcamentoModelo?.pecas ?? {}).filter(([, ids]) => ids.includes(itemFixo)).map(([g]) => g))
  useEffect(() => {
    const estiloBase = (id) => (aba === 'carometro' ? (caro.pecas[porId[id]?.guid] ? { cor: caro.pecas[porId[id].guid].cor, opacidade: 1 } : { cor: '#55625B', opacidade: 0.25 })
      : itemFixo ? (guidsDoFixo.has(porId[id]?.guid) ? { cor: COR_DESTAQUE, opacidade: 1 } : { cor: '#55625B', opacidade: 0.35 })
      // Integração (pedido do dono, 13/12): integrada ao cronograma sempre em laranja, não integrada em vermelho;
      // ligando a uma tarefa, as dela em branco (as escolhidas) e as de outra tarefa em laranja.
      : tarefaFixa ? (pecasDaFixa.has(id) ? { cor: COR_ESCOLHIDA, opacidade: 1 } : ligadas.has(id) ? COR_INTEGRADA : etapaVista && !etapaVista.has(id) ? { cor: '#55625B', opacidade: 0.12 } : COR_NAO_INTEGRADA)
      : juntas.has(id) ? COR_JUNTAS
      : grupoNo3D ? (!grupoNo3D.ids.has(id) ? { cor: '#55625B', opacidade: 0.12 } : grupoNo3D.fora.has(porId[id].guid) ? COR_DESMARCADA : COR_JUNTAS)
      : etapaVista && !(naCrono && etapaVista.size === 1) ? (ligadas.has(id) ? COR_INTEGRADA : !etapaVista.has(id) ? { cor: '#55625B', opacidade: 0.12 } : COR_NAO_INTEGRADA)
      : aba === 'ifc' || aba === 'propriedades' || aba === 'incompat' ? null // cores do IFC (Arquivos e IFC); fechado, o 3D fica pintado pelo último painel
      : aba === 'integracao' ? (!projeto || !porId[id] ? null : ligadas.has(id) ? COR_INTEGRADA : COR_NAO_INTEGRADA)
      // mais de um caminhão (magenta) ganha da cor de concreto (pedido do dono, 10/12)
      : (aba === 'plano' || aba === 'qualidade' || aba === 'acompanhamento') && variosCaminhoes.has(porId[id]?.guid) && (aba !== 'qualidade' || !concAberta || guidsDaConc.has(porId[id]?.guid)) ? { cor: COR_VARIOS_CAMINHOES, opacidade: 1 }
      : (aba === 'plano' || aba === 'acompanhamento') && concretoPronto(id) ? { cor: COR_CONCRETO, opacidade: 1 }
      // Acompanhamento segue o Plano (pedido do dono, 10/12): marcada feita verde, começada laranja; senão, a cor da etapa; o resto apagado
      : aba === 'acompanhamento' ? (!porId[id]?.guid ? null
        : fimReal[id] ? { cor: CORES_4D.concluida, opacidade: 1 } : inicioReal[id] ? { cor: CORES_4D.andamento, opacidade: 1 } // só o que foi registrado
        : etapaDoGuid[porId[id].guid] ? { cor: corEtapa[etapaDoGuid[porId[id].guid]], opacidade: 1 } : { cor: '#4F5C55', opacidade: 1 })
      : aba === 'plano' ? (!porId[id]?.guid || !aceitaConcreto(porId[id]) ? { cor: '#55625B', opacidade: 0.08 } // só o concreto conta no plano
        : etapaDoGuid[porId[id].guid] ? { cor: corEtapa[etapaDoGuid[porId[id].guid]], opacidade: 1 } : { cor: '#4F5C55', opacidade: 1 })
      : aba === 'qualidade' && concAberta ? (guidsDaConc.has(porId[id]?.guid) ? { cor: COR_SELECIONADA, opacidade: 1 } : { cor: '#55625B', opacidade: 0.12 })
      : aba === 'qualidade' ? (!porId[id]?.guid || !aceitaConcreto(porId[id]) ? { cor: '#55625B', opacidade: 0.15 }
        : sitConcDia[porId[id].guid] ? { cor: COR_CONC_DIA[sitConcDia[porId[id].guid]], opacidade: 1 } // concretagem do dia: reprovado vermelho, aprovado verde, concretada azul
        : { cor: COR_QUALIDADE[situacaoQualidade(concretoPorGuid[porId[id].guid])], opacidade: 1 })
      : aba === 'medicao' ? (porId[id]?.guid ? corDaMedicao(situacaoMdo(mdoPorGuid[porId[id].guid], porId[id])) : null)
      : aba === 'orcamento' && itemVisto ? (guidsDoItem.has(porId[id]?.guid) ? { cor: COR_DESTAQUE, opacidade: 1 } : { cor: '#55625B', opacidade: 0.12 })
      : aba === 'orcamento' && tarefaVista ? (pecasDaVista.has(id) ? { cor: COR_DESTAQUE, opacidade: 1 } : { cor: '#55625B', opacidade: 0.12 })
      : aba === 'execucao' ? estiloDaExecucao(Boolean(fimReal[id] && fimReal[id] <= hoje) || concretoPronto(id))
      : aba === 'simulacao' && sim ? sim.estilo(id, tSim)
      : aba === 'cronograma' && ganttAtiv && pinturaCrono === 'critico' ? (!critico?.pecas.has(id) ? { cor: '#55625B', opacidade: 0.1 } // caminho crítico: as peças das tarefas críticas; feitas em verde
        : fimReal[id] ? { cor: CORES_4D.concluida, opacidade: 1 } : { cor: CORES_4D.atrasada, opacidade: 1 })
      : aba === 'cronograma' && ganttAtiv && pinturaCrono === 'executado' ? (execCron?.executadas.has(id) || fimReal[id] ? { cor: CORES_4D.concluida, opacidade: 1 } // feita: pelo % do cronograma ou com término marcado, ligada ou não
        : execCron?.emAndamento.has(id) || inicioReal[id] ? { cor: CORES_4D.vinculada, opacidade: 1 } // começada e sem término
        : porId[id] && (!soIntegradas || ligadas.has(id)) ? { cor: CORES_4D.atrasada, opacidade: 1 } // toda peça da obra ainda não executada fica vermelha (sólida: milhares de peças transparentes pesam para desenhar)
        : { cor: '#55625B', opacidade: 0.1 })
      : aba === 'cronograma' && ganttAtiv ? (() => { // o prédio cresce com a régua: executado verde, em execução amarelo, o resto some
        // o que foi marcado na obra (término/início até o dia da régua) ganha do plano
        const s = fimReal[id] && fimReal[id] <= diaAtiv ? 'concluida' : inicioReal[id] && inicioReal[id] <= diaAtiv ? 'execucao'
          : tarefaDaPecaAtiv[id] ? situacaoDaAtividade(tarefaDaPecaAtiv[id], diaAtiv) : null
        return !s || s === 'planejada' ? { cor: '#55625B', opacidade: 0 } : { cor: CORES_ATIVIDADE[s], opacidade: 1 } // o que não começou não aparece
      })()
      : projeto && aba === 'cronograma'
      ? (porId[id] ? estiloDoAvanco(situacaoAvanco(porId[id])) : null)
      : estiloDaPeca({ aba, pavimentoDaPeca: porId[id]?.pavimentoId ?? null, pavimentoEscolhido: aba === 'orcamento' ? pavEscolhido : null, mesEscolhido: mes, linhas }))
    const verInc = aba === 'incompat' && inc.itens.length > 0
    const corInc = (id) => { const i = String(id).split('~')[0]; return inc.ladoA.has(i) ? { cor: COR_A, opacidade: 1 } : inc.ladoB.has(i) ? { cor: COR_B, opacidade: 1 } : { cor: '#55625B', opacidade: 0.12 } }
    viz.current?.modoFantasma(aba === 'execucao' || verInc)
    // Selecionando vários: as escolhidas em branco; as integradas continuam em laranja cheio.
    // Pelo botão, o resto fica transparente; pelo mouse fica como está, como no Revit.
    // a outra disciplina fica nas cores do IFC dela; na simulação some, para não tapar a obra subindo
    viz.current?.pintar((id) => (verInc ? corInc(id) : soParaVer(id) ? (aba === 'simulacao' ? { cor: '#2A332E', opacidade: 0 } : null) : !modoSel ? estiloBase(id) : selecionados.has(id) ? { cor: COR_ESCOLHIDA, opacidade: 1 } : modoSel === 'mouse' || estiloBase(id) === COR_INTEGRADA ? estiloBase(id) : ((e) => e && { ...e, opacidade: Math.min(e.opacidade, 0.35) })(estiloBase(id))))
  }, [estado, aba, pavEscolhido, mes, dataProj, data, tarefaFixa, etapaVista, juntas, grupoNo3D, tarefaVista, itemVisto, itemFixo, modoSel, selecionados, tSim, sim, ganttAtiv, diaAtiv, pinturaCrono, concVista, soIntegradas, caro, inc])
  // Ao abrir a simulação, a câmera enquadra o prédio (as peças que vão aparecer), não o terreno todo.
  useEffect(() => {
    if (estado === 'pronto' && aba === 'simulacao' && sim) viz.current?.enquadrar(sim.ids)
  }, [estado, aba, sim])
  // Canteiro na simulação: portão, pilhas de material (altura = saldo) e caminhões do concreto.
  useEffect(() => {
    const v = viz.current
    if (!v) return
    const ativo = aba === 'simulacao' && Boolean(sim)
    v.mostrarChao(ativo || Boolean(marcando))
    if (!ativo) return v.canteiro([])
    const c = data.canteiro ?? { portao: null, materiais: [] }
    const lista = c.portao ? [{ id: 'portao', tipo: 'portao', ...c.portao }] : []
    for (const m of c.materiais) {
      if (!m.posicao) continue
      const s = saldoDoMaterial(m, tSim, projeto.tarefas)
      lista.push({ id: m.id, tipo: 'material', ...m.posicao, altura: s.fracao, cor: CORES_MATERIAL[s.estado] })
    }
    for (const cam of sim.caminhoes) {
      const idPeca = sim.idDoGuid[cam.guid]
      const p = caminhaoNoInstante(cam, tSim, c.portao, idPeca ? v.centroDe(idPeca) : null)
      if (p) lista.push({ id: cam.id, tipo: 'caminhao', x: p.x, z: p.z, angulo: p.angulo })
    }
    v.canteiro(lista)
  }, [estado, aba, tSim, data, sim, marcando])
  // Marcar o portão ou o lugar de um material: o próximo toque no chão grava o ponto.
  useEffect(() => {
    if (marcandoDe) return viz.current?.escolherNoChao((ponto, id) => porNoLugar(marcandoDe, { ponto, id }), { noModelo: true })
    if (pegandoPonto) return viz.current?.escolherNoChao((p) => { setPegandoPonto(false); setPontoCaro(p) }, { noModelo: true })
    viz.current?.escolherNoChao(marcando ? (p) => {
      setMarcando(null)
      const c = data.canteiro ?? { portao: null, materiais: [] }
      const novo = marcando === 'portao' ? { ...c, portao: p } : { ...c, materiais: c.materiais.map((m) => (m.id === marcando ? { ...m, posicao: p } : m)) }
      carga.salvarCanteiro(novo, marcando === 'portao' ? 'Portão marcado no canteiro' : 'Lugar do material marcado')
    } : null)
  }, [estado, marcando, data, pegandoPonto, marcandoDe, caro])
  function entrarNaSelecao(ids = []) {
    setTarefaFixa(null); setItemFixo(null); setSel(null)
    setSelecionados(new Set(ids))
    setModoSel(true)
  }
  const selDesmarcada = Boolean(grupoNo3D?.fora.has(porId[sel?.id]?.guid)) // desmarcada mostra a cor dela, não o branco
  useEffect(() => { viz.current?.selecionar(selDesmarcada ? null : sel?.id ?? null) }, [sel, estado, selDesmarcada])
  // Gira em volta do que está selecionado, como no Revit.
  useEffect(() => { viz.current?.definirPivo(escolhidas) }, [sel, selecionados, modoSel, estado, data])
  useEffect(() => {
    if (!viz.current || estado !== 'pronto') return
    viz.current.modoLivre(modoSel && livre ? (ids, mods) => setSelecionados((s) => new Set(novaSelecao([...s], ids.filter((id) => porId[id]?.guid), mods.tirar ? mods : { somar: true }))) : null)
  }, [modoSel, livre, estado, data, porId])
  useEffect(() => {
    if (estado !== 'pronto') return
    vizBase.current?.modoCaminhar(Boolean(caminhando), setCaminhando, () => setCaminhando(''))
  }, [Boolean(caminhando), estado])
  // Arrastar com o botão esquerdo abre a janela de seleção do Revit (pedido do dono, 12/12).
  useEffect(() => {
    if (!viz.current || estado !== 'pronto') return
    viz.current.modoJanela((ids, mods) => {
      const validos = ids.filter((id) => porId[id]?.guid)
      if (modoSel === true) setSelecionados((s) => new Set(novaSelecao([...s], validos, mods.tirar ? mods : { somar: true }))) // pelo botão, junta
      else escolher(novaSelecao(escolhidas, validos, mods))
    })
  }, [estado, data, porId, modoSel, selecionados, sel])
  useEffect(() => { viz.current?.definirVisiveis(naVista) }, [estado, naVista])
  // Trocar de andar (ou as datas de concretagem) enquadra o que ficou visível.
  useEffect(() => { viz.current?.enquadrar() }, [estado, andar, modoAndar])
  useEffect(() => {
    if (sel && painel && !tarefaFixa && !itemFixo && window.matchMedia('(pointer: coarse)').matches) // no mouse a tela não pula: o 3D fica debaixo do cursor
      painelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [sel])
  useEffect(() => {
    if (tarefaFixa || itemFixo || modoSel === true) faixaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [tarefaFixa, itemFixo, modoSel])

  const itensDoGrupo = useMemo(() => (grupo ? [...grupo.ids].map((id) => {
    const e = porId[id], m = comMedidas(e, medidasApp)
    return {
      id, guid: e.guid, nome: e.nome || 'Sem nome no IFC', categoria: TIPOS[e.tipo]?.nome ?? e.tipo, pavimento: nomePav[e.pavimentoId] ?? 'Sem pavimento',
      trecho: trechoDaPeca(data.modelo.parametros?.[e.parte?.idInteiro ?? id], data.pecasApp?.[e.guid]?.parametros ?? data.pecasApp?.[guidDaPeca(e.guid)]?.parametros),
      qtd: m.volume != null ? `${numero(m.volume, 3)} m³` : m.area != null ? `${numero(m.area, 2)} m²` : m.comprimento != null ? `${numero(m.comprimento, 2)} m` : '—', volume: m.volume ?? 0,
    }
  }).sort((a, b) => a.categoria.localeCompare(b.categoria, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true })) : []), [grupo?.uid, data, porId])
  const volumeDoGrupo = itensDoGrupo.reduce((s, x) => s + x.volume, 0)
  const totalDoGrupo = volumeDoGrupo ? `${numero(volumeDoGrupo, 3)} m³` : ''
  const elemento = sel ? porId[sel.id] : null
  const pecaSel = sel ? pecas[sel.id] : null
  const uidSel = sel && projeto ? tarefasDaPeca(ligacoes, sel.id)[0] : null
  const pesoSel = uidSel ? pesoNaTarefa({ ligacoes, elementos: data.modelo.elementos, precos: data.precos, custoPeca, uid: uidSel, id: sel.id }) : null

  const painelDoGrupo = grupo && (
    <GrupoDeIntegracao key={grupo.uid} uid={grupo.uid} tarefas={grupo.uids.map((u) => projetoMarcado.tarefas.find((t) => t.uid === u))} trocarTarefa={(u) => { setUidAtiv(u); setCorGrupo(true); setAcaoGrupo(null) }}
      piscando={piscando === grupo.uid} itens={itensDoGrupo} total={totalDoGrupo} fora={grupo.fora} mudarFora={(guids) => { setForaDoGrupo({ uid: grupo.uid, guids }); setCorGrupo(true) }}
      acao={acaoGrupo} abrirAcao={setAcaoGrupo} aplicar={aplicarNoGrupo} destacado={Boolean(grupoNo3D)} destacar={() => { setTocandoAtiv(false); setCorGrupo(true) }} fechar={() => { setSel(null); setUidAtiv(null); setAcaoGrupo(null) }}
      contexto={{ cronograma: data.cronograma, elementos: data.modelo.elementos, ligacoes, execucao: execPorGuid, feitas: fimReal, hoje, versao: JSON.stringify(data.cronograma.historico?.[0] ?? null) }} />
  )

  return (
    <div className={`o3d${ganttAtiv ? ' modo-crono' : ''}${fichaCaro ? ' com-lateral' : ''}`}>
      <div>
        <div className="o3d-barra">
          <span className="o3d-ferramentas">
            <label className="o3d-andar">Andar
              <select className="campo-select" value={andar} onChange={(e) => setAndar(e.target.value)} aria-label="Ver o 3D por andar">
                <option value="">Prédio inteiro</option>
                {pavimentosEmOrdem(data.modelo.pavimentos).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            </label>
            {andar && (
              <select className="campo-select" value={modoAndar} onChange={(e) => setModoAndar(e.target.value)} aria-label="Como mostrar o andar">
                <option value="so">Só este andar</option>
                <option value="ate">Até este andar</option>
              </select>
            )}
            <button className="o3d-ferr" aria-pressed={verCamadas} aria-expanded={verCamadas} onClick={() => setVerCamadas(!verCamadas)} title="Escolher as camadas do IFC: preenchida, em grade ou escondida">Camadas{Object.keys(camadas).length ? ` · ${Object.keys(camadas).length}` : ''}</button>
            <button className="o3d-ferr" aria-pressed={Boolean(caminhando)} onClick={() => setCaminhando(caminhando ? '' : 'esperando')} title="Andar dentro do modelo na altura dos olhos">{caminhando ? '✕ Sair do caminhar' : '🚶 Caminhar'}</button>
            {estado === 'pronto' && <RealidadeAumentada obter={() => vizBase.current} />}
            <button className="o3d-ferr" aria-pressed={Boolean(modoSel)} onClick={() => (modoSel ? setModoSel(false) : entrarNaSelecao())}>{modoSel ? 'Sair da seleção' : 'Selecionar vários'}</button>
            {projeto && sim?.instantes.length > 1 && <button className="o3d-ferr" aria-pressed={tocando} onClick={simular}>{tocando ? '❚❚ Pausar' : '▶ Simular 4D'}</button>}
          </span>
        </div>
        {verCamadas && <PainelCamadas disciplinas={(data.modelo.modelos ?? []).filter((m) => m.soVer)} carga={carga} elementos={data.modelo.elementos} semTipo={Object.values(data.modelo.semTipo ?? {}).reduce((a, b) => a + b, 0)} camadas={camadas} mudar={setCamadas} fechar={() => setVerCamadas(false)} incompatibilidades={data.modelo.modelos?.length > 1 ? () => { setVerCamadas(false); setPainel(true); setAba('incompat') } : null} />}
        <div ref={faixaRef}>
          {itemFixo && (
            <div className="o3d-modo" role="status">
              <span>Ligando peças ao item <b>{data.orcamentoModelo?.itens.find((i) => i.id === itemFixo)?.descricao}</b>: toque numa peça para pôr ou tirar. {guidsDoFixo.size === 0 ? 'Ainda sem peça.' : guidsDoFixo.size === 1 ? 'Em verde, a peça dele.' : `Em verde, as ${guidsDoFixo.size} peças dele.`}</span>
              <button className="btn" onClick={() => setItemFixo(null)}>Concluir</button>
            </div>
          )}
          {marcando && (
            <div className="o3d-modo" role="status">
              <span>Toque no chão (na grade verde) onde fica {marcando === 'portao' ? <b>o portão de entrada</b> : <>a pilha de <b>{data.canteiro?.materiais.find((m) => m.id === marcando)?.nome}</b></>}.</span>
              <button className="btn leve" onClick={() => setMarcando(null)}>Cancelar</button>
            </div>
          )}
          {tarefaFixa && (
            <div className="o3d-modo" role="status">
              <span>Ligando à tarefa <b>{nomeTarefa[tarefaFixa]}</b>: toque numa peça para pôr ou tirar. {pecasDaFixa.size === 0 ? "Ainda sem peça." : pecasDaFixa.size === 1 ? "Em branco, a peça dela." : `Em branco, as ${pecasDaFixa.size} peças dela.`} Laranja: já ligada a outra tarefa; vermelho: ainda sem tarefa.</span>
              <button className="btn" onClick={() => { if (pecasDaFixa.size) marcarTarefa(tarefaFixa); setTarefaFixa(null) }}>Concluir</button>
            </div>
          )}
        </div>
        <div className="visor-3d" ref={area}>
          {estado === 'montando' && <p className="visor-msg" role="status">Montando o modelo 3D…</p>}
          {estado === 'pronto' && aba === 'simulacao' && instanteSim && <p className="o3d-data-sim" aria-hidden="true">{simModo === 'real' ? 'Executado' : 'Planejado'} · {rotuloDoInstante(instanteSim.t, instanteSim.hora)}</p>}
          {caminhando === 'esperando' && <p className="o3d-dica o3d-dica-forte">Clique no piso onde o boneco começa a andar</p>}
          {caminhando === 'andando' && <CaminharNaTela tecla={(nome, apertada) => vizBase.current?.teclaCaminhar(nome, apertada)} />}
          {estado === 'pronto' && !caminhando && !sel && !modoSel && !vistaAlterada(vistaTemp) && !['simulacao', 'carometro'].includes(aba) && <p className="o3d-dica">Rodinha aproxima · apertada move · Shift + rodinha gira · arraste para selecionar · botão direito abre o menu</p>}
          {estado === 'pronto' && aba !== 'simulacao' && (infoSel ?? infoPeca) && <p className="o3d-medidas" role="status">{infoSel ?? infoPeca}</p>}
          {vistaAlterada(vistaTemp) && <div className="o3d-temp"><button onClick={() => setVistaTemp(VISTA_LIMPA)}>Ocultar/isolar temporário · Restaurar (HR)</button></div>}
          {menu && <MenuDo3D menu={menu} temSelecao={escolhidas.length > 0} alterada={vistaAlterada(vistaTemp)} comandar={(c) => { setMenu(null); comandar(c) }} propriedades={sel ? () => { setMenu(null); setFichaAberta(true) } : null} />}
          {estado === 'erro' && <p className="visor-msg erro-tela" role="alert">Não deu para desenhar este IFC em 3D. O orçamento no Painel 4D/5D continua valendo.</p>}
        </div>
        {modoSel && (
          <BarraSelecao n={selecionados.size} nomeAndar={andar ? nomePav[andar] : null}
            selecionarAndar={() => setSelecionados((s) => new Set([...s, ...data.modelo.elementos.filter((e) => e.guid && e.pavimentoId === andar).map((e) => e.id)]))}
            tarefas={(projeto?.tarefas ?? []).filter((x) => !x.resumo && !x.marco && x.inicio)} nomeTarefa={nomeTarefa} hoje={hoje} lendo={carga.lendo}
            ligar={async (uid) => { const r = await carga.ligarPecasATarefa([...selecionados].map((id) => ({ guid: porId[id].guid, atuais: tarefasDaPeca(ligacoes, id) })), uid, nomeTarefa[uid] ?? ''); if (!r?.erro) marcarTarefa(uid); return r }}
            concluir={(fim) => carga.concluirPecas([...selecionados].map((id) => porId[id].guid), fim)}
            medir={aba === 'medicao' ? null : () => setAba('medicao')}
            limpar={() => (modoSel === true ? setSelecionados(new Set()) : escolher([]))} sair={() => { setModoSel(false); setLivre(false) }}
            livre={livre} alternarLivre={() => setLivre(!livre)}
            itens={[...selecionados].map((id) => porId[id]).filter(Boolean).map((e) => ({ id: e.id, rotulo: `${TIPOS[e.tipo]?.nome ?? e.tipo} · ${e.nome || 'sem nome'}`, andar: nomePav[e.pavimentoId] ?? '' }))}
            tirar={(ids) => setSelecionados((s) => { const n = new Set(s); for (const id of ids) n.delete(id); return n })} />
        )}
        <div className="o3d-sel" aria-live="polite">
          {sel && (
            <>
              <span><b>{elemento ? TIPOS[elemento.tipo]?.nome ?? elemento.tipo : sel.info?.classe}</b> · {elemento?.nome || sel.info?.nome || 'Sem nome no IFC'}{elemento?.pavimentoId ? ` · ${nomePav[elemento.pavimentoId]}` : ''}
                {projeto && (pecaSel ? ` · ${formatarData(pecaSel.inicio)} a ${formatarData(pecaSel.fim)} · tarefa ${pecaSel.pct}%${pesoSel ? ` · peça = ${pesoSel.pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% da tarefa` : ''}` : ' · sem tarefa no cronograma')}</span>
              <span>
                <button className="link" onClick={() => setFichaAberta(true)}>Parâmetros</button>
                {elemento?.guid && <button className="link" onClick={() => setDividindo(!dividindo)}>{elemento.parte ? 'Partes' : 'Dividir'}</button>}
                <button className="link" onClick={() => setSel(null)}>Limpar</button>
              </span>
            </>
          )}
          {juntas.size > 0 && (
            <>
              <span>Em azul, {juntas.size === 1 ? 'a outra peça integrada' : `as outras ${juntas.size} peças integradas`} com ela em <b>{tarefasDaPeca(ligacoes, sel.id).map((u) => nomeTarefa[u]).filter(Boolean).join(', ')}</b></span>
              <button className="link" onClick={() => setVistaTemp((v) => isolar(v, [sel.id, ...juntas]))}>Ver só esta etapa</button>
              <button className="link" onClick={() => abrirGrupo(sel.id, 'mover')}>Mudar todas de tarefa</button>
            </>
          )}
          {elemento?.parte && (
            <div className="o3d-partes" role="group" aria-label="Partes da peça">
              {data.modelo.elementos.filter((e) => e.parte?.idInteiro === elemento.parte.idInteiro).map((e) => (
                <button key={e.id} className={e.id === elemento.id ? 'ativo' : ''} aria-pressed={e.id === elemento.id} onClick={() => setSel({ id: e.id, info: sel.info })}>Parte {e.parte.n} · {e.parte.pct.toLocaleString('pt-BR')}%</button>
              ))}
            </div>
          )}
          {dividindo && elemento?.guid && (
            <DividirPeca key={elemento.parte?.guidInteiro ?? elemento.guid} elemento={elemento} carga={carga} fechar={() => { setDividindo(false); setCortando(null) }}
              escolher={(id) => setSel(id ? { id, info: sel.info } : null)} cortando={cortando}
              cortar={(on) => setCortando(on ? { id: elemento.parte?.idInteiro ?? elemento.id, guid: elemento.parte?.guidInteiro ?? elemento.guid, eixo: null } : null)}
              trocarEixo={() => setCortando((c) => c && { ...c, eixo: { x: 'z', z: 'y', y: 'x' }[c.eixo] ?? 'x' })} />
          )}
        </div>
      </div>

      {aba === 'carometro' && estado === 'pronto' && (
        <BandejaDeRostos funcionarios={data.funcionarios ?? []} situacaoDe={caro.situacaoDe} comLugar={new Set(Object.keys(caro.lugarDe))}
          soltar={soltarRosto} abrir={abrirFichaCaro} marcandoDe={marcandoDe && nomeDoFunc(marcandoDe)} desistir={() => setMarcandoDe(null)} abrirFotos={() => { setFichaCaro(null); setVendoFotos(true) }} />
      )}
      {aba === 'carometro' && vendoFotos && <FotosDaEquipe funcionarios={data.funcionarios ?? []} salvar={carga.fotosDaEquipe} fechar={() => setVendoFotos(false)} />}
      {fichaCaro && (data.funcionarios ?? []).some((f) => f.id === fichaCaro.id) && (
        <DescricaoDaAtividade key={`${fichaCaro.id}|${fichaCaro.vez}`} f={data.funcionarios.find((f) => f.id === fichaCaro.id)}
          estado={fichaCaro.atividadeId ? { ...caro.situacaoDe[fichaCaro.id], atividade: { id: fichaCaro.atividadeId } } : caro.situacaoDe[fichaCaro.id]}
          dela={(data.atividades ?? []).filter((a) => a.funcionarioId === fichaCaro.id)} todas={data.atividades ?? []} agora={agora}
          lugar={caro.lugarDe[fichaCaro.id] ? descreverLugar(caro.lugarDe[fichaCaro.id].guids, caro.lugarDe[fichaCaro.id].ponto) : null} sugestao={caro.lugarDe[fichaCaro.id]?.origem ? '' : caro.lugarDe[fichaCaro.id]?.atividade}
          tarefas={(projeto?.tarefas ?? []).filter((t) => !t.resumo && !t.marco && t.inicio)}
          salvar={carga.salvarAtividade} mudar={carga.mudarAtividade} excluir={carga.excluirAtividade} reler={carga.reler}
          marcarNo3D={() => { setMarcandoDe(fichaCaro.id); setFichaCaro(null); area.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) }}
          verNo3D={() => { const ids = caro.lugarDe[fichaCaro.id].guids.map((g) => porGuidEl[g]?.id).filter(Boolean); viz.current?.enquadrar(ids.length ? ids : undefined, 'atual') }}
          tirarDoLugar={() => carga.tirarDoLugar([fichaCaro.id], nomeDoFunc(fichaCaro.id))} trocarFoto={carga.fotosDaEquipe} fechar={fecharFichaCaro} />
      )}

      <nav className="o3d-ambientes" role="tablist" aria-label="Ambiente">
        {Object.entries(ABAS).filter(([id]) => (id === 'incompat' ? data.modelo.modelos?.length > 1 : !['integracao', 'simulacao', 'execucao'].includes(id) || projeto)).map(([id, nome]) => <button key={id} role="tab" aria-selected={aba === id} onClick={() => { setAba(id); setTocando(false); setMarcando(null) }}>{nome}</button>)}
      </nav>

      {sel && painelDoGrupo}
      {naCrono && <HistoricoDoGrupo historico={data.cronograma.historico} podeDesfazer={podeDesfazer} desfazer={carga.desfazerGrupo} />}
      {ganttAtiv && (
        <GanttDaAtividade g={ganttAtiv} dia={diaAtiv} uid={uidAtivo} tocando={tocandoAtiv}
          tocar={() => { setCorGrupo(false); if (diaAtiv >= ganttAtiv.fim) setDataAtiv(ganttAtiv.inicio); setPinturaCrono('plano'); setTocandoAtiv(!tocandoAtiv) }}
          parar={() => { setTocandoAtiv(false); setDataAtiv(ganttAtiv.inicio) }}
          piscando={piscando} mudarDia={(d) => { setCorGrupo(false); setTocandoAtiv(false); setPinturaCrono('plano'); setDataAtiv(d) }} escolher={(u) => (u === uidAtiv ? setUidAtiv(null) : escolherTarefa(u))}
          pecasDe={Object.fromEntries(ligacoes.map((l) => [l.uid, l.pecas.length]))}
          pintura={pinturaCrono} mudarPintura={(p) => { setCorGrupo(false); setTocandoAtiv(false); setPinturaCrono(p) }}
          todas={todasAtiv} podeFocar={uidDaPeca != null} alternarTodas={() => setVerTodas(!verTodas)}
          andamentoDe={Object.fromEntries((execCron?.tarefas ?? []).map((x) => [x.uid, x.pctAndamento]))} obra={execVista?.obra ?? null} critico={critico}
          integracao={integracao} soIntegradas={soIntegradas} alternarSemPeca={alternarSemPeca} />
      )}
      {naCrono && uidAtivo != null && <EquipeRegistrada titulo="Equipe nesta tarefa:" agora={momento()} lista={(data.atividades ?? []).filter((a) => a.uid != null && String(a.uid) === String(uidAtivo))} />}
      {!sel && painelDoGrupo /* tarefa tocada no cronograma: o grupo abre embaixo, para a lista não pular */}

      {painel && (
      <section className="cartao o3d-aba o3d-painel" ref={painelRef} aria-label={ABAS[aba]}>
        {aba === 'execucao' && execProj && (
          <AbaExecucao obra={execProj.obra} pecas={ligadas.size} />
        )}
        {aba === 'simulacao' && sim && (data.atividades ?? []).length > 0 && <EquipeRegistrada titulo="Equipe na obra nesta data:" lista={equipeSim} agora={momento()} vazio="Nenhuma atividade da equipe registrada nesta data." />}
        {aba === 'simulacao' && sim && (
          <AbaSimulacao sim={sim} idx={Math.min(simIdx, Math.max(0, sim.instantes.length - 1))} setIdx={(i) => { setTocando(false); setSimIdx(i) }} tocando={tocando} simular={simular}
            vel={simVel} setVel={setSimVel} modo={simModo} setModo={(m) => { setTocando(false); setSimIdx(0); setSimModo(m) }} canteiro={data.canteiro ?? { portao: null, materiais: [] }} tarefas={projeto.tarefas} nomeTarefa={nomeTarefa}
            marcando={marcando} setMarcando={setMarcando} salvar={carga.salvarCanteiro} />
        )}
        {aba === 'integracao' && (
          <>
          {sel && !elemento?.guid && <p className="sub" style={{ marginTop: 14 }}>Esta peça ({sel.info?.classe ?? 'sem tipo'}) {porQueNaoEntra(data.modelo, sel.id)}.</p>}
          <LigarAoCronograma aoLigar={marcarTarefa} verNoCronograma={verNoCronograma} mudarDeTarefa={(uid, fora) => abrirGrupo(sel.id, 'mover', uid, fora)} key={`${elemento?.guid ?? ''}-${andar}`} elemento={elemento?.guid ? elemento : null} selecao={[...selecionados].map((id) => porId[id]).filter((e) => e?.guid)} andar={andar} nomePav={nomePav} modelo={data.modelo} projeto={projeto} ligacoes={ligacoes} nomeTarefa={nomeTarefa} hoje={hoje} carga={carga} escolherPecas={(uid) => { setSel(null); setModoSel(false); setTarefaFixa(uid) }} mostrarEtapa={setEtapaVista} limparSelecao={() => { setSelecionados(new Set()); setModoSel(false) }} />
          <AbaIntegracao semTipo={data.modelo.semTipo ?? {}} pendencias={pendencias} nomeTarefa={nomeTarefa} tarefaFixa={tarefaFixa} ligar={setTarefaFixa}
            conferir={() => setConferindo(true)} irParaArquivos={() => setAba('ifc')} carga={carga} />
          </>
        )}
        {aba === 'propriedades' && (
          <PropriedadesIfc sel={sel} elemento={elemento} modelo={data.modelo} nomePav={nomePav} edicoes={elemento?.guid ? data.pecasApp?.[elemento.guid]?.parametros ?? {} : {}} carga={carga} />
        )}
        {aba === 'acompanhamento' && (
          <>
            {/* Etapas criadas no Plano (pedido do dono, 10/12): escolher a etapa abre o acompanhamento da concretagem dela */}
            {(() => {
              const comConc = etapasPlano.map((e) => ({ e, c: concDia.find((c) => c.id === e.concretagemId) })).filter((x) => x.c)
              const vista = concDia.find((c) => c.id === concAcomp)
              return (
                <div className="o3d-caminhao" style={{ marginTop: 8 }}>
                  {/* tocar abre uma janela com os dados para preencher (caminhões, CPs, volume lançado) */}
                  {vista && <Folha titulo={`Acompanhamento · concretagem nº ${vista.numero || '—'}`} aoFechar={fecharAcomp}>
                    {/* a janela sai da frente do 3D para escolher os elementos */}
                    <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginBottom: 8 }}><button className="btn leve" onClick={() => { setAcrescentar(vista.id); setConcAcomp(null); setSelecionados(new Set()); setModoSel(true) }}>+ Acrescentar elementos</button></div>
                    <ConcretagemAberta key={`acomp-${vista.id}`} conc={vista} guidsSel={[]} selecionar={() => setModoSel(true)} porGuidEl={porGuidEl} nomePav={nomePav} volumeDe={volumeDoGuid} custoDe={custoDe} hoje={hoje} carga={carga} relatorio={relatorioConcretagem} guidAtual={elemento?.guid} />
                  </Folha>}
                  {(() => {
                    const c = concDia.find((x) => x.id === acrescentar)
                    if (!c) return null
                    const novos = [...selecionados].map((id) => porId[id]?.guid).filter((g) => g && aceitaConcreto(porGuidEl[g]) && !c.pecas.includes(g))
                    const sair = (reabrir) => { setSelecionados(new Set()); setModoSel(false); setAcrescentar(null); if (reabrir) setConcAcomp(c.id) }
                    return (
                      <div className="o3d-caminhao" style={{ marginBottom: 8 }}>
                        <b>Acrescentar elementos à concretagem nº {c.numero || '—'}</b>
                        <small className="sub" style={{ margin: 0 }} role="status">{novos.length ? `${novos.length} ${novos.length === 1 ? 'elemento novo marcado' : 'elementos novos marcados'}.` : 'Toque nas peças de concreto no 3D (Ctrl + clique ou retângulo juntam várias).'}</small>
                        <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 6 }}>
                          <button className="btn" disabled={!novos.length} onClick={async () => { const r = await carga.pecasConc(c.id, { por: novos }, `✓ ${novos.length} ${novos.length === 1 ? 'elemento acrescentado' : 'elementos acrescentados'} à concretagem nº ${c.numero || '—'}`); if (r?.erro) carga.avisar(r.erro); else sair(true) }}>Confirmar {novos.length || ''} {novos.length === 1 ? 'elemento' : 'elementos'}</button>
                          <button className="link" onClick={() => sair(true)}>Cancelar</button>
                        </div>
                      </div>
                    )
                  })()}
                  <b>Etapas de concretagem · {comConc.length}</b>
                  {comConc.length
                    ? <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0, display: 'grid', gap: 6 }}>
                      {comConc.map(({ e, c }) => (
                        <li key={e.id}><button className="btn leve" style={{ width: '100%', textAlign: 'left' }} onClick={() => setConcAcomp(c.id)}>
                          <i className="o3d-cor-etapa" style={{ background: corEtapa[e.id] }} />{e.nome} · concretagem nº {c.numero || '—'} · {formatarData(c.data)}{c.horaInicio ? ` às ${c.horaInicio}` : ''} · {c.pecas.length} {c.pecas.length === 1 ? 'elemento' : 'elementos'} · {c.caminhoes.length} {c.caminhoes.length === 1 ? 'caminhão' : 'caminhões'}{c.finalizada ? ' · finalizada' : ''}{textoDaFalha(c, hoje) && <b className="o3d-aceite reprovado"> · {textoDaFalha(c, hoje)}</b>}
                        </button></li>
                      ))}
                    </ul>
                    : <p className="sub" style={{ margin: '4px 0 0' }}>Nenhuma etapa ainda. Crie a concretagem no <button className="link" onClick={() => setAba('plano')}>Plano de concretagem</button>.</p>}
                </div>
              )
            })()}
            <PecaDoPainel elemento={elemento} sel={sel} nomePav={nomePav} abrirFicha={() => setFichaAberta(true)} />
            {elemento?.guid && aceitaConcreto(elemento) && (() => {
              // Caminhões da concretagem da peça tocada (pedido do dono, 08/12): nº, data e horários vêm do Plano de concretagem.
              const etapa = etapasPlano.find((e) => e.pecas.includes(elemento.guid))
              const conc = concDia.find((c) => c.id === etapa?.concretagemId) ?? concDia.find((c) => c.pecas.includes(elemento.guid))
              const usar = (c) => <ConcretoNoElemento key={`c-${elemento.guid}`} guid={elemento.guid} concs={concDia} concDoElemento={c} projeto={volumeDoGuid(elemento.guid)} carga={carga} novoCaminhao={c ? () => setNovoCam({ guid: elemento.guid, id: novoIdACaminho() }) : null} />
              // Sem concretagem: o 1º caminhão já abre a concretagem de hoje com esta peça (pedido do dono, 09/12).
              if (!conc) return <>
                {usar(null)}
                <p className="sub" style={{ margin: '8px 0 0' }}>Esta peça ainda não tem concretagem: ao salvar o 1º caminhão, abre a de hoje. Para nº, data e horários, use o <button className="link" onClick={() => setAba('plano')}>Plano de concretagem</button>.</p>
                <FormCaminhaoDoDia key={elemento.guid} conc={{ id: null, data: hoje, classe: classeDoGuid(elemento.guid), pecas: [elemento.guid], caminhoes: [] }} titulo="Caminhão 1 (novo)" carga={carga}
                  fechar={() => {}} podeFechar={false} preparar={(classe) => garantirConcretagem(elemento.guid, classe, { data: hoje })} nomeDe={() => nomeDaPeca(elemento, nomePav)} volumeDe={volumeDoGuid} />
              </>
              return <>
                <ACaminho emEdicao={novoCam?.guid === elemento.guid ? novoCam.id : null} conc={conc} carga={carga} nomeDe={(g) => (porGuidEl[g] ? nomeDaPeca(porGuidEl[g], nomePav) : g)} volumeDe={volumeDoGuid} />
                {usar(conc)}
                {novoCam?.guid === elemento.guid && <FormCaminhaoDoDia key={novoCam.id} idNovo={novoCam.id} conc={conc} titulo={`Caminhão ${conc.caminhoes.length + 1} (novo)`} carga={carga}
                  fechar={() => setNovoCam(null)} nomeDe={(g) => (porGuidEl[g] ? nomeDaPeca(porGuidEl[g], nomePav) : g)} volumeDe={volumeDoGuid} />}
                <details style={{ marginTop: 8 }}>
                  <summary>Ver a concretagem toda (caminhões e volume lançado)</summary>
                  <ConcretagemAberta key={conc.id} conc={conc} guidsSel={[]} selecionar={() => setModoSel(true)} porGuidEl={porGuidEl} nomePav={nomePav} volumeDe={volumeDoGuid} custoDe={custoDe} hoje={hoje} carga={carga} relatorio={relatorioConcretagem} guidAtual={elemento?.guid} semACaminho />
                </details>
              </>
            })()}
            {/* Acompanhamento enxuto (pedido do dono, 10/12): só concretagem e caminhões. */}
          </>
        )}
        {aba === 'pessoal' && <AbaPessoal funcionarios={data.funcionarios ?? []} aoSalvar={carga.mdoSalva} />}
        {aba === 'carometro' && (
          <AbaCarometro funcionarios={data.funcionarios ?? []} validas={caro.validas} resumo={caro.resumo} guidsSel={guidsCaro}
            ponto={pontoCaro} pegandoPonto={pegandoPonto} pegarPonto={() => setPegandoPonto(true)} tirarPonto={() => { setPegandoPonto(false); setPontoCaro(null) }}
            selecionarNo3D={() => entrarNaSelecao([...selecionados])} limparSelecao={() => { setSelecionados(new Set()); setSel(null) }}
            andarDe={(g) => nomePav[porGuidEl[g]?.pavimentoId] ?? null} irPessoal={() => setAba('pessoal')}
            alocar={async (campos) => { const { guids: _g, ponto: _p, ...lugar } = descreverLugar(campos.guids, campos.ponto); const ok = await carga.alocar({ ...campos, lugar }); if (ok) { setPontoCaro(null); setSelecionados(new Set()); setModoSel(false); setSel(null) } return ok }}
            tirar={carga.tirarDoLugar} situacaoDe={caro.situacaoDe} atividades={data.atividades ?? []} agora={agora} abrir={abrirFichaCaro}
            colocados={caro.validas.map((a) => ({ nome: a.funcionario.nome, pavimentos: [...new Set(a.guids.map((g) => nomePav[porGuidEl[g]?.pavimentoId]).filter(Boolean))], frente: caro.situacaoDe[a.funcionarioId].atividade?.frente || descreverLugar(a.guids, a.ponto).frente }))} />
        )}
        {aba === 'medicao' && (
          <>
            {modoSel && <MedicaoDeVarias elementos={[...selecionados].map((id) => porId[id]).filter(Boolean)} funcionarios={data.funcionarios ?? []}
              volumeDe={(p) => comMedidas(p, medidasApp).volume ?? null} aoSalvar={carga.mdoSalva} />}
            {!modoSel && <p className="sub" style={{ margin: '0 0 8px' }}>Para lançar a medição de várias peças de uma vez, toque em <b>Selecionar vários</b> em cima do 3D.</p>}
            {!modoSel && <PecaDoPainel elemento={elemento} sel={sel} nomePav={nomePav} abrirFicha={() => setFichaAberta(true)} />}
            {!modoSel && elemento?.guid && (
              <>
                <CustoDaPeca custos={data.orcamentoModelo ? custosDaPeca(data.orcamentoModelo, elemento) : null} />
                <MedicaoDaPeca key={elemento.guid} elemento={elemento} modelo={data.modelo} nomePavimento={nomePav[elemento.pavimentoId]} funcionarios={data.funcionarios ?? []}
                  registros={mdoPorGuid[elemento.guid] ?? []} aoSalvar={carga.mdoSalva} producao={producaoDa(elemento)} tarefas={tarefasParaMedicao(elemento)}
                  obra={nomeObra} fotoDaPeca={() => viz.current?.foto(elemento.id) ?? null} />
              </>
            )}
            <ul className="o3d-contagem" style={{ marginTop: 18 }}>
              <li>Total medido (mão de obra a pagar)<b>{formatarReais(totalMedido(data.execucoes ?? []))}</b></li>
            </ul>
            <RelatorioDaMedicao execucoes={data.execucoes ?? []} elementos={data.modelo.elementos} funcionarios={data.funcionarios ?? []} nomePav={nomePav} obra={nomeObra} avisar={carga.avisar} />
            <ResumoDaObra pct={pctObra} contagem={contagem} />
          </>
        )}
        {aba === 'plano' && <button className="link" onClick={() => goto('acompanhar')}>Ver a tela de quem acompanha</button>}
        {aba === 'plano' && (
          <PlanoDeConcretagem custoDe={custoDe} relatorio={relatorioConcretagem} etapas={etapasPlano} cores={corEtapa} elemento={elemento?.guid && aceitaConcreto(elemento) ? elemento : null}
            guidsSel={(() => { const g = [...selecionados].map((id) => porId[id]?.guid).filter((x) => x && aceitaConcreto(porGuidEl[x])); return g.length || modoSel ? g : elemento?.guid && aceitaConcreto(elemento) ? [elemento.guid] : [] })()}
            modoSel={modoSel} selecionar={() => setModoSel(true)} volumeDe={volumeDoGuid} classeDe={classeDoGuid} porGuidEl={porGuidEl} nomePav={nomePav} hoje={hoje} carga={carga}
            divisao={elemento?.guid && aceitaConcreto(elemento) ? (
              <DividirPeca key={elemento.parte?.guidInteiro ?? elemento.guid} elemento={elemento} carga={carga} fechar={() => setCortando(null)}
                escolher={(id) => setSel(id ? { id, info: sel?.info } : null)} cortando={cortando}
                cortar={(on) => setCortando(on ? { id: elemento.parte?.idInteiro ?? elemento.id, guid: elemento.parte?.guidInteiro ?? elemento.guid, eixo: null } : null)}
                trocarEixo={() => setCortando((c) => c && { ...c, eixo: { x: 'z', z: 'y', y: 'x' }[c.eixo] ?? 'x' })} />) : null}
            abrirConcretagem={async (etapa, classe, pedidoM3) => {
              const r = await carga.salvarConcDia({ data: etapa.data ?? hoje, classe, pedidoM3, titulo: etapa.nome, pecas: etapa.pecas })
              if (r.erro) return r
              const nova = r.data.filter(ehConcretagemDoDia).at(-1)
              await carga.salvarEtapa({ id: etapa.id, nome: etapa.nome, data: etapa.data, concretagemId: nova.id }, `✓ ${etapa.nome}: concretagem aberta. Toque numa peça dela para lançar os caminhões.`)
              return r
            }}
            verConcretagem={(id) => { setAba('qualidade'); setConcVista(id) }} concDia={concDia} nVarios={variosCaminhoes.size} nProntas={data.modelo.elementos.filter((e) => concretoPronto(e.id)).length} irAcompanhamento={() => setAba('acompanhamento')}
            registrosDe={(g) => mdoPorGuid[g] ?? []}
            garantirConcretagem={garantirConcretagem} criarDoPlano={criarConcretagemDoPlano} limparSel={() => { setSelecionados(new Set()); setModoSel(false) }}
            planejamento={(pecasPlan, inicioFixo = null) => <AbaPlanejamento key={pecasPlan.map((e) => e.guid).join(',')} pecas={pecasPlan} inicioFixo={inicioFixo} funcionarios={data.funcionarios ?? []} volumeDe={(e) => volumeDoGuid(e.guid)}
              registrosDe={(g) => mdoPorGuid[g] ?? []} hoje={hoje} aoSalvar={carga.mdoSalva} irPessoal={() => setAba('pessoal')} nomeDe={(e) => nomeDaPeca(e, nomePav)} />} />
        )}
        {aba === 'qualidade' && (
          <>
            <ConcretagensDoDia custoDe={custoDe} lista={concDia} aberta={concAberta} abrir={(id) => { setConcVista(id); if (id) { setModoSel(false); setSelecionados(new Set()) } if (id) viz.current?.enquadrar(data.modelo.elementos.filter((e) => concDia.find((c) => c.id === id)?.pecas.includes(e.guid)).map((e) => e.id)) }}
              guidsSel={(() => { const g = [...selecionados].map((id) => porId[id]?.guid).filter((x) => x && aceitaConcreto(porGuidEl[x])); return g.length ? g : elemento?.guid && aceitaConcreto(elemento) ? [elemento.guid] : [] })()}
              selecionar={() => { setModoSel(true); setConcVista(null) }} modoSel={modoSel} porGuidEl={porGuidEl} nomePav={nomePav} volumeDe={volumeDoGuid} hoje={hoje} carga={carga}
              relatorio={relatorioConcretagem} relatorioTodas={relatorioDeTodas} />
            <details className="o3d-secao" style={{ marginTop: 16 }}>
              <summary>Caminhão numa peça só (registro antigo)</summary>
            <PecaDoPainel elemento={elemento} sel={sel} nomePav={nomePav} abrirFicha={() => setFichaAberta(true)} />
            {elemento?.guid && <QualidadeDaPeca key={elemento.guid} elemento={elemento} caminhoes={concretoPorGuid[elemento.guid] ?? []} hoje={hoje} carga={carga} relatorio={() => relatorioControle(elemento)} />}
            </details>
            <ResumoQualidade elementos={data.modelo.elementos} concretoPorGuid={concretoPorGuid} sitConcDia={sitConcDia} />
            <ConcretoPorClasse modelo={data.modelo} pecasApp={data.pecasApp} medidasApp={medidasApp} obra={nomeObra} avisar={carga.avisar} />
          </>
        )}
        {aba === 'orcamento' && (
          <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 14 }}>
            <button className="btn leve" onClick={() => setImportando(true)}>Importar planilha do orçamento</button>
          </div>
        )}
        {aba === 'orcamento' && elemento?.guid && (
          <details className="o3d-secao" open>
            <summary>Esta peça: {TIPOS[elemento.tipo]?.nome ?? elemento.tipo} · {elemento.nome || 'sem nome'}</summary>
            <OrcamentoDaPeca key={elemento.guid} elemento={elemento} modelo={data.modelo} orcamento={data.orcamentoModelo} carga={carga} focado
              prazo={{ planejado: pecas[elemento.id] ?? null, tarefas: tarefasDaPeca(ligacoes, elemento.id).map((u) => nomeTarefa[u]).filter(Boolean), nomePavimento: nomePav[elemento.pavimentoId] ?? null, hoje }} />
          </details>
        )}
        {aba === 'incompat' && data.modelo.modelos?.length > 1 && (
          <AbaIncompatibilidades modelos={data.modelo.modelos} busca={buscaInc} procurar={procurarIncompatibilidades} todos={inc.todos} itens={inc.itens}
            repetidas={inc.repetidas} verRepetidas={repetidasInc} mudarRepetidas={(v) => { setRepetidasInc(v); setParInc('') }} par={parInc} mudarPar={(p) => { setParInc(p); setIncVista(null) }}
            escolhida={inc.vista?.id ?? null} escolher={(id) => { setSel(null); setIncVista(id) }} nomeAndar={andar ? nomePav[andar] : ''} />
        )}
        {aba === 'ifc' && <AbaArquivos escondidos={arquivosEscondidos} alternar={(id) => setArquivosEscondidos((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })} modelo={data.modelo} cronograma={data.cronograma} ligacao={projeto && resumoDaLigacao(ligacoes, data.modelo)} carga={carga} conferir={() => setConferindo(true)} />}
        {aba === 'orcamento' && (
          <>
            {(() => {
              const concreto = data.modelo.elementos.filter((e) => e.guid && aceitaConcreto(e))
              const tarefaDe = Object.fromEntries((projeto?.tarefas ?? []).map((x) => [x.uid, x]))
              const etapas = (projeto ? ligacoes : []).filter((l) => l.pecas.length).map((l) => ({ uid: l.uid, nome: nomeTarefa[l.uid] ?? '', inicio: tarefaDe[l.uid]?.inicio ?? null, fim: tarefaDe[l.uid]?.fim ?? null, guids: l.pecas.map((id) => porId[id]?.guid).filter(Boolean) }))
              return <ItemConcreto etapas={etapas} concs={concDia} orcamento={data.orcamentoModelo} carga={carga} porClasse={volumePorClasse(concreto, (e) => classeDoGuid(e.guid), (e) => volumeDoGuid(e.guid))}
                pecas={concreto.map((e) => ({ guid: e.guid, tipo: e.tipo, classe: classeDoGuid(e.guid), volume: volumeDoGuid(e.guid) }))} />
            })()}
            {orcMod
              ? <AbaOrcamentoModelo orc={orcMod} vista={itemVisto} ver={(id) => { setItemVisto(id); setTarefaVista(null) }} carga={carga} fixar={(id) => { setItemFixo(id); setItemVisto(null) }} />
              : <ComecarOrcamento carga={carga} />}
            {projeto && (
              <details className="o3d-secao" open={!orcMod}>
                <summary>Custo por tarefa do cronograma</summary>
                <AbaOrcamentoTarefas projeto={projeto} custos={custos} base={data.cronograma.linhaDeBase} vista={tarefaVista} ver={(uid) => { setTarefaVista(uid); setItemVisto(null) }} goto={goto} />
              </details>
            )}
            {!projeto && !orcMod && <AbaOrcamento orc={orc} escolhido={pavEscolhido} escolher={setPavEscolhido} goto={goto} />}
          </>
        )}
        {aba === 'cronograma' && ganttAtiv && <AtividadeSelecionada linha={ganttAtiv.linhas.find((x) => x.uid === uidAtivo)} grupo={ganttAtiv.grupo} dia={diaAtiv} pecas={ligacoes.find((l) => l.uid === uidAtivo)?.pecas.length ?? 0} pintura={pinturaCrono} />}
        {aba === 'cronograma' && projeto && <TarefasParaLigar projeto={projetoMarcado} ligacoes={ligacoes} pesos={Object.fromEntries((execVista?.tarefas ?? []).map((x) => [x.uid, x.pesoObra]))} tarefaFixa={tarefaFixa} ligar={(uid) => { setSel(null); setModoSel(false); setTarefaFixa(uid) }} />}
        {aba === 'cronograma' && <LigarAoCronograma aoLigar={marcarTarefa} mudarDeTarefa={(uid, fora) => abrirGrupo(sel.id, 'mover', uid, fora)} key={`${elemento?.guid ?? ''}-${andar}`} elemento={elemento?.guid ? elemento : null} selecao={[...selecionados].map((id) => porId[id]).filter((e) => e?.guid)} andar={andar} nomePav={nomePav} modelo={data.modelo} projeto={projeto} ligacoes={ligacoes} nomeTarefa={nomeTarefa} hoje={hoje} carga={carga} escolherPecas={(uid) => { setSel(null); setModoSel(false); setTarefaFixa(uid) }} mostrarEtapa={setEtapaVista} limparSelecao={() => { setSelecionados(new Set()); setModoSel(false) }} />}
        {aba === 'cronograma' && projeto && <ExportarCronograma projeto={projeto} nomeObra={nomeObra} hoje={hoje} execProj={execProj} carga={carga} />}
        {aba === 'cronograma' && (projeto
          ? <AbaCronogramaProject contagem={contagemAvanco} pecaTocada={elemento?.guid ? {
              elemento, nomePav: nomePav[elemento.pavimentoId], planejado: pecas[elemento.id] ?? null, inicioReal: inicioReal[elemento.id] ?? null, fimReal: fimReal[elemento.id] ?? null,
              situacao: situacaoAvanco(elemento),
              tarefas: tarefasDaPeca(ligacoes, elemento.id).map((uid) => ({ uid, nome: nomeTarefa[uid] ?? '', tarefa: projetoMarcado.tarefas.find((x) => x.uid === uid), peso: pesoNaTarefa({ ligacoes, elementos: data.modelo.elementos, precos: data.precos, custoPeca, uid, id: elemento.id }) })),
            } : null} execProj={projVista} hoje={hoje} tocando={tocando} simular={simular} curva={curva} projeto={projeto} soEstas={soIntegradas ? uidsIntegradas : null} custos={custos} base={data.cronograma.linhaDeBase} semanas={semanas} data={dataProj} setData={setDataEscolhida} custo={custoAteData(data.modelo.elementos, pecas, data.precos, dataProj, custoPeca)} total={orcMod?.total ?? orc.total} />
          : <AbaCronograma orc={orc} meses={meses} mes={mes} setMes={setMes} irParaArquivos={() => setAba('ifc')} />)}
      </section>
      )}
      {fichaAberta && sel && !tarefaFixa && !itemFixo && (
        <FichaDaPeca key={sel.id} pecasApp={data.pecasApp} funcionarios={data.funcionarios} execucoes={data.execucoes} sel={sel} elemento={elemento} modelo={data.modelo} precos={data.precos} nomePav={nomePav} projeto={projeto} ligacoes={ligacoes} orcamento={data.orcamentoModelo}
          manual={Boolean(elemento?.guid && data.cronograma?.pecas[elemento.guid])} nomeTarefa={nomeTarefa} hoje={hoje} carga={carga}
          fixar={(uid) => { setTarefaFixa(uid); setFichaAberta(false) }} aoFechar={() => setFichaAberta(false)} />
      )}
      {importando && <ImportarPlanilha modelo={data.modelo} carga={carga} aoFechar={() => setImportando(false)} />}
      {conferindo && projeto && <ConferirLigacao projeto={projeto} ligacoes={ligacoes} modelo={data.modelo} ajustar={carga.ajustar} aoFechar={() => setConferindo(false)} />}
    </div>
  )
}

const COR_DESVIO = { adiantada: SITUACOES.concluido.cor, no_prazo: SITUACOES.andamento.cor, atrasada: SITUACOES.atrasado.cor }
const NOME_DESVIO = { adiantada: 'Adiantada', no_prazo: 'No prazo', atrasada: 'Atrasada' }
const pctTexto = (v) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`

// Duas barras: o que o cronograma mandava ter feito (projetado) e o que foi feito (executado).
function BarrasEP({ projetado, executado }) {
  return (
    <div className="ep-barras" aria-hidden="true">
      <div className="ep-barra projetado"><span style={{ width: `${Math.min(100, projetado)}%` }} /></div>
      <div className="ep-barra executado"><span style={{ width: `${Math.min(100, executado ?? 0)}%` }} /></div>
    </div>
  )
}

function LinhaEP({ x }) {
  return (
    <div className="ep-linha">
      <div className="ep-topo">
        <span><b>{x.nome}</b><small>{x.acima?.length ? `${x.acima.join(' › ')} · ` : ''}Previsto {formatarData(x.inicio)} a {formatarData(x.fim)}{x.inicioReal ? ` · Real ${formatarData(x.inicioReal)} a ${x.fimReal ? formatarData(x.fimReal) : 'em andamento'}` : ''}</small></span>
        {x.situacao ? <span className="ep-selo" style={{ color: COR_DESVIO[x.situacao] }}>{NOME_DESVIO[x.situacao]}</span> : <span className="ep-selo">sem peça</span>}
      </div>
      <BarrasEP projetado={x.projetado} executado={x.executado} />
      <small className="sub" style={{ margin: 0 }}>Projetado {pctTexto(x.projetado)} · Executado {x.executado == null ? '—' : `${pctTexto(x.executado)} (${x.feitas} de ${x.pecas} ${x.pecas === 1 ? 'peça' : 'peças'})`}</small>
    </div>
  )
}

// O cronograma do Project, tarefa por tarefa: tocar numa tarefa liga peças a ela tocando no 3D
// (as peças dela ficam verdes; tocar põe ou tira). Os resumos aparecem como títulos.
function TarefasParaLigar({ projeto, ligacoes, pesos = {}, tarefaFixa, ligar }) {
  const [busca, setBusca] = useState('')
  const [aberta, setAberta] = useState(false) // fechada: com centenas de tarefas, desenhar a lista deixava a aba lenta
  const nPecas = Object.fromEntries(ligacoes.map((l) => [l.uid, l.pecas.length]))
  const termo = busca.trim().toLowerCase()
  const lista = projeto.tarefas.filter((x) => !termo || [...x.acima, x.nome].join(' ').toLowerCase().includes(termo))
  const folhas = projeto.tarefas.filter((x) => !x.resumo && !x.marco)
  return (
    <details className="o3d-secao" open={aberta} onToggle={(e) => setAberta(e.currentTarget.open)} style={{ marginTop: 8 }}>
      <summary>Tarefas do cronograma · {folhas.length}</summary>
      {aberta && <>
      <p className="sub" style={{ margin: '0 0 8px' }}>Toque numa tarefa e depois nas peças do 3D para ligar ou desligar. O "% feito" sobe sozinho conforme as peças são marcadas como concluídas no Acompanhamento (pelo custo de cada peça; sem orçamento, por peça).</p>
      {projeto.tarefas.length > 12 && <input className="o3d-busca" type="search" placeholder="Procurar tarefa" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Procurar tarefa" />}
      <div className="o3d-tarefas-ligar">
        {lista.map((x) => x.resumo
          ? <p key={x.uid} className="o3d-grupo" style={{ paddingLeft: x.acima.length * 12 }}>{x.nome}</p>
          : (
            <button key={x.uid} className="o3d-linha" aria-pressed={tarefaFixa === x.uid} disabled={x.marco} style={{ paddingLeft: 8 + x.acima.length * 12 }}
              onClick={() => ligar(tarefaFixa === x.uid ? null : x.uid)}>
              <span>{x.nome}<small>{x.inicio ? `${formatarData(x.inicio)} a ${formatarData(x.fim)}` : 'sem data'} · {x.pct ?? 0}% feito{pesos[x.uid] != null ? ` · vale ${String(pesos[x.uid]).replace('.', ',')}% da obra` : ''}</small></span>
              <b className={nPecas[x.uid] ? '' : 'o3d-sem-peca'}>{tarefaFixa === x.uid ? 'ligando…' : nPecas[x.uid] ? `${nPecas[x.uid]} ${nPecas[x.uid] === 1 ? 'peça' : 'peças'}` : 'sem peça'}</b>
            </button>
          ))}
        {lista.length === 0 && <p className="sub">Nenhuma tarefa com esse nome.</p>}
      </div>
      </>}
    </details>
  )
}

// Gantt planejado × real: a barra de cima é o plano (com a parte executada preenchida), a de baixo
// o real (do início marcado ao término ou até hoje), na cor da situação. Atualiza ao marcar peças.
const fmtPct = (v) => (v == null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`)
function GanttPlanejadoReal({ ep, hoje }) {
  const [soEmJogo, setSoEmJogo] = useState(true)
  const resumo = resumoDoGantt(ep.obra)
  const tarefas = soEmJogo ? ep.tarefas.filter((x) => x.pecas > 0 && (x.projetado > 0 || x.inicioReal)) : ep.tarefas
  const g = linhasDoGantt(tarefas, hoje)
  const corReal = (l) => (l.fimReal ? CORES_4D.concluida : l.atraso > 5 ? CORES_4D.atrasada : CORES_4D.andamento)
  return (
    <div className="gantt">
      <p className="rotulo" style={{ margin: '0 0 6px' }}>Planejado × real · até {formatarData(hoje)}</p>
      <div className="gantt-resumo">
        <div><small>Evolução da obra</small><b>{fmtPct(resumo.evolucao)}</b></div>
        <div><small>Previsto até hoje</small><b>{fmtPct(resumo.previsto)}</b></div>
        <div><small>Atraso</small><b style={{ color: resumo.atraso > 0 ? CORES_4D.atrasada : CORES_4D.concluida }}>{resumo.atraso > 0 ? `${resumo.atraso.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} pts` : 'sem atraso'}</b></div>
      </div>
      <div className="gantt-topo">
        <label className="o3d-andar-op"><input type="checkbox" checked={soEmJogo} onChange={(e) => setSoEmJogo(e.target.checked)} />Só tarefas que já deviam ter começado</label>
        <span className="gantt-legenda"><i className="gl-plano" />planejado <i style={{ background: CORES_4D.andamento }} />real <i style={{ background: CORES_4D.concluida }} />concluída <i style={{ background: CORES_4D.atrasada }} />atrasada</span>
      </div>
      {g.linhas.length === 0 ? <p className="sub">Nenhuma tarefa com peça ligada {soEmJogo ? 'que já devia ter começado' : ''}.</p> : (
        <div className="gantt-corpo">
          <div className="gantt-regua">{g.meses.map((m) => <span key={m.data} style={{ left: `${m.esq}%` }}>{formatarMes(m.data.slice(0, 7))}</span>)}</div>
          {g.linhas.map((l) => (
            <div key={l.uid} className="gantt-linha">
              <div className="gantt-nome">
                <span title={[...l.acima, l.nome].join(' › ')}>{l.acima.length ? <small style={{ color: "var(--tinta-2)" }}>{l.acima.at(-1)} › </small> : null}{l.nome}</span>
                <small>{fmtPct(l.evolucao)}{l.atraso > 0 ? <b style={{ color: CORES_4D.atrasada }}> · atraso {fmtPct(l.atraso)}</b> : l.evolucao != null ? ' · em dia' : ''}</small>
              </div>
              <div className="gantt-trilho" title={`Plano ${formatarData(l.inicio)} a ${formatarData(l.fim)}${l.inicioReal ? ` · real ${formatarData(l.inicioReal)} a ${l.fimReal ? formatarData(l.fimReal) : 'hoje'}` : ' · não começou'}`}>
                <div className="gantt-hoje" style={{ left: `${g.hojePct}%` }} />
                <div className="gantt-plano" style={{ left: `${l.plano.esq}%`, width: `${l.plano.larg}%` }}><span style={{ width: `${Math.min(100, l.evolucao ?? 0)}%` }} /></div>
                {l.real && <div className="gantt-real" style={{ left: `${l.real.esq}%`, width: `${l.real.larg}%`, background: corReal(l) }} />}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Executado × projetado até hoje: a obra toda e as tarefas que já deviam ter começado ou começaram.
function ExecutadoProjetado({ ep, hoje }) {
  const { obra, tarefas } = ep
  const emJogo = tarefas.filter((x) => x.projetado > 0 || x.executado > 0 || x.inicioReal)
  const [todas, setTodas] = useState(false)
  const lista = todas ? emJogo : emJogo.slice(0, 12)
  return (
    <div style={{ marginTop: 14 }}>
      <p className="rotulo" style={{ margin: '0 0 6px' }}>Executado × projetado · até {formatarData(hoje)}</p>
      <ul className="o3d-contagem" style={{ marginTop: 0 }}>
        <li><i className="ep-ponto projetado" />Projetado<b>{pctTexto(obra.projetado)}</b></li>
        <li><i className="ep-ponto executado" />Executado<b>{pctTexto(obra.executado)}</b></li>
      </ul>
      <BarrasEP projetado={obra.projetado} executado={obra.executado} />
      <p className="sub" style={{ margin: '6px 0 0' }}>Obra <b style={{ color: COR_DESVIO[obra.situacao] }}>{NOME_DESVIO[obra.situacao].toLowerCase()}</b>: {obra.desvio > 0 ? '+' : ''}{obra.desvio.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} pontos. Pesado pelo custo das peças; executado = peça com término marcado.</p>
      <p className="rotulo" style={{ margin: '16px 0 4px' }}>Por tarefa · {emJogo.length}</p>
      {emJogo.length === 0 && <p className="sub" style={{ marginTop: 0 }}>Nenhuma tarefa devia ter começado até hoje.</p>}
      {lista.map((x) => <LinhaEP key={x.uid} x={x} />)}
      {emJogo.length > lista.length && <button className="link" onClick={() => setTodas(true)}>Ver as {emJogo.length} tarefas</button>}
    </div>
  )
}



// Importar a planilha orçamentária da empresa (CSV ou colada do Excel): o app acha as colunas,
// mostra os itens e as peças que cada um vai pegar (pelo tipo e pavimento na descrição), e importa.
function ImportarPlanilha({ modelo, carga, aoFechar }) {
  const [texto, setTexto] = useState('')
  const [ligar, setLigar] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const linhas = texto.trim() ? lerPlanilha(texto) : []
  const det = linhas.length ? detectarColunas(linhas) : null
  const { itens, fora } = det ? itensDaPlanilha(linhas, det) : { itens: [], fora: [] }
  const sugestao = itens.length ? sugerirLigacoes(itens, modelo) : {}
  const nomeTipo = (d) => TIPOS[tipoDaDescricao(d)]?.nome
  async function escolher(e) {
    const a = e.target.files?.[0]
    e.target.value = ''
    if (!a) return
    if (/\.xlsx?$/i.test(a.name)) return carga.avisar('No Excel, use Arquivo → Salvar como → CSV (separado por ponto e vírgula), ou selecione as células e cole aqui.')
    setTexto(await a.text())
  }
  async function importar() {
    if (salvando) return
    setSalvando(true)
    const r = await carga.importarPlanilha(itens, { ligacoes: ligar ? sugestao : {} })
    setSalvando(false)
    if (!r.erro) aoFechar()
  }
  return (
    <Folha titulo="Importar planilha do orçamento" aoFechar={aoFechar}>
      <p className="sub" style={{ marginTop: 0 }}>Escolha o arquivo <b>CSV</b> da planilha ou, no Excel, selecione as linhas (com o cabeçalho) e cole aqui. O app precisa das colunas <b>Descrição</b> e <b>Unidade</b>; usa também Código, Quantidade, Material, Mão de obra ou Preço unitário.</p>
      <label className="btn leve arquivo"><input type="file" accept=".csv,.txt,.xlsx,.xls" onChange={escolher} />Escolher arquivo CSV</label>
      <label className="gv-campo" style={{ marginTop: 10 }}>Ou cole aqui as células do Excel
        <textarea rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={'Código\tDescrição\tUnidade\tQuantidade\tMaterial\tMão de obra'} style={{ width: '100%' }} />
      </label>
      {texto.trim() && !det && <p className="erro-campo" role="alert">Não achei as colunas Descrição e Unidade. Confira se o cabeçalho foi junto.</p>}
      {det && (
        <>
          <p className="rotulo" style={{ margin: '14px 0 6px' }}>{itens.length} {itens.length === 1 ? 'item' : 'itens'} na planilha</p>
          <div className="o3d-lista" style={{ marginTop: 0 }}>
            {itens.map((it, i) => (
              <div key={i} className="o3d-linha">
                <span>{it.codigo ? `${it.codigo} · ` : ''}{it.descricao}
                  <small>{it.unidade} · material {formatarPreco(it.material)} + mão de obra {formatarPreco(it.maoDeObra)}{it.quantidadePlanilha != null ? ` · planilha ${it.quantidadePlanilha.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${it.unidade}` : ''}</small></span>
                <b className={sugestao[i]?.length ? '' : 'sub'} style={{ margin: 0 }}>{sugestao[i]?.length ? `→ ${sugestao[i].length} ${nomeTipo(it.descricao)?.toLowerCase() ?? 'peças'}` : 'sem peça'}</b>
              </div>
            ))}
          </div>
          {fora.length > 0 && <p className="sub">Ficaram de fora {fora.length} {fora.length === 1 ? 'linha' : 'linhas'} com unidade que o app não usa ({[...new Set(fora.map((x) => x.unidade))].join(', ')}): {fora.slice(0, 3).map((x) => x.descricao).join('; ')}{fora.length > 3 ? '…' : ''}</p>}
          <label className="marcar-linha"><input type="checkbox" checked={ligar} onChange={(e) => setLigar(e.target.checked)} />Ligar cada item às peças sugeridas (pelo tipo e pelo pavimento escrito na descrição)</label>
          <p className="sub">Item que já existe (mesmo serviço e unidade) tem os preços atualizados, sem duplicar. Os "sem peça" você liga depois: toque no item e em <b>Ligar peças tocando no 3D</b>.</p>
          <button className="btn largo" disabled={salvando || !itens.length} onClick={importar}>{salvando ? 'Importando…' : `Importar ${itens.length} ${itens.length === 1 ? 'item' : 'itens'}`}</button>
        </>
      )}
    </Folha>
  )
}

// Integração começando pela peça: toca no elemento, escolhe a tarefa do cronograma e liga
// (também as peças iguais do andar). A ligação vale em todas as abas.
// A peça tocada no cronograma: situação na data, datas previstas e reais, e quanto ela
// representa de cada tarefa (pelo custo; sem orçamento, pela quantidade de peças).
function PecaNoCronograma({ p, data }) {
  const info = SITUACOES_AVANCO[p.situacao]
  return (
    <div className="o3d-prazo" style={{ marginTop: 14 }}>
      <p className="rotulo" style={{ margin: '10px 0 6px' }}>Peça tocada</p>
      <p style={{ margin: '0 0 6px' }}><b>{TIPOS[p.elemento.tipo]?.nome ?? p.elemento.tipo} · {p.elemento.nome || 'sem nome'}</b>{p.nomePav ? ` · ${p.nomePav}` : ''}</p>
      <ul className="o3d-contagem" style={{ marginTop: 0 }}>
        <li><i style={{ background: info.cor ?? '#C3C9CC' }} />Em {formatarData(data)}<b>{info.nome}</b></li>
        <li>Previsto<b>{p.planejado ? `${formatarData(p.planejado.inicio)} a ${formatarData(p.planejado.fim)}` : 'sem tarefa'}</b></li>
        <li>Real<b>{p.inicioReal ? `${formatarData(p.inicioReal)} a ${p.fimReal ? formatarData(p.fimReal) : 'em andamento'}` : p.fimReal ? `terminou ${formatarData(p.fimReal)}` : 'não começou'}</b></li>
        {p.tarefas.map((x) => (
          <li key={x.uid}>{x.nome}<b>{x.peso ? `${x.peso.pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% da tarefa` : '—'}</b></li>
        ))}
      </ul>
      {p.tarefas.length > 0 && <p className="sub" style={{ margin: '4px 0 0' }}>{p.tarefas[0].peso?.base === 'custo' ? `Pelo custo: ${formatarReais(p.tarefas[0].peso.custo)} desta peça no total da tarefa (${p.tarefas[0].peso.pecas} peças).` : `Sem orçamento: cada uma das ${p.tarefas[0].peso?.pecas ?? 0} peças vale o mesmo.`}</p>}
    </div>
  )
}

// Aba IFC: tudo o que o IFC traz da peça tocada — identificação, quantidades (convertidas para
// m, m², m³ e kg) e propriedades (Psets da peça e do tipo), com os valores editáveis no app.
// Por que uma peça do 3D não entra no 4D/5D (completa a frase "Esta peça (IfcPipeSegment) …").
const porQueNaoEntra = (modelo, id) => (modelo.modelos?.find((m) => m.id === modeloDaPeca(id))?.soVer
  ? 'é de outra disciplina, aberta só para ver no 3D' : 'ainda não entra no 4D/5D: o app não reconhece o tipo dela')

function PropriedadesIfc({ sel, elemento, modelo, nomePav, edicoes, carga }) {
  if (!sel) return <p className="sub" style={{ marginTop: 14 }}>Toque numa peça do 3D para ver todas as propriedades e quantidades dela no IFC.</p>
  const params = parametrosDoElemento(modelo.parametros?.[sel.id])
  const arquivo = modelo.modelos?.find((m) => m.id === modeloDaPeca(sel.id))?.arquivo ?? modelo.arquivo
  const medida = (v, un) => (Number.isFinite(v) ? `${v.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${un}` : '—')
  const nQtd = params?.conjuntos.filter((c) => c.origem === 'quantidades').reduce((s, c) => s + c.itens.length, 0) ?? 0
  const nProp = params?.conjuntos.filter((c) => c.origem !== 'quantidades').reduce((s, c) => s + c.itens.length, 0) ?? 0
  return (
    <>
      <p className="rotulo" style={{ margin: '14px 0 6px' }}>Peça no IFC</p>
      <ul className="o3d-contagem" style={{ marginTop: 0 }}>
        <li>Classe IFC<b>{elemento?.classe ?? sel.info?.classe ?? '—'}</b></li>
        <li>Nome<b>{elemento?.nome || sel.info?.nome || '—'}</b></li>
        <li>No app<b>{elemento ? TIPOS[elemento.tipo]?.nome ?? elemento.tipo : 'não entra no 4D/5D'}</b></li>
        <li>Pavimento<b>{nomePav[elemento?.pavimentoId ?? modelo.referencias?.[sel.id]] ?? '—'}</b></li>
        <li>Arquivo<b style={{ overflowWrap: 'anywhere' }}>{arquivo}</b></li>
        <li>GlobalId<b className="o3d-guid">{elemento?.guid ?? '—'}</b></li>
      </ul>
      {elemento && (
        <>
          <p className="rotulo" style={{ margin: '14px 0 6px' }}>Quantidades usadas no 4D/5D</p>
          <ul className="o3d-contagem" style={{ marginTop: 0 }}>
            <li>Volume<b>{medida(elemento.volume, 'm³')}</b></li>
            <li>Área<b>{medida(elemento.area, 'm²')}</b></li>
            <li>Comprimento<b>{medida(elemento.comprimento, 'm')}</b></li>
          </ul>
        </>
      )}
      <p className="sub" style={{ margin: '10px 0 0' }}>{nQtd} {nQtd === 1 ? 'quantidade' : 'quantidades'} e {nProp} {nProp === 1 ? 'propriedade' : 'propriedades'} no IFC{params?.tipo ? ` · tipo ${params.tipo}` : ''}.</p>
      <ParametrosEditaveis params={params} edicoes={edicoes} guid={elemento?.guid ?? null} carga={carga} abertos />
    </>
  )
}

// Montar o cronograma por andar: escolhido o andar em cima do 3D, cada etapa (Estrutura,
// Alvenaria, Esquadrias…) vira a tarefa "Etapa · Andar" com as peças dela, ou entra numa tarefa
// que já existe no cronograma. Padrão (pedido do dono, 07/12): uma peça por vez — a tarefa fica
// escolhida e cada toque no 3D põe ou tira a peça; "todas as peças da etapa" só marcando.
// Camadas do IFC (pedido do dono, 10/12): por tipo de peça, Preenchida, Grade (só as arestas) ou Oculta.
// Peça em grade continua respondendo ao toque. camadas: tipo → 'grade' | 'oculta' (sem chave = preenchida).
// Caminhar (pedido do dono, 10/12): as setas da tela fazem o mesmo que o teclado (para o celular).
function CaminharNaTela({ tecla }) {
  const seta = (nome, rotulo, titulo) => (
    <button type="button" aria-label={titulo} onPointerDown={(e) => { e.preventDefault(); tecla(nome, true) }} onPointerUp={() => tecla(nome, false)} onPointerLeave={() => tecla(nome, false)}>{rotulo}</button>
  )
  return (
    <>
      <div className="o3d-setas" role="group" aria-label="Andar">
        <span />{seta('frente', '▲', 'Andar para a frente')}{seta('sobe', '⇡', 'Subir')}
        {seta('esq', '◀', 'Andar para a esquerda')}{seta('tras', '▼', 'Andar para trás')}{seta('dir', '▶', 'Andar para a direita')}
        <span /><span />{seta('desce', '⇣', 'Descer')}
      </div>
      <p className="o3d-dica">W A S D ou setas andam · arraste para olhar · Shift corre · Q / E descem e sobem · Esc sai</p>
    </>
  )
}

const MODOS_CAMADA = [['', 'Preenchida'], ['grade', 'Grade'], ['oculta', 'Oculta']]
function PainelCamadas({ disciplinas, carga, elementos, semTipo, camadas, mudar, fechar, incompatibilidades }) {
  const conta = {}
  for (const e of elementos) conta[e.tipo ?? ''] = (conta[e.tipo ?? ''] ?? 0) + 1
  if (semTipo) conta[''] = (conta[''] ?? 0) + semTipo
  const tipos = Object.keys(conta).sort((a, b) => (a === '') - (b === '') || (TIPOS[a]?.nome ?? a).localeCompare(TIPOS[b]?.nome ?? b))
  const chaves = [...tipos, ...disciplinas.map((m) => `ifc:${m.id}`)]
  const por = (tipo, modo) => { const n = { ...camadas }; if (modo) n[tipo] = modo; else delete n[tipo]; mudar(n) }
  const todas = (modo) => mudar(modo ? Object.fromEntries(chaves.map((t) => [t, modo])) : {})
  const linha = (rotulo, atual, escolher, chave) => (
    <div key={chave} className="o3d-camada">
      <span>{rotulo}</span>
      <div className="segmentado" role="radiogroup" aria-label={`Camada ${chave}`}>
        {MODOS_CAMADA.map(([m, nome]) => <button key={m} role="radio" aria-checked={atual === m} onClick={() => escolher(m)}>{nome}</button>)}
      </div>
    </div>
  )
  const igual = chaves.every((t) => (camadas[t] ?? '') === (camadas[chaves[0]] ?? '')) ? camadas[chaves[0]] ?? '' : null
  return (
    <div className="o3d-camadas" role="dialog" aria-label="Camadas do IFC">
      <div className="o3d-camada" style={{ borderBottom: '1px solid var(--linha)', paddingBottom: 6 }}>
        <b>Camadas do IFC</b>
        <button className="link" onClick={fechar}>Fechar</button>
      </div>
      {disciplinas.length > 0 && <b>Outras disciplinas (só para ver no 3D)</b>}
      {disciplinas.map((m) => linha(<>{DISCIPLINAS[m.disciplina]} <small className="sub">{m.arquivo}</small></>, camadas[`ifc:${m.id}`] ?? '', (x) => por(`ifc:${m.id}`, x), m.arquivo))}
      <AbrirDisciplina carga={carga} />
      {incompatibilidades && <button className="btn leve" style={{ justifySelf: 'start' }} onClick={incompatibilidades}>Detectar incompatibilidades entre as disciplinas</button>}
      {linha(<b>Todas</b>, igual, todas, 'todas')}
      {tipos.map((t) => linha(<>{t ? TIPOS[t]?.nome ?? t : 'Sem tipo (instalações e outros)'} <small className="sub">{conta[t]}</small></>, camadas[t] ?? '', (m) => por(t, m), t || 'sem tipo'))}
    </div>
  )
}

// Ligar ao cronograma numa forma só (pedido do dono, 10/12: eram duas caixas, "Ligar esta peça" e "Etapa no andar").
// 1 quais peças (esta peça, as iguais do andar, uma ou várias etapas do andar ou escolher no 3D uma a uma) → 2 a tarefa (que já
// existe ou nova, com datas) → um botão. "Desligar" tira do cronograma as peças escolhidas que já estão ligadas.
function LigarAoCronograma({ mudarDeTarefa, elemento, selecao = [], andar: andarDaBarra, nomePav, modelo, projeto, ligacoes, nomeTarefa, hoje, carga, escolherPecas, mostrarEtapa, limparSelecao, aoLigar, verNoCronograma = null }) {
  const andar = elemento?.pavimentoId || andarDaBarra || selecao[0]?.pavimentoId // a barra sem andar vem ''
  const nomeAndar = nomePav[andar] ?? 'andar'
  const etapas = andar ? etapasDoAndar(modelo.elementos, andar) : []
  const iguais = elemento ? modelo.elementos.filter((e) => e.guid && e.tipo === elemento.tipo && e.pavimentoId === elemento.pavimentoId) : []
  const tarefas = (projeto?.tarefas ?? []).filter((x) => !x.resumo && !x.marco && x.inicio)
  const [quais, setQuais] = useState(selecao.length ? 'selecionadas' : elemento ? 'peca' : 'etapa')
  // peças selecionadas no 3D (pedido do dono, 11/12): ao selecionar, a opção passa a ser elas; sem seleção, volta ao padrão
  const nSel = selecao.length
  const temSel = nSel > 0, temPeca = !!elemento
  useEffect(() => { setQuais((q) => (temSel ? 'selecionadas' : q === 'selecionadas' ? (temPeca ? 'peca' : 'etapa') : q)) }, [temSel, temPeca])
  const [tiposMarcados, setTiposMarcados] = useState([]) // várias etapas de uma vez (pedido do dono, 15/12)
  const [modo, setModo] = useState(tarefas.length ? 'existente' : 'nova')
  const [uids, setUids] = useState([]) // várias tarefas de uma vez (pedido do dono, 10/12)
  const [filtro, setFiltro] = useState('')
  const [inicio, setInicio] = useState(hoje)
  const [fim, setFim] = useState(somarDias(hoje, 13))
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const [confirmarDesligar, setConfirmarDesligar] = useState(false)
  const [ligada, setLigada] = useState(null) // { uid, nome, n } da última integração: o atalho para vê-la no Cronograma
  const alvo = quais === 'selecionadas' ? selecao : quais === 'peca' ? (elemento ? [elemento] : []) : quais === 'iguais' ? iguais : quais === 'etapa' ? pecasDosTiposNoAndar(modelo.elementos, andar, tiposMarcados) : []
  const idsAlvo = alvo.map((e) => e.id).join(',')
  useEffect(() => { // as peças escolhidas acendem no 3D: laranja ligada, vermelho ainda não
    mostrarEtapa(idsAlvo ? new Set(idsAlvo.split(',')) : null)
    return () => mostrarEtapa(null)
  }, [idsAlvo, mostrarEtapa])
  if (!elemento && !andar && !nSel) return <p className="sub" style={{ marginTop: 14 }}>Para ligar ao cronograma, toque numa peça no 3D, selecione várias (arraste com o botão esquerdo ou Ctrl + clique) ou escolha o <b>Andar</b> em cima do 3D.</p>
  const integradas = alvo.filter((e) => tarefasDaPeca(ligacoes, e.id).length > 0)
  const nomeNovo = quais === 'etapa' ? nomeDasEtapas(etapas, tiposMarcados, nomeAndar) : quais === 'selecionadas' ? `Peças selecionadas · ${nomeAndar}` : `${TIPOS[elemento?.tipo]?.nome ?? 'Serviço'} · ${nomeAndar}`
  const visiveis = filtro.trim() ? tarefas.filter((x) => semAcento(nomeTarefa[x.uid] ?? x.nome).includes(semAcento(filtro)) || uids.includes(x.uid)) : tarefas
  const jaEmTodas = new Set(alvo.length ? tarefasDaPeca(ligacoes, alvo[0].id).filter((u) => alvo.every((e) => tarefasDaPeca(ligacoes, e.id).includes(u))) : [])
  const nomes = uids.map((u) => nomeTarefa[u] ?? u).join(', ')
  async function ligar() {
    setErro(null)
    if (modo === 'existente' && !uids.length) return setErro('Marque pelo menos uma tarefa do cronograma.')
    if (modo === 'existente' && quais === 'escolher' && uids.length > 1) return setErro('Para escolher as peças no 3D, marque uma tarefa só.')
    if (modo === 'nova') { const e = validarExecucaoPeca({ inicio, fim }); if (e) return setErro(e === 'Escolha a data de início.' ? e : 'O término não pode ser antes do início.') }
    if (quais !== 'escolher' && !alvo.length) return setErro(quais === 'etapa' ? 'Marque pelo menos uma etapa do andar.' : 'Nenhuma peça para ligar.')
    setSalvando(true)
    if (modo === 'existente') {
      if (quais === 'escolher') escolherPecas(uids[0])
      else { const r = await carga.ligarPecasATarefa(alvo.map((e) => ({ guid: e.guid, atuais: tarefasDaPeca(ligacoes, e.id) })), uids, nomes); if (!r?.erro) { setUids([]); setLigada({ uid: uids[0], nome: nomeTarefa[uids[0]] ?? '', n: alvo.length }); if (quais === 'selecionadas') limparSelecao(); aoLigar(uids[0]) } } // tira a seleção branca: as integradas aparecem em laranja
    } else {
      const r = await carga.agendar(quais === 'escolher' ? [] : alvo.map((x) => x.guid), { grupo: nomeAndar, nome: nomeNovo, inicio, fim })
      if (quais === 'selecionadas' && !r?.erro) limparSelecao()
      if (quais !== 'escolher' && r?.data?.uid) { setLigada({ uid: r.data.uid, nome: nomeNovo, n: alvo.length }); aoLigar(r.data.uid) }
      if (quais === 'escolher' && r?.data?.uid) escolherPecas(r.data.uid)
    }
    setSalvando(false)
  }
  const opc = (id, rotulo, mostrar = true) => mostrar && <label key={id} className="marcar-linha"><input type="radio" name="quais-pecas" checked={quais === id} onChange={() => { setQuais(id); setConfirmarDesligar(false) }} />{rotulo}</label>
  return (
    <div className="o3d-prazo" style={{ marginTop: 14 }}>
      <p className="rotulo" style={{ margin: '10px 0 6px' }}>Ligar ao cronograma</p>
      {elemento && <p className="sub" style={{ margin: '0 0 6px' }}><b>{TIPOS[elemento.tipo]?.nome ?? elemento.tipo} · {elemento.nome || 'sem nome'}</b> · {nomeAndar} — {tarefasDaPeca(ligacoes, elemento.id).length ? <>ligada a <b>{tarefasDaPeca(ligacoes, elemento.id).map((u) => nomeTarefa[u]).filter(Boolean).join(', ')}</b></> : 'ainda sem tarefa'}</p>}
      {elemento && tarefasDaPeca(ligacoes, elemento.id).length > 0 && ( // integrou na tarefa errada: leva todas as peças dela, sem selecionar de novo
        <div className="gi-corrigir">
          <p><b>Integrou na tarefa errada?</b> Leve todas as peças de uma vez para a tarefa certa, sem selecionar de novo.</p>
          {tarefasDaPeca(ligacoes, elemento.id).map((u) => {
            const ids = new Set(ligacoes.find((l) => l.uid === u).pecas)
            const todas = modelo.elementos.filter((e) => e.guid && ids.has(e.id))
            const deOutroAndar = todas.filter((e) => e.pavimentoId !== elemento.pavimentoId).map((e) => e.guid) // a tarefa pode ter as certas de um andar e as erradas de outro
            const qual = tarefasDaPeca(ligacoes, elemento.id).length > 1 ? ` (${nomeTarefa[u]})` : ''
            const botao = (n, onde, fora) => <button key={`${u}${onde}`} className={`btn${fora.length || !deOutroAndar.length ? '' : ' leve'}`} onClick={() => mudarDeTarefa(u, fora)}>{n === 1 ? 'Mudar a peça' : `Mudar as ${n} peças`}{onde} de tarefa{qual}</button>
            return deOutroAndar.length ? [botao(todas.length - deOutroAndar.length, ` do ${nomePav[elemento.pavimentoId] ?? 'mesmo andar'}`, deOutroAndar), botao(todas.length, ' de todos os andares', [])] : botao(todas.length, '', [])
          })}
        </div>
      )}
      <p className="sub" style={{ margin: '4px 0 2px' }}><b>1 · Quais peças</b></p>
      {opc('selecionadas', `As ${nSel} ${nSel === 1 ? 'peça selecionada' : 'peças selecionadas'} no 3D`, nSel > 0)}
      {opc('peca', 'Só esta peça', !!elemento)}
      {opc('iguais', `As ${iguais.length} peças iguais do ${nomeAndar}`, iguais.length > 1)}
      {opc('etapa', `Etapas do ${nomeAndar} (marque uma ou várias)`, etapas.length > 0)}
      {quais === 'etapa' && (
        <div role="group" aria-label="Etapas do andar" style={{ marginLeft: 26 }}>
          {[...etapas].sort((a, b) => (b.id === 'todas') - (a.id === 'todas')).map((x) => (
            <label key={x.id} className="marcar-linha"><input type="checkbox" checked={etapaMarcada(x, tiposMarcados)} onChange={() => { setTiposMarcados(alternarEtapa(x, tiposMarcados)); setConfirmarDesligar(false); setErro(null) }} />{x.nome} <small>({x.pecas} {x.pecas === 1 ? 'peça' : 'peças'})</small></label>
          ))}
        </div>
      )}
      {opc('escolher', 'Escolher no 3D, uma a uma (depois de escolher a tarefa)')}
      {quais !== 'escolher' && <p className="sub" style={{ margin: '4px 0 0' }}>{alvo.length} {alvo.length === 1 ? 'peça' : 'peças'} · no 3D, laranja já ligada ao cronograma, vermelho ainda não ({integradas.length} {integradas.length === 1 ? 'ligada' : 'ligadas'}).</p>}
      <p className="sub" style={{ margin: '10px 0 2px' }}><b>2 · Tarefa</b></p>
      <div className="segmentado o3d-modo-etapa" role="tablist" aria-label="Tarefa">
        <button role="tab" aria-selected={modo === 'existente'} disabled={!tarefas.length} onClick={() => setModo('existente')}>Tarefa que já existe</button>
        <button role="tab" aria-selected={modo === 'nova'} onClick={() => setModo('nova')}>Nova tarefa</button>
      </div>
      {modo === 'existente' ? (
        <>
          {tarefas.length > 8 && <label className="gv-campo" style={{ marginTop: 8 }}>Buscar tarefa<input type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="parte do nome" /></label>}
          <p className="sub" style={{ margin: '8px 0 2px' }}>Marque uma ou várias tarefas{uids.length ? ` · ${uids.length} ${uids.length === 1 ? 'marcada' : 'marcadas'}` : ''}:</p>
          <div role="group" aria-label="Tarefas do cronograma" style={{ maxHeight: 260, overflowY: 'auto', border: '1px solid var(--borda, #2a3a32)', borderRadius: 8, padding: '4px 8px' }}>
            {visiveis.map((x) => {
              const ja = jaEmTodas.has(x.uid)
              return <label key={x.uid} className="marcar-linha"><input type="checkbox" disabled={ja} checked={ja || uids.includes(x.uid)} onChange={() => setUids(uids.includes(x.uid) ? uids.filter((u) => u !== x.uid) : [...uids, x.uid])} />
                {nomeTarefa[x.uid] ?? x.nome} <small>{formatarData(x.inicio)} a {formatarData(x.fim)}{ja ? ' · já ligada' : ''}</small></label>
            })}
            {!visiveis.length && <small className="sub">Nenhuma tarefa com esse nome.</small>}
          </div>
        </>
      ) : (
        <>
          <p className="sub" style={{ margin: '8px 0 0' }}>Tarefa <b>{quais === 'etapa' && !alvo.length ? '(marque as etapas acima)' : nomeNovo}</b> no grupo <b>{nomeAndar}</b> (se já existir, as datas mudam).</p>
          <div className="o3d-datas">
            <label className="gv-campo">Início<input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
            <label className="gv-campo">Término<input type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} /></label>
          </div>
        </>
      )}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <button className="btn largo" style={{ marginTop: 8 }} disabled={salvando} onClick={ligar}>{salvando ? 'Salvando…' : quais === 'escolher' ? 'Escolher as peças no 3D' : `Ligar ${alvo.length === 1 ? 'a peça' : `as ${alvo.length} peças`} ${modo === 'nova' ? 'à tarefa nova' : uids.length > 1 ? `às ${uids.length} tarefas` : 'à tarefa'}`}</button>
      {ligada && verNoCronograma && (
        <div className="o3d-ligada" role="status">
          <span>✓ {ligada.n} {ligada.n === 1 ? 'peça integrada' : 'peças integradas'} em <b>{ligada.nome}</b></span>
          <button className="btn" onClick={() => verNoCronograma(ligada.uid)}>Ver no Cronograma</button>
        </div>
      )}
      {quais !== 'escolher' && integradas.length > 0 && (confirmarDesligar ? (
        <div className="o3d-desligar" role="alert">
          <p className="sub" style={{ margin: 0 }}>Desligar {integradas.length === 1 ? 'a peça ligada' : `as ${integradas.length} peças ligadas`} de todas as tarefas do cronograma? As tarefas continuam; o que foi marcado nas peças (execução, medição) também fica.</p>
          <button className="btn perigo largo" disabled={salvando} onClick={async () => { setSalvando(true); setLigada(null); await carga.desligarPecas(integradas.map((e) => e.guid)); setSalvando(false); setConfirmarDesligar(false) }}>{salvando ? 'Desligando…' : `Sim, desligar ${integradas.length} ${integradas.length === 1 ? 'peça' : 'peças'}`}</button>
          <button className="link" onClick={() => setConfirmarDesligar(false)}>Cancelar</button>
        </div>
      ) : (
        <button className="btn leve largo" style={{ marginTop: 8 }} disabled={salvando} onClick={() => setConfirmarDesligar(true)}>Desligar do cronograma ({integradas.length} {integradas.length === 1 ? 'peça ligada' : 'peças ligadas'})</button>
      ))}
    </div>
  )
}

// Cronograma para fora: o XML que o MS Project abre e o relatório no estilo do Project.
function ExportarCronograma({ projeto, nomeObra, hoje, execProj, carga }) {
  function baixarXml() {
    const nome = `Cronograma ${nomeObra || 'obra'}`.replace(/[\\/:*?"<>|]/g, '-')
    const url = URL.createObjectURL(new Blob([cronogramaParaXml(projeto, { titulo: nome })], { type: 'application/xml' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${nome}.xml`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    carga.avisar('Cronograma baixado em XML: no MS Project, Arquivo → Abrir e escolha o arquivo.')
  }
  function relatorio() {
    const janela = window.open('', '_blank')
    if (!janela) return carga.avisar('O navegador bloqueou a janela do relatório. Libere as janelas deste site e tente de novo.')
    const executado = execProj ? Object.fromEntries(execProj.tarefas.filter((x) => x.executado != null).map((x) => [x.uid, x.executado])) : null
    janela.document.write(htmlCronogramaGantt({ obra: nomeObra, projeto, hoje, geradoEm: new Date().toLocaleString('pt-BR'), executado }))
    janela.document.close()
    setTimeout(() => { janela.focus(); janela.print() }, 400)
  }
  return (
    <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 14 }}>
      <button className="btn leve" onClick={baixarXml}>Exportar para o MS Project (.xml)</button>
      <button className="btn leve" onClick={relatorio}>Relatório do cronograma (PDF)</button>
    </div>
  )
}

const COR_SELECIONADA = '#00D1FF'
const COR_ESCOLHIDA = '#FFFFFF' // peça tocada ou selecionada no 3D (pedido do dono, 11/12)
const COR_INTEGRADA = { cor: '#FF9500', opacidade: 1 } // Integração: peça já ligada ao cronograma
const COR_JUNTAS = { cor: COR_SELECIONADA, opacidade: 1 } // Integração: as outras peças da mesma etapa da tocada
const numero = (x, casas) => x.toLocaleString('pt-BR', { maximumFractionDigits: casas })
const COR_DESMARCADA = { cor: '#FFD60A', opacidade: 1 } // grupo de integração: elemento desmarcado na lista
const COR_NAO_INTEGRADA = { cor: CORES_4D.atrasada, opacidade: 1 } // Integração: peça sem tarefa

// Menu do botão direito no 3D, com os atalhos do Revit ao lado.
function MenuDo3D({ menu, temSelecao, alterada, comandar, propriedades }) {
  const ref = useRef(null)
  const [onde, setOnde] = useState({ left: menu.x, top: menu.y })
  useLayoutEffect(() => { // não sai do quadro do 3D
    const m = ref.current, pai = m.offsetParent
    setOnde({ left: Math.max(4, Math.min(menu.x, pai.clientWidth - m.offsetWidth - 4)), top: Math.max(4, Math.min(menu.y, pai.clientHeight - m.offsetHeight - 4)) })
  }, [menu])
  const item = (rotulo, tecla, fazer, ligado) => <button key={rotulo} role="menuitem" disabled={!ligado} onClick={fazer}>{rotulo}<kbd>{tecla}</kbd></button>
  return (
    <div className="o3d-menu" role="menu" ref={ref} style={onde} onContextMenu={(e) => e.preventDefault()}>
      {item('Selecionar todas as iguais na vista', 'SA', () => comandar('iguais'), temSelecao)}
      {item('Ocultar elemento', 'HH', () => comandar('ocultar'), temSelecao)}
      {item('Isolar elemento', 'HI', () => comandar('isolar'), temSelecao)}
      {item('Ocultar categoria', 'HC', () => comandar('ocultarTipo'), temSelecao)}
      {item('Isolar categoria', 'IC', () => comandar('isolarTipo'), temSelecao)}
      {item('Restaurar ocultar/isolar', 'HR', () => comandar('restaurar'), alterada)}
      {item('Ajustar à tela', 'ZF', () => comandar('tudo'), true)}
      {item('Zoom na seleção', 'ZS', () => comandar('selecao'), temSelecao)}
      {item('Vista anterior', 'ZP', () => comandar('anterior'), true)}
      {item('Ver elementos integrados juntos', 'G', () => comandar('grupo'), temSelecao)}
      {item('Alterar data do grupo', '', () => comandar('grupoDatas'), temSelecao)}
      {item('Mover grupo para outra tarefa', '', () => comandar('grupoMover'), temSelecao)}
      {item('Propriedades', '', propriedades, Boolean(propriedades))}
    </div>
  )
}

// Seleção de várias peças no 3D: quantas estão marcadas e o que fazer com elas de uma vez —
// ligar a uma tarefa do cronograma, marcar concluídas (com a data) ou não concluídas.
function BarraSelecao({ n, nomeAndar, selecionarAndar, tarefas, nomeTarefa, hoje, lendo, ligar, concluir, medir, limpar, sair, livre, alternarLivre, itens, tirar }) {
  const [uid, setUid] = useState('')
  const [fim, setFim] = useState(hoje)
  const [erro, setErro] = useState(null)
  const vazio = n === 0
  return (
    <div className="o3d-modo o3d-selecao" role="status">
      <span><b>{n} {n === 1 ? 'peça selecionada' : 'peças selecionadas'}</b> · {livre ? 'arraste no 3D contornando as peças que quiser' : 'Ctrl + clique junta, Shift + clique tira'}.</span>
      <span className="gv-barra" style={{ margin: 0 }}>
        <button className="btn leve" aria-pressed={livre} onClick={alternarLivre}>{livre ? '✓ Seleção livre' : '✎ Seleção livre'}</button>
        {nomeAndar && <button className="btn leve" onClick={selecionarAndar}>Selecionar o {nomeAndar} inteiro</button>}
        {!vazio && <button className="link" onClick={limpar}>Limpar</button>}
        <button className="btn" onClick={sair}>Sair da seleção</button>
      </span>
      {tarefas.length > 0 && (
        <span className="o3d-selecao-acao">
          <select className="campo-select" value={uid} onChange={(e) => setUid(e.target.value)} aria-label="Tarefa para as peças selecionadas">
            <option value="">Ligar à tarefa…</option>
            {tarefas.map((x) => <option key={x.uid} value={x.uid}>{nomeTarefa[x.uid] ?? x.nome}</option>)}
          </select>
          <button className="btn leve" disabled={vazio || lendo} onClick={() => (uid ? (setErro(null), ligar(uid)) : setErro('Escolha a tarefa do cronograma.'))}>Ligar</button>
        </span>
      )}
      <span className="o3d-selecao-acao">
        <input type="date" value={fim} onChange={(e) => setFim(e.target.value)} aria-label="Data de término" />
        <button className="btn leve" disabled={vazio || lendo || !fim} onClick={() => concluir(fim)}>✓ Marcar concluídas</button>
        <button className="btn leve" disabled={vazio || lendo} onClick={() => concluir(null)}>Não concluídas</button>
      </span>
      {medir && <span className="o3d-selecao-acao"><button className="btn leve" disabled={vazio} onClick={medir}>Lançar medição (aba Medição)</button></span>}
      {itens.length > 0 && <ListaDaSelecao itens={itens} tirar={tirar} />}
      {erro && <p className="erro-campo" role="alert" style={{ width: '100%', margin: 0 }}>{erro}</p>}
    </div>
  )
}

// Os elementos selecionados (pedido do dono, 10/12): desmarcar tira da seleção; marcar vários e "Tirar os marcados".
function ListaDaSelecao({ itens, tirar }) {
  const [busca, setBusca] = useState('')
  const [marcados, setMarcados] = useState(() => new Set())
  const vistos = busca.trim() ? itens.filter((x) => semAcento(`${x.rotulo} ${x.andar}`).includes(semAcento(busca))) : itens
  const ordem = [...vistos].sort((a, b) => a.andar.localeCompare(b.andar) || a.rotulo.localeCompare(b.rotulo))
  const alternar = (id) => setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n })
  return (
    <div className="o3d-lista-sel" style={{ width: '100%' }}>
      <span className="gv-barra" style={{ margin: 0 }}>
        <b>Elementos selecionados · {itens.length}</b>
        {itens.length > 8 && <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="buscar" aria-label="Buscar nos selecionados" />}
        <button className="btn leve" disabled={!marcados.size} onClick={() => { tirar([...marcados]); setMarcados(new Set()) }}>Tirar os marcados ({marcados.size})</button>
      </span>
      <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0, maxHeight: 220, overflowY: 'auto' }}>
        {ordem.map((x) => (
          <li key={x.id} className="marcar-linha" style={{ justifyContent: 'space-between' }}>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={marcados.has(x.id)} onChange={() => alternar(x.id)} />{x.rotulo} <small className="sub">{x.andar}</small></label>
            <button className="link" onClick={() => tirar([x.id])}>Tirar</button>
          </li>
        ))}
      </ul>
    </div>
  )
}



// Integração do cronograma com o 3D: quanto está ligado, o que falta e como ligar.
function AbaIntegracao({ semTipo, pendencias, nomeTarefa, tarefaFixa, ligar, conferir, irParaArquivos, carga }) {
  if (!pendencias) {
    return (
      <>
        <p className="sub" style={{ marginTop: 14 }}>Sem cronograma ainda. Carregue o do MS Project (ou PDF) em <b>Arquivos</b>, ou monte o cronograma aqui, tocando nas peças.</p>
        <div className="o3d-carregar" style={{ justifyContent: 'flex-start' }}>
          <button className="btn" onClick={irParaArquivos}>Ir para Arquivos</button>
          <button className="btn leve" onClick={carga.comecar} disabled={carga.lendo}>Montar o cronograma no app</button>
        </div>
      </>
    )
  }
  const { tarefas, tarefasSemPeca, pecas, pecasSemTarefa, pct } = pendencias
  const mostrar = tarefasSemPeca.slice(0, 40)
  return (
    <>
      <p className="rotulo" style={{ margin: '14px 0 4px' }}>Cronograma × 3D</p>
      <p className="o3d-total">{pct}%</p>
      <div className="o3d-barra-pct" role="img" aria-label={`${pct}% das peças ligadas a uma tarefa`}><span style={{ width: `${pct}%` }} /></div>
      <ul className="o3d-contagem">
        <li><i style={{ background: SITUACOES.concluido.cor }} />Peças com tarefa<b>{pecas - pecasSemTarefa.length} de {pecas}</b></li>
        <li><i style={{ background: SITUACOES.atrasado.cor }} />Peças sem tarefa<b>{pecasSemTarefa.length}</b></li>
        <li>Tarefas que constroem peças<b>{tarefas - tarefasSemPeca.length} de {tarefas}</b></li>
      </ul>
      <p className="sub">O app ligou as tarefas às peças pelo nome (pavimento e tipo). No 3D: laranja já integrada ao cronograma, vermelho ainda não. Para corrigir, use <b>Conferir a ligação</b> ou toque em <b>Ligar peças</b> numa tarefa e depois nas peças do 3D.</p>
      <button className="btn" onClick={conferir}>Conferir a ligação</button>
      <AvisoSemTipo semTipo={semTipo} />
      <p className="rotulo" style={{ margin: '20px 0 6px' }}>Tarefas sem peça · {tarefasSemPeca.length}</p>
      {tarefasSemPeca.length === 0 && <p className="sub" style={{ marginTop: 0 }}>Todas as tarefas de execução constroem alguma peça.</p>}
      <div className="o3d-lista" style={{ marginTop: 0 }}>
        {mostrar.map((x) => (
          <div key={x.uid} className="o3d-linha">
            <span>{nomeTarefa[x.uid] ?? x.nome}<small>{formatarData(x.inicio)} a {formatarData(x.fim)}</small></span>
            <button className={tarefaFixa === x.uid ? 'btn' : 'btn leve'} onClick={() => ligar(tarefaFixa === x.uid ? null : x.uid)}>{tarefaFixa === x.uid ? 'Ligando…' : 'Ligar peças'}</button>
          </div>
        ))}
      </div>
      {tarefasSemPeca.length > mostrar.length && <p className="sub">E mais {tarefasSemPeca.length - mostrar.length}. Instalações e acabamentos sem peça no modelo ficam assim mesmo.</p>}
    </>
  )
}

// Peças do IFC que o app ainda não reconhece (classe que não vira pilar, viga, laje…): aparecem
// no 3D mas não ligam ao cronograma nem ao orçamento. Mostra quais são, para não ficar escondido.
function AvisoSemTipo({ semTipo }) {
  const lista = Object.entries(semTipo).sort((a, b) => b[1] - a[1])
  if (!lista.length) return null
  const total = lista.reduce((s, [, n]) => s + n, 0)
  return (
    <div className="o3d-modo" role="note" style={{ borderColor: SITUACOES.aguardando.cor, background: 'rgba(255, 162, 58, .08)', boxShadow: 'none' }}>
      <span><b>{total} {total === 1 ? 'peça' : 'peças'} do IFC sem tipo</b>: aparecem no 3D, mas não ligam ao cronograma nem ao orçamento. Classes: {lista.slice(0, 6).map(([c, n]) => `${c} (${n})`).join(', ')}{lista.length > 6 ? '…' : ''}. Me diga quais são obra (por exemplo, instalações) para o app passar a reconhecer.</span>
    </div>
  )
}

// Curva S: custo previsto acumulado (cronograma) e o real (peças que terminaram), semana a semana.
function CurvaS({ curva, data }) {
  const { pontos, total } = curva
  if (pontos.length < 2 || !total) return null
  const L = 300
  const A = 120
  const x = (i) => (i / (pontos.length - 1)) * L
  const y = (v) => A - (v / total) * A
  const linha = (campo) => pontos.map((p, i) => (p[campo] == null ? null : `${x(i).toFixed(1)},${y(p[campo]).toFixed(1)}`)).filter(Boolean).join(' ')
  const i = Math.max(0, pontos.findIndex((p) => p.data === data))
  const p = pontos[i]
  return (
    <div style={{ marginTop: 18 }}>
      <p className="rotulo" style={{ margin: '0 0 6px' }}>Curva S · custo acumulado</p>
      <svg viewBox={`-4 -4 ${L + 8} ${A + 8}`} className="o3d-curva" role="img" aria-label={`Curva S: previsto ${formatarReaisCurto(p.previsto)}${p.real != null ? `, real ${formatarReaisCurto(p.real)}` : ''} em ${formatarData(p.data)}`}>
        <line x1="0" y1={A} x2={L} y2={A} className="eixo" />
        <polyline points={linha('previsto')} className="previsto" />
        <polyline points={linha('real')} className="real" />
        <line x1={x(i)} y1="0" x2={x(i)} y2={A} className="agora" />
      </svg>
      <ul className="o3d-contagem">
        <li><i style={{ background: SITUACOES.concluido.cor }} />Previsto até {formatarData(p.data)}<b>{formatarReaisCurto(p.previsto)}</b></li>
        <li><i style={{ background: SITUACOES.andamento.cor }} />Real (peças terminadas)<b>{p.real == null ? 'ainda não chegou' : formatarReaisCurto(p.real)}</b></li>
        <li>Total do cronograma<b>{formatarReaisCurto(total)}</b></li>
      </ul>
    </div>
  )
}

// O .mpp é fechado: o MS Project salva em XML com tudo o que o app usa.
function AjudaMpp({ arquivo, aoFechar }) {
  return (
    <Folha titulo="Cronograma .mpp" aoFechar={aoFechar}>
      <p>Você escolheu <b>{arquivo}</b>. O <b>.mpp</b> é um formato fechado da Microsoft, que não dá para ler direto no navegador com segurança. O próprio MS Project salva o mesmo cronograma em <b>XML</b>, com tarefas, datas, % e linha de base:</p>
      <ol className="lista-texto">
        <li>Abra o arquivo no <b>MS Project</b>.</li>
        <li>Clique em <b>Arquivo → Salvar como</b>.</li>
        <li>Em <b>Tipo</b>, escolha <b>Formato XML (*.xml)</b> e salve.</li>
        <li>Volte aqui, toque em <b>Carregar o cronograma</b> e escolha o <b>.xml</b>.</li>
      </ol>
      <p className="sub">O app liga as tarefas às peças do 3D sozinho, pelo nome. Sempre que o Project mudar, salve o XML de novo e troque o cronograma: as ligações feitas à mão continuam.</p>
      <button className="btn largo" onClick={aoFechar}>Entendi</button>
    </Folha>
  )
}

const FANTASMA_ACOMP = { cor: '#55625B', opacidade: 0.4 }
// Cores da situação da peça (ficha da peça).
const COR_ACOMP = { concluido: CORES_4D.concluida, andamento: CORES_4D.andamento, atrasado: CORES_4D.atrasada, pendente: CORES_4D.vinculada }
const corDaMedicao = (s) => (s === 'concluida' ? { cor: CORES_4D.concluida, opacidade: 1 } : s === 'execucao' ? { cor: CORES_4D.andamento, opacidade: 1 } : FANTASMA_ACOMP)

// A peça tocada, no topo das abas do painel (ou o convite para tocar numa).
// ── Qualidade do concreto: caminhões da concretagem e rompimentos (regras em lib/qualidadeConcreto.js) ──
const COR_QUALIDADE = { sem: SITUACOES.pendente.cor, concretada: SITUACOES.andamento.cor, rompida: SITUACOES.concluido.cor }
const COR_CONC_DIA = { concretada: SITUACOES.andamento.cor, aprovado: SITUACOES.concluido.cor, reprovado: SITUACOES.atrasado.cor }
const fmtNum = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

// ── Concretagem do dia: várias peças, a classe e o pedido, e os caminhões (regras em lib/concretagem.js) ──
const NOME_ACEITE = { aprovado: 'Aprovado', reprovado: 'Reprovado', aguardando: 'Aguardando 28 dias', sem_caminhao: 'Sem caminhão' }
const m3t = (n) => (n == null ? '—' : `${n.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³`)

// ── Plano de concretagem: cortar as peças e montar as etapas (regras em lib/planoConcretagem.js) ──
function PlanoDeConcretagem({ custoDe, relatorio, irAcompanhamento, nVarios = 0, nProntas = 0, etapas, cores, elemento, guidsSel, modoSel, selecionar, volumeDe, classeDe, porGuidEl, nomePav, hoje, carga, divisao, abrirConcretagem, verConcretagem, concDia, garantirConcretagem, planejamento, criarDoPlano, limparSel, registrosDe }) {
  const [abertaId, setAbertaId] = useState(null) // concretagem em montagem no Plano (pedido do dono, 10/12)
  const [criando, setCriando] = useState(false)
  const aberta = concDia.find((c) => c.id === abertaId) ?? null
  const [janela, setJanela] = useState(null) // etapa aberta na janela
  const fecharJanela = useCallback(() => setJanela(null), [])
  const concreto = Object.values(porGuidEl).filter(aceitaConcreto)
  const noPlano = new Set(etapas.flatMap((e) => e.pecas))
  const volTotal = concreto.reduce((s, e) => s + (volumeDe(e.guid) ?? 0), 0)
  const volPlano = concreto.filter((e) => noPlano.has(e.guid)).reduce((s, e) => s + (volumeDe(e.guid) ?? 0), 0)
  const r3 = (n) => Math.round(n * 1000) / 1000
  const parte = elemento?.parte
  // Situação de cada etapa no processo (planejar → liberar → concretar → curar → aceitar).
  const proc = etapas.map((etapa) => {
    const conc = concDia.find((c) => c.id === etapa.concretagemId) ?? null
    const aceite = conc ? resumoDaConcretagem(conc, volumeDe).situacao : null
    return { etapa, conc, aceite, cpsVencidos: conc ? cpsVencidos(conc, hoje) : 0, sit: situacaoDaEtapa(etapa, conc, aceite, hoje) }
  })
  const avisos = avisosDoPlano(proc, hoje)
  const janelaEtapa = proc.find((p) => p.etapa.id === janela) ?? null
  const porFase = Object.fromEntries([...FASES, { id: 'fim' }].map((f) => [f.id, proc.filter((p) => p.sit.fase === f.id).length]))
  return (
    <div style={{ marginTop: 12 }}>
      {etapas.length > 0 && (
        <div className="o3d-gestao-topo">
          <p className="rotulo" style={{ margin: 0 }}>Gestão da concretagem</p>
          <ul className="o3d-fases-resumo">
            {FASES.map((f) => <li key={f.id}><b>{porFase[f.id]}</b>{f.nome}</li>)}
            <li><b>{porFase.fim}</b>Concluídas</li>
          </ul>
          {avisos.length
            ? <ul className="o3d-avisos">{avisos.map((a, i) => <li key={i} className={a.tom}>{a.texto}</li>)}</ul>
            : <p className="sub" style={{ margin: '6px 0 0' }}>Nenhum aviso hoje.</p>}
        </div>
      )}
      <p className="sub" style={{ margin: '12px 0 0' }}>1. Toque na peça e corte com o mouse onde a concretagem vai parar: o volume, a área e as quantidades do IFC de cada parte saem da área cortada. 2. Selecione as peças e as partes e ponha cada grupo numa etapa. 3. No dia, abra a concretagem da etapa.</p>
      <ul className="o3d-contagem" style={{ marginTop: 10 }}>
        <li>Concreto da obra · {concreto.length} peças<b>{m3t(r3(volTotal))}</b></li>
        <li>Já nas etapas · {(() => { const n = concreto.filter((e) => noPlano.has(e.guid)).length; return `${n} ${n === 1 ? 'peça' : 'peças'}` })()}<b>{m3t(r3(volPlano))}</b></li>
        <li><i style={{ background: '#4F5C55' }} />Fora do plano<b>{m3t(r3(volTotal - volPlano))}</b></li>
        <li><i style={{ background: COR_CONCRETO }} />Lançamento concluído (cor de concreto)<b>{nProntas} {nProntas === 1 ? 'peça' : 'peças'}</b></li>
        {nVarios > 0 && <li><i style={{ background: COR_VARIOS_CAMINHOES }} />Mais de um caminhão na peça<b>{nVarios} {nVarios === 1 ? 'peça' : 'peças'}</b></li>}
      </ul>
      {(() => { const c = custoDe(concreto.map((e) => e.guid), concDia); return c ? <div style={{ marginTop: 10 }}><CustoDoConcreto titulo="Custo do concreto da obra" custo={c} /></div> : <p className="sub" style={{ margin: '8px 0 0' }}>Para ver o custo do concreto, inclua o preço por m³ na aba Orçamento.</p> })()}
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 12 }}>
        {!criando && !aberta && <button className="btn" onClick={() => setCriando(true)}>+ Nova concretagem</button>}
        {!criando && concDia.length > 0 && (
          <label className="gv-campo" style={{ minWidth: 200 }}>Concretagem em montagem
            <select value={aberta?.id ?? ''} onChange={(e) => { setAbertaId(e.target.value || null); setCriando(false) }}>
              <option value="">— escolher —</option>
              {concDia.map((c) => <option key={c.id} value={c.id}>nº {c.numero || '—'} · {formatarData(c.data)} · {c.pecas.length} {c.pecas.length === 1 ? 'elemento' : 'elementos'}</option>)}
            </select>
          </label>
        )}
        {(criando || aberta) && <button className="link" onClick={() => { setCriando(false); setAbertaId(null); limparSel() }}>Fechar</button>}
      </div>
      {criando && (() => {
        // Volume de projeto da nova concretagem = soma dos elementos selecionados no 3D (pedido do dono, 10/12); ao criar, eles já entram nela.
        const vs = guidsSel.map((g) => volumeDe(g)).filter((v) => v != null)
        const volSel = vs.length ? Math.round(vs.reduce((s, v) => s + v, 0) * 1000) / 1000 : null
        return (
          <>
            <div className="o3d-caminhao" style={{ marginTop: 8 }}>
              <small className="sub" style={{ margin: 0 }} role="status">{guidsSel.length ? `${guidsSel.length} ${guidsSel.length === 1 ? 'elemento selecionado' : 'elementos selecionados'} · ${m3t(volSel)}: entram na concretagem ao criar.` : 'Nenhum elemento selecionado: selecione no 3D para somar o volume de projeto (ou ligue depois).'}</small>
              {guidsSel.length > 0 && <CustoDoConcreto custo={custoDe(guidsSel, [])} />}
              {!modoSel && <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 6 }}><button className="btn leve" onClick={selecionar}>Selecionar elementos no 3D</button></div>}
            </div>
            <DadosDaConcretagem key="nova" numero={proximoNumeroConcretagem(concDia)} hoje={hoje} carga={carga} titulo="Nova concretagem" volumeConc={volSel}
              classeIfc={guidsSel.map((g) => classeDe(g)).find(Boolean)}
              criar={async (classe, dados) => {
                const r = await criarDoPlano(classe, dados)
                if (!r?.id) return r
                if (guidsSel.length) { const rp = await carga.pecasConc(r.id, { por: guidsSel }, `✓ Concretagem criada com ${guidsSel.length} ${guidsSel.length === 1 ? 'elemento' : 'elementos'}`); if (rp?.erro) carga.avisar(rp.erro); limparSel() }
                setAbertaId(r.id); setCriando(false)
                return r
              }} />
          </>
        )
      })()}
      {aberta && <ConcretagemEmMontagem key={`montagem-${aberta.id}`} conc={aberta} etapa={etapas.find((e) => e.concretagemId === aberta.id)} numero={aberta.numero} hoje={hoje} carga={carga}
        porGuidEl={porGuidEl} volumeDe={volumeDe} classeDe={classeDe} nomePav={nomePav} guidsSel={guidsSel} modoSel={modoSel} selecionar={selecionar} limparSel={limparSel}
        custoDe={custoDe} planejamento={planejamento} irAcompanhamento={irAcompanhamento} registrosDe={registrosDe}
        aoFinalizar={() => { const e = etapas.find((x) => x.concretagemId === aberta.id); carga.avisar(`✓ ${e?.nome ?? 'Etapa'} salva${e?.data ? ` em ${formatarData(e.data)}` : ''}. Para ver tudo, toque em "Abrir" na lista de etapas.`); setAbertaId(null); limparSel() }} />}
      {!aberta && !criando && elemento && (
        <div className="o3d-caminhao" style={{ marginTop: 12 }}>
          <b>{TIPOS[elemento.tipo]?.nome ?? elemento.tipo} · {elemento.nome || 'sem nome'} · {nomePav[elemento.pavimentoId] ?? 'sem andar'}</b>
          <small className="sub" style={{ margin: 0 }}>
            Volume {m3t(volumeDe(elemento.guid))}{elemento.area != null ? ` · área ${elemento.area.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m²` : ''}{parte ? ` · ${String(parte.pct).replace('.', ',')}% da peça` : ''}
            {etapas.find((e) => e.pecas.includes(elemento.guid)) ? ` · na ${etapas.find((e) => e.pecas.includes(elemento.guid)).nome}` : ' · sem etapa'}
          </small>
          <CustoDoConcreto custo={custoDe([elemento.guid], concDia)} />
        </div>
      )}
      {!aberta && !criando && elemento && (() => {
        // Plano (pedido do dono, 08/12): na peça tocada, nº, data, início e término da concretagem. Os caminhões vão na aba Acompanhamento.
        // Depois (pedido do dono, 10/12: Plano e Planejamento juntos), a equipe que vai trabalhar na peça.
        const etapa = etapas.find((e) => e.pecas.includes(elemento.guid))
        const conc = concDia.find((c) => c.id === etapa?.concretagemId) ?? concDia.find((c) => c.pecas.includes(elemento.guid))
        return (
          <>
            <DadosDaConcretagem key={conc ? `${conc.id}-${conc.data}` : elemento.guid} conc={conc} etapa={etapa} numero={proximoNumeroConcretagem(concDia)} hoje={hoje} classeIfc={classeDe(elemento.guid)}
              carga={carga} criar={(classe, dados) => garantirConcretagem(elemento.guid, classe, dados)} irAcompanhamento={irAcompanhamento}
              lancado={conc ? lancadoPorPeca(conc).porPeca[elemento.guid]?.m3 ?? 0 : null} projeto={volumeDe(elemento.guid)}
              volumeConc={(() => { const gs = conc?.pecas ?? etapa?.pecas ?? [elemento.guid]; const vs = gs.map((g) => volumeDe(g)).filter((v) => v != null); return vs.length ? Math.round(vs.reduce((s, v) => s + v, 0) * 1000) / 1000 : null })()} />
            {!modoSel && (
              <div className="o3d-caminhao" style={{ marginTop: 8 }}>
                <b>2 · Equipe que vai trabalhar</b>
                {conc ? planejamento([elemento], conc.data) : <p className="sub" style={{ margin: 0 }}>Crie a concretagem acima; depois aloque aqui os funcionários desta peça.</p>}
              </div>
            )}
            {!modoSel && conc && <TerminoPrevisto key={`termino-${conc.id}-${conc.finalizada}-${conc.horaFim}`} conc={conc} carga={carga} />}
          </>
        )
      })()}
      {!aberta && modoSel && guidsSel.length > 0 && (
        <div className="o3d-caminhao" style={{ marginTop: 8 }}>
          <b>Equipe que vai trabalhar nas {guidsSel.length} {guidsSel.length === 1 ? 'peça selecionada' : 'peças selecionadas'}</b>
          {planejamento(guidsSel.map((g) => porGuidEl[g]).filter(Boolean))}
        </div>
      )}
      {elemento && divisao && <div className="o3d-caminhao" style={{ marginTop: 8 }}><b>Cortar a peça (juntas de concretagem)</b>{divisao}</div>}
      {/* aviso de cortar, relatório e "Selecionar peças no 3D" saíram do Plano (pedido do dono, 10/12); o relatório segue no Controle tecnológico */}
      <div style={{ marginTop: 16 }} />
      {/* Etapas (pedido do dono, 10/12): só a lista enxuta, e fora da montagem; tocar abre uma janela com tudo dela */}
      {!aberta && !criando && proc.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
          {proc.map(({ etapa: e, conc, sit }) => (
            <li key={e.id} className="o3d-etapa-linha"><button className="btn leve" style={{ flex: 1, textAlign: 'left' }} onClick={() => setJanela(e.id)}>
              <i className="o3d-cor-etapa" style={{ background: cores[e.id] }} />{e.nome}{e.data ? ` · ${formatarData(e.data)}` : ''}{conc ? ` · concretagem nº ${conc.numero || '—'}${conc.finalizada ? ` · ${textoMinutos(duracaoDaConcretagem(conc))}` : sit.tom === 'critico' ? '' : ' · em andamento'}` : ''} · {sit.tom === 'critico' ? <b className="o3d-aceite reprovado">{sit.texto}</b> : sit.texto}
              {(() => { const c = custoDe(conc?.pecas ?? e.pecas, conc ? [conc] : []); return c && <small style={{ display: 'block' }}>programado {formatarPreco(c.programado)} · a pagar {formatarPreco(c.pagar)}{c.perda > 0 ? ` (perda ${formatarPreco(c.perda)})` : ''}{c.m3SemPreco > 0 ? ' (há classe sem preço)' : ''}</small> })()}
            </button>
              {/* relatório e lixeira na própria linha (pedido do dono, 10/12) */}
              <button className="btn leve o3d-icone" title={conc ? `Relatório da ${e.nome} (PDF)` : 'Sem concretagem: nada para exportar'} aria-label={`Exportar o relatório da ${e.nome}`} disabled={!conc} onClick={() => relatorio(conc)}>📄</button>
              <button className="btn leve o3d-icone" title={`Excluir a ${e.nome}`} aria-label={`Excluir a ${e.nome}`} onClick={() => window.confirm(`Excluir a ${e.nome} e reiniciar tudo dela?\n\nSaem: a concretagem (com caminhões, corpos de prova e justificativas de não realizada), todo o acompanhamento das peças dela (início, término, horas, m³, aço) e a equipe e a medição dessas peças.\nFicam: só as peças e os cortes.\n\nNão dá para desfazer.`) && carga.apagarEtapa(e.id)}>🗑</button>
            </li>
          ))}
        </ul>
      )}
      {janelaEtapa && (
        <Folha titulo={`${janelaEtapa.etapa.nome}${janelaEtapa.etapa.data ? ` · ${formatarData(janelaEtapa.etapa.data)}` : ''}`} aoFechar={fecharJanela}>
          {janelaEtapa.conc && <ConcretagemEmMontagem key={`janela-${janelaEtapa.conc.id}`} conc={janelaEtapa.conc} etapa={janelaEtapa.etapa} hoje={hoje} carga={carga}
            porGuidEl={porGuidEl} volumeDe={volumeDe} classeDe={classeDe} nomePav={nomePav} guidsSel={guidsSel} modoSel={modoSel} limparSel={limparSel}
            selecionar={() => { const id = janelaEtapa.conc.id; setJanela(null); setAbertaId(id); selecionar() }} /* a janela tapava o 3D: a concretagem passa para a montagem, ao lado do 3D, onde se confirma */
            custoDe={custoDe} planejamento={planejamento} irAcompanhamento={irAcompanhamento} registrosDe={registrosDe} aoFinalizar={() => carga.avisar(`✓ ${janelaEtapa.etapa.nome} finalizada.`)} />}
          <div style={{ marginTop: 8 }}>
            <EtapaDoPlano etapa={janelaEtapa.etapa} cor={cores[janelaEtapa.etapa.id]} guidsSel={guidsSel} volumeDe={volumeDe} classeDe={classeDe} hoje={hoje} carga={carga}
              concretagem={janelaEtapa.conc} aceite={janelaEtapa.aceite} vencidos={janelaEtapa.cpsVencidos} sit={janelaEtapa.sit} abrirConcretagem={abrirConcretagem} verConcretagem={verConcretagem} abrir={null} />
          </div>
        </Folha>
      )}
      {/* "+ Nova etapa" saiu (pedido do dono, 10/12): a etapa nasce com a "+ Nova concretagem". */}
    </div>
  )
}

function FormEtapa({ inicial, id = null, guidsSel = [], carga, fechar }) {
  const [e, setE] = useState({ nome: inicial.nome, data: inicial.data ?? '' })
  const [erro, setErro] = useState(null)
  async function salvar() {
    const inv = validarEtapa(e)
    if (inv) return setErro(inv)
    const r = await carga.salvarEtapa({ id, nome: e.nome, data: e.data || null, ...(id ? {} : { pecas: guidsSel }) }, id ? 'Etapa salva' : `✓ ${e.nome} criada${guidsSel.length ? ` com ${guidsSel.length} ${guidsSel.length === 1 ? 'peça' : 'peças'}` : ''}`)
    if (r.erro) return setErro(r.erro)
    fechar()
  }
  return (
    <div className="o3d-caminhao">
      <div className="o3d-datas">
        <label className="gv-campo">Nome<input value={e.nome} onChange={(ev) => setE({ ...e, nome: ev.target.value })} /></label>
        <label className="gv-campo">Data prevista<input type="date" value={e.data} onChange={(ev) => setE({ ...e, data: ev.target.value })} /></label>
      </div>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
        <button className="btn" onClick={salvar}>{id ? 'Salvar' : 'Criar a etapa'}</button>
        <button className="link" onClick={fechar}>Cancelar</button>
      </div>
    </div>
  )
}

function AbrirConcretagemDaEtapa({ etapa, volumeDe, classeDe, hoje, abrirConcretagem, cancelar = null }) {
  const r = resumoDaEtapa(etapa, volumeDe, classeDe)
  const [classe, setClasse] = useState(() => classeSugerida(r))
  const [pedido, setPedido] = useState(() => (r.volume ? String(r.volume).replace('.', ',') : ''))
  const [erro, setErro] = useState(null)
  async function abrir() {
    const pedidoM3 = pedido.trim() ? lerNumero(pedido) : null
    const e = !lerClasse(classe) ? 'Informe a classe do concreto (ex.: C30).' : pedido.trim() && pedidoM3 == null ? 'Volume pedido inválido.' : !etapa.pecas.length ? 'A etapa não tem peças.' : null
    if (e) return setErro(e)
    const res = await abrirConcretagem(etapa, classe, pedidoM3)
    if (res?.erro) setErro(res.erro)
  }
  return (
    <div className="o3d-caminhao" style={{ marginTop: 8 }}>
      <b>Abrir a concretagem da {etapa.nome}</b>
      <div className="o3d-datas" style={{ marginTop: 6 }}>
        <label className="gv-campo">Classe<input value={classe} onChange={(ev) => setClasse(ev.target.value)} placeholder="C30" /></label>
        <label className="gv-campo">Volume pedido (m³)<input inputMode="decimal" value={pedido} onChange={(ev) => setPedido(ev.target.value)} /></label>
      </div>
      <small className="sub" style={{ margin: 0 }}>Dia: {formatarData(etapa.data ?? hoje)}. Depois de abrir, os caminhões (nº, nota fiscal, m³, CPs) são lançados aqui.</small>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 6 }}>
        <button className="btn" onClick={abrir}>Abrir a concretagem</button>
        {cancelar && <button className="link" onClick={cancelar}>Cancelar</button>}
      </div>
    </div>
  )
}

function EtapaDoPlano({ etapa, cor, guidsSel, volumeDe, classeDe, hoje, carga, concretagem, aceite, vencidos, sit, abrirConcretagem, verConcretagem, abrir }) {
  const [modo, setModo] = useState(null) // 'editar' | 'abrir'
  const [gestao, setGestao] = useState(false)
  const r = resumoDaEtapa(etapa, volumeDe, classeDe)
  const naEtapa = guidsSel.filter((g) => etapa.pecas.includes(g))
  if (modo === 'editar') return <FormEtapa id={etapa.id} inicial={etapa} carga={carga} fechar={() => setModo(null)} />
  return (
    <div className="o3d-caminhao">
      <div className="o3d-painel-topo" style={{ marginBottom: 2 }}>
        <b><i className="o3d-cor-etapa" style={{ background: cor }} />{etapa.nome}{etapa.data ? ` · ${formatarData(etapa.data)}` : ''}</b>
        <span>
          <button className="link" onClick={() => setModo('editar')}>Editar</button>
          <button className="link" onClick={() => window.confirm(`Apagar a ${etapa.nome} e reiniciar tudo dela?\n\nSaem: a concretagem (com caminhões, corpos de prova e justificativas de não realizada), todo o acompanhamento das peças dela (início, término, horas, m³, aço) e a equipe e a medição dessas peças.\nFicam: só as peças e os cortes.\n\nNão dá para desfazer.`) && carga.apagarEtapa(etapa.id)}>Apagar</button>
        </span>
      </div>
      <span className={`o3d-sit-etapa ${sit.tom}`}>{sit.texto}</span>
      <small className="sub" style={{ margin: 0 }}>{r.pecas} {r.pecas === 1 ? 'peça' : 'peças'} · {m3t(r.volume)}{r.semVolume ? ` · ${r.semVolume} sem volume` : ''}{r.porClasse.length ? ` · ${r.porClasse.map((x) => `${x.classe} ${m3t(x.volume)}`).join(' · ')}` : ''}</small>
      {concretagem && <small className="sub" style={{ margin: 0 }}>Concretagem nº {concretagem.numero || '—'}{concretagem.horaInicio ? ` · início ${formatarData(concretagem.data)} às ${concretagem.horaInicio}` : ''}{concretagem.finalizada ? ` · término ${formatarData(concretagem.finalizada)}${concretagem.horaFim ? ` às ${concretagem.horaFim}` : ''} · tempo ${textoMinutos(duracaoDaConcretagem(concretagem))}` : textoDaFalha(concretagem, hoje) ? '' : ' · em andamento'}</small>}
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 6 }}>
        {abrir && <button className="btn" onClick={abrir}>Abrir</button>}
        {guidsSel.length > 0 && <button className="btn leve" onClick={() => carga.salvarEtapa({ id: etapa.id, nome: etapa.nome, data: etapa.data, pecas: guidsSel }, `✓ ${guidsSel.length} ${guidsSel.length === 1 ? 'peça posta' : 'peças postas'} na ${etapa.nome}`)}>Pôr na etapa ({guidsSel.length})</button>}
        {naEtapa.length > 0 && <button className="btn leve" onClick={() => carga.tirarDaEtapa(etapa.id, naEtapa)}>Tirar da etapa ({naEtapa.length})</button>}
        {concretagem
          ? <button className="btn" onClick={() => verConcretagem(concretagem.id)}>Ver a concretagem</button>
          : modo !== 'abrir' && <button className="btn" onClick={() => setModo('abrir')}>Abrir a concretagem</button>}
        <button className="link" aria-expanded={gestao} onClick={() => setGestao(!gestao)}>{gestao ? 'Fechar a gestão' : 'Gestão: planejar, liberar, curar'}</button>
      </div>
      {gestao && <GestaoDaEtapa etapa={etapa} sit={sit} volume={r.volume} concretagem={concretagem} aceite={aceite} vencidos={vencidos} hoje={hoje} carga={carga} verConcretagem={verConcretagem} />}
      {modo === 'abrir' && !concretagem && <AbrirConcretagemDaEtapa etapa={etapa} volumeDe={volumeDe} classeDe={classeDe} hoje={hoje} abrirConcretagem={async (...a) => { const x = await abrirConcretagem(...a); if (!x?.erro) setModo(null); return x }} cancelar={() => setModo(null)} />}
    </div>
  )
}

// Gestão de uma etapa pelas fases: programação do dia, checklist de liberação, cura/desforma e aceite.
function GestaoDaEtapa({ etapa, sit, volume, concretagem, aceite, vencidos, hoje, carga, verConcretagem }) {
  const [fase, setFase] = useState(sit.fase === 'fim' ? 'aceitar' : sit.fase)
  const [erro, setErro] = useState(null)
  const atual = FASES.findIndex((f) => f.id === (sit.fase === 'fim' ? 'aceitar' : sit.fase))
  async function gravar(campos, msg) {
    setErro(null)
    const r = await carga.atualizarEtapa(etapa.id, campos, msg)
    if (r?.erro) setErro(r.erro)
    return r
  }
  return (
    <div className="o3d-gestao">
      <div className="o3d-fases" role="tablist">
        {FASES.map((f, i) => (
          <button key={f.id} role="tab" aria-selected={fase === f.id} className={i < atual || sit.fase === 'fim' ? 'feita' : i === atual ? 'atual' : ''} onClick={() => { setFase(f.id); setErro(null) }}>
            <i>{i < atual || sit.fase === 'fim' ? '✓' : i + 1}</i>{f.nome}
          </button>
        ))}
      </div>
      {fase === 'planejar' && <ProgramacaoDaEtapa etapa={etapa} volume={volume} gravar={gravar} />}
      {fase === 'liberar' && <LiberacaoDaEtapa etapa={etapa} concretagem={concretagem} gravar={gravar} />}
      {fase === 'concretar' && (
        <div>
          {!etapa.liberadaEm && <p className="erro-campo" role="alert">A etapa ainda não foi liberada: confira o checklist antes de concretar.</p>}
          <ul className="o3d-dicas">
            <li>Na chegada de cada caminhão: confira a nota (classe, slump, volume) e meça o slump antes de descarregar.</li>
            <li>Não lance concreto com mais de 2h30 desde a saída da usina; não acrescente água na obra.</li>
            <li>Lance em camadas de até uns 50 cm e vibre cada camada; pare só nas juntas definidas.</li>
            <li>Molde os corpos de prova de cada caminhão e registre tudo no Controle tecnológico.</li>
          </ul>
          {concretagem
            ? <button className="btn" onClick={() => verConcretagem(concretagem.id)}>Ver a concretagem ({formatarData(concretagem.data)})</button>
            : <p className="sub" style={{ margin: 0 }}>Use "Abrir a concretagem" na etapa no dia de concretar.</p>}
        </div>
      )}
      {fase === 'curar' && <CuraDaEtapa etapa={etapa} concretagem={concretagem} hoje={hoje} gravar={gravar} />}
      {fase === 'aceitar' && (
        <div>
          {!concretagem
            ? <p className="sub" style={{ margin: 0 }}>O aceite sai dos rompimentos dos caminhões, depois da concretagem.</p>
            : <>
                <p style={{ margin: 0 }}>Concreto: <span className={`o3d-aceite ${aceite}`}>{NOME_ACEITE[aceite]}</span>{vencidos ? <span className="erro-campo"> · {vencidos} {vencidos === 1 ? 'rompimento vencido' : 'rompimentos vencidos'} sem resultado</span> : null}</p>
                <small className="sub" style={{ margin: 0 }}>Aceite simplificado: maior corpo de prova aos 28 dias (sem ele, 62) ≥ fck da classe. Abaixo do fck, avise o projetista estrutural.</small>
                <div><button className="btn leve" style={{ marginTop: 6 }} onClick={() => verConcretagem(concretagem.id)}>Lançar os rompimentos</button></div>
              </>}
        </div>
      )}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
    </div>
  )
}

const textoNum = (v) => (v == null ? '' : String(v).replace('.', ','))
function ProgramacaoDaEtapa({ etapa, volume, gravar }) {
  const p0 = { ...PROGRAMACAO_PADRAO, ...etapa.programacao }
  const [p, setP] = useState({ hora: p0.hora, capacidade: textoNum(p0.capacidade), ritmo: textoNum(p0.ritmo), slump: textoNum(p0.slump) })
  const nums = { hora: p.hora, capacidade: lerNumero(p.capacidade), ritmo: lerNumero(p.ritmo), slump: lerNumero(p.slump) }
  const prog = programacaoDoDia(volume, nums)
  const campo = (k, rot, extra = {}) => <label className="gv-campo">{rot}<input value={p[k]} onChange={(ev) => setP({ ...p, [k]: ev.target.value })} {...extra} /></label>
  return (
    <div>
      <div className="o3d-datas">
        {campo('hora', 'Início', { type: 'time' })}
        {campo('capacidade', 'm³ por caminhão', { inputMode: 'decimal' })}
        {campo('ritmo', 'Ritmo (m³/h)', { inputMode: 'decimal' })}
        {campo('slump', 'Slump pedido (cm)', { inputMode: 'decimal' })}
      </div>
      {prog
        ? <ul className="o3d-contagem">
            <li>Caminhões<b>{prog.caminhoes} de {fmtNum(prog.capacidade)} m³</b></li>
            <li>Intervalo entre caminhões<b>{textoMinutos(prog.intervaloMin)}</b></li>
            <li>Lançamento<b>{textoMinutos(prog.duracaoMin)} · {prog.hora} → {prog.fim ?? 'passa da meia-noite'}</b></li>
            <li>Corpos de prova a moldar<b>{prog.cps} (2 por caminhão × 4 idades)</b></li>
          </ul>
        : <p className="sub" style={{ margin: 0 }}>Ponha peças com volume na etapa para calcular a programação.</p>}
      <small className="sub" style={{ margin: 0 }}>Peça à concreteira o volume, a classe, o slump, a hora do 1º caminhão e o intervalo acima. Confirme a bomba e a equipe.</small>
      <div><button className="btn" style={{ marginTop: 6 }} onClick={() => gravar({ programacao: nums }, 'Programação salva')}>Salvar a programação</button></div>
    </div>
  )
}

function LiberacaoDaEtapa({ etapa, concretagem, gravar }) {
  const check = etapa.checklist ?? {}
  const faltam = pendenciasDaLiberacao(check).length
  const marcar = (id, v) => gravar({ checklist: { [id]: check[id] === v ? null : v } })
  return (
    <div>
      {CHECKLIST_LIBERACAO.map((g) => (
        <div key={g.grupo}>
          <p className="rotulo" style={{ margin: '8px 0 2px' }}>{g.grupo}</p>
          <ul className="o3d-check">
            {g.itens.map(([id, texto]) => (
              <li key={id} className={check[id] ? 'marcado' : ''}>
                <span>{texto}</span>
                <button className={check[id] === 'ok' ? 'sim' : ''} aria-pressed={check[id] === 'ok'} onClick={() => marcar(id, 'ok')}>✓ Conferido</button>
                <button className={check[id] === 'na' ? 'sim' : ''} aria-pressed={check[id] === 'na'} onClick={() => marcar(id, 'na')}>N/A</button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {etapa.liberadaEm
        ? <p style={{ margin: '8px 0 0' }}><span className="o3d-aceite aprovado">✓ Liberada em {formatarData(etapa.liberadaEm)}{etapa.liberadaPor ? ` por ${etapa.liberadaPor}` : ''}</span>
            {!concretagem && <button className="link" onClick={() => gravar({ liberar: false }, 'Liberação desfeita')}>Desfazer</button>}</p>
        : <div style={{ marginTop: 8 }}>
            <button className="btn" disabled={faltam > 0} onClick={() => gravar({ liberar: true }, `✓ ${etapa.nome} liberada para concretar`)}>Liberar a concretagem</button>
            <small className="sub" style={{ margin: '4px 0 0', display: 'block' }}>{faltam ? `Faltam ${faltam} ${faltam === 1 ? 'item' : 'itens'}. Só o engenheiro libera.` : 'Tudo conferido. Só o engenheiro libera.'}</small>
          </div>}
    </div>
  )
}

function CuraDaEtapa({ etapa, concretagem, hoje, gravar }) {
  const base = concretagem?.data ?? etapa.data
  const pz = prazosDaEtapa(base, etapa.prazos)
  const [f, setF] = useState({ curaMetodo: etapa.pos?.curaMetodo ?? '', curaInicio: etapa.pos?.curaInicio ?? '', lateralEm: etapa.pos?.lateralEm ?? '', escorasEm: etapa.pos?.escorasEm ?? '',
    cura: String(pz?.cura ?? 7), lateral: String(pz?.lateral ?? 3), escoras: String(pz?.escoras ?? 21) })
  const set = (k) => (ev) => setF({ ...f, [k]: ev.target.value })
  const dia = (k) => <input type="date" value={f[k]} max={hoje} onChange={set(k)} />
  function salvar() {
    const prazos = Object.fromEntries(['cura', 'lateral', 'escoras'].map((k) => [k, Number(f[k])]))
    const pos = Object.fromEntries(['curaMetodo', 'curaInicio', 'lateralEm', 'escorasEm'].map((k) => [k, f[k] || null]))
    gravar({ pos, prazos }, 'Cura e desforma salvas')
  }
  return (
    <div>
      {!concretagem && <p className="sub" style={{ margin: 0 }}>As datas sugeridas contam da data prevista; depois de abrir a concretagem, contam do dia dela.</p>}
      <div className="o3d-datas">
        <label className="gv-campo">Método de cura<select value={f.curaMetodo} onChange={set('curaMetodo')}><option value="">Escolha…</option>{METODOS_CURA.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label className="gv-campo">Início da cura{dia('curaInicio')}</label>
      </div>
      <div className="o3d-datas">
        <label className="gv-campo">Cura (dias)<input inputMode="numeric" value={f.cura} onChange={set('cura')} /></label>
        <label className="gv-campo">Desforma lateral (dias)<input inputMode="numeric" value={f.lateral} onChange={set('lateral')} /></label>
        <label className="gv-campo">Escoras (dias)<input inputMode="numeric" value={f.escoras} onChange={set('escoras')} /></label>
      </div>
      {!pz && <p className="sub" style={{ margin: 0 }}>Ponha a data prevista na etapa (Editar) para ver as datas sugeridas.</p>}
      {pz && <ul className="o3d-contagem">
        <li>Manter a cura até<b>{formatarData(pz.fimCura)}</b></li>
        <li>Desforma lateral a partir de<b>{formatarData(pz.desformaLateral)}</b></li>
        <li>Retirada das escoras a partir de<b>{formatarData(pz.retiradaEscoras)}</b></li>
      </ul>}
      <small className="sub" style={{ margin: 0 }}>Prazos de referência: confirme com o projeto estrutural e com o resultado dos corpos de prova antes de retirar as escoras.</small>
      <div className="o3d-datas" style={{ marginTop: 6 }}>
        <label className="gv-campo">Desformou a lateral em{dia('lateralEm')}</label>
        <label className="gv-campo">Retirou as escoras em{dia('escorasEm')}</label>
      </div>
      <div><button className="btn" style={{ marginTop: 6 }} onClick={salvar}>Salvar a cura e a desforma</button></div>
    </div>
  )
}

function ConcretagensDoDia({ custoDe, lista, aberta, abrir, guidsSel, selecionar, modoSel, porGuidEl, nomePav, volumeDe, hoje, carga, relatorio, relatorioTodas }) {
  const [nova, setNova] = useState(false)
  if (aberta) return <ConcretagemAberta custoDe={custoDe} conc={aberta} fechar={() => abrir(null)} guidsSel={guidsSel} selecionar={selecionar} porGuidEl={porGuidEl} nomePav={nomePav} volumeDe={volumeDe} hoje={hoje} carga={carga} relatorio={relatorio} />
  return (
    <div style={{ marginTop: 12 }}>
      <RelatorioPorNumeroOuData lista={lista} relatorio={relatorio} relatorioTodas={relatorioTodas} />
      <p className="rotulo" style={{ margin: '12px 0 4px' }}>Concretagens · {lista.length}</p>
      {lista.map((c) => {
        const r = resumoDaConcretagem(c, volumeDe)
        return (
          <button key={c.id} className="o3d-caminhao o3d-conc" onClick={() => abrir(c.id)}>
            <b>{c.numero ? `Nº ${c.numero} · ` : ''}{formatarData(c.data)} · {c.titulo || `${c.pecas.length} peças`} · {c.classe}</b>
            <small className="sub" style={{ margin: 0 }}>{r.caminhoes} {r.caminhoes === 1 ? 'caminhão' : 'caminhões'} · entregue {m3t(r.entregue)}{r.pedido != null ? ` de ${m3t(r.pedido)} pedidos` : ''} · projeto {m3t(r.projeto)}{r.alertas ? ` · ⚠ ${r.alertas} ${r.alertas === 1 ? 'aviso' : 'avisos'}` : ''}</small>
            {textoDaFalha(c, hoje)
              ? <span className="o3d-aceite reprovado">{textoDaFalha(c, hoje)}</span>
              : <span className={`o3d-aceite ${r.situacao}`}>{NOME_ACEITE[r.situacao]}</span>}
          </button>
        )
      })}
      {nova
        ? <FormConcretagem guidsSel={guidsSel} selecionar={selecionar} modoSel={modoSel} porGuidEl={porGuidEl} nomePav={nomePav} volumeDe={volumeDe} hoje={hoje} carga={carga}
            fechar={(id) => { setNova(false); if (id) abrir(id) }} />
        : <button className="btn" style={{ marginTop: 10 }} onClick={() => setNova(true)}>+ Nova concretagem</button>}
    </div>
  )
}

// Relatório pelo nº da concretagem ou por uma data (todas as concretagens do dia, uma página cada).
function RelatorioPorNumeroOuData({ lista, relatorio, relatorioTodas }) {
  const [numero, setNumero] = useState('')
  const [data, setData] = useState('')
  const [erro, setErro] = useState(null)
  const [todas, setTodas] = useState({ ordem: 'numero', de: '', ate: '', completo: false })
  const numeros = [...new Set(lista.map((c) => c.numero).filter(Boolean))].sort((a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0))
  const datas = [...new Set(lista.map((c) => c.data))].sort().reverse()
  function gerar(filtro) {
    const achadas = concretagensPor(lista, filtro)
    if (!achadas.length) return setErro(filtro.numero ? `Nenhuma concretagem com o nº ${filtro.numero}.` : 'Nenhuma concretagem nessa data.')
    setErro(null)
    relatorio(achadas)
  }
  if (!lista.length) return null
  return (
    <div className="o3d-caminhao">
      <b>Relatório da concretagem</b>
      <div className="o3d-datas" style={{ marginTop: 6, alignItems: 'flex-end' }}>
        <label className="gv-campo">Pelo nº
          <select value={numero} onChange={(e) => setNumero(e.target.value)}><option value="">escolha</option>{numeros.map((n) => <option key={n} value={n}>Nº {n}</option>)}</select>
        </label>
        <button className="btn leve" disabled={!numero} onClick={() => gerar({ numero })}>Gerar pelo nº</button>
        <label className="gv-campo">Pela data
          <select value={data} onChange={(e) => setData(e.target.value)}><option value="">escolha</option>{datas.map((d) => <option key={d} value={d}>{formatarData(d)} · {lista.filter((c) => c.data === d).length} concretagem(ns)</option>)}</select>
        </label>
        <button className="btn leve" disabled={!data} onClick={() => gerar({ data })}>Gerar pela data</button>
      </div>
      <p className="rotulo" style={{ margin: '10px 0 4px' }}>Todas as concretagens</p>
      <div className="o3d-datas" style={{ alignItems: 'flex-end' }}>
        <label className="gv-campo">Em ordem de
          <select value={todas.ordem} onChange={(e) => setTodas({ ...todas, ordem: e.target.value })}><option value="numero">nº</option><option value="data">data</option></select>
        </label>
        <label className="gv-campo">De (opcional)<input type="date" value={todas.de} onChange={(e) => setTodas({ ...todas, de: e.target.value })} /></label>
        <label className="gv-campo">Até (opcional)<input type="date" value={todas.ate} onChange={(e) => setTodas({ ...todas, ate: e.target.value })} /></label>
        <button className="btn leve" onClick={() => (todas.de && todas.ate && todas.de > todas.ate ? setErro('A data "de" vem depois da data "até".') : (setErro(null), relatorioTodas(todas)))}>Gerar de todas</button>
      </div>
      <label style={{ display: "flex", gap: 6, alignItems: "center", marginTop: 6, fontSize: 14 }}><input type="checkbox" checked={todas.completo} onChange={(e) => setTodas({ ...todas, completo: e.target.checked })} /> Com o relatório completo de cada uma depois da tabela</label>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
    </div>
  )
}

const nomeDaPeca = (e, nomePav) => (e ? `${TIPOS[e.tipo]?.nome ?? e.tipo} ${e.nome || 'sem nome'} · ${nomePav[e.pavimentoId] ?? 'sem andar'}` : 'peça')

// Título sugerido pelas peças: "Laje e viga · 3º Pavimento".
function tituloDasPecas(guids, porGuidEl, nomePav) {
  const els = guids.map((g) => porGuidEl[g]).filter(Boolean)
  const tipos = [...new Set(els.map((e) => (TIPOS[e.tipo]?.nome ?? e.tipo).toLowerCase()))]
  const andares = [...new Set(els.map((e) => nomePav[e.pavimentoId]).filter(Boolean))]
  return [tipos.join(', ').replace(/^./, (x) => x.toUpperCase()), andares.join(', ')].filter(Boolean).join(' · ')
}

// Plano: a concretagem da peça tocada — nº, data, hora de início (equipe em campo) e de término. Sem concretagem, cria
// (a peça entra numa etapa e a concretagem do dia é aberta); com ela, edita. Os caminhões são lançados no Acompanhamento.
function DadosDaConcretagem({ conc, etapa, numero, hoje, classeIfc, carga, criar, irAcompanhamento, lancado, projeto, volumeConc, titulo = 'Nova concretagem desta peça' }) {
  const num = (n) => (n == null ? '' : String(n).replace('.', ','))
  const [c, setC] = useState({ numero: conc?.numero ?? numero, data: conc?.data ?? etapa?.data ?? hoje, horaInicio: conc?.horaInicio ?? '', classe: conc?.classe ?? classeIfc ?? '', pedido: num(pedidosDaConcretagem(conc)[0]?.m3 ?? conc?.pedidoM3), cargaCam: num(conc?.cargaCaminhao), fck: num(conc?.fckSolicitado) })
  const fckSolicitado = c.fck.trim() ? lerNumero(c.fck) : null
  const fckIfc = classeIfc ? fckDaClasse(lerClasse(classeIfc)) : null // do IFC: só leitura (pedido do dono, 10/12)
  const pedidoM3 = c.pedido.trim() ? lerNumero(c.pedido) : null
  const cargaCaminhao = c.cargaCam.trim() ? lerNumero(c.cargaCam) : null
  const nCam = caminhoesDoPedido({ solicitado: pedidoM3, projeto: volumeConc, carga: cargaCaminhao })
  // outros concretos na mesma concretagem, com outro fck (pedido do dono, 22/12)
  const [extras, setExtras] = useState(() => pedidosDaConcretagem(conc).slice(1).map((p) => ({ fck: num(p.fck), m3: num(p.m3) })))
  const lerExtra = (x) => ({ fck: x.fck.trim() ? lerNumero(x.fck) ?? NaN : null, m3: x.m3.trim() ? lerNumero(x.m3) ?? NaN : null })
  const pedidos = [{ fck: fckSolicitado, m3: pedidoM3 }, ...extras.map(lerExtra)]
  const somaPedida = pedidos.some((p) => p.m3 > 0) ? Math.round(pedidos.reduce((s, p) => s + (p.m3 > 0 ? p.m3 : 0), 0) * 1000) / 1000 : null
  const mudarExtra = (i, k) => (e) => { setExtras(extras.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x))); setOk(null) }
  const [erro, setErro] = useState(null)
  const [ok, setOk] = useState(null)
  const campo = (k) => (e) => { setC({ ...c, [k]: e.target.value }); setOk(null) }
  const travada = !!(conc?.classe || classeIfc)
  // do IFC (ou da concretagem) manda e acompanha a seleção feita depois de abrir o formulário
  const classe = conc?.classe || classeIfc || c.classe
  async function salvar() {
    const dados = { numero: c.numero, data: c.data, horaInicio: c.horaInicio || null, pedidoM3: somaPedida, cargaCaminhao, fckSolicitado, pedidos }
    const e = c.fck.trim() && fckSolicitado == null ? 'fck solicitado inválido: use um número em MPa, como 30.'
      : extras.length && fckSolicitado == null ? 'Com mais de um concreto, informe o fck solicitado do 1º.'
      : c.pedido.trim() && pedidoM3 == null ? 'Volume solicitado inválido: use um número em m³, como 42,5.'
      : c.cargaCam.trim() && cargaCaminhao == null ? 'Carga de cada caminhão inválida: use um número em m³, como 8.'
      : validarPedidos(pedidos.map((p) => ({ fck: Number.isNaN(p.fck) ? -1 : p.fck, m3: Number.isNaN(p.m3) ? -1 : p.m3 }))) ?? validarConcretagem({ ...dados, classe, pecas: ['x'], terminoPrevisto: conc?.terminoPrevisto })
    if (e) return setErro(e)
    setErro(null)
    const r = conc ? await carga.salvarConcDia({ ...conc, ...dados }) : await criar(classe, dados)
    if (r?.erro) return setErro(r.erro)
    setOk(conc ? '✓ Concretagem atualizada.' : '✓ Concretagem criada.')
  }
  return (
    <div className="o3d-caminhao" style={{ marginTop: 8 }}>
      <b>1 · {conc ? `Concretagem nº ${conc.numero || '—'}` : titulo}</b>
      <div className="o3d-datas" style={{ marginTop: 6 }}>
        {/* Ordem pedida pelo dono (10/12): nº automático, data programada, hora de início, tipo de concreto do IFC
            (travado), fck solicitado (o da nota é no caminhão; pedido do dono, 21/12); depois volume de projeto, solicitado e carga de cada caminhão. */}
        <label className="gv-campo">Nº da concretagem<input value={c.numero} readOnly title="Automático: segue a numeração das concretagens criadas" /></label>
        <label className="gv-campo">Data programada<input type="date" value={c.data} onChange={campo('data')} /></label>
        <label className="gv-campo">Hora de início<input type="time" value={c.horaInicio} onChange={campo('horaInicio')} /></label>
        <label className="gv-campo">Tipo de concreto{travada ? ' (do IFC)' : ''}<input value={classe} readOnly={travada} title={travada ? 'Vem do IFC: não se altera' : 'O IFC não traz a classe: informe'} onChange={campo('classe')} placeholder="C30" /></label>
        <label className="gv-campo">fck solicitado (MPa)<input inputMode="decimal" value={c.fck} onChange={campo('fck')} placeholder={fckIfc != null ? String(fckIfc) : '30'} /></label>
      </div>
      {fckSolicitado != null && fckIfc != null && fckSolicitado < fckIfc && <p className="erro-campo" role="alert">⚠ fck solicitado ({num(fckSolicitado)} MPa) abaixo do fck do concreto do IFC ({fckIfc} MPa).</p>}
      {/* Volume e caminhões (pedido do dono, 10/12): projeto calculado, solicitado e a carga de cada caminhão informados */}
      <div className="o3d-datas" style={{ marginTop: 6 }}>
        <label className="gv-campo">Volume de projeto<input value={volumeConc != null ? m3t(volumeConc) : 'sem volume no IFC'} readOnly /></label>
        <label className="gv-campo">Volume solicitado (m³)<input inputMode="decimal" value={c.pedido} onChange={campo('pedido')} placeholder={volumeConc != null ? num(volumeConc) : '42,5'} /></label>
        <label className="gv-campo">Carga de cada caminhão (m³)<input inputMode="decimal" value={c.cargaCam} onChange={campo('cargaCam')} placeholder="8" /></label>
      </div>
      {extras.map((x, i) => {
        const p = lerExtra(x)
        const n = caminhoesDoPedido({ solicitado: p.m3, carga: cargaCaminhao })
        return (
          <div key={i} className="o3d-datas" style={{ marginTop: 6 }}>
            <label className="gv-campo">Concreto {i + 2} · fck solicitado (MPa)<input inputMode="decimal" value={x.fck} onChange={mudarExtra(i, 'fck')} placeholder="40" /></label>
            <label className="gv-campo">Volume solicitado (m³)<input inputMode="decimal" value={x.m3} onChange={mudarExtra(i, 'm3')} placeholder="8" />{n && <small className="sub">{n.caminhoes} {n.caminhoes === 1 ? 'caminhão' : 'caminhões'}</small>}</label>
            <button type="button" className="link" style={{ alignSelf: 'end' }} onClick={() => { setExtras(extras.filter((_, j) => j !== i)); setOk(null) }}>Tirar</button>
          </div>
        )
      })}
      <button type="button" className="link" onClick={() => { setExtras([...extras, { fck: '', m3: '' }]); setOk(null) }}>+ Pedir outro concreto (outro fck)</button>
      {extras.length > 0 && <p className="sub" style={{ margin: '4px 0 0' }}>Total solicitado: {m3t(somaPedida)}. No caminhão, escolha de qual concreto ele é. A conta de caminhões abaixo é do 1º concreto.</p>}
      <p className="sub" role="status" style={{ margin: '4px 0 0' }}>
        {nCam ? <><b>{nCam.caminhoes} {nCam.caminhoes === 1 ? 'caminhão' : 'caminhões'}</b> para {m3t(nCam.volume)} ({nCam.peloSolicitado ? 'solicitado' : 'projeto'}): {nCam.cheios === nCam.caminhoes ? `todos cheios com ${m3t(cargaCaminhao)}` : nCam.caminhoes === 1 ? `um caminhão com ${m3t(nCam.ultimo)}` : `${nCam.cheios ? `${nCam.cheios} ${nCam.cheios === 1 ? 'cheio' : 'cheios'} com ${m3t(cargaCaminhao)} e ` : ''}o último com ${m3t(nCam.ultimo)} (quebrado)`}<br /><small>{nCam.cargas.map((c, k) => `${k + 1}º ${String(c).replace('.', ',')} m³`).join(' · ')}</small></>
          : 'Informe a carga de cada caminhão para saber quantos caminhões vêm.'}
      </p>
      {conc && lancado !== undefined && <small className="sub" style={{ margin: 0 }}>{conc.caminhoes.length} {conc.caminhoes.length === 1 ? 'caminhão' : 'caminhões'} · lançado nesta peça {m3t(lancado)} de {m3t(projeto)} de projeto</small>}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      {ok && <p className="sub" role="status" style={{ margin: '4px 0 0' }}>{ok}</p>}
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
        <button className="btn" onClick={salvar}>{conc ? 'Salvar' : 'Criar a concretagem'}</button>
        {conc && <button className="btn leve" onClick={irAcompanhamento}>Lançar os caminhões (Acompanhamento) →</button>}
      </div>
    </div>
  )
}

// Concretagem do Plano em montagem (pedido do dono, 10/12): 1 dados, 2 elementos (seleciona no 3D e confirma),
// 3 equipe de cada elemento, 4 término. Os caminhões vão no Acompanhamento.
function ConcretagemEmMontagem({ custoDe, conc, etapa, hoje, carga, porGuidEl, volumeDe, classeDe, nomePav, guidsSel, modoSel, selecionar, limparSel, planejamento, irAcompanhamento, aoFinalizar, registrosDe }) {
  const [erro, setErro] = useState(null)
  const [fora, setFora] = useState([]) // blocos desmarcados na alocação de equipe (começa com todos)
  const els = conc.pecas.map((g) => porGuidEl[g]).filter(Boolean)
  const escolhidos = els.filter((e) => !fora.includes(e.guid))
  // equipe já alocada em cada bloco (pedido do dono, 10/12): mostra para não alocar duas vezes
  const equipeNoBloco = (g) => registrosDe(g).filter((r) => r.equipe?.length).map((r) => `${r.servico ?? 'serviço'} (${r.equipe.length})`)
  const comEquipe = els.filter((e) => equipeNoBloco(e.guid).length)
  const marcadosComEquipe = escolhidos.filter((e) => equipeNoBloco(e.guid).length)
  const novos = guidsSel.filter((g) => !conc.pecas.includes(g))
  const vol = els.length ? Math.round(els.reduce((s, e) => s + (volumeDe(e.guid) ?? 0), 0) * 1000) / 1000 : null
  async function mudar(m, msg) {
    setErro(null)
    const r = await carga.pecasConc(conc.id, m, msg)
    if (r?.erro) setErro(r.erro)
    return r
  }
  return (
    <>
      <DadosDaConcretagem key={`dados-${conc.data}`} conc={conc} etapa={etapa} hoje={hoje} carga={carga} classeIfc={els.map((e) => classeDe(e.guid)).find(Boolean)} volumeConc={vol} irAcompanhamento={irAcompanhamento} />
      <div className="o3d-caminhao" style={{ marginTop: 8 }}>
        <b>Elementos da concretagem · {els.length}{vol != null ? ` · ${m3t(vol)}` : ''}</b>
        {els.length > 0 && <CustoDoConcreto custo={custoDe(conc.pecas, [conc])} />}
        {!modoSel
          ? <><small className="sub" style={{ margin: 0 }}>Toque em "Selecionar elementos no 3D", marque as peças e confirme.</small>
            <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 6 }}><button className="btn" onClick={selecionar}>Selecionar elementos no 3D</button></div></>
          : <><small className="sub" style={{ margin: 0 }} role="status">{novos.length ? `${novos.length} ${novos.length === 1 ? 'elemento novo marcado' : 'elementos novos marcados'}.` : 'Toque nas peças de concreto no 3D (Ctrl + clique ou retângulo juntam várias).'}</small>
            <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 6 }}>
              <button className="btn" disabled={!novos.length} onClick={async () => { const r = await mudar({ por: novos }, `✓ ${novos.length} ${novos.length === 1 ? 'elemento ligado' : 'elementos ligados'} à concretagem nº ${conc.numero}`); if (!r?.erro) limparSel() }}>Confirmar {novos.length || ''} {novos.length === 1 ? 'elemento' : 'elementos'}</button>
              <button className="link" onClick={limparSel}>Cancelar</button>
            </div></>}
        {erro && <p className="erro-campo" role="alert">{erro}</p>}
        {els.length > 0 && (
          <ul className="o3d-lista-pecas" style={{ margin: '8px 0 0', padding: 0, listStyle: 'none' }}>
            {els.map((e) => (
              <li key={e.guid} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', padding: '3px 0' }}>
                <span>{nomeDaPeca(e, nomePav)} · {m3t(volumeDe(e.guid))}</span>
                <button className="link" onClick={() => window.confirm(`Tirar ${nomeDaPeca(e, nomePav)} da concretagem?`) && mudar({ tirar: [e.guid] }, 'Elemento tirado da concretagem')}>Tirar</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="o3d-caminhao" style={{ marginTop: 8 }}>
        <b>2 · Alocação de equipe</b>
        {!els.length
          ? <small className="sub" style={{ margin: 0 }}>Selecione os elementos da concretagem no 3D (acima) para alocar a equipe aqui.</small>
          : <>
            {/* blocos onde a equipe vai (pedido do dono, 10/12): "Todos" ou vários marcados; a equipe marcada vale para todos eles */}
            <div style={{ marginTop: 6 }}>
              <label className="marcar-linha"><input type="checkbox" checked={escolhidos.length === els.length} onChange={(ev) => setFora(ev.target.checked ? [] : els.map((e) => e.guid))} /><b>Todos os blocos ({els.length})</b></label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 14px' }}>
                {els.map((e) => { const eq = equipeNoBloco(e.guid); return <label key={e.guid} className="marcar-linha"><input type="checkbox" checked={!fora.includes(e.guid)} onChange={() => setFora(fora.includes(e.guid) ? fora.filter((g) => g !== e.guid) : [...fora, e.guid])} />{nomeDaPeca(e, nomePav)}{eq.length ? <small style={{ color: 'var(--ok)' }}>✓ equipe: {eq.join(' · ')}</small> : <small>sem equipe</small>}</label> })}
              </div>
              <p className="sub" role="status" style={{ margin: '4px 0 0' }}><b style={comEquipe.length === els.length ? { color: 'var(--ok)' } : undefined}>{comEquipe.length} de {els.length} {els.length === 1 ? 'bloco' : 'blocos'} com equipe alocada</b>
                {comEquipe.length > 0 && comEquipe.length < els.length && <> · <button className="link" onClick={() => setFora(comEquipe.map((e) => e.guid))}>marcar só os sem equipe</button></>}</p>
              {marcadosComEquipe.length > 0 && <p className="erro-campo" role="alert" style={{ margin: '4px 0 0' }}>⚠ {marcadosComEquipe.length} dos blocos marcados já {marcadosComEquipe.length === 1 ? 'tem' : 'têm'} equipe: salvar de novo troca a equipe do mesmo serviço (não duplica).</p>}
            </div>
            {escolhidos.length ? planejamento(escolhidos, conc.data) : <small className="sub" style={{ margin: 0 }}>Marque pelo menos um bloco.</small>}
          </>}
      </div>
      <RelogioDaConcretagem key={`relogio-${conc.id}`} conc={conc} carga={carga} aoFinalizar={aoFinalizar} />
    </>
  )
}

// 3º passo da concretagem do Plano (pedido do dono, 10/12): hora em tempo real, "Finalizar" grava o dia e a hora
// do clique e mostra quanto tempo levou (do início do serviço ao fim). Sem hora de início, "Começar agora" grava a hora.
function RelogioDaConcretagem({ conc, carga, aoFinalizar }) {
  const [agora, setAgora] = useState(() => new Date())
  const [erro, setErro] = useState(null)
  const [retro, setRetro] = useState({ dia: '', hora: '' }) // término informado (lançamento retroativo); vazio = agora
  useEffect(() => {
    if (conc.finalizada) return undefined
    const t = setInterval(() => setAgora(new Date()), 1000) // só relógio de tela, não consulta o servidor
    return () => clearInterval(t)
  }, [conc.finalizada])
  const hora = agora.toTimeString().slice(0, 8)
  const dia = hojeISO(agora)
  const decorrido = duracaoDaConcretagem(conc, conc.finalizada ? null : { dia, hora: hora.slice(0, 5) })
  async function gravar(campos) {
    const r = await carga.salvarConcDia({ ...conc, ...campos })
    setErro(r?.erro ?? null)
    return r
  }
  async function salvarFim() {
    const fimDia = retro.dia || dia
    const fimHora = retro.hora || hora.slice(0, 5)
    if (!conc.horaInicio) return setErro('Informe a hora de início no passo 1 (ou toque em "Começar agora").')
    const problema = problemaDoTermino(conc, { dia: fimDia, hora: fimHora }, diaEHora())
    if (problema) return setErro(problema)
    if (!window.confirm(`Salvar o término da concretagem nº ${conc.numero || '—'} em ${formatarData(fimDia)} às ${fimHora}?`)) return
    const r = await gravar({ finalizada: fimDia, horaFim: fimHora })
    if (!r?.erro) { await carga.marcarConcretagem(conc.pecas, conc.data, fimDia); aoFinalizar?.() }
  }
  return (
    <div className="o3d-caminhao" style={{ marginTop: 8 }}>
      <b>3 · Finalizar a concretagem</b>
      <NaoRealizada conc={conc} carga={carga} />
      {situacaoProgramada(conc, dia) === 'nao_realizada' ? null : conc.finalizada
        ? <>
          <p style={{ margin: '6px 0 0' }}><b style={{ color: 'var(--ok)' }}>✓ Finalizada em {formatarData(conc.finalizada)}{conc.horaFim ? ` às ${conc.horaFim}` : ''}</b></p>
          <p style={{ margin: '4px 0 0', fontSize: '1.4em' }}>Tempo da concretagem: <b>{textoMinutos(decorrido)}</b></p>
          <small className="sub" style={{ margin: 0 }}>De {formatarData(conc.data)}{conc.horaInicio ? ` às ${conc.horaInicio}` : ''} até {formatarData(conc.finalizada)}{conc.horaFim ? ` às ${conc.horaFim}` : ''}.</small>{' '}
          <button className="link" onClick={async () => { const r = await gravar({ finalizada: null, horaFim: null }); if (!r?.erro) await carga.marcarConcretagem(conc.pecas, conc.data, null) }}>Desfazer</button>
        </>
        : <>
          <p role="timer" aria-live="off" style={{ margin: '6px 0 0', fontSize: '2em', fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>{hora}</p>
          <small className="sub" style={{ margin: 0 }}>
            {conc.horaInicio ? `Início: ${formatarData(conc.data)} às ${conc.horaInicio}${decorrido != null && situacaoProgramada(conc, dia) !== 'sem_justificativa' ? ` · em andamento há ${textoMinutos(decorrido)}` : ''}` : 'Sem hora de início: informe no passo 1.'}
          </small>
          <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
            {!conc.horaInicio && situacaoProgramada(conc, dia) !== 'sem_justificativa' && <button className="btn leve" onClick={async () => { const r = await gravar({ data: dia, horaInicio: hora.slice(0, 5) }); if (!r?.erro) await carga.marcarConcretagem(conc.pecas, dia, null) }}>Começar agora</button>}
          </div>
          {/* lançamento retroativo (pedido do dono, 10/12): dia e hora do término; vazio = agora */}
          <div className="o3d-datas" style={{ marginTop: 8 }}>
            <label className="gv-campo">Dia do término<input type="date" value={retro.dia} min={conc.data} onChange={(e) => setRetro({ ...retro, dia: e.target.value })} /></label>
            <label className="gv-campo">Hora do término<input type="time" value={retro.hora} onChange={(e) => setRetro({ ...retro, hora: e.target.value })} /></label>
          </div>
          <small className="sub" style={{ margin: 0 }}>Vazio = agora. Preencha só se for lançar uma concretagem que já terminou.</small>
          <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
            <button className="btn" onClick={salvarFim}>Salvar e finalizar a concretagem</button>
          </div>
        </>}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
    </div>
  )
}

// 3º passo do Plano (pedido do dono, 10/12): depois da equipe, o término previsto do serviço (e a hora de término, se já souber).
function TerminoPrevisto({ conc, carga, passo }) {
  const [t, setT] = useState({ terminoPrevisto: conc.terminoPrevisto ?? '', horaFim: conc.horaFim ?? '' })
  const [erro, setErro] = useState(null)
  const [ok, setOk] = useState(null)
  async function salvar() {
    const dados = { ...conc, terminoPrevisto: t.terminoPrevisto || null, horaFim: t.horaFim || null }
    const e = validarConcretagem({ ...dados, semPecas: true })
    if (e) return setErro(e)
    const r = await carga.salvarConcDia(dados)
    if (r?.erro) return setErro(r.erro)
    setErro(null); setOk('✓ Término previsto salvo.')
  }
  return (
    <div className="o3d-caminhao" style={{ marginTop: 8 }}>
      <b>{passo ?? 3} · Término previsto</b>
      <div className="o3d-datas" style={{ marginTop: 6 }}>
        <label className="gv-campo">Data de término prevista<input type="date" value={t.terminoPrevisto} min={conc.data} onChange={(e) => { setT({ ...t, terminoPrevisto: e.target.value }); setOk(null) }} /></label>
        <label className="gv-campo">Hora de término<input type="time" value={t.horaFim} onChange={(e) => { setT({ ...t, horaFim: e.target.value }); setOk(null) }} /></label>
      </div>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      {ok && <p className="sub" role="status" style={{ margin: '4px 0 0' }}>{ok}</p>}
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}><button className="btn" onClick={salvar}>Salvar o término previsto</button></div>
      <NaoRealizada conc={conc} carga={carga} />
      {situacaoProgramada(conc, hojeISO()) !== 'nao_realizada' && <FinalizarConcretagem conc={conc} carga={carga} />}
    </div>
  )
}

// Programada e não aconteceu (pedido do dono, 18/12): registra o motivo e a justificativa (obrigatórios) e, se já
// souber, a nova data; registrada, mostra o porquê, deixa remarcar ou desfazer. O histórico fica sempre à vista.
function NaoRealizada({ conc, carga }) {
  const [f, setF] = useState(null) // { motivo, justificativa, novaData } com o formulário aberto
  const [nova, setNova] = useState('')
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const hoje = hojeISO()
  const sit = situacaoProgramada(conc, hoje)
  const historico = historicoNaoRealizada(conc)
  const depois = somarDias(conc.data, 1)
  const gravar = async (fn) => {
    setSalvando(true)
    const r = await fn()
    setSalvando(false)
    setErro(r?.erro ?? null)
    return r
  }
  async function registrar() {
    const problema = validarNaoRealizada(conc, f, hoje)
    if (problema) return setErro(problema)
    const r = await gravar(() => carga.naoRealizada(conc.id, { ...f, novaData: f.novaData || null }))
    if (!r?.erro) setF(null)
  }
  const mudar = (campos) => { setErro(null); setF({ ...f, ...campos }) }
  const podeRegistrar = podeRegistrarNaoRealizada(conc, hoje)
  if (!historico.length && !podeRegistrar) return null
  return (
    <div className="o3d-nao-realizada">
      {sit === 'sem_justificativa' && <p className="erro-campo" role="alert" style={{ margin: 0 }}>⚠ Programada para {formatarData(conc.data)} e não aconteceu: registre a justificativa. Se aconteceu, lance os caminhões ou o término.</p>}
      {historico.map((x, i) => (
        <p key={i} style={{ margin: '4px 0 0' }}>
          <b className="o3d-aceite reprovado">NÃO REALIZADA em {formatarData(x.data)}</b> · {x.motivo}<br />
          {x.justificativa}<br />
          <small className="sub" style={{ margin: 0 }}>{x.novaData ? `Remarcada para ${formatarData(x.novaData)} · ` : ''}registrado por {x.por} em {formatarData(x.em)}</small>
        </p>
      ))}
      {sit === 'nao_realizada' && (
        <div className="o3d-datas" style={{ marginTop: 8, alignItems: 'flex-end' }}>
          <label className="gv-campo">Programar nova data<input type="date" value={nova} min={depois} onChange={(e) => { setNova(e.target.value); setErro(null) }} /></label>
          <button className="btn" disabled={!nova || salvando} onClick={() => (problemaDaNovaData(conc, nova) ? setErro(problemaDaNovaData(conc, nova)) : gravar(() => carga.salvarConcDia({ ...conc, data: nova, terminoPrevisto: conc.terminoPrevisto >= nova ? conc.terminoPrevisto : null })))}>Remarcar</button>
        </div>
      )}
      {historico.length > 0 && sit !== 'realizada' && !f && <button className="link" disabled={salvando} onClick={() => window.confirm(`Desfazer o registro de não realizada em ${formatarData(historico.at(-1).data)}? A justificativa é apagada e a data volta para esse dia.`) && gravar(() => carga.desfazerNaoRealizada(conc.id))}>Desfazer o registro</button>}
      {podeRegistrar && !f && <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}><button className="btn leve" onClick={() => setF({ motivo: '', justificativa: '', novaData: '' })}>✕ Não foi realizada</button></div>}
      {podeRegistrar && f && (
        <div style={{ marginTop: 8 }}>
          <b>Por que a concretagem de {formatarData(conc.data)} não aconteceu?</b>
          <div className="o3d-datas" style={{ marginTop: 6 }}>
            <label className="gv-campo">Motivo<select value={f.motivo} onChange={(e) => mudar({ motivo: e.target.value })}><option value="">escolha</option>{MOTIVOS_NAO_REALIZADA.map((m) => <option key={m}>{m}</option>)}</select></label>
            <label className="gv-campo">Nova data (se já souber)<input type="date" value={f.novaData} min={depois} onChange={(e) => mudar({ novaData: e.target.value })} /></label>
          </div>
          <label className="gv-campo" style={{ marginTop: 6 }}>Justificativa (obrigatória)<textarea rows={3} value={f.justificativa} onChange={(e) => mudar({ justificativa: e.target.value })} placeholder="Ex.: choveu desde as 6h e a laje ficou alagada" /></label>
          <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
            <button className="btn" disabled={salvando} onClick={registrar}>Registrar como não realizada</button>
            <button className="link" onClick={() => { setF(null); setErro(null) }}>Cancelar</button>
          </div>
        </div>
      )}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
    </div>
  )
}

function FormConcretagem({ inicial = null, guidsSel, selecionar, modoSel, porGuidEl, nomePav, volumeDe, hoje, carga, fechar }) {
  const [c, setC] = useState({ numero: inicial?.numero ?? '', horaInicio: inicial?.horaInicio ?? '', horaFim: inicial?.horaFim ?? '', data: inicial?.data ?? hoje, classe: inicial?.classe ?? '', pedido: inicial?.pedidoM3 != null ? String(inicial.pedidoM3).replace('.', ',') : '', concreteira: inicial?.concreteira ?? '', titulo: inicial?.titulo ?? '' })
  const [trocarPecas, setTrocarPecas] = useState(!inicial)
  const [erro, setErro] = useState(null)
  const pecas = trocarPecas ? guidsSel : inicial.pecas
  const projeto = pecas.reduce((s, g) => s + (volumeDe(g) ?? 0), 0)
  const campo = (k) => (e) => setC({ ...c, [k]: e.target.value })
  async function salvar() {
    const pedidoM3 = c.pedido.trim() ? lerNumero(c.pedido) : null
    const dados = { id: inicial?.id, numero: c.numero, horaInicio: c.horaInicio || null, horaFim: c.horaFim || null, data: c.data, classe: c.classe, pedidoM3, concreteira: c.concreteira, titulo: c.titulo.trim() || tituloDasPecas(pecas, porGuidEl, nomePav), pecas }
    const e = c.pedido.trim() && pedidoM3 == null ? 'Volume pedido inválido: use um número em m³, como 42,5.' : validarConcretagem({ ...dados, classe: lerClasse(c.classe) })
    if (e) return setErro(e)
    const r = await carga.salvarConcDia(dados)
    if (r.erro) return setErro(r.erro)
    fechar(inicial?.id ?? r.data.filter(ehConcretagemDoDia).at(-1)?.id)
  }
  return (
    <div className="o3d-caminhao">
      <b>{inicial ? 'Editar a concretagem' : 'Nova concretagem'}</b>
      <div className="o3d-datas" style={{ marginTop: 6 }}>
        <label className="gv-campo">Nº da concretagem<input value={c.numero} onChange={campo('numero')} /></label>
        <label className="gv-campo">Data da concretagem<input type="date" value={c.data} onChange={campo('data')} /></label>
        <label className="gv-campo">Hora de início (equipe em campo)<input type="time" value={c.horaInicio} onChange={campo('horaInicio')} /></label>
        <label className="gv-campo">Hora de término<input type="time" value={c.horaFim} onChange={campo('horaFim')} /></label>
        <label className="gv-campo">Classe do concreto<input value={c.classe} onChange={campo('classe')} placeholder="C30" /></label>
        <label className="gv-campo">Volume pedido (m³)<input inputMode="decimal" value={c.pedido} onChange={campo('pedido')} placeholder="42,5" /></label>
        <label className="gv-campo">Concreteira<input value={c.concreteira} onChange={campo('concreteira')} /></label>
      </div>
      <label className="gv-campo" style={{ marginTop: 6 }}>Nome (opcional)<input value={c.titulo} onChange={campo('titulo')} placeholder={tituloDasPecas(pecas, porGuidEl, nomePav) || 'Laje do 3º pavimento'} /></label>
      <p className="sub" style={{ margin: '8px 0 0' }} role="status">
        {pecas.length ? <><b>{pecas.length} {pecas.length === 1 ? 'peça' : 'peças'}</b> de concreto · projeto {m3t(Math.round(projeto * 1000) / 1000)}</> : 'Nenhuma peça escolhida.'}{' '}
        {trocarPecas && (modoSel ? 'Toque nas peças no 3D (ou escolha o andar e "o andar inteiro") para pôr ou tirar.' : 'Use "Selecionar peças no 3D" e toque nas peças que vão ser concretadas.')}
      </p>
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 6 }}>
        {trocarPecas
          ? !modoSel && <button className="btn leve" onClick={selecionar}>Selecionar peças no 3D</button>
          : <button className="btn leve" onClick={() => { setTrocarPecas(true); selecionar() }}>Trocar as peças pela seleção</button>}
      </div>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
        <button className="btn" onClick={salvar}>{inicial ? 'Salvar' : 'Abrir a concretagem'}</button>
        <button className="link" onClick={() => fechar(null)}>Cancelar</button>
      </div>
    </div>
  )
}

function ConcretagemAberta({ custoDe, conc, fechar, guidsSel, selecionar, porGuidEl, nomePav, volumeDe, hoje, carga, relatorio, guidAtual, semACaminho = false }) {
  const [editando, setEditando] = useState(conc.caminhoes.length === 0 && !conc.aCaminho?.length ? 'novo' : null) // 'novo' | 'dados' | id do caminhão
  const [proximo, setProximo] = useState(novoIdACaminho) // id do próximo caminhão
  const r = resumoDaConcretagem(conc, volumeDe)
  const lista = [...conc.caminhoes].sort((a, b) => a.chegada.localeCompare(b.chegada))
  const [vista, setVista] = useState('caminhoes')
  const naoFoi = situacaoProgramada(conc, hoje) === 'nao_realizada'
  const nomeDe = (g) => nomeDaPeca(porGuidEl[g], nomePav)
  const vpe = volumesPorElemento(conc, volumeDe)
  if (editando === 'dados') return <FormConcretagem inicial={conc} guidsSel={guidsSel} selecionar={selecionar} modoSel porGuidEl={porGuidEl} nomePav={nomePav} volumeDe={volumeDe} hoje={hoje} carga={carga} fechar={() => setEditando(null)} />
  return (
    <div style={{ marginTop: 12 }}>
      <div className="o3d-painel-topo">
        <b>{conc.numero ? `Concretagem nº ${conc.numero} · ` : ''}{formatarData(conc.data)}{conc.horaInicio ? ` · início ${conc.horaInicio}` : ''}{conc.horaFim ? ` · término ${conc.horaFim}` : ''} · {conc.titulo || `${conc.pecas.length} peças`}</b>
        <span>
          <button className="link" onClick={() => setEditando('dados')}>Editar</button>
          <button className="link" onClick={() => window.confirm('Apagar esta concretagem, os caminhões, os corpos de prova e as justificativas dela?') && carga.apagarConcDia(conc.id).then(() => fechar?.())}>Apagar</button>
          {fechar && <button className="link" onClick={fechar}>← Concretagens</button>}
        </span>
      </div>
      <ul className="o3d-contagem">
        <li>Classe<b>{conc.classe ?? '—'}{r.fck != null ? ` · fck ${r.fck} MPa` : ''}</b></li>
        <li>Pedido{conc.concreteira ? ` (${conc.concreteira})` : ''}<b>{m3t(r.pedido)}</b></li>
        <li>Entregue · {r.caminhoes} {r.caminhoes === 1 ? 'caminhão' : 'caminhões'} · {r.cps} CPs moldados<b>{m3t(r.entregue)}</b></li>
        {r.sobraDoPedido != null && <li>{r.sobraDoPedido >= 0 ? 'Falta chegar do pedido' : 'Chegou além do pedido'}<b>{m3t(Math.abs(r.sobraDoPedido))}</b></li>}
        <li>Projeto · {conc.pecas.length} {conc.pecas.length === 1 ? 'peça' : 'peças'}{r.semVolume ? ` (${r.semVolume} sem volume)` : ''}<b>{m3t(r.projeto)}</b></li>
        {r.difProjeto != null && <li>Entregue − projeto<b>{r.difProjeto > 0 ? '+' : ''}{m3t(r.difProjeto)}</b></li>}
        <li>Resultado<b className={`o3d-aceite ${r.situacao}`}>{NOME_ACEITE[r.situacao]}</b></li>
      </ul>
      <CustoDoConcreto custo={custoDe(conc.pecas, [conc])} />
      <NaoRealizada conc={conc} carga={carga} />
      {!naoFoi && <div className="o3d-abas" role="tablist" style={{ marginTop: 10 }}>
        <button role="tab" aria-selected={vista === 'caminhoes'} onClick={() => setVista('caminhoes')}>Caminhões · {lista.length}</button>
        <button role="tab" aria-selected={vista === 'elementos'} onClick={() => setVista('elementos')}>Volume lançado · {conc.pecas.length}</button>
      </div>}
      {!naoFoi && vista === 'elementos' && (
        <div>
          <table className="o3d-tabela">
            <thead><tr><th>Elemento</th><th>Projeto</th><th>Lançado</th><th>Lançado − projeto</th><th>Caminhões (NF)</th></tr></thead>
            <tbody>{vpe.linhas.map((l) => (
              <tr key={l.guid}>
                <td>{nomeDe(l.guid)}</td><td>{m3t(l.projeto)}</td><td><b>{m3t(l.lancado)}</b></td>
                <td className={l.dif == null ? '' : l.dif > 0 ? 'mais' : l.dif < 0 ? 'menos' : ''}>{l.dif == null ? (l.lancado ? '—' : `falta ${m3t(l.falta)}`) : `${l.dif > 0 ? '+' : ''}${m3t(l.dif)}`}</td>
                <td>{l.caminhoes.join(', ') || '—'}</td>
              </tr>
            ))}</tbody>
          </table>
          {vpe.naoDistribuido > 0 && <p className="erro-campo" style={{ margin: '6px 0 0' }}>⚠ {m3t(vpe.naoDistribuido)} entregues sem peça: lance em outra peça (Acompanhamento → "Usar caminhão já lançado") ou fica como perda.</p>}
          <small className="sub" style={{ margin: 0 }}>Cada caminhão diz quanto foi em cada peça (no formulário, "Onde este caminhão foi lançado"). Concretagem de uma peça só: o caminhão todo vai nela.</small>
        </div>
      )}
      {!naoFoi && vista === 'caminhoes' && <>
      {lista.map((k, i) => editando === k.id
        ? <FormCaminhaoDoDia key={k.id} conc={conc} inicial={k} titulo={`Caminhão ${i + 1}`} carga={carga} fechar={() => setEditando(null)} nomeDe={nomeDe} volumeDe={volumeDe} />
        : <CaminhaoDoDia key={k.id} k={k} i={i} conc={conc} carga={carga} editar={() => setEditando(k.id)} nomeDe={nomeDe} volumeDe={volumeDe} guidAtual={guidAtual} />)}
      {!semACaminho && <ACaminho emEdicao={editando === 'novo' ? proximo : null} conc={conc} carga={carga} nomeDe={nomeDe} volumeDe={volumeDe} />}
      {editando === 'novo'
        ? <FormCaminhaoDoDia key={proximo} conc={conc} titulo={`Caminhão ${lista.length + 1} (novo)`} carga={carga} fechar={() => setEditando(null)} podeFechar={lista.length > 0} idNovo={proximo} outro={() => setProximo(novoIdACaminho())} nomeDe={nomeDe} volumeDe={volumeDe} />
        : <button className="btn" style={{ marginTop: 10 }} onClick={() => { setProximo(novoIdACaminho()); setEditando('novo') }}>+ Caminhão</button>}
      </>}
      {(lista.length > 0 || conc.naoRealizadas?.length > 0) && <button className="btn leve" style={{ marginTop: 10, marginLeft: 8 }} onClick={() => relatorio(conc)}>Relatório da concretagem (PDF)</button>}
      {lista.length > 0 && <FinalizarConcretagem conc={conc} carga={carga} />}
    </div>
  )
}

const diaEHora = (d = new Date()) => ({ dia: hojeISO(d), hora: d.toTimeString().slice(0, 5) })
// Finalizar a concretagem (Acompanhamento e peça tocada no Plano): o botão abre o dia e a hora do término (pedido do
// dono, 17/12: concretagem retroativa), já com agora se ela é de hoje; o início é o informado, a chegada do 1º
// caminhão ou o digitado aqui. Marca o término das peças. Finalizada, "Alterar data e hora" corrige.
function FinalizarConcretagem({ conc, carga }) {
  const [erro, setErro] = useState(null)
  const [f, setF] = useState(null) // { dia, hora, inicio } enquanto o formulário está aberto
  const [salvando, setSalvando] = useState(false)
  const abertos = conc.caminhoes.filter((c) => !c.descarregado).length + (conc.aCaminho?.length ?? 0)
  const inicio = inicioDaConcretagem(conc)
  const comInicio = { ...conc, horaInicio: inicio ?? (f?.inicio || null) }
  const abrir = () => { setErro(null); setF({ ...terminoSugerido(conc, diaEHora()), inicio: '' }) }
  const mudar = (campos) => { setErro(null); setF({ ...f, ...campos }) }
  async function finalizar() {
    const problema = problemaDoTermino(comInicio, f, diaEHora())
    if (problema) return setErro(problema)
    setSalvando(true)
    const r = await carga.salvarConcDia({ ...comInicio, finalizada: f.dia, horaFim: f.hora })
    if (!r?.erro) await carga.marcarConcretagem(conc.pecas, conc.data, f.dia)
    setSalvando(false)
    if (r?.erro) return setErro(r.erro)
    setErro(null); setF(null)
  }
  async function desfazer() {
    const r = await carga.salvarConcDia({ ...conc, finalizada: null, horaFim: null })
    if (r?.erro) return setErro(r.erro)
    await carga.marcarConcretagem(conc.pecas, conc.data, null)
  }
  const duracao = f ? duracaoDaConcretagem({ ...comInicio, finalizada: f.dia, horaFim: f.hora }) : conc.finalizada ? duracaoDaConcretagem(comInicio) : null
  return (
    <div className="o3d-lancar" style={{ marginTop: 12 }}>
      {f
        ? <>
          <b>Término da concretagem nº {conc.numero || '—'}</b>
          <div className="o3d-datas" style={{ marginTop: 6 }}>
            {!inicio && <label className="gv-campo">Hora de início ({formatarData(conc.data)})<input type="time" value={f.inicio} onChange={(e) => mudar({ inicio: e.target.value })} /></label>}
            <label className="gv-campo">Dia do término<input type="date" value={f.dia} min={conc.data} max={hojeISO()} onChange={(e) => mudar({ dia: e.target.value })} /></label>
            <label className="gv-campo">Hora do término<input type="time" value={f.hora} onChange={(e) => mudar({ hora: e.target.value })} /></label>
          </div>
          <small className="sub" style={{ display: 'block', margin: '4px 0 0' }}>
            {inicio ? `Início: ${formatarData(conc.data)} às ${inicio}` : 'Sem hora de início nem chegada de caminhão.'}{duracao != null && <> · duração <b>{textoMinutos(duracao)}</b></>}{' '}
            <button type="button" className="link" onClick={() => mudar(diaEHora())}>Usar agora</button>
          </small>
          {abertos > 0 && <p className="erro-campo" style={{ margin: '4px 0 0' }}>⚠ {abertos} {abertos === 1 ? 'caminhão ainda não foi concluído' : 'caminhões ainda não foram concluídos'}.</p>}
          <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
            <button className="btn" disabled={salvando} onClick={finalizar}>{conc.finalizada ? 'Salvar data e hora' : '■ Finalizar concretagem'}</button>
            <button className="btn leve" disabled={salvando} onClick={() => { setF(null); setErro(null) }}>Cancelar</button>
          </div>
        </>
        : conc.finalizada
          ? <p style={{ margin: 0 }}><b style={{ color: 'var(--ok)' }}>✓ Concretagem finalizada em {formatarData(conc.finalizada)}{conc.horaFim ? ` às ${conc.horaFim}` : ''}</b>
            {duracao != null ? <> · durou <b>{textoMinutos(duracao)}</b></> : null}{' '}
            <button className="link" onClick={abrir}>Alterar data e hora</button>{' · '}<button className="link" onClick={desfazer}>Desfazer</button></p>
          : <button className="btn" style={{ width: '100%' }} onClick={abrir}>■ Finalizar concretagem</button>}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
    </div>
  )
}

// Lançar nos blocos (pedido do dono, 10/12): depois de criar o caminhão, o volume dele vai sendo lançado bloco a
// bloco até esgotar; o mesmo bloco pode receber de vários caminhões (cada bloco mostra quanto já tem e quanto falta).
// Concluir o lançamento do caminhão (pedido do dono, 10/12): o que sobrou nele conta como perda de concreto.
function concluirLancamento(k, conc, resta, carga) {
  if (resta > 0 && !window.confirm(`Concluir o lançamento do caminhão NF ${k.nf}? Sobraram ${m3t(resta)} no caminhão, que vão contar como perda de concreto.`)) return
  carga.descarregado(conc.id, k.id, true, resta > 0 ? `✓ Lançamento do caminhão NF ${k.nf} concluído · perda ${m3t(resta)}` : `✓ Lançamento do caminhão NF ${k.nf} concluído`)
}
// Desde 10/12 (pedido do dono) fica sempre à vista no cartão: volume lançado + Lançar, no elemento tocado no 3D.
function LancarNosBlocos({ k, conc, carga, nomeDe, volumeDe, guidAtual }) {
  const saldo = saldoParaLancar(k, conc)
  const linhas = volumesPorElemento(conc, volumeDe).linhas
  const ordem = [...linhas].sort((a, b) => ((b.falta ?? 0) > 0) - ((a.falta ?? 0) > 0)) // os que ainda faltam primeiro
  const [guid, setGuid] = useState(() => (linhas.some((l) => l.guid === guidAtual) ? guidAtual : (ordem.find((l) => (l.falta ?? 1) > 0) ?? ordem[0])?.guid ?? ''))
  const [m3, setM3] = useState('')
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const doCaminhao = distribuicaoDoCaminhao(k, conc)
  if (!linhas.length) return null
  const linha = linhas.find((l) => l.guid === guid)
  const sugerido = Math.round(Math.min(saldo, linha?.falta ?? saldo) * 1000) / 1000
  const digitado = m3.trim() ? lerNumero(m3) : sugerido
  async function lancar() {
    if (!guid) return setErro('Escolha o bloco.')
    if (!(digitado > 0)) return setErro('Informe o volume lançado.')
    if (digitado > saldo + 0.0005) return setErro(`O caminhão só tem ${m3t(saldo)} para lançar.`)
    setSalvando(true)
    const r = await carga.usarCaminhao(conc.id, k.id, guid, somarNoBloco(k, conc, guid, digitado))
    setSalvando(false)
    if (r.erro) return setErro(r.erro)
    setErro(null); setM3('')
    const prox = guid !== guidAtual && ordem.find((l) => l.guid !== guid && (l.falta ?? 1) > 0)
    if (prox) setGuid(prox.guid)
  }
  return (
    <div style={{ margin: '6px 0' }}>
      {doCaminhao.length > 0 && <small className="sub" style={{ display: 'block' }}>Nos blocos: {doCaminhao.map((d) => `${nomeDe(d.guid)} ${m3t(d.m3)}`).join(' · ')}</small>}
      {saldo > 0 && (
        <div className="o3d-lancar">
          <div className="o3d-datas">
            <label className="gv-campo">Volume lançado (m³)<input inputMode="decimal" value={m3} placeholder={String(sugerido).replace('.', ',')} onChange={(e) => setM3(e.target.value)} /></label>
            <label className="gv-campo">No elemento<select value={guid} onChange={(e) => { setGuid(e.target.value); setM3('') }}>
              {ordem.map((l) => <option key={l.guid} value={l.guid}>{nomeDe(l.guid)} · tem {m3t(l.lancado)}{l.projeto != null ? ` de ${m3t(l.projeto)}${l.falta > 0 ? ` (falta ${m3t(l.falta)})` : ' ✓'}` : ''}</option>)}
            </select></label>
            <button className="btn" style={{ alignSelf: 'end' }} disabled={salvando} onClick={lancar}>{salvando ? 'Lançando…' : 'Lançar'}</button>
          </div>
          {digitado > 0 && <AvisoSaldo saldo={Math.round((saldo - digitado) * 1000) / 1000} nf={k.nf} depois />}
          {erro && <p className="erro-campo" role="alert">{erro}</p>}
          <button className="btn leve" style={{ marginTop: 8 }} onClick={() => concluirLancamento(k, conc, saldo, carga)}>✓ Concluir lançamento</button>
        </div>
      )}
    </div>
  )
}

// Desenho do caminhão betoneira (pedido do dono, 10/12): o balão mostra o concreto que ainda resta (fração 0 a 1).
function DesenhoCaminhao({ resta, cor = 'var(--destaque)' }) {
  const f = Math.max(0, Math.min(1, resta))
  return (
    <svg viewBox="0 0 120 64" width="96" height="51" aria-hidden="true" style={{ flex: 'none' }}>
      <defs><clipPath id="balao"><ellipse cx="50" cy="28" rx="34" ry="17" transform="rotate(-12 50 28)" /></clipPath></defs>
      <rect x="8" y="44" width="104" height="5" rx="2" fill="var(--tinta-2)" />
      <path d="M86 20 h16 l9 13 v13 h-25 z" fill="var(--linha)" stroke="var(--tinta-2)" strokeWidth="1.5" />
      <path d="M90 23 h10 l6 9 h-16 z" fill="var(--fundo, #08110d)" />
      <ellipse cx="50" cy="28" rx="34" ry="17" transform="rotate(-12 50 28)" fill="var(--fundo, #08110d)" />
      <rect x="10" y={45 - 34 * f} width="80" height={34 * f + 2} fill={cor} opacity="0.85" clipPath="url(#balao)" />
      <ellipse cx="50" cy="28" rx="34" ry="17" transform="rotate(-12 50 28)" fill="none" stroke="var(--tinta-2)" strokeWidth="2" />
      <path d="M26 22 l46 -8 M24 31 l50 -9" stroke="var(--tinta-2)" strokeWidth="1" opacity="0.5" clipPath="url(#balao)" />
      <path d="M16 36 l-8 6" stroke="var(--tinta-2)" strokeWidth="3" strokeLinecap="round" />
      {[24, 44, 98].map((x) => <g key={x}><circle cx={x} cy="52" r="7" fill="var(--fundo, #08110d)" stroke="var(--tinta-2)" strokeWidth="2" /><circle cx={x} cy="52" r="2.5" fill="var(--tinta-2)" /></g>)}
    </svg>
  )
}

// Início da descarga num toque (pedido do dono, 21/12): quem acompanha vê a hora. Só ao vivo; depois, é pelo Corrigir.
function InicioDaDescarga({ k, conc, carga }) {
  const [salvando, setSalvando] = useState(false)
  if (k.saida || k.descarregado || conc.data !== hojeISO()) return null
  async function marcar(hora) {
    setSalvando(true)
    await carga.inicioDescarga(conc.id, k.id, hora)
    setSalvando(false)
  }
  return k.inicioDescarga
    ? <p className="sub" style={{ margin: '6px 0' }}>Descarga iniciada às <b>{k.inicioDescarga}</b> <button className="link" disabled={salvando} onClick={() => marcar(null)}>Desfazer</button></p>
    : <button className="btn" style={{ margin: '6px 0' }} disabled={salvando} onClick={() => marcar(agora())}>▶ Iniciar descarga agora</button>
}

function CaminhaoDoDia({ k, i, conc, carga, editar, nomeDe, volumeDe, guidAtual }) {
  const alertas = alertasDoCaminhao(k, conc.classe, fckDoCaminhao(k, conc))
  const [aberto, setAberto] = useState(false)
  const lancado = Math.round(distribuicaoDoCaminhao(k, conc).reduce((s, d) => s + d.m3, 0) * 1000) / 1000
  const resta = k.m3 > 0 ? Math.max(0, Math.round((k.m3 - lancado) * 1000) / 1000) : 0
  const perda = perdaDoCaminhao(k, conc)
  const t = temposDoCaminhao(k)
  const classe = k.classe ?? conc.classe ?? null
  const fck = k.fckNota ?? (classe ? fckDaClasse(classe) : null)
  const agora = new Date().toTimeString().slice(0, 5)
  const lancando = !k.descarregado && t.chegada ? temposDoCaminhao({ ...k, saida: agora }) : null // ainda lançando: tempo até agora
  const concluido = k.descarregado
    ? <span style={{ color: perda > 0 ? 'var(--atrasada, #e5484d)' : 'var(--ok)' }}>✓ concluído{k.concluidoEm ? ` às ${k.concluidoEm}` : ''}{perda > 0 ? ` · perda ${m3t(perda)}` : ''}</span>
    : null
  return (
    <div className="o3d-caminhao">
      <button className="o3d-cam-resumo" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        <DesenhoCaminhao resta={k.m3 > 0 && !k.descarregado ? resta / k.m3 : 0} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <b>Caminhão {i + 1}{k.numero ? ` (nº ${k.numero})` : ''} · NF {k.nf}</b><br />
          <span>Lançado <b>{m3t(lancado)}</b> de {m3t(k.m3)}</span>
          {' · '}{concluido ?? <span>resta <b style={{ color: 'var(--destaque)' }}>{m3t(resta)}</b> para lançar</span>}
          <span className="o3d-cam-barra" aria-hidden="true"><i style={{ width: `${k.m3 > 0 ? Math.min(100, (lancado / k.m3) * 100) : 0}%` }} /></span>
        </span>
        <small className="sub">{aberto ? '▲ fechar' : '▼ informações'}</small>
      </button>
      {alertas.map((a) => <p key={a} className="erro-campo" style={{ margin: 0 }}>⚠ {a}</p>)}
      <InicioDaDescarga k={k} conc={conc} carga={carga} />
      {!k.descarregado && <LancarNosBlocos k={k} conc={conc} carga={carga} nomeDe={nomeDe} volumeDe={volumeDe} guidAtual={guidAtual} />}
      {aberto && <>
      <ul className="o3d-cam-info">
        <li><span>fck</span><b>{fck != null ? `${fmtNum(fck)} MPa` : '—'}{classe ? ` · ${classe}` : ''}</b></li>
        <li><span>Volume do caminhão</span><b>{m3t(k.m3)}</b></li>
        <li><span>Volume lançado</span><b>{m3t(lancado)}</b></li>
        {k.descarregado && <li><span>{perda > 0 ? 'Perda de concreto' : 'Perda'}</span><b style={{ color: perda > 0 ? 'var(--atrasada, #e5484d)' : undefined }}>{m3t(perda)}{perda > 0 && k.m3 > 0 ? ` (${Math.round((perda / k.m3) * 100)}%)` : ''}</b></li>}
        <li><span>Saída da usina</span><b>{t.usina ?? '—'}</b></li>
        <li><span>Chegada na obra</span><b>{t.chegada ?? '—'}{t.trajeto != null ? ` · ${textoMinutos(t.trajeto)} de trajeto` : ''}</b></li>
        <li><span>Início da descarga</span><b>{t.inicio ?? '—'}{t.espera != null ? ` · ${textoMinutos(t.espera)} de espera` : ''}</b></li>
        <li><span>Fim do lançamento</span><b>{t.fim ? `${t.fim}${t.descarga != null ? ` · ${textoMinutos(t.descarga)} lançando` : ''}` : lancando?.descarga != null && (t.inicio || lancado > 0) ? `lançando há ${textoMinutos(lancando.descarga)}` : '—'}</b></li>
        <li><span>Tempo total (usina → fim)</span><b>{t.fim ? (t.total != null ? textoMinutos(t.total) : '—') : lancando?.total != null ? `${textoMinutos(lancando.total)} até agora` : '—'}</b></li>
      </ul>
      <small className="sub" style={{ display: 'block', margin: '6px 0' }}>
        {[k.placa && `Placa ${k.placa}`, `${cpsDoCaminhao(k)} CPs`, faixaDoAbatimento(k) && `abatimento ${faixaDoAbatimento(k).texto} cm`, k.abatimentos?.length && `constatado ${k.abatimentos.map(fmtNum).join(' / ')} cm`].filter(Boolean).join(' · ')}
      </small>
      <span className="gv-barra" style={{ margin: 0 }}>
        {k.descarregado
          ? <button className="link" onClick={() => carga.descarregado(conc.id, k.id, false, `Caminhão NF ${k.nf} reaberto: volta a ter saldo para lançar.`)}>Reabrir caminhão</button>
          : <button className="btn leve" onClick={() => concluirLancamento(k, conc, resta, carga)}>Concluir caminhão</button>}
        <button className="btn leve" onClick={editar}>✎ Corrigir</button>
        <button className="link" onClick={() => window.confirm(`Apagar o caminhão NF ${k.nf} e os corpos de prova dele?`) && carga.apagarConcreto(k.id)}>Apagar</button>
      </span>
      </>}
    </div>
  )
}

// Caminhão já lançado noutra peça (pedido do dono, 09/12): escolhe o caminhão que ainda tem concreto e o m³ que foi nesta peça.
// O que sobrar da nota sem peça vira perda no relatório.
// Saldo do caminhão enquanto se lança (pedido do dono, 10/12): resta X; zerou em destaque; passou em vermelho.
function AvisoSaldo({ saldo, nf, depois = false }) {
  if (saldo < 0) return <p className="erro-campo" role="alert" style={{ margin: '6px 0 0' }}>⚠ Passou {m3t(-saldo)} do que o caminhão NF {nf} tem.</p>
  if (saldo === 0) return <p role="alert" style={{ margin: '6px 0 0', padding: '6px 10px', border: '1px solid var(--ok)', borderRadius: 6, background: 'var(--ok-fundo)', color: 'var(--ok)' }}><b>✓ Caminhão NF {nf} {depois ? 'zera com este lançamento' : 'zerado'}</b>: todo o volume da nota foi lançado. O próximo bloco é de outro caminhão.</p>
  return <p className="sub" role="status" style={{ margin: '6px 0 0' }}>{depois ? 'Depois deste lançamento o' : 'O'} caminhão NF {nf} fica com <b>{m3t(saldo)}</b> para lançar.</p>
}

// O que um caminhão lançou no elemento tocado, com "Alterar" (pedido do dono, 15/12): corrige os m³ ou tira o elemento.
function LancadoNoElemento({ c, conc, guid, projeto, lancado, carga, aoAlterar }) {
  const [m3, setM3] = useState(null) // null = só mostrando
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const cam = conc.caminhoes.find((k) => k.id === c.camId)
  const valor = m3?.trim() ? lerNumero(m3) : null
  const previa = valor != null ? alterarNoElemento(cam, conc, guid, valor) : null
  const sobra = previa?.caminhao ? perdaDoCaminhao(previa.caminhao, conc) || saldoParaLancar(previa.caminhao, conc) : 0
  const passa = previa?.caminhao ? passouDoProjeto(Math.round((lancado - c.noElemento + valor) * 1000) / 1000, projeto) : 0
  async function salvar(novo) {
    if (novo == null) return setErro('Digite os m³ que este caminhão lançou no elemento.')
    setSalvando(true)
    const r = await carga.alterarCaminhao(c.concId, c.camId, guid, novo, novo > 0 ? `✓ Caminhão NF ${c.nf}: agora ${m3t(novo)} neste elemento` : `✓ Caminhão NF ${c.nf} tirado deste elemento`)
    setSalvando(false)
    if (r.erro) return setErro(r.erro)
    setErro(null); setM3(null); aoAlterar()
  }
  return (
    <div>
      <div className="o3d-cam-resumo" style={{ cursor: 'default' }}>
        <DesenhoCaminhao resta={c.m3 > 0 && !c.descarregado ? c.saldo / c.m3 : 0} />
        <span style={{ flex: 1, minWidth: 0 }}>NF {c.nf}{c.numero ? ` (nº ${c.numero})` : ''}: <b>{m3t(c.noElemento)}</b> neste elemento<br />
          <small className="sub">{c.descarregado ? '✓ concluído' : c.saldo > 0 ? `resta ${m3t(c.saldo)} no caminhão` : '✓ caminhão zerado'}</small></span>
        {m3 === null && <button className="btn leve" aria-label={`Alterar o volume do caminhão NF ${c.nf} neste elemento`} onClick={() => { setErro(null); setM3(String(c.noElemento).replace('.', ',')) }}>✎ Alterar</button>}
      </div>
      {m3 !== null && (
        <div className="o3d-lancar">
          <label className="gv-campo">m³ deste caminhão neste elemento<input autoFocus inputMode="decimal" value={m3} onChange={(e) => { setM3(e.target.value); setErro(null) }} onKeyDown={(e) => { if (e.key === 'Enter' && !salvando) salvar(valor) }} /></label>
          {previa?.caminhao && <p className="sub" role="status" style={{ margin: '6px 0 0' }}>{sobra === 0 ? 'O caminhão fica zerado.' : previa.caminhao.descarregado ? <>O caminhão continua concluído, com perda de <b>{m3t(sobra)}</b>.</> : <>{c.descarregado ? 'O caminhão reabre e fica' : 'O caminhão fica'} com <b>{m3t(sobra)}</b> para lançar em outro elemento.</>}</p>}
          {conc.finalizada && sobra > 0 && !previa.caminhao.descarregado && <p className="erro-campo" style={{ margin: '4px 0 0' }}>⚠ Esta concretagem já foi finalizada: lance a sobra em outro elemento ou conclua o caminhão, para ela contar como perda.</p>}
          {passa > 0 && <p className="erro-campo" style={{ margin: '4px 0 0' }}>⚠ O elemento fica {m3t(passa)} acima do projeto.</p>}
          {(erro ?? previa?.erro) && <p className="erro-campo" role="alert">{erro ?? previa.erro}</p>}
          <span className="gv-barra" style={{ margin: '8px 0 0' }}>
            <button className="btn" disabled={salvando} onClick={() => salvar(valor)}>{salvando ? 'Salvando…' : 'Salvar volume'}</button>
            <button className="link" disabled={salvando} onClick={() => salvar(0)}>Tirar deste elemento</button>
            <button className="link" onClick={() => { setM3(null); setErro(null) }}>Cancelar</button>
          </span>
        </div>
      )}
    </div>
  )
}

// Concreto no elemento (pedido do dono, 10/12): toca o elemento, escolhe o caminhão de onde sai o concreto e digita os
// m³; o caminhão desenhado mostra o que sai e o que resta. Vai-se lançando em vários elementos até ele zerar (alerta).
// O mesmo elemento recebe de outro caminhão: "+ Adicionar caminhão".
function ConcretoNoElemento({ guid, concs, concDoElemento, projeto, carga, novoCaminhao }) {
  const noElemento = caminhoesNoElemento(concs, guid)
  const disponiveis = caminhoesParaLancar(concs, concDoElemento?.id ?? null)
  const lancado = Math.round(noElemento.reduce((s, c) => s + c.noElemento, 0) * 1000) / 1000
  const falta = projeto != null ? Math.max(0, Math.round((projeto - lancado) * 1000) / 1000) : null
  const passou = passouDoProjeto(lancado, projeto)
  const [abrir, setAbrir] = useState(!noElemento.length)
  const [camId, setCamId] = useState('')
  const [m3, setM3] = useState('')
  const [erro, setErro] = useState(null)
  const [zerou, setZerou] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const cam = disponiveis.find((c) => c.camId === camId) ?? disponiveis[0]
  const sugerido = cam ? Math.round(Math.min(cam.saldo, falta || cam.saldo) * 1000) / 1000 : 0
  const digitado = m3.trim() ? lerNumero(m3) : sugerido
  const fica = cam && digitado > 0 ? Math.round((cam.saldo - digitado) * 1000) / 1000 : null
  async function lancar() {
    if (!cam) return
    if (!(digitado > 0)) return setErro('Digite os m³ lançados neste elemento.')
    if (digitado > cam.saldo + 0.0005) return setErro(`O caminhão NF ${cam.nf} só tem ${m3t(cam.saldo)}.`)
    const conc = concs.find((c) => c.id === cam.concId)
    const k = conc.caminhoes.find((c) => c.id === cam.camId)
    setSalvando(true)
    const r = await carga.usarCaminhao(cam.concId, cam.camId, guid, somarNoBloco(k, conc, guid, digitado))
    setSalvando(false)
    if (r.erro) return setErro(r.erro)
    setErro(null); setM3(''); setAbrir(false)
    if (fica != null && fica <= 0.0005) setZerou(cam.nf)
  }
  return (
    <div className="o3d-caminhao" style={{ marginTop: 8 }}>
      <b>Concreto neste elemento</b>
      <p className="sub" style={{ margin: '2px 0 4px' }}>Lançado <b>{m3t(lancado)}</b>{projeto != null ? <> de {m3t(projeto)} de projeto{falta > 0 ? <> · falta <b>{m3t(falta)}</b></> : passou > 0 ? '' : ' · ✓ completo'}</> : ''}</p>
      {passou > 0 && <p className="erro-campo" role="alert" style={{ margin: '4px 0' }}>⚠ Passou do projeto: {m3t(passou)} a mais ({Math.round((passou / projeto) * 100)}%). Confira o volume lançado ou o projeto.</p>}
      {projeto > 0 && <span className="o3d-cam-barra" aria-hidden="true"><i style={{ width: `${Math.min(100, (lancado / projeto) * 100)}%` }} /></span>}
      {zerou && (
        <p role="alert" style={{ margin: '8px 0 0', padding: '8px 10px', border: '1px solid var(--laranja, #FF8A1F)', borderRadius: 6, color: 'var(--laranja, #FF8A1F)' }}>
          <b>⚠ O caminhão NF {zerou} zerou:</b> todo o concreto dele foi lançado. O próximo elemento vem de outro caminhão. <button className="link" onClick={() => setZerou(null)}>Ok</button>
        </p>
      )}
      {noElemento.map((c) => (
        <LancadoNoElemento key={c.camId} c={c} conc={concs.find((x) => x.id === c.concId)} guid={guid} projeto={projeto} lancado={lancado} carga={carga} aoAlterar={() => setZerou(null)} />
      ))}
      {abrir ? (
        disponiveis.length ? (
          <div style={{ marginTop: 8 }}>
            <div className="o3d-datas">
              <label className="gv-campo">Caminhão de onde sai<select value={cam?.camId ?? ''} onChange={(e) => { setCamId(e.target.value); setM3('') }}>
                {disponiveis.map((c) => <option key={c.camId} value={c.camId}>NF {c.nf}{c.numero ? ` (nº ${c.numero})` : ''} · resta {m3t(c.saldo)} de {m3t(c.m3)}</option>)}
              </select></label>
              <label className="gv-campo">m³ lançados neste elemento<input inputMode="decimal" value={m3} placeholder={String(sugerido).replace('.', ',')} onChange={(e) => setM3(e.target.value)} /></label>
            </div>
            {cam && (
              <div className="o3d-cam-resumo" style={{ cursor: 'default' }}>
                <DesenhoCaminhao resta={cam.m3 > 0 ? Math.max(0, fica ?? cam.saldo) / cam.m3 : 0} />
                <span>Sai do caminhão NF {cam.nf}: <b>{m3t(digitado > 0 ? digitado : 0)}</b><br /><small className="sub">fica com {m3t(Math.max(0, fica ?? cam.saldo))} de {m3t(cam.m3)}</small></span>
              </div>
            )}
            {cam && (() => { const conc = concs.find((c) => c.id === cam.concId); return <InicioDaDescarga k={conc.caminhoes.find((c) => c.id === cam.camId)} conc={conc} carga={carga} /> })()}
            {fica != null && <AvisoSaldo saldo={fica} nf={cam.nf} depois />}
            {digitado > 0 && passouDoProjeto(lancado + digitado, projeto) > passou && <p className="erro-campo" style={{ margin: '4px 0' }}>⚠ Com este lançamento o elemento fica {m3t(passouDoProjeto(lancado + digitado, projeto))} acima do projeto.</p>}
            {erro && <p className="erro-campo" role="alert">{erro}</p>}
            <span className="gv-barra" style={{ margin: '6px 0 0' }}>
              <button className="btn" disabled={salvando} onClick={lancar}>{salvando ? 'Lançando…' : 'Lançar neste elemento'}</button>
              {noElemento.length > 0 && <button className="link" onClick={() => { setAbrir(false); setErro(null) }}>Cancelar</button>}
            </span>
          </div>
        ) : <p className="sub" style={{ margin: '8px 0 0' }}>Nenhum caminhão com concreto para lançar. {novoCaminhao && <button className="link" onClick={novoCaminhao}>+ Novo caminhão</button>}</p>
      ) : (
        <span className="gv-barra" style={{ margin: '8px 0 0' }}>
          <button className="btn leve" onClick={() => { setAbrir(true); setCamId(''); setM3('') }}>+ Adicionar caminhão neste elemento</button>
          {novoCaminhao && <button className="link" onClick={novoCaminhao}>+ Novo caminhão</button>}
        </span>
      )}
    </div>
  )
}

// Caminhões que saíram da usina e ainda não estão completos (pedido do dono, 21/12): o próximo passo num toque.
const agora = () => new Date().toTimeString().slice(0, 5)
const novoIdACaminho = () => `ac-${crypto.randomUUID()}`
// emEdicao: o caminhão novo que está aberto no formulário ao lado não ganha cartão (seriam dois lugares mudando o mesmo).
function ACaminho({ conc, carga, nomeDe, volumeDe, emEdicao = null }) {
  const [aberto, setAberto] = useState(null) // o caminhão aberto no formulário, já com a hora que se acabou de marcar
  const [salvando, setSalvando] = useState(false)
  async function marcar(k, campos, abrir) {
    setSalvando(true)
    const r = await carga.aCaminho(conc.id, { id: k.id, ...campos })
    setSalvando(false)
    if (r.erro) return carga.avisar(r.erro)
    carga.reler()
    if (abrir) setAberto({ ...k, ...campos })
  }
  return (conc.aCaminho ?? []).filter((k) => k.id !== emEdicao).map((k) => {
    const { fase, desde } = faseDoCaminhao(k)
    if (aberto?.id === k.id) return <FormCaminhaoDoDia key={k.id} conc={conc} aCaminho={aberto} titulo={`Completar o caminhão${k.numero ? ` nº ${k.numero}` : ''}`} carga={carga} fechar={() => setAberto(null)} nomeDe={nomeDe} volumeDe={volumeDe} />
    return (
      <div key={k.id} className="o3d-caminhao">
        <b>Caminhão{k.numero ? ` nº ${k.numero}` : ''}{k.nf ? ` · NF ${k.nf}` : ''} · {fase}</b>
        <p className="sub" style={{ margin: '4px 0' }}>{[k.usina && `saiu da usina ${k.usina}`, k.chegada && `chegou ${k.chegada}`, k.inicioDescarga && `descarga ${k.inicioDescarga}`].filter(Boolean).join(' · ')}{desde && conc.data === hojeISO() && <> · há <Cronometro desde={desde} /></>}</p>
        <span className="gv-barra" style={{ margin: 0 }}>
          {!k.chegada && <button className="btn" disabled={salvando} onClick={() => marcar(k, { chegada: agora() }, true)}>✓ Chegou agora</button>}
          {k.chegada && !k.inicioDescarga && !k.saida && <button className="btn" disabled={salvando} onClick={() => marcar(k, { inicioDescarga: agora() })}>▶ Iniciar descarga agora</button>}
          <button className="btn leve" onClick={() => setAberto(k)}>Completar os dados</button>
          <button className="link" disabled={salvando} onClick={() => window.confirm('Apagar este caminhão a caminho?') && carga.apagarACaminho(conc.id, k.id)}>Apagar</button>
        </span>
      </div>
    )
  })
}

function FormCaminhaoDoDia({ conc, inicial: salvo, aCaminho = null, idNovo = null, titulo, carga, fechar, podeFechar = true, outro = null, preparar = null, nomeDe = (g) => g, volumeDe = () => null }) {
  const inicial = salvo ?? aCaminho // o que está a caminho volta preenchido, mas ainda é um caminhão novo
  const t = (x) => (x == null ? '' : String(x).replace('.', ','))
  const [k, setK] = useState({ numero: inicial?.numero ?? '', cps: inicial?.cps != null ? String(inicial.cps) : String(CPS_PADRAO), nf: inicial?.nf ?? '', placa: inicial?.placa ?? '', lacre: inicial?.lacre ?? '', classe: inicial?.classe ?? conc.classe, m3: t(inicial?.m3), usina: inicial?.usina ?? '', chegada: inicial?.chegada ?? '', inicioDescarga: inicial?.inicioDescarga ?? '', saida: inicial?.saida ?? '', slump: t(inicial?.slump), slumpTol: t(inicial?.slumpTol), classeExtra: inicial?.classeExtra ?? '', classeNota: inicial?.classeNota ?? '', fckNota: t(inicial?.fckNota) })
  const [abat, setAbat] = useState(() => [0, 1, 2].map((i) => t(inicial?.abatimentos?.[i])))
  const [nAbat, setNAbat] = useState(() => Math.max(1, inicial?.abatimentos?.length ?? 0))
  const [extra, setExtra] = useState(Boolean(inicial?.classeExtra))
  const fcksPedidos = pedidosDaConcretagem(conc).map((p) => p.fck).filter((f) => f != null)
  const [fckPedido, setFckPedido] = useState(() => inicial?.fckPedido ?? fcksPedidos[0] ?? null) // de qual concreto pedido é (22/12)
  const classeTravada = lerClasse(conc.classe) // a do IFC (ou a da concretagem): não se troca
  const pecasConc = conc.pecas ?? []
  const [dist, setDist] = useState(() => Object.fromEntries((inicial?.distribuicao ?? []).map((d) => [d.guid, t(d.m3)])))
  const outros = lancadoPorPeca(conc, salvo?.id ?? null).porPeca
  const [erro, setErro] = useState(null)
  const campo = (c) => (e) => setK({ ...k, [c]: e.target.value })
  const dados = { id: salvo?.id, numero: k.numero, cps: k.cps.trim() === '' ? null : Number(k.cps), nf: k.nf, placa: k.placa, lacre: k.lacre, classe: k.classe, m3: lerNumero(k.m3), usina: k.usina, chegada: k.chegada, inicioDescarga: salvo && k.inicioDescarga === (salvo.inicioDescarga ?? '') ? undefined : k.inicioDescarga, saida: k.saida, slump: lerNumero(k.slump), slumpTol: k.slumpTol.trim() ? lerNumero(k.slumpTol) ?? NaN : null,
    distribuicao: pecasConc.length >= 1 ? pecasConc.filter((g) => String(dist[g] ?? '').trim()).map((g) => ({ guid: g, m3: lerNumero(dist[g]) ?? NaN })) : [],
    abatimentos: abat.slice(0, nAbat).map((x) => (x.trim() ? lerNumero(x) ?? NaN : null)).filter((x, i) => i === 0 || x !== null), classeExtra: extra ? k.classeExtra : null,
    classeNota: k.classeNota.trim() || null, fckNota: k.fckNota.trim() ? lerNumero(k.fckNota) ?? NaN : null, fckPedido: fcksPedidos.length > 1 ? fckPedido : null }
  const alertas = alertasDoCaminhao(dados, conc.classe ?? dados.classe, fcksPedidos.length > 1 ? fckPedido : conc.fckSolicitado)
  const faixa = faixaDoAbatimento(dados)
  const inicioDescarga = <label className="gv-campo">11. Início da descarga<input type="time" value={k.inicioDescarga} min={k.chegada} onChange={campo('inicioDescarga')} /></label>
  // Ao vivo (pedido do dono, 21/12): com a hora de saída (ou de chegada), o caminhão novo já vai para quem acompanha, e cada
  // dado preenchido também, 1 s depois de parar de digitar. Completo ele só fica em "Salvar caminhão".
  const aoVivo = !salvo && conc.data === hojeISO()
  const idACaminho = useRef(aCaminho?.id ?? idNovo ?? novoIdACaminho())
  const [salvando, setSalvando] = useState(false)
  const [mostrando, setMostrando] = useState(Boolean(aCaminho))
  const [falhaAoVivo, setFalhaAoVivo] = useState(null)
  const parcial = { ...dados, inicioDescarga: k.inicioDescarga }
  const chave = JSON.stringify(lerACaminho(parcial))
  const enviado = useRef(aCaminho ? chave : null)
  const parado = useRef(false) // salvando completo, salvo ou cancelado: nada mais vai sozinho
  const naLista = useRef(false) // enviado sem a tela de trás saber: ela relê ao fechar o formulário
  async function mandarParcial(concId = conc.id) {
    enviado.current = chave
    const r = await carga.aCaminho(concId, { ...parcial, id: idACaminho.current })
    if (r.erro) enviado.current = null
    else { naLista.current = true; setMostrando(true) }
    setFalhaAoVivo(r.erro ?? null)
    return r
  }
  useEffect(() => {
    if (!aoVivo || !conc.id || chave === enviado.current || lerACaminho(parcial).erro) return undefined
    const espera = setTimeout(() => { if (!parado.current) mandarParcial() }, 1000)
    return () => clearTimeout(espera)
  }, [chave, conc.id])
  // Fechou o formulário (de qualquer jeito): o que foi digitado no último segundo vai também.
  const aoSair = useRef(null)
  useEffect(() => {
    aoSair.current = () => {
      if (!parado.current && aoVivo && conc.id && chave !== enviado.current && !lerACaminho(parcial).erro) { naLista.current = true; mandarParcial() }
      if (naLista.current) carga.reler()
    }
  })
  useEffect(() => () => aoSair.current(), [])
  // Saiu da usina e ainda não chegou: guarda o que já se sabe e fecha.
  async function deixarACaminho() {
    const e = lerACaminho(parcial).erro
    if (e) return setErro(e)
    let concId = conc.id
    if (!concId) {
      if (!lerClasse(classeTravada ?? dados.classe)) return setErro('Informe a classe do concreto (ex.: C30).')
      const p = await preparar(classeTravada ?? dados.classe)
      if (p.erro) return setErro(p.erro)
      concId = p.id
    }
    const r = await mandarParcial(concId)
    if (r.erro) return setErro(r.erro)
    carga.reler()
    fechar()
  }
  async function salvar(eOutro = false) {
    const e = validarCaminhaoDoDia(dados, conc.data) ?? validarDistribuicao(dados.distribuicao, dados.m3, pecasConc)
    if (e) return setErro(e)
    if (!conc.id && !lerClasse(classeTravada ?? dados.classe)) return setErro('Informe a classe do concreto (ex.: C30).')
    setErro(null)
    let concId = conc.id
    if (!concId) {
      const p = await preparar(classeTravada ?? dados.classe)
      if (p.erro) return setErro(p.erro)
      concId = p.id
    }
    parado.current = true
    setSalvando(true)
    const r = await carga.salvarCamDia(concId, { ...dados, aCaminhoId: salvo ? null : idACaminho.current })
    setSalvando(false)
    if (r.erro) { parado.current = false; return setErro(r.erro) }
    if (eOutro) outro()
    else fechar()
  }
  return (
    <div className="o3d-caminhao">
      <b>{titulo}</b>
      <div className="o3d-datas" style={{ marginTop: 6 }}>
        <label className="gv-campo">1. Saída da usina<input type="time" value={k.usina} onChange={campo('usina')} /></label>
        <label className="gv-campo">2. Chegada na obra<input type="time" value={k.chegada} onChange={campo('chegada')} />{aoVivo && !k.chegada && <button type="button" className="link" onClick={() => setK({ ...k, chegada: agora() })}>Chegou agora</button>}</label>
        <label className="gv-campo">3. Placa<input value={k.placa} onChange={campo('placa')} /></label>
        <label className="gv-campo">4. Nº do caminhão<input value={k.numero} onChange={campo('numero')} placeholder="betoneira" /></label>
        <label className="gv-campo">5. Nota fiscal<input value={k.nf} onChange={campo('nf')} /></label>
        {classeTravada
          ? <label className="gv-campo">6. Classe do concreto (projeto)<input value={classeTravada} readOnly aria-readonly="true" title="A classe vem do IFC e não se troca" /></label>
          : <label className="gv-campo">6. Classe do concreto (projeto)<input value={k.classe ?? ''} onChange={campo('classe')} placeholder="C30" /></label>}
        {extra && <label className="gv-campo">Classe acrescentada<input value={k.classeExtra} onChange={campo('classeExtra')} placeholder="C35" /></label>}
        <label className="gv-campo">6. Classe da nota fiscal<input value={k.classeNota} onChange={campo('classeNota')} placeholder={classeTravada ?? 'C30'} /></label>
        {fcksPedidos.length > 1 && <label className="gv-campo">Concreto pedido<select value={fckPedido ?? ''} onChange={(e) => setFckPedido(Number(e.target.value))}>{fcksPedidos.map((f) => <option key={f} value={f}>fck {t(f)} MPa</option>)}</select></label>}
        <label className="gv-campo">6. fck da nota fiscal (MPa)<input inputMode="decimal" value={k.fckNota} onChange={campo('fckNota')} placeholder={String((fcksPedidos.length > 1 ? fckPedido : conc.fckSolicitado) ?? 30).replace('.', ',')} />{(fcksPedidos.length > 1 ? fckPedido : conc.fckSolicitado) != null && <small className="sub">solicitado: {t(fcksPedidos.length > 1 ? fckPedido : conc.fckSolicitado)} MPa</small>}</label>
        <label className="gv-campo">7. Volume da nota (m³)<input inputMode="decimal" value={k.m3} onChange={campo('m3')} placeholder="8" /></label>
      </div>
      {classeTravada && <button className="link" onClick={() => { setExtra(!extra); setK({ ...k, classeExtra: '' }) }}>{extra ? 'Tirar a classe acrescentada' : '+ Acrescentar outra classe'}</button>}
      <div className="o3d-datas" style={{ marginTop: 6 }}>
        <label className="gv-campo">8. Abatimento da nota (cm)<input inputMode="decimal" value={k.slump} onChange={campo('slump')} placeholder="14" /></label>
        <label className="gv-campo">± tolerância (cm)<input inputMode="decimal" value={k.slumpTol} onChange={campo('slumpTol')} placeholder={dados.slump > 0 ? String(toleranciaAbatimento(dados.slump)) : '2'} /></label>
        {abat.slice(0, nAbat).map((v, i) => (
          <label key={i} className="gv-campo">{i ? `${i + 1}º abatimento constatado (cm)` : '8. Abatimento constatado no campo (cm)'}<input inputMode="decimal" value={v} onChange={(ev) => setAbat(abat.map((x, j) => (j === i ? ev.target.value : x)))} /></label>
        ))}
      </div>
      {faixa?.tol < faixa?.slump && <small className="sub" style={{ display: 'block', margin: '4px 0 0' }}>Abatimento <b>{faixa.texto} cm</b>: aceita de {faixa.aceita}{dados.slumpTol == null ? ' (tolerância da norma; digite outra se a nota pedir)' : ''}.</small>}
      <span>
        {nAbat < 3 && <button className="link" onClick={() => setNAbat(nAbat + 1)}>+ {nAbat + 1}º abatimento constatado</button>}
        {nAbat > 1 && <button className="link" onClick={() => { setAbat(abat.map((x, j) => (j === nAbat - 1 ? '' : x))); setNAbat(nAbat - 1) }}>Tirar o {nAbat}º</button>}
      </span>
      <div className="o3d-datas" style={{ marginTop: 6 }}>
        <label className="gv-campo">9. CPs moldados<input inputMode="numeric" value={k.cps} onChange={campo('cps')} /></label>
        {pecasConc.length === 1 && <label className="gv-campo">10. Volume utilizado na peça (m³)<input inputMode="decimal" value={dist[pecasConc[0]] ?? ''} placeholder={(!salvo || salvo.nadaLancado) && conc.data === hojeISO() && !k.saida ? 'vazio = ainda vai descarregar' : k.m3 || 'o da nota'} onChange={(ev) => setDist({ [pecasConc[0]]: ev.target.value })} /></label>}
        {pecasConc.length === 1 && inicioDescarga}
        {pecasConc.length === 1 && <label className="gv-campo">12. Fim da descarga<input type="time" value={k.saida} min={k.chegada} onChange={campo('saida')} /></label>}
      </div>
      {pecasConc.length > 1 && (() => {
        const soma = Math.round(dados.distribuicao.reduce((s, d) => s + (d.m3 || 0), 0) * 1000) / 1000
        return (
          <div style={{ marginTop: 8 }}>
            <p className="rotulo" style={{ margin: '0 0 4px' }}>10. Volume utilizado (m³ em cada peça)</p>
            <ul className="o3d-dist">
              {pecasConc.map((g) => (
                <li key={g}>
                  <span>{nomeDe(g)}<small>projeto {m3t(volumeDe(g))} · outros caminhões {m3t(outros[g]?.m3 ?? 0)}</small></span>
                  <input inputMode="decimal" value={dist[g] ?? ''} placeholder="0" aria-label={`m³ deste caminhão em ${nomeDe(g)}`} onChange={(ev) => setDist({ ...dist, [g]: ev.target.value })} />
                </li>
              ))}
            </ul>
            <small className="sub" style={{ margin: 0 }}>Descarregado {m3t(soma)} de {m3t(dados.m3 ?? 0)} da nota{dados.m3 > 0 && soma < dados.m3 ? ` · falta indicar ${m3t(Math.round((dados.m3 - soma) * 1000) / 1000)}` : ''}</small>
            <div><button className="link" onClick={() => setDist(Object.fromEntries(preencherNaOrdem(conc, salvo?.id ?? null, dados.m3, volumeDe).map((d) => [d.guid, t(d.m3)])))} disabled={!(dados.m3 > 0)}>Preencher na ordem (enche cada peça até o projeto)</button>
              <button className="link" onClick={() => setDist({})}>Limpar</button></div>
            <div className="o3d-datas" style={{ marginTop: 6 }}>{inicioDescarga}<label className="gv-campo">12. Fim da descarga<input type="time" value={k.saida} min={k.chegada} onChange={campo('saida')} /></label></div>
          </div>
        )
      })()}
      {(() => { const s = saldoDaDigitacao(dados.m3, dados.distribuicao); return s && <AvisoSaldo saldo={s.saldo} nf={k.nf || '—'} /> })()}
      {alertas.map((a) => <p key={a} className="erro-campo" style={{ margin: '4px 0 0' }}>⚠ {a}</p>)}
      {mostrando && !falhaAoVivo && <p className="sub" role="status" style={{ margin: '6px 0 0' }}>● Este caminhão já aparece para quem acompanha. Complete os dados e salve.</p>}
      {falhaAoVivo && <p className="erro-campo" role="alert">Não apareceu para quem acompanha: {falhaAoVivo}</p>}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
        {aoVivo && k.usina && !k.chegada && <button className="btn" onClick={deixarACaminho}>Saiu da usina: esperar a chegada</button>}
        <button className={aoVivo && k.usina && !k.chegada ? 'btn leve' : 'btn'} disabled={salvando} onClick={() => salvar()}>{salvando ? 'Salvando…' : 'Salvar caminhão'}</button>
        {outro && <button className="btn leve" disabled={salvando} onClick={() => salvar(true)}>Salvar e lançar outro</button>}
        {(podeFechar || mostrando) && <button className="link" onClick={() => { if (!mostrando) parado.current = true; fechar() }}>{mostrando ? 'Fechar e completar depois' : 'Cancelar'}</button>}
      </div>
    </div>
  )
}

function QualidadeDaPeca({ elemento, caminhoes, hoje, carga, relatorio }) {
  const [editando, setEditando] = useState(caminhoes.length === 0 ? 'novo' : null) // 'novo' | id do caminhão
  const [proximo, setProximo] = useState({ n: 0, dia: null }) // "salvar e adicionar outro": novo formulário no mesmo dia
  if (!aceitaConcreto(elemento)) return <p className="sub" style={{ marginTop: 14 }}>O controle tecnológico aqui é o do concreto: toque num pilar, viga, laje, fundação ou escada.</p>
  const lista = [...caminhoes].sort((a, b) => (a.data + a.chegada).localeCompare(b.data + b.chegada))
  return (
    <div style={{ marginTop: 12 }}>
      <p className="rotulo" style={{ margin: '0 0 4px' }}>Concretagem · {lista.length} {lista.length === 1 ? 'caminhão' : 'caminhões'}</p>
      {lista.map((c, i) => editando === c.id
        ? <FormCaminhao key={c.id} inicial={c} titulo={`Caminhão ${i + 1}`} guid={elemento.guid} hoje={hoje} carga={carga} fechar={() => setEditando(null)} />
        : (
          <div key={c.id} className="o3d-caminhao">
            <div className="o3d-painel-topo" style={{ marginBottom: 2 }}>
              <b>Caminhão {i + 1} · {formatarData(c.data)}</b>
              <span>
                <button className="link" onClick={() => setEditando(c.id)}>Editar</button>
                <button className="link" onClick={() => window.confirm(`Apagar o caminhão ${i + 1} e os rompimentos dele?`) && carga.apagarConcreto(c.id)}>Apagar</button>
              </span>
            </div>
            <small className="sub" style={{ margin: 0 }}>Chegada {c.chegada}{c.saida ? ` · saída ${c.saida} (${tempoNaObra(c.chegada, c.saida)})` : ' · sem saída'} · slump <b>{fmtNum(c.slump)} cm</b></small>
            <TabelaCP caminhao={c} hoje={hoje} carga={carga} />
          </div>
        ))}
      {editando === 'novo'
        ? <FormCaminhao key={proximo.n} titulo={`Caminhão ${lista.length + 1} (novo)`} diaPadrao={proximo.dia} guid={elemento.guid} hoje={hoje} carga={carga}
            fechar={() => setEditando(null)} podeFechar={lista.length > 0} outro={(dia) => setProximo({ n: proximo.n + 1, dia })} />
        : <button className="btn" style={{ marginTop: 10 }} onClick={() => setEditando('novo')}>+ Adicionar outro caminhão</button>}
      {lista.length > 0 && <button className="btn leve" style={{ marginTop: 10, marginLeft: 8 }} onClick={relatorio}>Relatório de controle tecnológico</button>}
    </div>
  )
}

function FormCaminhao({ inicial, titulo, guid, hoje, carga, fechar, podeFechar = true, diaPadrao = null, outro = null }) {
  const [c, setC] = useState({ data: inicial?.data ?? diaPadrao ?? hoje, chegada: inicial?.chegada ?? '', saida: inicial?.saida ?? '', slump: inicial ? String(inicial.slump).replace('.', ',') : '' })
  const texto = (x) => (x == null ? '' : String(x).replace('.', ','))
  // Corpos de prova já no formulário: CP1 e CP2 de cada idade (vazio = ainda não rompeu).
  const [cps, setCps] = useState(() => Object.fromEntries(IDADES_CP.map((idade) => {
    const r = inicial?.rompimentos?.find((x) => x.idade === idade)
    return [idade, [texto(r?.mpa[0]), texto(r?.mpa[1])]]
  })))
  const [erro, setErro] = useState(null)
  const campo = (k) => (e) => setC({ ...c, [k]: e.target.value })
  async function salvar(eOutro = false) {
    const dados = { id: inicial?.id, data: c.data, chegada: c.chegada, saida: c.saida, slump: lerNumero(c.slump) }
    const e = validarCaminhao(dados)
    if (e) return setErro(e)
    const preenchidos = IDADES_CP.filter((idade) => cps[idade].some((v) => v.trim())).map((idade) => ({ idade, mpa: cps[idade].map(lerNumero) }))
    const eCp = preenchidos.map((x) => validarRompimento(x) && `${x.idade} dias: ${validarRompimento(x)}`).find(Boolean)
    if (eCp) return setErro(eCp)
    setErro(null)
    const r = await carga.salvarConcretagem(guid, dados, preenchidos)
    if (r.erro) return setErro(r.erro)
    if (eOutro) outro(c.data)
    else fechar()
  }
  return (
    <div className="o3d-caminhao">
      <b>{titulo}</b>
      <div className="o3d-datas" style={{ marginTop: 6 }}>
        <label className="gv-campo">Dia da concretagem<input type="date" value={c.data} onChange={campo('data')} /></label>
        <label className="gv-campo">Chegada<input type="time" value={c.chegada} onChange={campo('chegada')} /></label>
        <label className="gv-campo">Saída<input type="time" value={c.saida} min={c.chegada} onChange={campo('saida')} /></label>
        <label className="gv-campo">Slump (cm)<input inputMode="decimal" value={c.slump} onChange={campo('slump')} placeholder="10" /></label>
      </div>
      <p className="rotulo" style={{ margin: '10px 0 0' }}>Rompimento dos corpos de prova (MPa)</p>
      <div className="o3d-cps" role="table" aria-label="Corpos de prova do caminhão">
        {IDADES_CP.map((idade) => (
          <div key={idade} className="o3d-cp" role="row">
            <b>{idade} dias</b>
            <span>{/^\d{4}-\d{2}-\d{2}$/.test(c.data) ? formatarData(dataDoRompimento(c.data, idade)) : '—'}</span>
            <span className="o3d-cp-valor">
              {[0, 1].map((i) => (
                <input key={i} inputMode="decimal" value={cps[idade][i]} placeholder={`CP${i + 1}`} aria-label={`MPa do CP${i + 1} aos ${idade} dias`}
                  onChange={(ev) => setCps({ ...cps, [idade]: i === 0 ? [ev.target.value, cps[idade][1]] : [cps[idade][0], ev.target.value] })} />
              ))}
            </span>
          </div>
        ))}
      </div>
      <small className="sub" style={{ margin: 0 }}>Deixe vazio o que ainda não rompeu; dá para preencher depois. O resultado de cada idade é o maior CP.</small>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
        <button className="btn" onClick={() => salvar()}>Salvar caminhão</button>
        {outro && <button className="btn leve" onClick={() => salvar(true)}>Salvar e adicionar outro caminhão</button>}
        {podeFechar && <button className="link" onClick={fechar}>Cancelar</button>}
      </div>
    </div>
  )
}

// Corpos de prova do caminhão: uma linha por idade (7, 14, 28, 62 dias), com o dia previsto
// (concretagem + idade) e os MPa dos dois corpos de prova; o resultado é o maior. Vencido sem MPa em vermelho.
const NOME_CP = { vencido: 'vencido', hoje: 'romper hoje', aguardando: '' }
function TabelaCP({ caminhao, hoje, carga }) {
  const porIdade = Object.fromEntries(caminhao.rompimentos.map((r) => [r.idade, r]))
  return (
    <div className="o3d-cps" role="table" aria-label="Corpos de prova">
      <div className="o3d-cp o3d-cp-cab" role="row"><span>Idade</span><span>Rompimento</span><span>CP1 · CP2 (MPa)</span></div>
      {IDADES_CP.map((idade) => <LinhaCP key={idade} idade={idade} caminhao={caminhao} rompimento={porIdade[idade]} hoje={hoje} carga={carga} />)}
    </div>
  )
}

function LinhaCP({ idade, caminhao, rompimento, hoje, carga }) {
  const [editando, setEditando] = useState(false)
  const texto = (x) => (x == null ? '' : String(x).replace('.', ','))
  const [cp, setCp] = useState([texto(rompimento?.mpa[0]), texto(rompimento?.mpa[1])])
  const [erro, setErro] = useState(null)
  const resultado = resultadoDaIdade(rompimento?.mpa)
  const situacao = situacaoDoCP({ dataConcretagem: caminhao.data, idade, mpa: resultado, hoje })
  async function salvar() {
    const x = { idade, mpa: cp.map(lerNumero) }
    const e = validarRompimento(x)
    setErro(e)
    if (e) return
    const r = await carga.registrarRompimento(caminhao.id, x)
    if (r.erro) return setErro(r.erro)
    setEditando(false)
  }
  const campo = (i) => (
    <input inputMode="decimal" value={cp[i]} placeholder={`CP${i + 1}`} aria-label={`MPa do CP${i + 1} aos ${idade} dias`}
      onChange={(e) => setCp(i === 0 ? [e.target.value, cp[1]] : [cp[0], e.target.value])} onKeyDown={(e) => e.key === 'Enter' && salvar()} />
  )
  return (
    <>
      <div className="o3d-cp" role="row" data-situacao={situacao}>
        <b>{idade} dias</b>
        <span>{formatarData(dataDoRompimento(caminhao.data, idade))}{NOME_CP[situacao] ? <small> · {NOME_CP[situacao]}</small> : null}</span>
        {rompimento && !editando
          ? <span className="o3d-cp-valor">
              <button className="link" onClick={() => setEditando(true)} aria-label={`Trocar os MPa de ${idade} dias`}>
                <small>CP {rompimento.mpa.map((x) => (x == null ? '—' : fmtNum(x))).join(' · ')} →</small> <b>{fmtNum(resultado)} MPa</b>
              </button>
              <button className="o3d-fechar" aria-label={`Apagar o rompimento de ${idade} dias`} onClick={() => window.confirm(`Apagar o rompimento de ${idade} dias (os dois corpos de prova)?`) && carga.apagarConcreto(caminhao.id, rompimento.id)}>×</button>
            </span>
          : <span className="o3d-cp-valor">
              {campo(0)}{campo(1)}
              <button className="btn leve" onClick={salvar}>Salvar</button>
            </span>}
      </div>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
    </>
  )
}

// A obra toda: quantas peças de concreto já têm concretagem e rompimento.
function ResumoQualidade({ elementos, concretoPorGuid, sitConcDia = {} }) {
  const conta = { sem: 0, concretada: 0, rompida: 0 }
  const dia = { concretada: 0, aprovado: 0, reprovado: 0 }
  for (const e of elementos) if (e.guid && aceitaConcreto(e)) { if (sitConcDia[e.guid]) dia[sitConcDia[e.guid]]++; else conta[situacaoQualidade(concretoPorGuid[e.guid])]++ }
  return (
    <ul className="o3d-contagem" style={{ marginTop: 18 }}>
      <li><i style={{ background: COR_CONC_DIA.reprovado }} />Concreto reprovado (abaixo do fck)<b>{dia.reprovado}</b></li>
      <li><i style={{ background: COR_CONC_DIA.aprovado }} />Concreto aprovado aos 28 dias<b>{dia.aprovado}</b></li>
      <li><i style={{ background: COR_CONC_DIA.concretada }} />Concretadas, esperando os 28 dias<b>{dia.concretada}</b></li>
      <li><i style={{ background: COR_QUALIDADE.rompida }} />Com rompimento<b>{conta.rompida}</b></li>
      <li><i style={{ background: COR_QUALIDADE.concretada }} />Concretadas, sem rompimento<b>{conta.concretada}</b></li>
      <li><i style={{ background: COR_QUALIDADE.sem }} />Sem registro<b>{conta.sem}</b></li>
    </ul>
  )
}

function PecaDoPainel({ elemento, sel, nomePav, abrirFicha }) {
  if (!sel) return <p className="sub" style={{ marginTop: 14 }}>Toque numa peça do 3D para marcar nela.</p>
  if (!elemento?.guid) return <p className="sub" style={{ marginTop: 14 }}>Esta peça ({sel.info?.classe ?? 'sem tipo'}) ainda não entra no 4D/5D: o app não reconhece o tipo dela, ou ela é de outra disciplina aberta só para ver.</p>
  return (
    <div className="o3d-painel-peca">
      <span><b>{TIPOS[elemento.tipo]?.nome ?? elemento.tipo} · {elemento.nome || 'sem nome'}</b><small>{nomePav[elemento.pavimentoId] ?? 'Sem pavimento'}</small></span>
      <button className="link" onClick={abrirFicha}>Parâmetros</button>
    </div>
  )
}

const NOME_SITUACAO = { concluido: 'Concluída', andamento: 'Em andamento', atrasado: 'Atrasada', pendente: 'Não começou' }



// Custo da peça pelo orçamento: material, mão de obra e total.
function CustoDaPeca({ custos }) {
  if (!custos) return <p className="sub" style={{ marginTop: 10 }}>Sem orçamento ainda: o custo da peça aparece quando ela estiver num item do orçamento.</p>
  return (
    <ul className="o3d-contagem">
      <li>Custo da peça<b>{formatarReais(custos.total)}</b></li>
      <li>Material<b>{formatarReais(custos.material)}</b></li>
      <li>Mão de obra<b>{formatarReais(custos.maoDeObra)}</b></li>
    </ul>
  )
}

// Quanto da obra já foi executado (pelo custo, com orçamento; senão, por peças) e a legenda do 3D.
function ResumoDaObra({ pct, contagem }) {
  return (
    <div style={{ marginTop: 18 }}>
      <p className="rotulo" style={{ margin: '0 0 4px' }}>Obra executada</p>
      <p className="o3d-total">{pct.pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</p>
      <div className="o3d-barra-pct" role="img" aria-label={`${pct.pct}% executado`}><span style={{ width: `${Math.min(100, pct.pct)}%` }} /></div>
      <p className="sub" style={{ margin: '6px 0 0' }}>{pct.base === 'custo' ? `${formatarReais(pct.valorFeito)} de ${formatarReais(pct.valorTotal)} do orçamento` : `${pct.feitas} de ${pct.total} peças (monte o orçamento para pesar pelo custo)`}</p>
      <ul className="o3d-contagem">
        {['concluido', 'andamento', 'atrasado', 'pendente'].map((s) => <li key={s}><i style={{ background: COR_ACOMP[s] }} />{NOME_SITUACAO[s]}<b>{contagem[s]}</b></li>)}
      </ul>
      <p className="sub" style={{ margin: '4px 0 0' }}>No 3D: verde com término marcado, laranja começada, cada etapa do Plano de concretagem na cor dela e o resto cinza.</p>
    </div>
  )
}

function AbaOrcamento({ orc, escolhido, escolher, goto }) {
  const deCima = [...orc.pavimentos].reverse()
  return (
    <>
      <p className="rotulo" style={{ marginTop: 18 }}>Custo pelo IFC</p>
      <p className="o3d-total">{formatarReaisCurto(orc.total)}</p>
      <p className="sub" style={{ marginTop: 0 }}>{orc.elementos} elementos × preço unitário. Toque num pavimento para ver só ele no 3D.</p>
      <div className="o3d-lista">
        {deCima.map((p) => (
          <button key={p.id ?? 'sem'} className="o3d-linha" aria-pressed={Boolean(p.id) && escolhido === p.id} disabled={!p.id} onClick={() => escolher(escolhido === p.id ? null : p.id)}>
            <span>{p.nome}<small>{p.mes ? formatarMes(p.mes) : 'sem data no cronograma'}</small></span>
            <b>{formatarReais(p.total)}</b>
          </button>
        ))}
      </div>
      <div className="gv-barra">
        {escolhido && <button className="btn leve" onClick={() => escolher(null)}>Mostrar o prédio inteiro</button>}
        <button className="link" onClick={() => goto('orcamento')}>Orçamento completo e preços</button>
      </div>
    </>
  )
}

// Régua de tempo comum aos dois cronogramas.
function Regua({ itens, atual, setAtual, rotulo, formatar }) {
  const i = Math.max(0, itens.indexOf(atual))
  return (
    <>
      <div className="gv-nav">
        <button className="btn leve" disabled={i === 0} onClick={() => setAtual(itens[i - 1])} aria-label="Anterior">‹</button>
        <strong>{formatar(atual)}</strong>
        <button className="btn leve" disabled={i === itens.length - 1} onClick={() => setAtual(itens[i + 1])} aria-label="Próximo">›</button>
      </div>
      <input type="range" className="o3d-regua" min={0} max={itens.length - 1} value={i} onChange={(e) => setAtual(itens[Number(e.target.value)])} aria-label={rotulo} />
    </>
  )
}

function Custo({ rotulo, valor, total }) {
  return (
    <>
      <p className="rotulo" style={{ marginTop: 14 }}>{rotulo}</p>
      <p className="o3d-total">{formatarReaisCurto(valor)}</p>
      <p className="sub" style={{ marginTop: 0 }}>{percentual(valor, total)}% de {formatarReaisCurto(total)}</p>
      <div className="barra-prog" aria-hidden="true"><span style={{ width: `${percentual(valor, total)}%` }} /></div>
    </>
  )
}

function AbaCronograma({ orc, meses, mes, setMes, irParaArquivos }) {
  const dica = <p className="sub">Para ver peça por peça, carregue o cronograma do MS Project em <button className="link" onClick={irParaArquivos}>Arquivos</button>.</p>
  if (meses.length === 0) return <><p className="sub" style={{ marginTop: 18 }}>Nenhum pavimento deste IFC tem data. As datas saem do fim previsto das frentes de cada pavimento.</p>{dica}</>
  const terminam = orc.pavimentos.filter((p) => estadoNoMes(p.mes, mes) === 'agora')
  const prontos = orc.pavimentos.filter((p) => estadoNoMes(p.mes, mes) === 'pronto').length
  const semData = orc.pavimentos.filter((p) => p.id && !p.mes).length
  return (
    <>
      <p className="sub" style={{ marginTop: 14, marginBottom: 0 }}>Pelas frentes de cada pavimento.</p>
      <Regua itens={meses} atual={mes} setAtual={setMes} rotulo="Mês do cronograma" formatar={formatarMes} />
      <Custo rotulo={`Custo até ${formatarMes(mes)}`} valor={custoAteMes(orc.porMes, mes)} total={orc.total} />
      <ul className="gv-legenda" style={{ marginTop: 14 }}>
        <li><i style={{ background: COR_DESTAQUE }} /><b>Termina neste mês</b><span>{terminam.length ? terminam.map((p) => p.nome).join(', ') : 'nenhum pavimento'}</span></li>
        <li><i style={{ background: '#C3C9CC' }} /><b>Já pronto</b><span>{prontos} {prontos === 1 ? 'pavimento' : 'pavimentos'}, com a cor do modelo</span></li>
        <li><i style={{ background: '#55625B', opacity: 0.5 }} /><b>Ainda vem</b><span>apagado no 3D{semData ? ` · ${semData} sem data` : ''}</span></li>
      </ul>
      {dica}
    </>
  )
}

// Preferência de tela guardada no aparelho (nunca dado da obra); sem armazenamento, vale só até fechar.
const CHAVE_SO_INTEGRADAS = 'infinity:crono-so-integradas'
const lembrado = (chave) => { try { return localStorage.getItem(chave) === '1' } catch { return false } }
const lembrar = (chave, sim) => { try { localStorage.setItem(chave, sim ? '1' : '0') } catch { /* sem armazenamento */ } }

// Seção fechada que só desenha o conteúdo quando aberta (listas longas deixavam a aba lenta).
function SobDemanda({ titulo, children }) {
  const [aberta, setAberta] = useState(false)
  return (
    <details className="o3d-secao" open={aberta} onToggle={(e) => setAberta(e.currentTarget.open)} style={{ marginTop: 14 }}>
      <summary>{titulo}</summary>
      {aberta && children}
    </details>
  )
}

function AbaCronogramaProject({ soEstas = null, contagem, pecaTocada, execProj, hoje, tocando, simular, curva, projeto, custos, base, semanas, data, setData, custo, total }) {
  if (semanas.length === 0) return <p className="sub" style={{ marginTop: 18 }}>O cronograma ainda não tem tarefa com data. Toque numa peça do 3D para criar a primeira.</p>
  const agora = tarefasNaData(projeto, data).filter((x) => !soEstas || soEstas.has(x.uid))
  return (
    <>
      {pecaTocada && <PecaNoCronograma p={pecaTocada} data={data} />}
      <SobDemanda titulo="Planejado × real, curva S e semana a semana">
      {execProj && <GanttPlanejadoReal ep={execProj} hoje={hoje} />}
      {execProj && <ExecutadoProjetado ep={execProj} hoje={hoje} />}
      <div className="o3d-painel-topo" style={{ marginTop: 18 }}>
        <p className="sub" style={{ margin: 0 }}>Pelo cronograma, semana a semana.</p>
        <button className="btn" onClick={simular}>{tocando ? '❚❚ Pausar' : '▶ Simular 4D'}</button>
      </div>
      <Regua itens={semanas} atual={data} setAtual={setData} rotulo="Semana do cronograma" formatar={(d) => `Semana de ${formatarDataCompleta(d)}`} />
      <Custo rotulo={`Peças prontas até ${formatarData(data)}`} valor={custo} total={total} />
      {curva && <CurvaS curva={curva} data={data} />}
      <p className="rotulo" style={{ marginTop: 14 }}>No 3D, em {formatarData(data)}</p>
      <ul className="o3d-contagem" style={{ marginTop: 4 }}>
        {Object.entries(SITUACOES_AVANCO).filter(([s]) => contagem[s]).map(([s, info]) => (
          <li key={s}><i style={{ background: info.cor ?? '#C3C9CC', opacity: s === 'futuro' || s === 'sem_tarefa' ? 0.5 : 1 }} />{info.nome}<b>{contagem[s]}</b></li>
        ))}
      </ul>
      <p className="rotulo" style={{ marginTop: 14 }}>Tarefas nesta data · {agora.length}</p>
      <ul className="lista-texto">
        {agora.length === 0 && <li>Nenhuma tarefa acontecendo nesta data.</li>}
        {agora.map((t) => <li key={t.uid}>{t.nome}<small>{t.acima.join(' › ')}{t.acima.length ? ' · ' : ''}{formatarData(t.inicio)} a {formatarData(t.fim)} · {t.pct}%{custos.tarefas[t.uid] ? ` · ${formatarReaisCurto(custos.tarefas[t.uid])}` : ''}<Desvio dias={desvioDaTarefa(projeto, t, base)} /></small></li>)}
      </ul>
      </SobDemanda>
    </>
  )
}


// Pelo Project: cada tarefa na cor da situação real (% concluído × datas). As atrasadas primeiro.

// Escolher o .ifc do computador (ou abrir o exemplo). O arquivo é lido aqui mesmo:
// nada vai para a internet, e até o banco existir ele some ao recarregar a página.
function CarregarIfc({ carga, trocar = false }) {
  return (
    <div className="o3d-carregar">
      <label className={`btn arquivo ${trocar ? 'leve' : ''}`} aria-disabled={carga.lendo}>
        <input type="file" accept=".ifc" onChange={carga.escolherIfc} disabled={carga.lendo} />
        <Icone nome="somar" />{carga.lendo ? 'Lendo o arquivo…' : trocar ? 'Trocar o IFC' : 'Carregar meu IFC'}
      </label>
      <button className="btn leve" onClick={carga.exemploIfc} disabled={carga.lendo}>Usar o IFC de exemplo</button>
    </div>
  )
}

// Abrir outra disciplina (hidráulica, elétrica, arquitetura…) junto do modelo da obra: escolhe qual é e o arquivo.
function AbrirDisciplina({ carga }) {
  const [disciplina, setDisciplina] = useState('arquitetura')
  return (
    <div className="o3d-carregar" style={{ justifyContent: 'flex-start' }}>
      <select className="campo-select" style={{ width: 'auto' }} value={disciplina} onChange={(e) => setDisciplina(e.target.value)} disabled={carga.lendo} aria-label="Qual disciplina abrir">
        {Object.entries(DISCIPLINAS).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
      </select>
      <label className="btn arquivo" aria-disabled={carga.lendo}>
        <input type="file" accept=".ifc" onChange={(e) => carga.abrirDisciplina(e, disciplina)} disabled={carga.lendo} />
        <Icone nome="somar" />{carga.lendo ? 'Lendo o arquivo…' : 'Abrir outra disciplina (IFC)'}
      </label>
    </div>
  )
}

// Os IFCs da obra: disciplina de cada um (com um de Estrutura, a estrutura dos outros fica só
// no desenho), quantas peças entram no 4D/5D, mostrar/esconder no 3D e tirar da obra.
function ListaDeIfcs({ modelo, carga, escondidos = null, alternar = null }) {
  const lista = modelo.modelos ?? []
  return (
    <div className="o3d-lista" style={{ marginTop: 0 }}>
      {lista.map((m) => (
        <div key={m.id} className="o3d-ifc">
          <div className="o3d-ifc-topo">
            <b>{m.arquivo}</b>
            <select value={m.disciplina} onChange={(e) => carga.disciplinaIfc(m.id, e.target.value)} disabled={carga.lendo} aria-label={`Disciplina de ${m.arquivo}`}>
              {Object.entries(DISCIPLINAS).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
            </select>
          </div>
          <small className="sub" style={{ margin: 0 }}>{m.pecas} {m.pecas === 1 ? 'peça' : 'peças'} {m.soVer ? 'só para ver no 3D' : 'no 4D/5D'}{m.desenho ? ` · ${m.desenho} de estrutura só no desenho (vale a do arquivo de Estrutura)` : ''}</small>
          <span className="gv-barra" style={{ margin: '4px 0 0' }}>
            {alternar && <label className="marcar-linha" style={{ padding: 0, border: 0 }}><input type="checkbox" checked={!escondidos?.has(m.id)} onChange={() => alternar(m.id)} />Mostrar no 3D</label>}
            {lista.length > 1 && <label className="marcar-linha" style={{ padding: 0, border: 0 }}><input type="checkbox" checked={!m.soVer} disabled={carga.lendo} onChange={() => carga.usoIfc(m.id, Boolean(m.soVer))} />Conta no cronograma e no orçamento</label>}
            {lista.length > 1 && <button className="link" onClick={() => carga.removerIfc(m.id, m.arquivo)}>Tirar da obra</button>}
          </span>
        </div>
      ))}
    </div>
  )
}

function AbaArquivos({ escondidos, alternar, modelo, cronograma, ligacao, carga, conferir }) {
  return (
    <>
      <p className="rotulo" style={{ marginTop: 18 }}>Modelos IFC · {modelo.modelos?.length ?? 1}</p>
      <ListaDeIfcs modelo={modelo} carga={carga} escondidos={escondidos} alternar={alternar} />
      <ul className="o3d-contagem">
        <li>Pavimentos (juntos)<b>{modelo.pavimentos.length}</b></li>
        <li>Peças no 4D/5D<b>{modelo.elementos.length}</b></li>
      </ul>
      <AbrirDisciplina carga={carga} />
      <small className="sub" style={{ margin: 0 }}>A outra disciplina abre só para ver no 3D, sem mexer no cronograma nem no orçamento. Ela precisa ter sido exportada com a mesma origem do modelo da obra; mostrar em grade ou esconder fica em Camadas, em cima do 3D.</small>
      <CarregarIfc carga={carga} trocar />

      <p className="rotulo" style={{ marginTop: 26 }}>Cronograma (MS Project, PDF ou CSV)</p>
      {cronograma ? (
        <>
          <p className="o3d-arquivo">{cronograma.projeto.nome}</p>
          {cronograma.projeto.fonte === 'pdf' && <p className="sub" style={{ marginTop: 0 }}>Lido de PDF: o app montou as tarefas pela tabela do PDF. Confira os nomes e as datas em <b>Conferir a ligação</b>.</p>}
          {cronograma.projeto.fonte === 'csv' && <p className="sub" style={{ marginTop: 0 }}>Lido de CSV{cronograma.projeto.uidEstavel ? ' (com Id exclusivo: as ligações continuam ao trocar o arquivo)' : ': sem a coluna Id exclusivo, as ligações valem pelo nome da tarefa'}. Confira em <b>Conferir a ligação</b>.</p>}
          <ul className="o3d-contagem">
            <li>Arquivo<b>{cronograma.arquivo}</b></li>
            <li>Período<b>{formatarDataCompleta(cronograma.projeto.inicio)} a {formatarDataCompleta(cronograma.projeto.fim)}</b></li>
            <li>Tarefas ligadas ao 3D<b>{ligacao.tarefasLigadas} de {ligacao.tarefas}</b></li>
            <li>Peças com tarefa<b>{ligacao.pecasLigadas} de {ligacao.pecas}</b></li>
            <li>Linha de base<b>{!cronograma.linhaDeBase ? 'nenhuma' : cronograma.linhaDeBase.origem === 'arquivo' ? 'a do MS Project' : `guardada em ${formatarDataCompleta(cronograma.linhaDeBase.data)}`}</b></li>
          </ul>
          <div className="o3d-carregar">
            <button className="btn" onClick={conferir}>Conferir a ligação</button>
            <button className="btn leve" disabled={carga.lendo} onClick={() => (!cronograma.linhaDeBase || window.confirm('Trocar a linha de base pelo cronograma de agora? Os desvios passam a contar a partir de hoje.')) && carga.salvarBase()}>Guardar como linha de base</button>
            <label className="btn leve arquivo" aria-disabled={carga.lendo}>
              <input type="file" accept=".mpp,.xml,.pdf,.csv" onChange={carga.escolherProject} disabled={carga.lendo} />{carga.lendo ? 'Lendo o arquivo…' : 'Trocar o cronograma'}
            </label>
            <button className="link" onClick={carga.removerProject}>Remover</button>
          </div>
        </>
      ) : (
        <>
          <p className="sub" style={{ marginTop: 4 }}>{DICA_CRONOGRAMA}</p>
          <CarregarCronograma carga={carga} />
        </>
      )}

      <ZerarObra carga={carga} />
    </>
  )
}

// Começar a obra do zero, com a confirmação na própria tela: a janelinha do navegador
// (window.prompt) pode vir bloqueada e aí o botão não fazia nada, sem aviso.
function ZerarObra({ carga }) {
  const [aberto, setAberto] = useState(false)
  const [texto, setTexto] = useState('')
  const ok = texto.trim().toUpperCase() === 'ZERAR'
  const fechar = () => { setAberto(false); setTexto('') }
  return (
    <>
      <p className="rotulo" style={{ marginTop: 32 }}>Começar a obra do zero</p>
      <p className="sub" style={{ marginTop: 4 }}>Apaga o IFC, o cronograma e tudo o que foi marcado no 4D-5D desta obra (execução, medições, concreto, orçamento, canteiro), para começar com os arquivos da obra real. Diário, pendências, FVS, plantas, funcionários e o histórico de atividades deles ficam.</p>
      {!aberto ? (
        <div className="o3d-carregar" style={{ justifyContent: 'flex-start' }}>
          <button className="btn leve perigo" onClick={() => setAberto(true)} disabled={carga.lendo}>Começar a obra do zero</button>
        </div>
      ) : (
        <div className="o3d-carregar" style={{ justifyContent: 'flex-start', alignItems: 'flex-end' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <small>Não tem volta. Para confirmar, digite ZERAR:</small>
            <input value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus aria-label="Digite ZERAR para confirmar" />
          </label>
          <button className="btn perigo" disabled={!ok || carga.lendo} onClick={() => { carga.zerar(); fechar() }}>Apagar tudo do 4D-5D</button>
          <button className="link" onClick={fechar}>Cancelar</button>
        </div>
      )}
    </>
  )
}

// Conferir e corrigir a ligação tarefa ↔ peças. Cada mudança vira um ajuste à mão.
function ConferirLigacao({ projeto, ligacoes, modelo, ajustar, aoFechar }) {
  const [soSem, setSoSem] = useState(false)
  const porUid = Object.fromEntries(projeto.tarefas.map((t) => [t.uid, t]))
  const tiposNoModelo = [...new Set(modelo.elementos.map((e) => e.tipo))]
  const temSemPavimento = modelo.elementos.some((e) => !e.pavimentoId)
  const lista = ligacoes.filter((l) => !soSem || l.pecas.length === 0)
  const r = resumoDaLigacao(ligacoes, modelo)
  return (
    <Folha titulo="Ligação com o 3D" aoFechar={aoFechar}>
      <p className="sub" style={{ marginTop: 0 }}>{r.tarefasLigadas} de {r.tarefas} tarefas ligadas · {r.pecasLigadas} de {r.pecas} peças com tarefa. Escolha o pavimento e os tipos de peça de cada tarefa; o que você muda fica marcado como "à mão".</p>
      <label className="marcar-linha"><input type="checkbox" checked={soSem} onChange={(e) => setSoSem(e.target.checked)} />Mostrar só as tarefas sem ligação</label>
      {lista.length === 0 && <p className="sub">Todas as tarefas estão ligadas.</p>}
      {lista.map((l) => {
        const t = porUid[l.uid]
        const mudar = (mudanca) => ajustar(l.uid, { pavimentoId: l.pavimentoId, tipos: l.tipos, ...mudanca })
        const alternar = (tipo) => mudar({ tipos: l.tipos.includes(tipo) ? l.tipos.filter((x) => x !== tipo) : [...l.tipos, tipo] })
        return (
          <div key={l.uid} className="o3d-tarefa">
            <div className="o3d-tarefa-topo">
              <span><b>{t.nome}</b><small>{t.acima.join(' › ') || 'sem resumo acima'} · {formatarData(t.inicio)} a {formatarData(t.fim)}</small></span>
              <Selo selo={l.pecas.length ? { tipo: 'ok', texto: `${l.pecas.length} ${l.pecas.length === 1 ? "peça" : "peças"}` } : { tipo: 'critico', texto: 'Sem ligação' }} />
            </div>
            <label className="gv-campo">Pavimento
              <select value={l.pavimentoId ?? ''} onChange={(e) => mudar({ pavimentoId: e.target.value || null })}>
                <option value="">Nenhum</option>
                {modelo.pavimentos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                {temSemPavimento && <option value={SEM_PAVIMENTO}>Peças sem pavimento no IFC</option>}
              </select>
            </label>
            <div className="gv-chips" role="group" aria-label={`Tipos de peça de ${t.nome}`} style={{ marginTop: 8 }}>
              {tiposNoModelo.map((tipo) => (
                <button key={tipo} role="checkbox" aria-checked={l.tipos.includes(tipo)} onClick={() => alternar(tipo)}>{TIPOS[tipo]?.nome ?? tipo}</button>
              ))}
            </div>
            {l.origem === 'manual' && <button className="link" onClick={() => ajustar(l.uid, null)}>Voltar ao automático</button>}
          </div>
        )
      })}
    </Folha>
  )
}

// A janela da peça: tudo o que o IFC sabe dela e as tarefas do cronograma, para editar,
// criar e ligar ali mesmo. É assim que o cronograma é construído em cima do modelo.
// As quatro coisas que se fazem com uma peça tocada no 3D.
const OPCOES_PECA = {
  medicao: { nome: 'Medição', texto: 'Equipe da armação e da concretagem, início e término' },
  controle: { nome: 'Controle de obra', texto: 'Situação da peça, parâmetros e medidas' },
  orcamento: { nome: 'Orçamento', texto: 'Material e mão de obra por unidade' },
  cronograma: { nome: 'Cronograma', texto: 'Tarefas, datas e avanço' },
}
const ESTADO_SERVICO = { concluido: 'Concluída', execucao: 'Em execução', pendente: 'Não começou' }

// Ficha da peça tocada no 3D: abre com as quatro opções; escolhida uma, as outras ficam
// numa barra em cima para trocar sem voltar.
function FichaDaPeca({ sel, elemento, modelo, precos, nomePav, projeto, ligacoes, orcamento, pecasApp, funcionarios, execucoes, manual, nomeTarefa, hoje, carga, fixar, aoFechar }) {
  const ficha = fichaDoElemento(elemento, { precos, nomePavimento: nomePav[elemento?.pavimentoId], verValores: true })
  const params = parametrosDoElemento(modelo.parametros?.[sel.id])
  const titulo = elemento ? `${ficha.tipo} · ${ficha.nome}` : `${sel.info?.classe ?? 'Peça'} · ${sel.info?.nome || 'sem nome'}`
  const atuais = elemento ? tarefasDaPeca(ligacoes, sel.id) : []
  const tarefaDe = Object.fromEntries((projeto?.tarefas ?? []).map((x) => [x.uid, x]))
  const [aba, setAba] = useState(elemento?.guid ? null : 'controle')
  const doApp = elemento?.guid ? pecasApp?.[elemento.guid] : null
  const registros = elemento?.guid ? registrosPorPeca(execucoes ?? [])[elemento.guid] ?? [] : []
  return (
    <Folha titulo={titulo} aoFechar={aoFechar}>
      {elemento && <p className="sub" style={{ margin: '0 0 10px' }}>{ficha.pavimento} · {ficha.quantidade}</p>}
      {elemento?.guid && aba === null && (
        <nav className="o3d-opcoes" aria-label="O que fazer com esta peça">
          {Object.entries(OPCOES_PECA).map(([id, o]) => (
            <button key={id} onClick={() => setAba(id)}><b>{o.nome}</b><small>{o.texto}</small></button>
          ))}
        </nav>
      )}
      {elemento?.guid && aba !== null && (
        <div className="segmentado o3d-abas-peca" role="tablist" aria-label="Ficha da peça" style={{ marginTop: 0 }}>
          {Object.entries(OPCOES_PECA).map(([id, o]) => <button key={id} role="tab" aria-selected={aba === id} onClick={() => setAba(id)}>{o.nome}</button>)}
        </div>
      )}

      {aba === 'controle' && (
        <>
          {elemento?.guid && (
            <>
              <p className="rotulo" style={{ margin: '14px 0 6px' }}>Situação da peça</p>
              <ul className="o3d-contagem">
                {situacaoDosServicos(registros, elemento).map((s) => (
                  <li key={s.servico}>{s.servico}<b>{ESTADO_SERVICO[s.estado]}{s.estado === 'concluido' && s.fim ? ` em ${formatarData(s.fim)}` : s.estado === 'execucao' ? ` desde ${formatarData(s.inicio)}` : ''}{s.pessoas ? ` · ${s.pessoas} ${s.pessoas === 1 ? 'pessoa' : 'pessoas'}` : ''}</b></li>
                ))}
                {atuais.filter((u) => tarefaDe[u]).map((u) => (
                  <li key={u}>{tarefaDe[u].nome}<b>{tarefaDe[u].pct ?? 0}%{tarefaDe[u].inicio ? ` · ${formatarData(tarefaDe[u].inicio)} a ${formatarData(tarefaDe[u].fim)}` : ''}</b></li>
                ))}
                {projeto && atuais.length === 0 && <li>Cronograma<b>Nenhuma tarefa ligada</b></li>}
              </ul>
            </>
          )}
          {elemento ? (
            <ul className="o3d-contagem">
              <li>Pavimento<b>{ficha.pavimento}</b></li>
              <li>Quantidade no IFC<b>{ficha.quantidade}</b></li>
              <li>Código no IFC (GlobalId)<b className="o3d-guid">{elemento.guid ?? '—'}</b></li>
            </ul>
          ) : <p className="sub">Esta peça ({sel.info?.classe ?? 'sem tipo'}) {porQueNaoEntra(modelo, sel.id)}. Os parâmetros dela só podem ser vistos.</p>}
          {elemento?.guid && (
            <>
              <p className="rotulo" style={{ margin: '18px 0 6px' }}>Medidas da peça (valem no orçamento)</p>
              <MedidasDaPeca elemento={elemento} manual={doApp?.medidas ?? {}} unidades={UNIDADES_COM_MEDIDA} carga={carga} />
            </>
          )}
          <ParametrosEditaveis params={params} edicoes={doApp?.parametros ?? {}} guid={elemento?.guid ?? null} carga={carga} />
        </>
      )}

      {aba === 'orcamento' && <OrcamentoDaPeca elemento={elemento} modelo={modelo} orcamento={orcamento} carga={carga} focado />}

      {aba === 'cronograma' && (
        <>
          <p className="rotulo" style={{ margin: '14px 0 6px' }}>No cronograma{manual ? ' · ligada à mão' : ''}</p>
          {!projeto ? (
            <>
              <p className="sub" style={{ marginTop: 0 }}>Esta obra ainda não tem cronograma. Comece um aqui e crie as tarefas tocando nas peças do 3D, ou carregue o PDF/XML do Project em <b>Arquivos</b>.</p>
              <button className="btn" onClick={carga.comecar} disabled={carga.lendo}>Começar o cronograma no app</button>
            </>
          ) : (
            <>
              {atuais.length === 0 && <p className="sub" style={{ marginTop: 0 }}>Nenhuma tarefa constrói esta peça ainda.</p>}
              {atuais.map((u) => tarefaDe[u] && (
                <EditorTarefa key={`${u}-${tarefaDe[u].nome}-${tarefaDe[u].inicio}-${tarefaDe[u].fim}-${tarefaDe[u].pct}`} tarefa={tarefaDe[u]} caminho={tarefaDe[u].acima.join(' › ')} carga={carga}
                  tirar={() => carga.ligarPeca(elemento.guid, atuais.filter((x) => x !== u))} fixar={() => fixar(u)} />
              ))}
              <label className="gv-campo" style={{ marginTop: 14 }}>Ligar a uma tarefa que já existe
                <select value="" onChange={(e) => e.target.value && carga.ligarPeca(elemento.guid, [...atuais, e.target.value])}>
                  <option value="">Escolha a tarefa…</option>
                  {projeto.tarefas.filter((x) => !x.resumo && !atuais.includes(x.uid)).map((x) => (
                    <option key={x.uid} value={x.uid}>{nomeTarefa[x.uid]}{x.inicio ? ` (${formatarData(x.inicio)} a ${formatarData(x.fim)})` : ''}</option>
                  ))}
                </select>
              </label>
              {manual && <button className="link" onClick={() => carga.ligarPeca(elemento.guid, null)}>Voltar ao automático</button>}
              <NovaTarefa elemento={elemento} modelo={modelo} nomePav={nomePav} projeto={projeto} hoje={hoje} carga={carga} />
            </>
          )}
        </>
      )}

      {aba === 'medicao' && (
        <MedicaoDaPeca elemento={elemento} modelo={modelo} nomePavimento={ficha.pavimento} funcionarios={funcionarios ?? []}
          registros={registros} aoSalvar={carga.mdoSalva} />
      )}
    </Folha>
  )
}

// Todos os parâmetros da peça: os do IFC (o valor editado fica por cima, com o do IFC ao lado)
// e os acrescentados no app. O arquivo IFC não muda.
function ParametrosEditaveis({ params, edicoes, guid, carga, abertos = false }) {
  const base = params ? [...params.conjuntos, { nome: 'Identificação no IFC', origem: 'atributos', itens: params.atributos }] : []
  const grupos = parametrosComEdicoes(base.filter((c) => c.itens.length), edicoes)
  const [editando, setEditando] = useState(null) // chave do parâmetro aberto
  return (
    <div className="parametros">
      <p className="rotulo" style={{ marginTop: 18 }}>Parâmetros</p>
      {params?.tipo && <p className="sub" style={{ margin: '2px 0 8px' }}>Tipo: <b>{params.tipo}</b></p>}
      {grupos.length === 0 && <p className="sub">O IFC não traz quantidades nem propriedades para esta peça.</p>}
      {guid && <p className="sub" style={{ margin: '0 0 8px' }}>🔒 Os dados do IFC não podem ser alterados. Para guardar uma informação a mais, acrescente um parâmetro novo.</p>}
      {grupos.map((g) => (
        <details key={g.nome} open={abertos || g.origem === 'quantidades' || g.origem === 'app' || g.itens.some((i) => i.editado || i.chave === editando)}>
          <summary>{g.nome}<span>{g.itens.length}</span></summary>
          <dl>
            {g.itens.map((it) => (
              <div key={it.chave}>
                <dt>{it.nome}{it.original && <small>{it.original}</small>}</dt>
                {editando === it.chave
                  ? <EditarParametro item={it} conjunto={g.nome} guid={guid} carga={carga} novo={g.origem === 'app'} fechar={() => setEditando(null)} />
                  : (
                    <dd>{it.valor === '' ? '—' : it.valor}
                      {guid && g.origem === 'app' && <button className="link" style={{ marginLeft: 8 }} onClick={() => setEditando(it.chave)}>editar</button>}
                    </dd>
                  )}
              </div>
            ))}
          </dl>
        </details>
      ))}
      {guid && <NovoParametro guid={guid} carga={carga} />}
    </div>
  )
}

function EditarParametro({ item, conjunto, guid, carga, novo, fechar }) {
  const [valor, setValor] = useState(String(item.valor ?? ''))
  const nome = item.original ?? item.nome
  async function salvar(v) {
    const r = await carga.salvarParametro(guid, { conjunto, nome, valor: v })
    if (!r.erro) fechar()
  }
  return (
    <dd>
      <input type="text" value={valor} onChange={(e) => setValor(e.target.value)} aria-label={`Valor de ${item.nome}`} style={{ width: '100%' }} autoFocus />
      <span className="gv-barra" style={{ marginTop: 6 }}>
        <button className="btn" onClick={() => salvar(valor)}>Salvar</button>
        <button className="btn leve" onClick={fechar}>Cancelar</button>
        {novo && <button className="link" onClick={() => salvar(null)}>Apagar parâmetro</button>}
      </span>
    </dd>
  )
}

function NovoParametro({ guid, carga }) {
  const [nome, setNome] = useState('')
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState(null)
  async function criar() {
    const invalido = validarParametro({ nome, valor })
    setErro(invalido)
    if (invalido) return
    const r = await carga.salvarParametro(guid, { conjunto: CONJUNTO_APP, nome, valor })
    if (!r.erro) { setNome(''); setValor('') }
  }
  return (
    <details className="o3d-nova" style={{ marginTop: 12 }}>
      <summary>+ Acrescentar parâmetro</summary>
      <div className="o3d-datas">
        <label className="gv-campo" style={{ flex: '1 1 160px' }}>Nome<input type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Fck" aria-invalid={Boolean(erro)} style={{ width: '100%' }} /></label>
        <label className="gv-campo" style={{ flex: '1 1 160px' }}>Valor<input type="text" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Ex.: 30 MPa" style={{ width: '100%' }} /></label>
      </div>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <p className="sub" style={{ margin: '4px 0 0' }}>Volume, área e comprimento que valem no orçamento ficam em <b>Medidas da peça</b>, acima.</p>
      <button className="btn" style={{ marginTop: 8 }} onClick={criar}>Acrescentar</button>
    </details>
  )
}

// Uma tarefa da peça, editável: nome, início, término e % concluído.
function EditorTarefa({ tarefa, caminho, carga, tirar, fixar }) {
  const [form, setForm] = useState({ nome: tarefa.nome, inicio: tarefa.inicio ?? '', fim: tarefa.fim ?? '', pct: String(tarefa.pct ?? 0) })
  const [erros, setErros] = useState({})
  const [salvando, setSalvando] = useState(false)
  const mudar = (c, v) => setForm((f) => ({ ...f, [c]: v }))
  const mudou = form.nome !== tarefa.nome || form.inicio !== (tarefa.inicio ?? '') || form.fim !== (tarefa.fim ?? '') || form.pct !== String(tarefa.pct ?? 0)
  async function salvar() {
    const e = validarTarefa(form)
    setErros(e)
    if (Object.keys(e).length || salvando) return
    setSalvando(true)
    await carga.salvarTarefa(tarefa.uid, form)
    setSalvando(false)
  }
  return (
    <div className="o3d-tarefa">
      {caminho && <small className="sub" style={{ margin: 0 }}>{caminho}</small>}
      <label className="gv-campo">Tarefa<input type="text" value={form.nome} onChange={(e) => mudar('nome', e.target.value)} aria-invalid={Boolean(erros.nome)} /></label>
      <div className="o3d-datas">
        <label className="gv-campo">Início<input type="date" value={form.inicio} onChange={(e) => mudar('inicio', e.target.value)} aria-invalid={Boolean(erros.inicio)} /></label>
        <label className="gv-campo">Término<input type="date" value={form.fim} onChange={(e) => mudar('fim', e.target.value)} aria-invalid={Boolean(erros.fim)} /></label>
        <label className="gv-campo">% feito<input type="text" inputMode="decimal" value={form.pct} onChange={(e) => mudar('pct', e.target.value)} aria-invalid={Boolean(erros.pct)} /></label>
      </div>
      {Object.values(erros)[0] && <p className="erro-campo" role="alert">{Object.values(erros)[0]}</p>}
      <div className="gv-barra" style={{ marginTop: 4 }}>
        <button className="btn" disabled={!mudou || salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        <button className="btn leve" onClick={tirar}>Tirar desta peça</button>
        <button className="btn leve" onClick={fixar}>Ligar várias peças</button>
        <button className="link" onClick={() => window.confirm(`Apagar a tarefa "${tarefa.nome}" do cronograma? Ela sai de todas as peças.`) && carga.apagarTarefa(tarefa.uid)}>Apagar tarefa</button>
      </div>
    </div>
  )
}

// Criar uma tarefa já com esta peça (e, se quiser, as iguais do mesmo pavimento).
const NOVO_GRUPO = '__novo_grupo__'
function NovaTarefa({ elemento, modelo, nomePav, projeto, hoje, carga }) {
  const nomeTipo = TIPOS[elemento.tipo]?.nome ?? elemento.tipo
  const iguais = modelo.elementos.filter((e) => e.tipo === elemento.tipo && e.pavimentoId === elemento.pavimentoId && e.guid)
  const grupos = projeto.tarefas.filter((x) => x.resumo || (x.criadaNoApp && !x.inicio))
  const [form, setForm] = useState({ nome: nomeSugerido(nomeTipo, nomePav[elemento.pavimentoId]), inicio: hoje, fim: somarDias(hoje, 6), pct: '0', paiUid: '', grupoNovo: '' })
  const [todas, setTodas] = useState(false)
  const [erros, setErros] = useState({})
  const [salvando, setSalvando] = useState(false)
  const mudar = (c, v) => setForm((f) => ({ ...f, [c]: v }))
  async function criar() {
    const e = validarTarefa(form)
    if (form.paiUid === NOVO_GRUPO && !form.grupoNovo.trim()) e.grupo = 'Dê um nome para o grupo novo.'
    setErros(e)
    if (Object.keys(e).length || salvando) return
    setSalvando(true)
    let paiUid = form.paiUid || null
    if (paiUid === NOVO_GRUPO) {
      const g = await carga.salvarTarefa(null, { nome: form.grupoNovo, grupo: true })
      paiUid = g.erro ? null : g.data.uid
      if (g.erro) { setSalvando(false); return }
    }
    const r = await carga.salvarTarefa(null, { nome: form.nome, inicio: form.inicio, fim: form.fim, pct: form.pct, paiUid }, { guids: todas ? iguais.map((x) => x.guid) : [elemento.guid] })
    setSalvando(false)
    if (!r.erro) setForm((f) => ({ ...f, grupoNovo: '', paiUid: paiUid ?? '' }))
  }
  return (
    <details className="o3d-nova" open={false}>
      <summary>+ Criar uma tarefa para esta peça</summary>
      <label className="gv-campo">Nome da tarefa<input type="text" value={form.nome} onChange={(e) => mudar('nome', e.target.value)} aria-invalid={Boolean(erros.nome)} /></label>
      <div className="o3d-datas">
        <label className="gv-campo">Início<input type="date" value={form.inicio} onChange={(e) => mudar('inicio', e.target.value)} aria-invalid={Boolean(erros.inicio)} /></label>
        <label className="gv-campo">Término<input type="date" value={form.fim} onChange={(e) => mudar('fim', e.target.value)} aria-invalid={Boolean(erros.fim)} /></label>
        <label className="gv-campo">% feito<input type="text" inputMode="decimal" value={form.pct} onChange={(e) => mudar('pct', e.target.value)} aria-invalid={Boolean(erros.pct)} /></label>
      </div>
      <label className="gv-campo">Dentro do grupo
        <select value={form.paiUid} onChange={(e) => mudar('paiUid', e.target.value)}>
          <option value="">Sem grupo</option>
          {grupos.map((g) => <option key={g.uid} value={g.uid}>{[...g.acima, g.nome].join(' › ')}</option>)}
          <option value={NOVO_GRUPO}>+ Grupo novo…</option>
        </select>
      </label>
      {form.paiUid === NOVO_GRUPO && <label className="gv-campo">Nome do grupo novo<input type="text" value={form.grupoNovo} onChange={(e) => mudar('grupoNovo', e.target.value)} placeholder="Ex.: Estrutura" aria-invalid={Boolean(erros.grupo)} /></label>}
      {iguais.length > 1 && (
        <label className="marcar-linha"><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} />
          Incluir as {iguais.length} peças iguais ({nomeTipo.toLowerCase()}) do {nomePav[elemento.pavimentoId] ?? 'mesmo pavimento'}</label>
      )}
      {Object.values(erros)[0] && <p className="erro-campo" role="alert">{Object.values(erros)[0]}</p>}
      <button className="btn" style={{ marginTop: 10 }} disabled={salvando} onClick={criar}>{salvando ? 'Criando…' : 'Criar a tarefa'}</button>
    </details>
  )
}

// Quanto o término andou em relação à linha de base (só aparece quando mudou).
function Desvio({ dias }) {
  if (dias == null || dias === 0) return null
  return <b className={dias > 0 ? 'o3d-atraso' : 'o3d-adiantado'}>{dias > 0 ? ` · ${dias} ${dias === 1 ? 'dia' : 'dias'} depois da base` : ` · ${-dias} ${dias === -1 ? 'dia' : 'dias'} antes da base`}</b>
}

const DICA_CRONOGRAMA = 'Do MS Project (.mpp: o app mostra como salvar em XML; ou o .xml direto) ou em .pdf (tabela com nome, início, término e %).'

function CarregarCronograma({ carga, trocar = false }) {
  return (
    <div className="o3d-carregar">
      <label className={`btn arquivo ${trocar ? 'leve' : ''}`} aria-disabled={carga.lendo}>
        <input type="file" accept=".mpp,.xml,.pdf,.csv" onChange={carga.escolherProject} disabled={carga.lendo} /><Icone nome="somar" />{carga.lendo ? 'Lendo o arquivo…' : trocar ? 'Trocar o cronograma' : 'Carregar o cronograma (MS Project, PDF ou CSV)'}
      </label>
      <button className="btn leve" onClick={carga.exemploPdf} disabled={carga.lendo}>Exemplo em PDF</button>
      <button className="btn leve" onClick={carga.exemploProject} disabled={carga.lendo}>Exemplo em XML</button>
    </div>
  )
}

// Abertura: os dois arquivos da obra. Com o modelo e o cronograma, abre a área de trabalho 4D/5D.
function Abertura({ data, carga, seguir }) {
  const { modelo, cronograma } = data
  return (
    <section className="o3d-abertura" aria-label="Carregar os arquivos da obra">
      <h2 style={{ marginTop: 8 }}>Carregar os arquivos da obra</h2>
      <div className="o3d-passos">
        <div className="cartao o3d-passo" data-feito={Boolean(modelo)}>
          <p className="rotulo">1 · Modelo 3D (IFC)</p>
          {modelo
            ? <p className="o3d-ok"><b>✓ {modelo.arquivo}</b><small>{modelo.elementos.length} peças no orçamento · {modelo.pavimentos.length} pavimentos</small></p>
            : <p className="sub">O arquivo .ifc exportado do Revit.</p>}
          <CarregarIfc carga={carga} trocar={Boolean(modelo)} />
        </div>
        <div className="cartao o3d-passo" data-feito={Boolean(cronograma)}>
          <p className="rotulo">2 · Cronograma (MS Project, PDF ou CSV)</p>
          {cronograma
            ? <p className="o3d-ok"><b>✓ {cronograma.projeto.nome}</b><small>{cronograma.projeto.tarefas.length} tarefas · {formatarDataCompleta(cronograma.projeto.inicio)} a {formatarDataCompleta(cronograma.projeto.fim)}</small></p>
            : <p className="sub">{DICA_CRONOGRAMA}</p>}
          <CarregarCronograma carga={carga} trocar={Boolean(cronograma)} />
          {!cronograma && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={carga.comecar} disabled={carga.lendo}>Ou construir o cronograma no app, sem arquivo</button>}
        </div>
      </div>
      {modelo && !cronograma && <button className="link" style={{ marginTop: 14 }} onClick={seguir}>Abrir só com o modelo, sem cronograma</button>}
      {!modelo && cronograma && <p className="sub">Falta o modelo IFC para abrir o 4D/5D.</p>}
      {(modelo || cronograma) && <ZerarObra carga={carga} />}
    </section>
  )
}

// 5D com o cronograma: quanto custa cada tarefa (peças ligadas × preço unitário).
// Tocar numa tarefa mostra as peças dela no 3D.
function AbaOrcamentoTarefas({ projeto, custos, base, vista, ver, goto }) {
  const tarefas = projeto.tarefas.filter((x) => !x.resumo && !x.marco && x.inicio).sort((a, b) => a.inicio.localeCompare(b.inicio))
  const comCusto = tarefas.filter((x) => custos.tarefas[x.uid] > 0).length
  return (
    <>
      <p className="rotulo" style={{ marginTop: 18 }}>Custo pelo modelo</p>
      <p className="o3d-total">{formatarReaisCurto(custos.total)}</p>
      <p className="sub" style={{ marginTop: 0 }}>{comCusto} de {tarefas.length} tarefas com custo{custos.semTarefa > 0 ? ` · ${formatarReaisCurto(custos.semTarefa)} em peças sem tarefa` : ''}. Toque numa tarefa para ver as peças dela no 3D.</p>
      <div className="o3d-lista">
        {tarefas.map((x) => (
          <button key={x.uid} className="o3d-linha" aria-pressed={vista === x.uid} onClick={() => ver(vista === x.uid ? null : x.uid)}>
            <span>{x.nome}<small>{x.acima.length ? `${x.acima.join(' › ')} · ` : ''}{formatarData(x.inicio)} a {formatarData(x.fim)}<Desvio dias={desvioDaTarefa(projeto, x, base)} /></small></span>
            <b>{custos.tarefas[x.uid] ? formatarReais(custos.tarefas[x.uid]) : '—'}</b>
          </button>
        ))}
      </div>
      <div className="gv-barra">
        {vista && <button className="btn leve" onClick={() => ver(null)}>Mostrar o prédio inteiro</button>}
        <button className="link" onClick={() => goto('orcamento')}>Preços unitários</button>
      </div>
    </>
  )
}

// ── Orçamento construído pelo modelo ──
function ComecarOrcamento({ carga }) {
  return (
    <section className="o3d-comecar">
      <p className="rotulo" style={{ marginTop: 18 }}>Orçamento pelo modelo</p>
      <p className="sub" style={{ marginTop: 0 }}>Monte o orçamento em cima do 3D: cada item (serviço, unidade, preço do material e da mão de obra) é ligado às peças, e a quantidade sai do IFC. Toque numa peça para criar ou ligar itens.</p>
      <div className="o3d-carregar">
        <button className="btn" onClick={() => carga.comecarOrcamento(true)} disabled={carga.lendo}>Começar com um item por tipo de peça</button>
        <button className="btn leve" onClick={() => carga.comecarOrcamento(false)} disabled={carga.lendo}>Começar vazio</button>
      </div>
    </section>
  )
}

// O orçamento na aba lateral: totais de material e de mão de obra, cada item editável ali
// mesmo (código, serviço, unidade, preços, quantidade fora do modelo) e item novo.
function AbaOrcamentoModelo({ orc, vista, ver, carga, fixar }) {
  return (
    <>
      <p className="rotulo" style={{ marginTop: 18 }}>Orçamento pelo modelo</p>
      <p className="o3d-total">{formatarReais(orc.total)}</p>
      <ul className="o3d-contagem">
        <li>Material<b>{formatarReais(orc.totalMaterial)}</b></li>
        <li>Mão de obra<b>{formatarReais(orc.totalMaoDeObra)}</b></li>
      </ul>
      <p className="sub">{orc.itens.length} {orc.itens.length === 1 ? 'item' : 'itens'}{orc.pecasSemItem ? ` · ${orc.pecasSemItem} peças ainda sem item` : ' · todas as peças orçadas'}. Toque num item para editar os preços e ver as peças dele no 3D.</p>
      <div className="o3d-lista">
        {orc.itens.length === 0 && <p className="sub">Nenhum item ainda. Crie o primeiro aqui embaixo ou tocando numa peça do 3D.</p>}
        {orc.itens.map((it) => (
          <div key={it.id} className="o3d-item">
            <button className="o3d-linha" aria-pressed={vista === it.id} aria-expanded={vista === it.id} onClick={() => ver(vista === it.id ? null : it.id)}>
              <span>{it.codigo ? `${it.codigo} · ` : ''}{it.descricao}
                <small>{it.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} {it.unidade} × {formatarPreco(it.material + it.maoDeObra)} (material {formatarPreco(it.material)} + mão de obra {formatarPreco(it.maoDeObra)}) · {it.nPecas} {it.nPecas === 1 ? 'peça' : 'peças'}{it.semQuantidade ? ` · ${it.semQuantidade} sem quantidade no IFC` : ''}{it.quantidadePlanilha != null ? ` · planilha: ${it.quantidadePlanilha.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${it.unidade}` : ''}</small></span>
              <b>{formatarReais(it.total)}</b>
            </button>
            {vista === it.id && (
              <EditorItem key={`${it.id}-${it.descricao}-${it.unidade}-${it.material}-${it.maoDeObra}-${it.quantidadeAvulsa ?? ''}-${it.codigo}`} item={it} carga={carga}
                resumo={`Do modelo: ${it.quantidadeModelo.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${it.unidade} em ${it.nPecas} ${it.nPecas === 1 ? 'peça' : 'peças'} · total ${formatarReais(it.total)}`}
                ligar={() => fixar(it.id)} />
            )}
          </div>
        ))}
      </div>
      {vista && <button className="btn leve" style={{ marginTop: 10 }} onClick={() => ver(null)}>Mostrar o prédio inteiro</button>}
      <NovoItem carga={carga} aoCriar={(id) => ver(id)} />
    </>
  )
}

// Os itens do orçamento desta peça: editar, tirar, ligar a um item que existe ou criar um novo.
function OrcamentoDaPeca({ elemento, modelo, orcamento, carga, focado = false, prazo = null }) {
  const chavePrazo = `${prazo?.planejado?.inicio ?? ''}-${prazo?.planejado?.fim ?? ''}-${(orcamento?.pecas[elemento.guid] ?? []).join(',')}`
  const blocoPrazo = prazo && (orcamento?.itens.length
    ? <LigarItemComPrazo key={chavePrazo} elemento={elemento} modelo={modelo} orcamento={orcamento} prazo={prazo} carga={carga} />
    : <PrazoDaPeca key={chavePrazo} elemento={elemento} modelo={modelo} orcamento={orcamento} prazo={prazo} carga={carga} />)
  if (!orcamento && focado) {
    return (
      <>
        {blocoPrazo}
        <p className="sub" style={{ marginTop: 8 }}>Esta peça ainda não está no orçamento. Preencha o serviço e os preços por unidade: o orçamento começa com este item.</p>
        <NovoItem elemento={elemento} modelo={modelo} carga={carga} aberto />
      </>
    )
  }
  if (!orcamento) {
    return (
      <>
        <p className="rotulo" style={{ margin: '22px 0 6px' }}>No orçamento</p>
        <p className="sub" style={{ marginTop: 0 }}>Esta obra ainda não tem orçamento pelo modelo.</p>
        <div className="o3d-carregar" style={{ justifyContent: 'flex-start' }}>
          <button className="btn" onClick={() => carga.comecarOrcamento(true)} disabled={carga.lendo}>Começar com um item por tipo</button>
          <button className="btn leve" onClick={() => carga.comecarOrcamento(false)} disabled={carga.lendo}>Começar vazio</button>
        </div>
      </>
    )
  }
  const daPeca = itensDaPeca(orcamento, elemento)
  const ids = daPeca.map((i) => i.id)
  const total = daPeca.reduce((s, i) => s + (i.custoDaPeca ?? 0), 0)
  return (
    <>
      {blocoPrazo}
      <p className="rotulo" style={{ margin: '22px 0 6px' }}>No orçamento · {formatarReais(total)}</p>
      <MedidasDaPeca elemento={elemento} manual={orcamento.medidas?.[elemento.guid] ?? {}} unidades={daPeca.map((i) => i.unidade)} carga={carga} />
      {daPeca.length === 0 && <p className="sub" style={{ marginTop: 0 }}>Esta peça ainda não está em nenhum item do orçamento.</p>}
      {daPeca.map((it) => (
        <EditorItem key={`${it.id}-${it.descricao}-${it.unidade}-${it.material}-${it.maoDeObra}-${it.preco}-${it.quantidadeAvulsa ?? ''}-${it.codigo}`} item={it} carga={carga}
          tirar={() => carga.ligarPecaOrc(elemento.guid, ids.filter((x) => x !== it.id))} />
      ))}
      {orcamento.itens.some((it) => !ids.includes(it.id)) && (
        <label className="gv-campo" style={{ marginTop: 14 }}>Pôr num item que já existe
          <select value="" onChange={(e) => e.target.value && carga.ligarPecaOrc(elemento.guid, [...ids, e.target.value])}>
            <option value="">Escolha o item…</option>
            {orcamento.itens.filter((it) => !ids.includes(it.id)).map((it) => <option key={it.id} value={it.id}>{it.codigo ? `${it.codigo} · ` : ''}{it.descricao} ({it.unidade})</option>)}
          </select>
        </label>
      )}
      <NovoItem elemento={elemento} modelo={modelo} carga={carga} aberto={focado && daPeca.length === 0} />
    </>
  )
}

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// O jeito principal de ligar: toca na peça, escolhe o item do orçamento (o mais provável já vem
// escolhido), põe início e término, e um botão liga a peça ao item e salva a tarefa no cronograma.
function LigarItemComPrazo({ elemento, modelo, orcamento, prazo, carga }) {
  const itens = [...orcamento.itens].sort((a, b) => String(a.codigo).localeCompare(String(b.codigo), 'pt-BR', { numeric: true }) || a.descricao.localeCompare(b.descricao, 'pt-BR'))
  const jaLigados = itens.filter((it) => (orcamento.pecas[elemento.guid] ?? []).includes(it.id))
  const iguais = modelo.elementos.filter((e) => e.guid && e.tipo === elemento.tipo && e.pavimentoId === elemento.pavimentoId)
  const [filtro, setFiltro] = useState('')
  const [itemId, setItemId] = useState(jaLigados[0]?.id ?? sugerirItemParaPeca(itens, elemento, modelo.pavimentos) ?? '')
  const [inicio, setInicio] = useState(prazo.planejado?.inicio ?? prazo.hoje)
  const [fim, setFim] = useState(prazo.planejado?.fim ?? somarDias(prazo.hoje, 6))
  const [todas, setTodas] = useState(false)
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const item = itens.find((it) => it.id === itemId)
  const visiveis = filtro.trim() ? itens.filter((it) => semAcento(`${it.codigo} ${it.descricao}`).includes(semAcento(filtro)) || it.id === itemId) : itens
  async function salvar() {
    if (!item) return setErro('Escolha o item do orçamento.')
    const nome = nomeSugerido(item.descricao, prazo.nomePavimento)
    const e = Object.values(validarTarefa({ nome, inicio, fim, pct: 0 }))[0] ?? null
    setErro(e)
    if (e || salvando) return
    setSalvando(true)
    await carga.ligarItemComPrazo(item.id, todas ? iguais.map((x) => x.guid) : [elemento.guid], { grupo: prazo.nomePavimento, nome, inicio, fim })
    setSalvando(false)
  }
  return (
    <div className="o3d-prazo">
      <p className="rotulo" style={{ margin: '14px 0 6px' }}>Ligar ao orçamento e ao cronograma</p>
      <p className="sub" style={{ margin: '0 0 8px' }}>{jaLigados.length ? <>Ligada a: <b>{jaLigados.map((it) => it.descricao).join(', ')}</b></> : 'Esta peça ainda não está em nenhum item.'}
        {prazo.tarefas.length ? <> · No cronograma: <b>{prazo.tarefas.join(', ')}</b>{prazo.planejado ? ` (${formatarData(prazo.planejado.inicio)} a ${formatarData(prazo.planejado.fim)})` : ''}</> : ''}</p>
      {itens.length > 8 && <label className="gv-campo">Buscar item<input type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="código ou parte da descrição" /></label>}
      <label className="gv-campo">Item do orçamento
        <select value={itemId} onChange={(e) => setItemId(e.target.value)} aria-invalid={Boolean(erro && !item)}>
          <option value="">Escolha o item…</option>
          {visiveis.map((it) => <option key={it.id} value={it.id}>{it.codigo ? `${it.codigo} · ` : ''}{it.descricao} ({it.unidade})</option>)}
        </select>
      </label>
      {item && <p className="sub" style={{ margin: '4px 0 0' }}>{formatarPreco(precoUnitario(item))} por {item.unidade} (material {formatarPreco(precosDoItem(item).material)} + mão de obra {formatarPreco(precosDoItem(item).maoDeObra)}) · tarefa <b>{nomeSugerido(item.descricao, prazo.nomePavimento)}</b></p>}
      <div className="o3d-datas">
        <label className="gv-campo">Início<input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
        <label className="gv-campo">Término<input type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} /></label>
      </div>
      {iguais.length > 1 && (
        <label className="marcar-linha"><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} />Fazer o mesmo nas {iguais.length} peças iguais do {prazo.nomePavimento ?? 'andar'}</label>
      )}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <button className="btn largo" style={{ marginTop: 8 }} disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Ligar ao item e salvar no cronograma'}</button>
    </div>
  )
}

// Prazo da peça: início e término que viram a tarefa "Serviço · Pavimento" do cronograma.
// Sem cronograma, o primeiro prazo começa um; com as peças iguais do andar, de uma vez.
function PrazoDaPeca({ elemento, modelo, orcamento, prazo, carga }) {
  const servico = (orcamento && itensDaPeca(orcamento, elemento)[0]?.descricao) || TIPOS[elemento.tipo]?.nome || elemento.tipo
  const iguais = modelo.elementos.filter((e) => e.guid && e.tipo === elemento.tipo && e.pavimentoId === elemento.pavimentoId)
  const [nome, setNome] = useState(nomeSugerido(servico, prazo.nomePavimento))
  const [inicio, setInicio] = useState(prazo.planejado?.inicio ?? prazo.hoje)
  const [fim, setFim] = useState(prazo.planejado?.fim ?? somarDias(prazo.hoje, 6))
  const [todas, setTodas] = useState(false)
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  async function salvar() {
    const e = Object.values(validarTarefa({ nome, inicio, fim, pct: 0 }))[0] ?? null
    setErro(e)
    if (e || salvando) return
    setSalvando(true)
    await carga.agendar(todas ? iguais.map((x) => x.guid) : [elemento.guid], { grupo: prazo.nomePavimento, nome, inicio, fim })
    setSalvando(false)
  }
  return (
    <div className="o3d-prazo">
      <p className="rotulo" style={{ margin: '14px 0 6px' }}>Prazo no cronograma</p>
      <p className="sub" style={{ margin: '0 0 8px' }}>{prazo.tarefas.length
        ? <>Hoje: <b>{prazo.tarefas.join(', ')}</b>{prazo.planejado ? ` · ${formatarData(prazo.planejado.inicio)} a ${formatarData(prazo.planejado.fim)}` : ''}</>
        : 'Esta peça ainda não tem tarefa. Escolha o início e o término: a tarefa nasce no cronograma.'}</p>
      <label className="gv-campo">Tarefa<input type="text" value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      <div className="o3d-datas">
        <label className="gv-campo">Início<input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
        <label className="gv-campo">Término<input type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} /></label>
      </div>
      {iguais.length > 1 && (
        <label className="marcar-linha"><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} />Usar nas {iguais.length} peças iguais do {prazo.nomePavimento ?? 'andar'}</label>
      )}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <button className="btn" style={{ marginTop: 8 }} disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar no cronograma'}</button>
    </div>
  )
}

// Volume (e área/comprimento, se algum item usa) desta peça: vem do IFC e o engenheiro pode
// digitar outro. Vazio volta ao do IFC.
function MedidasDaPeca({ elemento, manual, unidades, carga }) {
  const usadas = [...new Set(['m³', ...unidades].map(medidaDaUnidade).filter(Boolean))]
  return (
    <div className="o3d-datas" style={{ marginBottom: 8 }}>
      {usadas.map((m) => <CampoMedida key={`${m}-${manual[m] ?? ''}`} nome={NOME_MEDIDA[m]} unidade={UNIDADE_DA_MEDIDA[m]} doIfc={elemento[m]} manual={manual[m]}
        salvar={(v) => carga.salvarMedida(elemento.guid, UNIDADE_DA_MEDIDA[m], v)} />)}
    </div>
  )
}

function CampoMedida(props) {
  // Dado do IFC não se altera (09/12): com medida no IFC o campo só mostra.
  const { nome, unidade, doIfc } = props
  if (!Number.isFinite(doIfc)) return <CampoMedidaDigitada {...props} />
  return <label className="gv-campo">{nome} desta peça ({unidade})<input value={`${doIfc.toLocaleString('pt-BR', { maximumFractionDigits: 3 })}`} readOnly aria-readonly="true" /><small className="sub" style={{ margin: 0 }}>🔒 Do IFC (não se altera)</small></label>
}

function CampoMedidaDigitada({ nome, unidade, doIfc, manual, salvar }) {
  const [valor, setValor] = useState(manual == null ? '' : String(manual).replace('.', ','))
  const ifc = Number.isFinite(doIfc) ? `${doIfc.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${unidade}` : 'sem medida'
  const mudou = valor !== (manual == null ? '' : String(manual).replace('.', ','))
  return (
    <label className="gv-campo">{nome} desta peça ({unidade})
      <input type="text" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder={Number.isFinite(doIfc) ? String(doIfc).replace('.', ',') : 'Digite'} />
      <small className="sub" style={{ margin: 0 }}>{manual == null ? `Usando o do IFC (${ifc})` : `Digitado à mão · IFC: ${ifc}`}</small>
      {mudou && <button className="btn" style={{ marginTop: 6 }} onClick={() => salvar(valor)}>Salvar {nome.toLowerCase()}</button>}
      {manual != null && !mudou && <button className="link" onClick={() => salvar('')}>Voltar ao do IFC</button>}
    </label>
  )
}

// Valor guardado → texto do campo ("1850.5" → "1850,5"; zero e vazio ficam como estão).
const paraCampo = (v) => (v == null ? '' : String(v).replace('.', ','))
const formDoItem = (it) => {
  const p = precosDoItem(it)
  return { codigo: it.codigo ?? '', descricao: it.descricao, unidade: it.unidade, material: paraCampo(p.material), maoDeObra: paraCampo(p.maoDeObra), quantidadeAvulsa: it.quantidadeAvulsa ? paraCampo(it.quantidadeAvulsa) : '' }
}

function CamposItem({ form, mudar, erros }) {
  const unitario = precoUnitario(form)
  return (
    <>
      <div className="o3d-datas">
        <label className="gv-campo">Código<input type="text" value={form.codigo} onChange={(e) => mudar('codigo', e.target.value)} placeholder="Ex.: 03.01" style={{ width: 100 }} /></label>
        <label className="gv-campo" style={{ flex: '1 1 220px' }}>Serviço<input type="text" value={form.descricao} onChange={(e) => mudar('descricao', e.target.value)} aria-invalid={Boolean(erros.descricao)} style={{ width: '100%' }} /></label>
      </div>
      <div className="o3d-datas">
        <label className="gv-campo">Unidade
          <select value={form.unidade} onChange={(e) => mudar('unidade', e.target.value)} style={{ width: 90 }}>
            {UNIDADES_ITEM.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </label>
        <label className="gv-campo">Material (R$ por {form.unidade})<input type="text" inputMode="decimal" value={form.material} onChange={(e) => mudar('material', e.target.value)} aria-invalid={Boolean(erros.material)} placeholder="0,00" /></label>
        <label className="gv-campo">Mão de obra (R$ por {form.unidade})<input type="text" inputMode="decimal" value={form.maoDeObra} onChange={(e) => mudar('maoDeObra', e.target.value)} aria-invalid={Boolean(erros.maoDeObra)} placeholder="0,00" /></label>
      </div>
      <div className="o3d-datas">
        <label className="gv-campo">Quantidade fora do modelo ({form.unidade})<input type="text" inputMode="decimal" value={form.quantidadeAvulsa} onChange={(e) => mudar('quantidadeAvulsa', e.target.value)} aria-invalid={Boolean(erros.quantidadeAvulsa)} placeholder="Ex.: aço em kg" /></label>
        <p className="sub" style={{ margin: '0 0 4px', alignSelf: 'flex-end' }}>Preço unitário: <b>{formatarPreco(unitario)}</b></p>
      </div>
      {Object.values(erros)[0] && <p className="erro-campo" role="alert">{Object.values(erros)[0]}</p>}
    </>
  )
}

// Um item, editável. Na ficha da peça vem com "Tirar desta peça"; na aba, com "Ligar peças".
function EditorItem({ item, carga, tirar, ligar, resumo }) {
  const inicial = formDoItem(item)
  const [form, setForm] = useState(inicial)
  const [erros, setErros] = useState({})
  const [salvando, setSalvando] = useState(false)
  const mudar = (c, v) => setForm((f) => ({ ...f, [c]: v }))
  const mudou = Object.keys(inicial).some((k) => form[k] !== inicial[k])
  async function salvar() {
    const e = validarItem(form)
    setErros(e)
    if (Object.keys(e).length || salvando) return
    setSalvando(true)
    await carga.salvarItem(item.id, form)
    setSalvando(false)
  }
  return (
    <div className="o3d-tarefa">
      <small className="sub" style={{ margin: 0 }}>{resumo ?? (item.quantidadeDaPeca == null ? `Nesta peça: sem quantidade em ${item.unidade} no IFC` : `Nesta peça: ${item.quantidadeDaPeca.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} ${item.unidade} · ${formatarReais(item.custoDaPeca)}`)}</small>
      <CamposItem form={form} mudar={mudar} erros={erros} />
      <div className="gv-barra" style={{ marginTop: 4 }}>
        <button className="btn" disabled={!mudou || salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar o item'}</button>
        {tirar && <button className="btn leve" onClick={tirar}>Tirar desta peça</button>}
        {ligar && <button className="btn leve" onClick={ligar}>Ligar peças tocando no 3D</button>}
        <button className="link" onClick={() => window.confirm(`Apagar o item "${item.descricao}" do orçamento? Ele sai de todas as peças.`) && carga.apagarItem(item.id)}>Apagar item</button>
      </div>
    </div>
  )
}

// Item novo: pela peça (já com as peças iguais) ou pela aba, ainda sem peça.
function NovoItem({ elemento = null, modelo = null, carga, aoCriar, aberto = false }) {
  const sugestao = elemento ? sugestaoDeItem(elemento) : { descricao: '', unidade: 'm³', material: '', maoDeObra: '' }
  const iguais = elemento ? modelo.elementos.filter((e) => e.guid && e.tipo === elemento.tipo && e.pavimentoId === elemento.pavimentoId) : []
  const [form, setForm] = useState({ codigo: '', descricao: sugestao.descricao, unidade: sugestao.unidade, material: paraCampo(sugestao.material), maoDeObra: paraCampo(sugestao.maoDeObra), quantidadeAvulsa: '' })
  const [todas, setTodas] = useState(false)
  const [erros, setErros] = useState({})
  const [salvando, setSalvando] = useState(false)
  const mudar = (c, v) => setForm((f) => ({ ...f, [c]: v }))
  async function criar() {
    const e = validarItem(form)
    setErros(e)
    if (Object.keys(e).length || salvando) return
    setSalvando(true)
    const r = await carga.salvarItem(null, form, { guids: elemento ? (todas ? iguais.map((x) => x.guid) : [elemento.guid]) : [] })
    setSalvando(false)
    if (!r.erro) { setForm((f) => ({ ...f, codigo: '', descricao: elemento ? f.descricao : '', quantidadeAvulsa: '' })); aoCriar?.(r.data.id) }
  }
  return (
    <details className="o3d-nova" open={aberto || undefined}>
      <summary>{elemento ? '+ Criar um item do orçamento para esta peça' : '+ Novo item do orçamento'}</summary>
      {!elemento && <p className="sub" style={{ margin: 0 }}>Depois de criar, toque em <b>Ligar peças tocando no 3D</b> para pôr as peças nele (ou use a quantidade fora do modelo).</p>}
      <CamposItem form={form} mudar={mudar} erros={erros} />
      {iguais.length > 1 && (
        <label className="marcar-linha"><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} />Incluir as {iguais.length} peças iguais do mesmo andar</label>
      )}
      <button className="btn" style={{ marginTop: 10 }} disabled={salvando} onClick={criar}>{salvando ? 'Criando…' : 'Criar o item'}</button>
    </details>
  )
}

// Em que etapa a obra deveria estar na data (pedido do dono, 17/12): pelo cronograma, sem olhar o que foi feito.
const MAX_ETAPAS = 8
function EtapaNaData({ etapa, data }) {
  const [tudo, setTudo] = useState(false)
  if (!etapa) return null
  const nome = (x) => [...x.acima, x.nome].join(' › ')
  const nomes = (l) => l.slice(0, 3).map(nome).join(' · ') + (l.length > 3 ? ` e mais ${l.length - 3}` : '')
  const dia = formatarDataCompleta(data)
  const visiveis = tudo ? etapa.emAndamento : etapa.emAndamento.slice(0, MAX_ETAPAS)
  return (
    <div className="sim-etapa">
      <p className="rotulo">Onde a obra deveria estar em {dia}</p>
      {etapa.situacao === 'antes' && <p><b>A obra ainda não teria começado.</b> Pelo cronograma, ela começa em {formatarDataCompleta(etapa.inicio)}.</p>}
      {etapa.situacao === 'depois' && <p><b>Todas as tarefas já deveriam estar terminadas.</b> Pelo cronograma, a última termina em {formatarDataCompleta(etapa.fim)}.</p>}
      {etapa.situacao === 'durante' && <>
        <p><b>{etapa.pct.toLocaleString('pt-BR')}%</b> da obra pronta, pelo prazo das tarefas · {etapa.concluidas} de {etapa.total} tarefas terminadas antes deste dia</p>
        {etapa.emAndamento.length > 0 ? <>
          <p className="sub" style={{ margin: '8px 0 4px' }}>{etapa.emAndamento.length === 1 ? 'Etapa em andamento' : `${etapa.emAndamento.length} etapas em andamento`}</p>
          <ul>{visiveis.map((x) => <li key={x.uid}><span>{x.acima.length > 0 && <small className="sub">{x.acima.join(' › ')}</small>}<b>{x.nome}</b></span><small>{formatarData(x.inicio)} a {formatarData(x.fim)} · deveria estar em {x.pct}%</small></li>)}</ul>
          {etapa.emAndamento.length > MAX_ETAPAS && <button className="link" onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : `Mostrar as outras ${etapa.emAndamento.length - MAX_ETAPAS}`}</button>}
        </> : <p>Nenhuma tarefa programada para este dia.</p>}
      </>}
      {etapa.situacao === 'durante' && etapa.ultimas.length > 0 && <p className="sub">Última terminada ({formatarData(etapa.ultimas[0].fim)}): {nomes(etapa.ultimas)}</p>}
      {etapa.situacao !== 'depois' && etapa.proximas.length > 0 && <p className="sub">Próxima a começar ({formatarData(etapa.proximas[0].inicio)}): {nomes(etapa.proximas)}</p>}
    </div>
  )
}

// Aba Simulação: a régua de tempo (play, velocidade) com as peças sendo construídas, o saldo das
// pilhas de material e os caminhões do concreto; embaixo, o canteiro (portão e materiais).
function AbaSimulacao({ sim, idx, setIdx, tocando, simular, vel, setVel, modo, setModo, canteiro, tarefas, nomeTarefa, marcando, setMarcando, salvar }) {
  const [editando, setEditando] = useState(null) // material em edição (ou {} para novo)
  const [digitada, setDigitada] = useState(null) // { valor, idx }: vale só enquanto a régua está onde a data a pôs
  const escolherModo = (
    <div className="gat-modo sim-modo" role="group" aria-label="O que a torre mostra">
      <button aria-pressed={modo === 'plano'} onClick={() => setModo('plano')}>Planejado (cronograma)</button>
      <button aria-pressed={modo === 'real'} onClick={() => setModo('real')}>Executado (o que foi feito)</button>
    </div>
  )
  if (!sim.instantes.length) return <div className="sim">{escolherModo}<p className="sub">{sim.real ? 'Nenhuma peça marcada ainda. Marque o início ou o término das peças no Acompanhamento (ou conclua a medição) e a torre vai aparecendo aqui na ordem em que foi feita.' : 'Para simular, o cronograma precisa de tarefas com início e término.'}</p></div>
  const atual = sim.instantes[idx]
  const doCampo = digitada?.idx === idx && !tocando ? digitada.valor : null
  const dataVista = dataDigitadaVale(doCampo) ? doCampo : dataDoNum(atual.t)
  function digitar(valor) {
    if (!dataDigitadaVale(valor)) return setDigitada({ valor, idx })
    const i = indiceDaData(sim.instantes, valor)
    setDigitada({ valor, idx: i })
    setIdx(i)
  }
  const conta = {}
  for (const id of sim.ids) { const s = sim.real ? situacaoNaSimulacao(sim.janelas[id], atual.t).estado : sim.situacao(id, atual.t); conta[s] = (conta[s] ?? 0) + 1 }
  const legenda = sim.real ? [['pronta', 'Executadas', CORES_4D.concluida], ['construindo', 'Em execução', COR_CONCRETO], ['futura', 'Ainda vêm', '#55625B']]
    : [['executada', 'Executadas', CORES_4D.concluida], ['atrasada', 'Não executadas, em atraso', CORES_4D.atrasada], ['no_prazo', 'Não executadas, dentro do prazo', COR_CONCRETO], ['futura', 'Ainda vêm (não aparecem)', '#55625B']]
  const PERTO = { x: 0, z: 0 }
  const naObra = sim.caminhoes.map((c) => ({ c, p: caminhaoNoInstante(c, atual.t, PERTO, PERTO) })).filter((x) => x.p)
  const FASE = { chegando: 'chegando', descarregando: 'descarregando', saindo: 'saindo' }
  const ESTADO = { antes: 'ainda não chegou', estoque: 'em estoque', acabou: 'acabou', falta: 'faltando para o serviço' }
  const tarefasSimples = tarefas.filter((x) => !x.resumo && x.inicio && x.fim)
  const apagar = (id) => window.confirm('Tirar este material do canteiro?') && salvar({ ...canteiro, materiais: canteiro.materiais.filter((m) => m.id !== id) }, 'Material tirado do canteiro')
  return (
    <div className="sim">
      {escolherModo}
      <p className="sub" style={{ margin: '4px 0 8px' }}>{sim.real ? 'A torre cresce com as peças marcadas na obra: aparece na cor de concreto no dia do início e fica verde no término.'
        : `Em cada data: verde, o que já foi executado; vermelho, o que não foi executado e passou do prazo; cor de concreto, o que não foi executado e está dentro do prazo. ${sim.integrada ? 'O prazo é o da tarefa a que a peça foi integrada.' : 'Nenhuma peça integrada ainda: o prazo é o do andar no cronograma.'}`}</p>
      <p className="sim-data" aria-live="polite">{rotuloDoInstante(atual.t, atual.hora)}</p>
      <input type="range" min={0} max={sim.instantes.length - 1} value={idx} onChange={(e) => setIdx(Number(e.target.value))} aria-label="Data da simulação" className="sim-regua" />
      <div className="sim-controles">
        <button className="btn" onClick={simular}>{tocando ? '❚❚ Pausar' : idx >= sim.instantes.length - 1 ? '↺ Do início' : '▶ Tocar'}</button>
        <label className="gv-campo">Velocidade
          <select value={vel} onChange={(e) => setVel(Number(e.target.value))}>
            <option value={1}>Dia a dia (com os caminhões)</option>
            <option value={7}>Rápida (semana)</option>
            <option value={30}>Muito rápida (mês)</option>
          </select>
        </label>
        {!sim.real && <label className="gv-campo">Digite a data<input type="date" value={doCampo ?? dataVista} onChange={(e) => digitar(e.target.value)} /></label>}
      </div>
      {!sim.real && <EtapaNaData etapa={etapaNaData(tarefas, dataVista)} data={dataVista} />}
      <ul className="o3d-contagem">
        {legenda.map(([s, nome, cor]) => <li key={s}><i style={{ background: cor }} />{nome}<b>{conta[s] ?? 0}</b></li>)}
        {!sim.real && sim.semTarefa > 0 && <li><i style={{ border: "1px dashed #9AA5A0" }} />Sem tarefa na integração (não aparecem)<b>{sim.semTarefa}</b></li>}
      </ul>

      <p className="rotulo" style={{ margin: '16px 0 6px' }}>Caminhões na obra agora</p>
      {naObra.length === 0 ? <p className="sub" style={{ margin: 0 }}>{sim.caminhoes.length ? 'Nenhum neste momento. Os do Controle tecnológico aparecem no dia e hora da concretagem (use "Dia a dia").' : 'Nenhum caminhão lançado no Controle tecnológico.'}</p>
        : <ul className="sim-lista">{naObra.map(({ c, p }) => <li key={c.id}>Betoneira {c.chegada}{c.saida ? `–${c.saida}` : ''} · {FASE[p.fase]}{!sim.idDoGuid[c.guid] && ' (peça fora do modelo: não aparece no 3D)'}</li>)}</ul>}
      {!canteiro.portao && sim.caminhoes.length > 0 && <p className="sub">Marque o portão para ver os caminhões andando no 3D.</p>}

      <p className="rotulo" style={{ margin: '16px 0 6px' }}>Material no canteiro</p>
      {canteiro.materiais.length === 0 && <p className="sub" style={{ margin: 0 }}>Nenhum ainda. Cadastre as entregas e qual tarefa consome: a pilha cresce na entrega e diminui conforme o serviço anda.</p>}
      <ul className="sim-lista">
        {canteiro.materiais.map((m) => {
          const s = saldoDoMaterial(m, atual.t, tarefas)
          return (
            <li key={m.id}>
              <span className="cor-data" style={{ background: CORES_MATERIAL[s.estado] }} />
              <b>{m.nome}</b> · {s.saldo.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} {m.unidade} · {ESTADO[s.estado]}
              <span className="sim-acoes">
                <button className="link" onClick={() => setMarcando(m.id)} aria-pressed={marcando === m.id}>{m.posicao ? 'Mudar lugar' : 'Pôr no 3D'}</button>
                <button className="link" onClick={() => setEditando(m)}>Editar</button>
                <button className="link" onClick={() => apagar(m.id)}>Tirar</button>
              </span>
            </li>
          )
        })}
      </ul>
      <div className="sim-controles">
        <button className="btn leve" onClick={() => setMarcando('portao')} aria-pressed={marcando === 'portao'}>{canteiro.portao ? 'Mudar o portão' : 'Marcar o portão'}</button>
        <button className="btn leve" onClick={() => setEditando({})}>+ Material</button>
      </div>
      {editando && <FormMaterial key={editando.id ?? 'novo'} material={editando} tarefas={tarefasSimples} nomeTarefa={nomeTarefa} fechar={() => setEditando(null)}
        salvar={async (m) => {
          const materiais = m.id ? canteiro.materiais.map((x) => (x.id === m.id ? m : x)) : [...canteiro.materiais, m]
          const r = await salvar({ ...canteiro, materiais }, m.id ? 'Material salvo' : 'Material no canteiro: toque em "Pôr no 3D" para marcar o lugar')
          if (!r.erro) setEditando(null)
          return r
        }} />}
    </div>
  )
}

function FormMaterial({ material, tarefas, nomeTarefa, salvar, fechar }) {
  const [nome, setNome] = useState(material.nome ?? '')
  const [unidade, setUnidade] = useState(material.unidade ?? '')
  const [entregas, setEntregas] = useState(material.entregas?.length ? material.entregas.map((e) => ({ data: e.data, quantidade: String(e.quantidade) })) : [{ data: '', quantidade: '' }])
  const [uid, setUid] = useState(material.consumo?.uid ?? '')
  const [consumo, setConsumo] = useState(material.consumo ? String(material.consumo.quantidade) : '')
  const [erro, setErro] = useState(null)
  const mudar = (i, campo, valor) => setEntregas((l) => l.map((e, j) => (j === i ? { ...e, [campo]: valor } : e)))
  async function enviar() {
    const m = {
      ...material, nome, unidade,
      entregas: entregas.filter((e) => e.data || e.quantidade).map((e) => ({ data: e.data, quantidade: lerNumero(e.quantidade) })),
      consumo: uid === '' || !tarefas.some((x) => String(x.uid) === String(uid)) ? null : { uid: tarefas.find((x) => String(x.uid) === String(uid)).uid, quantidade: lerNumero(consumo) },
    }
    const invalido = validarMaterialCanteiro(m)
    if (invalido) return setErro(invalido)
    const r = await salvar(m)
    if (r.erro) setErro(r.erro)
  }
  return (
    <fieldset className="mdo-funcao" style={{ marginTop: 12 }}>
      <legend>{material.id ? 'Editar material' : 'Novo material'}</legend>
      <div className="o3d-datas">
        <label className="gv-campo">Material<input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Aço CA-50" /></label>
        <label className="gv-campo">Unidade<input value={unidade} onChange={(e) => setUnidade(e.target.value)} placeholder="kg, m³, saco…" /></label>
      </div>
      <p className="rotulo" style={{ margin: '10px 0 4px' }}>Entregas</p>
      {entregas.map((e, i) => (
        <div className="o3d-datas" key={i}>
          <label className="gv-campo">Data<input type="date" value={e.data} onChange={(x) => mudar(i, 'data', x.target.value)} /></label>
          <label className="gv-campo">Quantidade<input inputMode="decimal" value={e.quantidade} onChange={(x) => mudar(i, 'quantidade', x.target.value)} /></label>
        </div>
      ))}
      <button className="link" onClick={() => setEntregas((l) => [...l, { data: '', quantidade: '' }])}>+ Outra entrega</button>
      <p className="rotulo" style={{ margin: '10px 0 4px' }}>Consumo</p>
      <label className="gv-campo">Tarefa que usa este material
        <select value={uid} onChange={(e) => setUid(e.target.value)}>
          <option value="">Nenhuma (só estoque)</option>
          {tarefas.map((x) => <option key={x.uid} value={x.uid}>{nomeTarefa[x.uid] ?? x.nome}</option>)}
        </select>
      </label>
      {uid !== '' && <label className="gv-campo">Quanto a tarefa consome no total ({unidade || 'unidade'})<input inputMode="decimal" value={consumo} onChange={(e) => setConsumo(e.target.value)} /></label>}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <div className="sim-controles">
        <button className="btn" onClick={enviar}>Salvar material</button>
        <button className="link" onClick={fechar}>Cancelar</button>
      </div>
    </fieldset>
  )
}

// Aba Execução % (pedido do dono, 07/12): só executado × não executado e o atraso. Executado é só o
// que foi marcado com término (Acompanhamento ou seleção); o "% concluída" do arquivo não entra.
function AbaExecucao({ obra, pecas }) {
  const pct = (x) => `${x.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
  const r = executadoNaoExecutado(obra)
  return (
    <div className="exe">
      <div className="exe-numeros">
        <div><span>Executado</span><b style={{ color: CORES_4D.concluida }}>{pct(r.executado)}</b><small>marcado como concluído</small></div>
        <div><span>Não executado</span><b>{pct(r.naoExecutado)}</b></div>
        <div><span>Atraso no cronograma</span><b style={{ color: r.atraso > 0 ? CORES_4D.atrasada : CORES_4D.concluida }}>{r.atraso > 0 ? pct(r.atraso) : 'em dia'}</b><small>previsto até hoje {pct(r.previsto)}{r.adiantado > 0 ? ` · adiantado ${pct(r.adiantado)}` : ''}</small></div>
      </div>
      <span className="exe-barra" aria-hidden="true" style={{ display: 'block', marginTop: 12 }}><span style={{ width: `${Math.min(100, r.executado)}%` }} /></span>
      <p className="sub" style={{ margin: '8px 0 0' }}>Conta só as {pecas} peças ligadas ao cronograma (pelo custo, quando há orçamento). Uma peça vira executada quando você marca o término no Acompanhamento. No 3D: em verde, o que está executado ou com todo o concreto lançado; transparente, o que falta.</p>
    </div>
  )
}

// Gantt da atividade (aba Cronograma, ao tocar numa peça): as tarefas do grupo dela numa régua
// de dias, com tocar, pausar e parar; tocar numa linha escolhe outra atividade.
// A barra de cada tarefa mostra a evolução: a parte executada (o "% feito" do cronograma, que sobe
// quando as peças são marcadas como concluídas) em verde e o que falta em vermelho.
function GanttDaAtividade({ g, dia, uid, tocando, tocar, parar, mudarDia, escolher, todas, podeFocar, alternarTodas, pintura, mudarPintura, andamentoDe = {}, pecasDe = {}, obra, critico = null, piscando = null, integracao = null, soIntegradas = false, alternarSemPeca }) {
  const nSem = integracao?.naoIntegradas.size ?? 0
  const nCom = integracao?.integradas.length ?? 0
  const verCritico = pintura === 'critico' && critico
  const nCriticas = verCritico ? g.linhas.filter((x) => critico.criticas.has(x.uid)).length : 0
  const pct = (x) => `${Number(x).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
  const pos = posicaoNaRegua(g, dia)
  const indice = diasEntre(g.inicio, dia)
  const tabela = useRef(null)
  // A atividade da peça tocada (ou da linha escolhida) aparece na lista: rola até ela.
  useEffect(() => {
    const caixa = tabela.current
    const linha = caixa?.querySelector('.gat-linha[aria-pressed="true"]')
    if (!caixa || !linha) return
    const topo = linha.offsetTop - caixa.querySelector('.gat-cab').offsetHeight
    if (topo < caixa.scrollTop || topo + linha.offsetHeight > caixa.scrollTop + caixa.clientHeight) caixa.scrollTo({ top: Math.max(0, topo - 8) })
  }, [uid, todas])
  return (
    <section className="gat" aria-label="Cronograma da atividade">
      <div className="gat-topo">
        <h3>{todas ? 'Cronograma da obra' : `Cronograma · ${g.grupo ?? 'atividade'}`}<small>{todas ? (podeFocar ? '' : ' · toque numa tarefa para ver as peças dela no 3D, ou numa peça para ver a tarefa') : ''}</small></h3>
        {podeFocar && <button className="link" onClick={alternarTodas}>{todas ? 'Só o grupo da peça' : 'Ver o cronograma todo'}</button>}
        <div className="gat-ctl">
          <button className="btn" onClick={tocar} aria-label={tocando ? 'Pausar' : 'Tocar'}>{tocando ? '❚❚' : '▶'}</button>
          <button className="btn leve" onClick={parar} aria-label="Parar e voltar ao início">■</button>
          <input type="range" min={0} max={g.dias - 1} value={indice} onChange={(e) => mudarDia(somarDias(g.inicio, Number(e.target.value)))} aria-label="Dia da simulação" />
          <span className="gat-dia">{formatarData(dia)}</span>
        </div>
      </div>
      <div className="gat-modo" role="group" aria-label="O que o 3D mostra">
        <span>3D:</span>
        <button aria-pressed={pintura === 'executado'} onClick={() => mudarPintura('executado')}>Executado</button>
        <button aria-pressed={pintura === 'plano'} onClick={() => mudarPintura('plano')}>Planejado na data</button>
        {critico && <button aria-pressed={pintura === 'critico'} onClick={() => mudarPintura('critico')}>Caminho crítico</button>}
      </div>
      {verCritico && <p className="gat-critico-nota"><b>{nCriticas} {nCriticas === 1 ? 'tarefa' : 'tarefas'} no caminho crítico</b> (em vermelho, contorno forte): folga zero, qualquer dia de atraso nelas atrasa o fim da obra. No 3D, as peças delas: vermelho por fazer, verde feito. Conta pelas predecessoras do cronograma, em dias úteis.{critico.semVinculos && <b> Este cronograma não tem predecessoras: no Project, ligue as tarefas (coluna Predecessoras) e carregue o XML de novo para ver o caminho crítico de verdade.</b>}</p>}
      {nSem > 0 && (
        <div className="gat-integra">
          <span>{soIntegradas
            ? <><b>{nSem} {nSem === 1 ? 'tarefa não integrada oculta' : 'tarefas não integradas ocultas'}</b> · o andamento conta só {nCom === 1 ? 'a tarefa integrada' : `as ${nCom} integradas`} ao 3D</>
            : <><b>{nSem} {nSem === 1 ? 'tarefa não integrada' : 'tarefas não integradas'} ao 3D</b> · {nSem === 1 ? 'em amarelo na lista, ainda sem peça' : 'em amarelo na lista, ainda sem peças'}</>}</span>
          <button className="btn leve" aria-pressed={soIntegradas} disabled={!nCom} onClick={alternarSemPeca}>{soIntegradas ? 'Mostrar as não integradas' : 'Ocultar as não integradas'}</button>
        </div>
      )}
      {obra && (
        <div className="gat-acumulado" aria-label="Acumulado da obra">
          <span><b style={{ color: CORES_4D.concluida }}>{pct(obra.pelasTarefas)}</b> executado</span>
          <span><b style={{ color: CORES_4D.vinculada }}>{pct(obra.andamentoPecas)}</b> em andamento</span>
          <span><b style={{ color: CORES_4D.atrasada }}>{pct(obra.faltaTarefas)}</b> falta para terminar</span>
        </div>
      )}
      <ul className="gat-legenda gat-legenda-barra"><li><span style={{ background: CORES_4D.concluida }} />Executado</li><li><span style={{ background: CORES_4D.vinculada }} />Em andamento</li><li><span style={{ background: CORES_4D.atrasada }} />Não executado</li>{nSem > 0 && !soIntegradas && <li><span className="gat-hachura" />Não integrada ao 3D</li>}<li><span className="gat-legenda-hoje" />Dia da régua</li></ul>
      <div className="gat-tabela" ref={tabela}>
        <div className="gat-cab"><span /><span className="gat-cab-dias">{g.colunas.map((c) => <span key={c.rotulo} style={{ width: `${c.largura}%` }}><b>{c.rotulo}</b><small>{c.data}</small></span>)}</span></div>
        {g.linhas.map((x) => {
          const feito = Math.min(100, Math.max(0, x.pct))
          const andando = Math.min(100 - feito, andamentoDe[x.uid] ?? 0)
          return (
            <button key={x.uid} className={`gat-linha${verCritico ? (critico.criticas.has(x.uid) ? ' gat-critica' : ' gat-fora') : ''}${integracao?.naoIntegradas.has(x.uid) ? ' gat-sem-peca' : ''}${x.uid === piscando ? ' gat-pisca' : ''}`} aria-pressed={x.uid === uid} onClick={() => escolher(x.uid)}>
              <span className="gat-nome">{verCritico && critico.criticas.has(x.uid) && <i className="gat-tag-critica">crítica</i>}{x.nome}<small>{todas && x.acima.length ? `${x.codigo} · ${x.acima.at(-1)}` : x.codigo} · {pecasDe[x.uid] ? <b className="gat-integrada">{pecasDe[x.uid]} {pecasDe[x.uid] === 1 ? 'peça' : 'peças'}</b> : integracao?.naoIntegradas.has(x.uid) ? <b className="gat-falta">não integrada</b> : 'marco'}</small></span>
              <span className="gat-faixa">
                <span className="gat-barra" style={{ left: `${x.esquerda}%`, width: `${x.largura}%`, ...(integracao?.naoIntegradas.has(x.uid) ? {} : { background: CORES_4D.atrasada }) }} title={`${formatarData(x.inicio)} a ${formatarData(x.fim)} · ${feito}% executado`}>
                  <span className="gat-feito" style={{ width: `${feito}%`, background: CORES_4D.concluida }} />
                  <span className="gat-feito" style={{ width: `${andando}%`, background: CORES_4D.vinculada }} />
                </span>
                <span className="gat-pct" style={{ left: `calc(${x.esquerda + x.largura}% + 6px)` }}>{feito}%{feito < 100 ? <small> · falta {100 - feito}%</small> : null}</span>
                <span className="gat-hoje" style={{ left: `${pos}%` }} />
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function AtividadeSelecionada({ linha, grupo, dia, pecas, pintura }) {
  if (!linha) return null
  const s = situacaoDaAtividade(linha, dia)
  const NOME = { planejada: 'Ainda não começou (escondido)', execucao: 'Em execução', concluida: 'Executado' }
  return (
    <div className="gat-ativ">
      <p className="rotulo" style={{ margin: 0 }}>Atividade selecionada</p>
      <h3>{linha.nome}</h3>
      <span className="gat-codigo">{linha.codigo}</span>
      <ul className="o3d-contagem" style={{ marginTop: 10 }}>
        {grupo && <li>Grupo<b>{grupo}</b></li>}
        <li>Prazo<b>{formatarData(linha.inicio)} a {formatarData(linha.fim)}</b></li>
        <li>% no cronograma<b>{linha.pct}%</b></li>
        <li>Peças no 3D<b>{pecas}</b></li>
        <li>Em {formatarData(dia)}<b>{NOME[s]}</b></li>
      </ul>
      {pintura === 'plano'
        ? <ul className="gat-legenda">{Object.entries(NOME).map(([k, n]) => <li key={k}><span style={{ background: CORES_ATIVIDADE[k] }} />{n}</li>)}</ul>
        : <ul className="gat-legenda"><li><span style={{ background: CORES_4D.concluida }} />Executado</li><li><span style={{ background: CORES_4D.vinculada }} />Em andamento</li><li><span style={{ background: CORES_4D.atrasada }} />Não executado</li></ul>}
    </div>
  )
}

// Volume de concreto do IFC separado pela classe (C40, C50…): o total da obra e por andar,
// com o relatório para imprimir. A classe digitada na peça (aba IFC) ganha da do arquivo.
function ConcretoPorClasse({ modelo, pecasApp, medidasApp, obra, avisar }) {
  const { geral, porAndar } = useMemo(() => {
    const classeDe = (e) => classeDaPeca(e, modelo.parametros?.[e.id], e.guid ? pecasApp?.[e.guid]?.parametros : null)
    const volumeDe = (e) => comMedidas(e, medidasApp).volume ?? null
    return { geral: volumePorClasse(modelo.elementos, classeDe, volumeDe), porAndar: volumePorClasseEAndar(modelo.elementos, modelo.pavimentos, classeDe, volumeDe) }
  }, [modelo, pecasApp, medidasApp])
  if (!geral.classes.length) return null
  const m3 = (v) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} m³`
  const semClasse = geral.classes.find((g) => g.classe === SEM_CLASSE)
  function imprimir() {
    const janela = window.open('', '_blank')
    if (!janela) return avisar('O navegador bloqueou a janela do relatório. Libere as janelas deste site e tente de novo.')
    janela.document.write(htmlConcretoPorClasse({ obra, geral, porAndar, geradoEm: new Date().toLocaleString('pt-BR') }))
    janela.document.close()
    setTimeout(() => { janela.focus(); janela.print() }, 400)
  }
  return (
    <details className="o3d-secao" style={{ marginTop: 14 }} open>
      <summary>Concreto por classe (volume do IFC)</summary>
      <ul className="o3d-contagem" style={{ marginTop: 10 }}>
        {geral.classes.map((g) => <li key={g.classe}>{g.classe}<b>{m3(g.volume)}</b><small>{g.pecas} {g.pecas === 1 ? 'peça' : 'peças'}{g.semVolume ? ` · ${g.semVolume} sem volume` : ''}</small></li>)}
        <li>Total<b>{m3(geral.total)}</b></li>
      </ul>
      {semClasse && <p className="sub">{semClasse.pecas} {semClasse.pecas === 1 ? 'peça de concreto não diz' : 'peças de concreto não dizem'} a classe no IFC (nem no material, nem num parâmetro como fck ou classe). Para corrigir, toque na peça, aba IFC, e acrescente o parâmetro "Classe do concreto" com o valor (ex.: C40).</p>}
      <button className="btn leve" style={{ marginTop: 8 }} onClick={imprimir}>Imprimir por classe e por andar (PDF)</button>
    </details>
  )
}

// Dividir a peça em partes por porcentagem (laje concretada em duas etapas: 50/50, 30/70…). Cada
// parte se marca, se mede e se liga ao cronograma sozinha; no 3D a peça continua inteira.
const NOME_EIXO = { x: 'no sentido X', z: 'no sentido Z', y: 'na altura' }

function DividirPeca({ elemento, carga, fechar, escolher, cortando, cortar, trocarEixo }) {
  const parte = elemento.parte
  const [texto, setTexto] = useState(parte ? '' : '50 / 50')
  const [erro, setErro] = useState(null)
  const pcts = lerPartes(texto)
  const invalido = texto.trim() ? (pcts.some(Number.isNaN) ? 'Escreva só números, separados por / (ex.: 30 / 70).' : validarDivisao(pcts)) : null
  const guid = parte?.guidInteiro ?? elemento.guid
  const idInteiro = parte?.idInteiro ?? elemento.id
  async function dividir() {
    if (invalido) return setErro(invalido)
    const r = await carga.dividir(guid, pcts)
    if (r.erro) return setErro(r.erro)
    escolher(`${idInteiro}~p1`); fechar()
  }
  async function desfazer() {
    const r = await carga.dividir(guid, null)
    if (r.erro) return setErro(r.erro)
    escolher(idInteiro); fechar()
  }
  return (
    <div className="o3d-dividir">
      <p className="sub" style={{ margin: 0 }}>{parte?.corte
        ? `Peça cortada em ${parte.de} partes, cada uma de uma cor no 3D: toque na parte para marcar ou medir. Pode cortar de novo em qualquer direção: o corte divide só a parte onde você clicar (botão Trocar a direção do corte).`
        : parte
        ? `Peça dividida em ${parte.de} partes. Tocar de novo na peça no 3D passa de uma parte para a outra. Para mudar a divisão, escreva as novas porcentagens.`
        : 'Divida a peça em partes (ex.: laje concretada em duas etapas). O volume, a área e as quantidades se dividem na mesma proporção; as propriedades vão para todas as partes.'}</p>
      <div className="o3d-corte">
        {!cortando
          ? <button className="btn" onClick={() => cortar(true)}>✂ Cortar com o mouse{parte?.corte ? ' (mais um corte)' : ''}</button>
          : <>
            <p className="sub" style={{ margin: 0 }} role="status">Passe o mouse na peça: o plano mostra onde vai cortar ({NOME_EIXO[cortando.eixo] ?? ''}). Clique para cortar ali. Cada parte fica de uma cor.</p>
            <button className="btn leve" onClick={trocarEixo}>Trocar a direção do corte</button>
            <button className="link" onClick={() => cortar(false)}>Cancelar o corte</button>
          </>}
      </div>
      <p className="sub" style={{ margin: '10px 0 0' }}>Ou divida só pela porcentagem (a peça fica inteira no 3D):</p>
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
        {[2, 3, 4].map((n) => <button key={n} className="btn leve" onClick={() => { setTexto(partesIguais(n).map((p) => p.toLocaleString('pt-BR')).join(' / ')); setErro(null) }}>{n} partes iguais</button>)}
      </div>
      <label className="gv-campo" style={{ marginTop: 8 }}>Porcentagem de cada parte (separe com /)
        <input value={texto} onChange={(e) => { setTexto(e.target.value); setErro(null) }} placeholder="30 / 70" inputMode="decimal" />
      </label>
      {(erro ?? invalido) && <p className="erro-campo" role="alert">{erro ?? invalido}</p>}
      <div className="o3d-carregar" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
        <button className="btn" disabled={!texto.trim() || Boolean(invalido)} onClick={dividir}>{parte ? 'Dividir de novo' : 'Dividir'}</button>
        {parte && <button className="btn leve" onClick={desfazer}>Voltar a peça inteira</button>}
        <button className="link" onClick={fechar}>Fechar</button>
      </div>
    </div>
  )
}
