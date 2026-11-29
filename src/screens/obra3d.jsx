import { useEffect, useRef, useState } from 'react'
import { Cabecalho, Estados, Folha, Icone, Selo, useCarregar, useAviso } from '../components/index.jsx'
import {
  ajustarLigacao, apagarItemOrcamento, apagarTarefaDoCronograma, buscarVarios, comecarOrcamentoModelo, ligarPecaOrcamento, obterOrcamentoModelo, salvarItemOrcamento, salvarMedidaPeca, obterDadosDasPecas, salvarParametroPeca, listarExecucoes, listarFuncionarios, comecarCronogramaNoApp, importarCronogramaPdf, ligarPeca, salvarLinhaDeBase, salvarTarefa, carregarIfcExemplo, carregarProjectExemplo, importarIfc, importarProject, listarFrentes,
  listarPavimentos, obterArquivoIfc, obterModeloIfc, obterPrecos, obterProject, removerProject,
} from '../lib/dados.js'
import { formatarData, formatarDataCompleta, formatarMes, hojeISO, somarDias } from '../lib/datas.js'
import { formatarPreco, formatarReais, formatarReaisCurto } from '../lib/formato.js'
import { useObra } from '../lib/ObraContext.jsx'
import { CONJUNTO_APP, CORES_TIPO, COR_SELECAO, COR_SEM_TIPO, fichaDoElemento, parametrosComEdicoes, parametrosDoElemento, validarParametro } from '../lib/modelo3d.js'
import { MedicaoDaPeca } from '../components/medicaoPeca.jsx'
import { registrosPorPeca, situacaoDosServicos } from '../lib/mdo.js'
import { nomeSugerido, validarTarefa } from '../lib/cronogramaEdicao.js'
import { calcularOrcamento, itensDaPeca, medidaDaUnidade, NOME_MEDIDA, UNIDADE_DA_MEDIDA, UNIDADES_COM_MEDIDA, precosDoItem, precoUnitario, sugestaoDeItem, UNIDADES_ITEM, validarItem } from '../lib/orcamentoModelo.js'
import { acompanhamento, contarSituacoes, custoAteMes, estadoNoMes, estiloDaPeca, mesesDoCronograma, SITUACOES, COR_DESTAQUE } from '../lib/obra3d.js'
import { montarOrcamento4D, TIPOS } from '../lib/orcamento4d.js'
import {
  cronogramaDasPecas, custoAteData, custoPorTarefa, desvioDaTarefa, estiloPeloProject, ligarTarefas, resumoDaLigacao, semanasDoProjeto,
  situacaoPeloProject, tarefasDaPeca, tarefasNaData, SEM_PAVIMENTO,
} from '../lib/project.js'
import { percentual } from '../lib/regras.js'

// Tela inicial do engenheiro: a obra em 3D e, ao lado, o orçamento, o cronograma e o
// acompanhamento pintando o modelo. É o 4D: o custo e o prazo em cima do prédio.
// Com o cronograma do MS Project carregado, o 4D passa a ser peça por peça.
export function Obra3D({ goto }) {
  const { obra } = useObra()
  const avisar = useAviso()
  const { carregando, erro, data, recarregar } = useCarregar(() => buscarVarios({
    modelo: obterModeloIfc, texto: obterArquivoIfc, precos: obterPrecos, pavimentos: listarPavimentos, frentes: listarFrentes, cronograma: obterProject, orcamentoModelo: obterOrcamentoModelo,
    pecasApp: obterDadosDasPecas, funcionarios: listarFuncionarios, execucoes: listarExecucoes,
  }))
  const [lendo, setLendo] = useState(false)
  const [versao, setVersao] = useState(0) // modelo novo remonta o 3D do zero
  const [soModelo, setSoModelo] = useState(false) // abrir sem cronograma, se a pessoa quiser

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
    if (!extensao.test(arquivo.name)) return avisar(extensao === EXT_IFC ? 'Escolha um arquivo .ifc' : 'Escolha o cronograma em .xml (salvo no MS Project) ou em .pdf')
    aoEscolher(arquivo)
  }
  const aoLerIfc = (m) => { avisar(`IFC lido: ${m.elementos.length} elementos em ${m.pavimentos.length} pavimentos`); setVersao((v) => v + 1) }
  const aoLerProject = (c) => avisar(`Cronograma lido${c.projeto.fonte === 'pdf' ? ' do PDF' : ''}: ${c.projeto.tarefas.length} tarefas${data?.modelo ? ' · abrindo o 4D/5D' : ''}`)
  const carga = {
    lendo,
    escolherIfc: (e) => escolher(e, EXT_IFC, (a) => ler(a.text().then((t) => importarIfc(t, a.name)), aoLerIfc)),
    exemploIfc: () => ler(carregarIfcExemplo(), aoLerIfc),
    escolherProject: (e) => escolher(e, EXT_CRONOGRAMA, (a) => ler(/\.pdf$/i.test(a.name) ? lerCronogramaPdf(a) : a.text().then((t) => importarProject(t, a.name)), aoLerProject)),
    exemploPdf: () => ler(fetch('/exemplo-cronograma.pdf').then((r) => r.blob()).then((b) => lerCronogramaPdf(new File([b], 'exemplo-cronograma.pdf (fictício)'))), aoLerProject),
    exemploProject: () => ler(carregarProjectExemplo(), aoLerProject),
    removerProject: () => ler(removerProject(), () => avisar('Cronograma removido')),
    salvarBase: () => ler(salvarLinhaDeBase(), () => avisar('Linha de base guardada: os desvios passam a contar a partir de hoje')),
    ajustar: async (uid, ajuste) => { const r = await ajustarLigacao(uid, ajuste); if (r.erro) return avisar(r.erro); recarregar() },
    ligarPeca: async (guid, uids) => { const r = await ligarPeca(guid, uids); if (r.erro) return avisar(r.erro); recarregar() },
    comecar: () => ler(comecarCronogramaNoApp(), () => avisar('Cronograma novo começado: toque numa peça para criar a primeira tarefa')),
    // Devolve o resultado para a janela saber se deu certo (e não limpar o que foi digitado).
    salvarTarefa: async (uid, dados, opcoes) => { const r = await salvarTarefa(uid, dados, opcoes); if (r.erro) avisar(r.erro); else { avisar(uid ? 'Tarefa salva' : 'Tarefa criada'); recarregar() } return r },
    apagarTarefa: async (uid) => { const r = await apagarTarefaDoCronograma(uid); if (r.erro) return avisar(r.erro); avisar('Tarefa apagada'); recarregar() },
    comecarOrcamento: (porTipo) => ler(comecarOrcamentoModelo({ porTipo }), () => avisar(porTipo ? 'Orçamento começado com um item por tipo de peça' : 'Orçamento vazio começado: toque numa peça para criar o primeiro item')),
    salvarItem: async (id, dados, opcoes) => {
      const r = await salvarItemOrcamento(id, dados, opcoes); if (r.erro) avisar(r.erro); else { avisar(id ? 'Item salvo' : 'Item criado'); recarregar() } return r },
    apagarItem: async (id) => { const r = await apagarItemOrcamento(id); if (r.erro) return avisar(r.erro); avisar('Item apagado'); recarregar() },
    salvarMedida: async (guid, unidade, valor) => { const r = await salvarMedidaPeca(guid, unidade, valor); if (r.erro) avisar(r.erro); else { avisar(String(valor).trim() ? 'Medida da peça salva' : 'Voltou à medida do IFC'); recarregar() } return r },
    salvarParametro: async (guid, p) => { const r = await salvarParametroPeca(guid, p); if (r.erro) avisar(r.erro); else { avisar(p.valor == null ? 'Parâmetro voltou ao do IFC' : 'Parâmetro salvo'); recarregar() } return r },
    mdoSalva: (msg) => { avisar(msg); recarregar() },
    ligarPecaOrc: async (guid, ids) => { const r = await ligarPecaOrcamento(guid, ids); if (r.erro) return avisar(r.erro); recarregar() },
    avisar,
  }

  return (
    <>
      <Cabecalho rotulo="Obra 3D" titulo={obra?.nome} sub={obra?.etapa_atual}
        acao={<button className="link" onClick={() => goto('inicio')}>Painel do dia</button>} />
      <Estados carregando={carregando} erro={erro} tentar={recarregar}>
        {data && !(data.modelo && data.texto && (data.cronograma || soModelo)) && <Abertura data={data} carga={carga} seguir={() => setSoModelo(true)} />}
        {data?.modelo && data.texto && (data.cronograma || soModelo) && <Painel3D key={versao} data={data} goto={goto} carga={carga} />}
      </Estados>
    </>
  )
}
const EXT_IFC = /\.ifc$/i
const EXT_CRONOGRAMA = /\.(xml|pdf)$/i

// PDF: a pdfjs-dist só carrega aqui, quando alguém escolhe um PDF.
async function lerCronogramaPdf(arquivo) {
  try {
    const { textoDoPdf } = await import('../components/lerPdf.js')
    return importarCronogramaPdf(await textoDoPdf(arquivo), arquivo.name)
  } catch {
    return { data: null, erro: 'Não deu para abrir este PDF. Confira se ele abre no computador e se não tem senha.' }
  }
}

const ABAS = { ifc: 'Arquivos', orcamento: 'Orçamento', cronograma: 'Cronograma', acompanhamento: 'Acompanhamento' }

function Painel3D({ data, goto, carga }) {
  const hoje = hojeISO()
  const area = useRef(null)
  const viz = useRef(null)
  const [estado, setEstado] = useState('montando') // montando | pronto | erro
  const [aba, setAba] = useState(data.cronograma ? 'cronograma' : 'orcamento')
  const [tarefaVista, setTarefaVista] = useState(null) // 5D: tarefa escolhida na lista de custo
  const [itemVisto, setItemVisto] = useState(null) // orçamento: item escolhido na lista
  const [pavEscolhido, setPavEscolhido] = useState(null)
  const [sel, setSel] = useState(null)
  const [fichaAberta, setFichaAberta] = useState(false)
  const [conferindo, setConferindo] = useState(false)
  const [tarefaFixa, setTarefaFixa] = useState(null) // modo "ligar várias": cada peça tocada entra ou sai desta tarefa
  const [itemFixo, setItemFixo] = useState(null) // modo "ligar peças ao item" do orçamento
  const aoTocar = useRef(null)

  const orc = montarOrcamento4D({ modelo: data.modelo, precos: data.precos, pavimentosObra: data.pavimentos, frentesObra: data.frentes })
  const linhas = acompanhamento(orc.pavimentos, data.frentes, hoje)
  const meses = mesesDoCronograma(orc.pavimentos)
  const mesAtual = hoje.slice(0, 7)
  const [mes, setMes] = useState(() => meses.filter((m) => m <= mesAtual).at(-1) ?? meses[0] ?? mesAtual)
  const porId = Object.fromEntries(data.modelo.elementos.map((e) => [e.id, e]))
  const nomePav = Object.fromEntries(data.modelo.pavimentos.map((p) => [p.id, p.nome]))

  // O cronograma do Project, quando houver: ligação tarefa ↔ peças e as datas de cada peça.
  const projeto = data.cronograma?.projeto ?? null
  const ligacoes = projeto ? ligarTarefas(projeto, data.modelo, data.cronograma.ajustes, data.cronograma.pecas) : []
  const nomeTarefa = Object.fromEntries((projeto?.tarefas ?? []).map((x) => [x.uid, [...x.acima, x.nome].join(' › ')]))
  const pecas = projeto ? cronogramaDasPecas(projeto, ligacoes) : {}
  const orcMod = data.orcamentoModelo ? calcularOrcamento(data.orcamentoModelo, data.modelo.elementos) : null
  const custoPeca = orcMod?.custoPorPecaId ?? null
  const custos = projeto ? custoPorTarefa(ligacoes, data.modelo.elementos, data.precos, custoPeca) : null
  const guidsDoItem = new Set(Object.entries(data.orcamentoModelo?.pecas ?? {}).filter(([, ids]) => ids.includes(itemVisto)).map(([g]) => g))
  const pecasDaVista = new Set(ligacoes.find((l) => l.uid === tarefaVista)?.pecas ?? [])
  const semanas = projeto ? semanasDoProjeto(projeto) : []
  const [dataEscolhida, setDataEscolhida] = useState(null)
  const dataProj = semanas.includes(dataEscolhida) ? dataEscolhida : (semanas.filter((d) => d <= hoje).at(-1) ?? semanas[0] ?? hoje)

  useEffect(() => {
    let vivo = true
    import('../components/visualizador3d.js')
      .then(({ criarVisualizador }) => criarVisualizador(area.current, {
        texto: data.texto,
        corDe: (id) => (porId[id] ? CORES_TIPO[porId[id].tipo] ?? COR_SEM_TIPO : null),
        transparente: (id) => porId[id]?.tipo === 'janela',
        corSelecao: COR_SELECAO,
        aoSelecionar: (id, info) => aoTocar.current?.(id, info),
      }))
      .then((v) => { if (!vivo) return v.destruir(); viz.current = v; setEstado('pronto') })
      .catch(() => { if (vivo) setEstado('erro') })
    return () => { vivo = false; viz.current?.destruir(); viz.current = null }
  }, [])

  // O 3D chama aoTocar a cada toque; no modo "ligar várias", a peça entra ou sai da tarefa.
  useEffect(() => {
    aoTocar.current = (id, info) => {
      setSel(id ? { id, info } : null)
      if (id && !tarefaFixa && !itemFixo) setFichaAberta(true)
      if (itemFixo && id) {
        if (!porId[id]?.guid) return carga.avisar('Esta peça não entra no orçamento (o tipo dela ainda não é reconhecido).')
        const guid = porId[id].guid
        const ids = data.orcamentoModelo?.pecas[guid] ?? []
        return carga.ligarPecaOrc(guid, ids.includes(itemFixo) ? ids.filter((x) => x !== itemFixo) : [...ids, itemFixo])
      }
      if (!tarefaFixa || !id) return
      if (!porId[id]?.guid) return carga.avisar('Esta peça não entra no 4D/5D (o orçamento não reconhece o tipo dela).')
      const atuais = tarefasDaPeca(ligacoes, id)
      carga.ligarPeca(porId[id].guid, atuais.includes(tarefaFixa) ? atuais.filter((u) => u !== tarefaFixa) : [...atuais, tarefaFixa])
    }
  })

  // Cada aba pinta o modelo do seu jeito (regras em lib/obra3d.js e lib/project.js).
  // No modo "ligar várias", as peças da tarefa ficam verdes e o resto apaga, para ver o que já entrou.
  const pecasDaFixa = new Set(ligacoes.find((l) => l.uid === tarefaFixa)?.pecas ?? [])
  const guidsDoFixo = new Set(Object.entries(data.orcamentoModelo?.pecas ?? {}).filter(([, ids]) => ids.includes(itemFixo)).map(([g]) => g))
  useEffect(() => {
    viz.current?.pintar((id) => (itemFixo ? (guidsDoFixo.has(porId[id]?.guid) ? { cor: COR_DESTAQUE, opacidade: 1 } : { cor: '#55625B', opacidade: 0.35 })
      : tarefaFixa ? (pecasDaFixa.has(id) ? { cor: COR_DESTAQUE, opacidade: 1 } : { cor: '#55625B', opacidade: 0.35 })
      : aba === 'orcamento' && itemVisto ? (guidsDoItem.has(porId[id]?.guid) ? { cor: COR_DESTAQUE, opacidade: 1 } : { cor: '#55625B', opacidade: 0.12 })
      : aba === 'orcamento' && tarefaVista ? (pecasDaVista.has(id) ? { cor: COR_DESTAQUE, opacidade: 1 } : { cor: '#55625B', opacidade: 0.12 })
      : projeto && (aba === 'cronograma' || aba === 'acompanhamento')
      ? estiloPeloProject({ aba, peca: pecas[id], data: dataProj, hoje })
      : estiloDaPeca({ aba, pavimentoDaPeca: porId[id]?.pavimentoId ?? null, pavimentoEscolhido: aba === 'orcamento' ? pavEscolhido : null, mesEscolhido: mes, linhas })))
  }, [estado, aba, pavEscolhido, mes, dataProj, data, tarefaFixa, tarefaVista, itemVisto, itemFixo])
  useEffect(() => { viz.current?.selecionar(sel?.id ?? null) }, [sel, estado])

  const elemento = sel ? porId[sel.id] : null
  const pecaSel = sel ? pecas[sel.id] : null

  return (
    <div className="o3d">
      <div>
        <div className="visor-3d" ref={area}>
          {estado === 'montando' && <p className="visor-msg" role="status">Montando o modelo 3D…</p>}
          {estado === 'erro' && <p className="visor-msg erro-tela" role="alert">Não deu para desenhar este IFC em 3D. O orçamento ao lado continua valendo.</p>}
        </div>
        <div className="o3d-sel" aria-live="polite">
          {sel ? (
            <>
              <span><b>{elemento ? TIPOS[elemento.tipo]?.nome ?? elemento.tipo : sel.info?.classe}</b> · {elemento?.nome || sel.info?.nome || 'Sem nome no IFC'}{elemento?.pavimentoId ? ` · ${nomePav[elemento.pavimentoId]}` : ''}
                {projeto && (pecaSel ? ` · ${formatarData(pecaSel.inicio)} a ${formatarData(pecaSel.fim)} · ${pecaSel.pct}%` : ' · sem tarefa no cronograma')}</span>
              <span>
                <button className="link" onClick={() => setFichaAberta(true)}>Abrir a ficha</button>
                <button className="link" onClick={() => setSel(null)}>Limpar</button>
              </span>
            </>
          ) : <span className="sub" style={{ margin: 0 }}>Arraste para girar, role ou faça pinça para aproximar, e toque numa peça.</span>}
        </div>
        {itemFixo && (
          <div className="o3d-modo" role="status">
            <span>Ligando peças ao item <b>{data.orcamentoModelo?.itens.find((i) => i.id === itemFixo)?.descricao}</b>: toque numa peça para pôr ou tirar. {guidsDoFixo.size === 0 ? 'Ainda sem peça.' : guidsDoFixo.size === 1 ? 'Em verde, a peça dele.' : `Em verde, as ${guidsDoFixo.size} peças dele.`}</span>
            <button className="btn" onClick={() => setItemFixo(null)}>Concluir</button>
          </div>
        )}
        {tarefaFixa && (
          <div className="o3d-modo" role="status">
            <span>Ligando à tarefa <b>{nomeTarefa[tarefaFixa]}</b>: toque numa peça para pôr ou tirar. Em verde, {pecasDaFixa.size === 1 ? "a peça" : `as ${pecasDaFixa.size} peças`} dela.</span>
            <button className="btn" onClick={() => setTarefaFixa(null)}>Concluir</button>
          </div>
        )}
      </div>

      <aside className="cartao o3d-aba" aria-label="Arquivos, orçamento, cronograma e acompanhamento">
        <div className="segmentado" role="tablist" style={{ marginTop: 0 }}>
          {Object.entries(ABAS).map(([id, nome]) => <button key={id} role="tab" aria-selected={aba === id} onClick={() => setAba(id)}>{nome}</button>)}
        </div>
        {aba === 'ifc' && <AbaArquivos modelo={data.modelo} cronograma={data.cronograma} ligacao={projeto && resumoDaLigacao(ligacoes, data.modelo)} carga={carga} conferir={() => setConferindo(true)} />}
        {aba === 'orcamento' && (
          <>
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
        {aba === 'cronograma' && (projeto
          ? <AbaCronogramaProject projeto={projeto} custos={custos} base={data.cronograma.linhaDeBase} semanas={semanas} data={dataProj} setData={setDataEscolhida} custo={custoAteData(data.modelo.elementos, pecas, data.precos, dataProj, custoPeca)} total={orcMod?.total ?? orc.total} />
          : <AbaCronograma orc={orc} meses={meses} mes={mes} setMes={setMes} irParaArquivos={() => setAba('ifc')} />)}
        {aba === 'acompanhamento' && (projeto
          ? <AbaAcompanhamentoProject projeto={projeto} base={data.cronograma.linhaDeBase} ligacoes={ligacoes} pecas={pecas} hoje={hoje} />
          : <AbaAcompanhamento linhas={linhas} pavimentosObra={orc.pavimentos} goto={goto} />)}
      </aside>
      {fichaAberta && sel && !tarefaFixa && !itemFixo && (
        <FichaDaPeca key={sel.id} pecasApp={data.pecasApp} funcionarios={data.funcionarios} execucoes={data.execucoes} sel={sel} elemento={elemento} modelo={data.modelo} precos={data.precos} nomePav={nomePav} projeto={projeto} ligacoes={ligacoes} orcamento={data.orcamentoModelo}
          manual={Boolean(elemento?.guid && data.cronograma?.pecas[elemento.guid])} nomeTarefa={nomeTarefa} hoje={hoje} carga={carga}
          fixar={(uid) => { setTarefaFixa(uid); setFichaAberta(false) }} aoFechar={() => setFichaAberta(false)} />
      )}
      {conferindo && projeto && <ConferirLigacao projeto={projeto} ligacoes={ligacoes} modelo={data.modelo} ajustar={carga.ajustar} aoFechar={() => setConferindo(false)} />}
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

function AbaCronogramaProject({ projeto, custos, base, semanas, data, setData, custo, total }) {
  if (semanas.length === 0) return <p className="sub" style={{ marginTop: 18 }}>O cronograma ainda não tem tarefa com data. Toque numa peça do 3D para criar a primeira.</p>
  const agora = tarefasNaData(projeto, data)
  return (
    <>
      <p className="sub" style={{ marginTop: 14, marginBottom: 0 }}>Pelo cronograma, semana a semana.</p>
      <Regua itens={semanas} atual={data} setAtual={setData} rotulo="Semana do cronograma" formatar={(d) => `Semana de ${formatarDataCompleta(d)}`} />
      <Custo rotulo={`Peças prontas até ${formatarData(data)}`} valor={custo} total={total} />
      <ul className="gv-legenda" style={{ marginTop: 14 }}>
        <li><i style={{ background: COR_DESTAQUE }} /><b>Em execução</b><span>a tarefa da peça está acontecendo nesta data</span></li>
        <li><i style={{ background: '#C3C9CC' }} /><b>Pronta</b><span>com a cor do modelo</span></li>
        <li><i style={{ background: '#55625B', opacity: 0.5 }} /><b>Ainda vem ou sem tarefa</b><span>apagada no 3D</span></li>
      </ul>
      <p className="rotulo" style={{ marginTop: 14 }}>Tarefas nesta data · {agora.length}</p>
      <ul className="lista-texto">
        {agora.length === 0 && <li>Nenhuma tarefa acontecendo nesta data.</li>}
        {agora.map((t) => <li key={t.uid}>{t.nome}<small>{t.acima.join(' › ')}{t.acima.length ? ' · ' : ''}{formatarData(t.inicio)} a {formatarData(t.fim)} · {t.pct}%{custos.tarefas[t.uid] ? ` · ${formatarReaisCurto(custos.tarefas[t.uid])}` : ''}<Desvio dias={desvioDaTarefa(projeto, t, base)} /></small></li>)}
      </ul>
    </>
  )
}

function AbaAcompanhamento({ linhas, pavimentosObra, goto }) {
  const conta = contarSituacoes(linhas)
  const obraDe = Object.fromEntries(pavimentosObra.map((p) => [p.id, p.pavimentoObraId]))
  return (
    <>
      <p className="sub" style={{ marginTop: 18 }}>Cada pavimento na cor da situação das frentes dele. Toque para ver as frentes.</p>
      <ul className="o3d-contagem">
        {Object.entries(SITUACOES).map(([id, s]) => <li key={id}><i style={{ background: s.cor }} />{s.nome}<b>{conta[id]}</b></li>)}
      </ul>
      <div className="o3d-lista">
        {linhas.map((l) => (
          <button key={l.id} className="o3d-linha" disabled={!obraDe[l.id]} onClick={() => goto('frentes', { pavimentoId: obraDe[l.id] })}>
            <span><i className="o3d-ponto" style={{ background: SITUACOES[l.situacao].cor }} />{l.nome}
              <small>{SITUACOES[l.situacao].nome}{l.mes ? ` · termina em ${formatarMes(l.mes)}` : ''}{!obraDe[l.id] ? ' · sem pavimento na obra' : ''}</small></span>
            <b>{l.fisico}%</b>
          </button>
        ))}
      </div>
    </>
  )
}

// Pelo Project: cada tarefa na cor da situação real (% concluído × datas). As atrasadas primeiro.
const ORDEM_SITUACAO = ['atrasado', 'andamento', 'pendente', 'concluido']
function AbaAcompanhamentoProject({ projeto, base, ligacoes, pecas, hoje }) {
  const pecasDe = Object.fromEntries(ligacoes.map((l) => [l.uid, l.pecas.length]))
  const tarefas = projeto.tarefas.filter((t) => !t.resumo && !t.marco && t.inicio && t.fim)
    .map((t) => ({ ...t, situacao: situacaoPeloProject(t, hoje) }))
    .sort((a, b) => ORDEM_SITUACAO.indexOf(a.situacao) - ORDEM_SITUACAO.indexOf(b.situacao) || a.fim.localeCompare(b.fim))
  const conta = contarSituacoes(tarefas)
  const semTarefa = Object.keys(pecas).length
  return (
    <>
      <p className="sub" style={{ marginTop: 18 }}>Pelo % concluído do cronograma em {formatarData(hoje)}. Cada peça fica na cor da situação dela; peça sem tarefa fica apagada ({semTarefa} peças com tarefa).</p>
      <ul className="o3d-contagem">
        {Object.entries(SITUACOES).filter(([id]) => id !== 'aguardando').map(([id, s]) => <li key={id}><i style={{ background: s.cor }} />{s.nome}<b>{conta[id]}</b></li>)}
      </ul>
      <div className="o3d-lista">
        {tarefas.map((t) => (
          <div key={t.uid} className="o3d-linha">
            <span><i className="o3d-ponto" style={{ background: SITUACOES[t.situacao].cor }} />{t.nome}
              <small>{t.acima.length ? `${t.acima.join(' › ')} · ` : ''}{SITUACOES[t.situacao].nome} · até {formatarData(t.fim)}{pecasDe[t.uid] ? ` · ${pecasDe[t.uid]} ${pecasDe[t.uid] === 1 ? "peça" : "peças"}` : ' · sem peça no 3D'}<Desvio dias={desvioDaTarefa(projeto, t, base)} /></small></span>
            <b>{t.pct}%</b>
          </div>
        ))}
      </div>
    </>
  )
}

// Escolher o .ifc do computador (ou abrir o exemplo). O arquivo é lido aqui mesmo:
// nada vai para a internet, e até o banco existir ele some ao recarregar a página.
function CarregarIfc({ carga, trocar = false }) {
  return (
    <div className="o3d-carregar">
      <label className={`btn arquivo ${trocar ? 'leve' : ''}`} aria-disabled={carga.lendo}>
        <input type="file" accept=".ifc" onChange={carga.escolherIfc} disabled={carga.lendo} />
        <Icone nome="somar" />{carga.lendo ? 'Lendo o arquivo…' : trocar ? 'Trocar o arquivo IFC' : 'Carregar meu IFC'}
      </label>
      <button className="btn leve" onClick={carga.exemploIfc} disabled={carga.lendo}>Usar o IFC de exemplo</button>
    </div>
  )
}

function AbaArquivos({ modelo, cronograma, ligacao, carga, conferir }) {
  return (
    <>
      <p className="rotulo" style={{ marginTop: 18 }}>Modelo IFC</p>
      <p className="o3d-arquivo">{modelo.arquivo}</p>
      <ul className="o3d-contagem">
        <li>Projeto<b>{modelo.projeto ?? 'sem nome'}</b></li>
        <li>Pavimentos<b>{modelo.pavimentos.length}</b></li>
        <li>Elementos no orçamento<b>{modelo.elementos.length}</b></li>
      </ul>
      <CarregarIfc carga={carga} trocar />

      <p className="rotulo" style={{ marginTop: 26 }}>Cronograma (MS Project ou PDF)</p>
      {cronograma ? (
        <>
          <p className="o3d-arquivo">{cronograma.projeto.nome}</p>
          {cronograma.projeto.fonte === 'pdf' && <p className="sub" style={{ marginTop: 0 }}>Lido de PDF: o app montou as tarefas pela tabela do PDF. Confira os nomes e as datas em <b>Conferir a ligação</b>.</p>}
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
              <input type="file" accept=".xml,.pdf" onChange={carga.escolherProject} disabled={carga.lendo} />{carga.lendo ? 'Lendo o arquivo…' : 'Trocar o cronograma'}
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
      <p className="sub">Os arquivos são lidos aqui no seu computador: nada vai para a internet. Até o banco existir, somem ao recarregar a página.</p>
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
          ) : <p className="sub">Esta peça ({sel.info?.classe ?? 'sem tipo'}) está no IFC, mas não entra no 4D/5D: o orçamento ainda não reconhece o tipo dela. Os parâmetros dela só podem ser vistos.</p>}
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
function ParametrosEditaveis({ params, edicoes, guid, carga }) {
  const base = params ? [...params.conjuntos, { nome: 'Identificação no IFC', origem: 'atributos', itens: params.atributos }] : []
  const grupos = parametrosComEdicoes(base.filter((c) => c.itens.length), edicoes)
  const [editando, setEditando] = useState(null) // chave do parâmetro aberto
  return (
    <div className="parametros">
      <p className="rotulo" style={{ marginTop: 18 }}>Parâmetros</p>
      {params?.tipo && <p className="sub" style={{ margin: '2px 0 8px' }}>Tipo: <b>{params.tipo}</b></p>}
      {grupos.length === 0 && <p className="sub">O IFC não traz quantidades nem propriedades para esta peça.</p>}
      {guid && <p className="sub" style={{ margin: '0 0 8px' }}>Toque em <b>editar</b> para corrigir um valor. O arquivo IFC não muda: a correção fica guardada no app.</p>}
      {grupos.map((g) => (
        <details key={g.nome} open={g.origem === 'quantidades' || g.origem === 'app' || g.itens.some((i) => i.editado || i.chave === editando)}>
          <summary>{g.nome}<span>{g.itens.length}</span></summary>
          <dl>
            {g.itens.map((it) => (
              <div key={it.chave}>
                <dt>{it.nome}{it.original && <small>{it.original}</small>}</dt>
                {editando === it.chave
                  ? <EditarParametro item={it} conjunto={g.nome} guid={guid} carga={carga} novo={g.origem === 'app'} fechar={() => setEditando(null)} />
                  : (
                    <dd>{it.valor === '' ? '—' : it.valor}
                      {it.editado && it.valorIfc != null && <small> · IFC: {it.valorIfc}</small>}
                      {guid && <button className="link" style={{ marginLeft: 8 }} onClick={() => setEditando(it.chave)}>editar</button>}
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
        {item.editado && <button className="link" onClick={() => salvar(null)}>{novo ? 'Apagar parâmetro' : 'Voltar ao do IFC'}</button>}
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
  const [todas, setTodas] = useState(iguais.length > 1)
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

const DICA_CRONOGRAMA = 'Em .pdf (a tabela impressa do Project ou do Excel, com nome, início, término e %) ou em .xml (no MS Project: Arquivo → Salvar como → Formato XML). O app liga cada tarefa às peças do modelo pelo nome; depois você confere ou liga clicando nas peças do 3D.'

function CarregarCronograma({ carga, trocar = false }) {
  return (
    <div className="o3d-carregar">
      <label className={`btn arquivo ${trocar ? 'leve' : ''}`} aria-disabled={carga.lendo}>
        <input type="file" accept=".pdf,.xml" onChange={carga.escolherProject} disabled={carga.lendo} /><Icone nome="somar" />{carga.lendo ? 'Lendo o arquivo…' : trocar ? 'Trocar o cronograma' : 'Carregar o cronograma (PDF ou XML)'}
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
      <h2 style={{ marginTop: 8 }}>Montar o 4D/5D da obra</h2>
      <p className="sub">Carregue o modelo e o cronograma. O app liga cada tarefa às peças do modelo e abre a área de trabalho: o prédio subindo no tempo (4D) e o custo de cada tarefa e de cada mês (5D).</p>
      <div className="o3d-passos">
        <div className="cartao o3d-passo" data-feito={Boolean(modelo)}>
          <p className="rotulo">1 · Modelo 3D (IFC)</p>
          {modelo
            ? <p className="o3d-ok"><b>✓ {modelo.arquivo}</b><small>{modelo.elementos.length} peças no orçamento · {modelo.pavimentos.length} pavimentos</small></p>
            : <p className="sub">O arquivo .ifc exportado do Revit.</p>}
          <CarregarIfc carga={carga} trocar={Boolean(modelo)} />
        </div>
        <div className="cartao o3d-passo" data-feito={Boolean(cronograma)}>
          <p className="rotulo">2 · Cronograma (PDF ou XML)</p>
          {cronograma
            ? <p className="o3d-ok"><b>✓ {cronograma.projeto.nome}</b><small>{cronograma.projeto.tarefas.length} tarefas · {formatarDataCompleta(cronograma.projeto.inicio)} a {formatarDataCompleta(cronograma.projeto.fim)}</small></p>
            : <p className="sub">{DICA_CRONOGRAMA}</p>}
          <CarregarCronograma carga={carga} trocar={Boolean(cronograma)} />
          {!cronograma && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={carga.comecar} disabled={carga.lendo}>Ou construir o cronograma no app, sem arquivo</button>}
        </div>
      </div>
      {modelo && !cronograma && <button className="link" style={{ marginTop: 14 }} onClick={seguir}>Abrir só com o modelo, sem cronograma</button>}
      {!modelo && cronograma && <p className="sub">Falta o modelo IFC para abrir o 4D/5D.</p>}
      <p className="sub">Os arquivos são lidos aqui no seu computador: nada vai para a internet. Até o banco existir, somem ao recarregar a página.</p>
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
                <small>{it.quantidade.toLocaleString('pt-BR', { maximumFractionDigits: 3 })} {it.unidade} × {formatarPreco(it.material + it.maoDeObra)} (material {formatarPreco(it.material)} + mão de obra {formatarPreco(it.maoDeObra)}) · {it.nPecas} {it.nPecas === 1 ? 'peça' : 'peças'}{it.semQuantidade ? ` · ${it.semQuantidade} sem quantidade no IFC` : ''}</small></span>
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
function OrcamentoDaPeca({ elemento, modelo, orcamento, carga, focado = false }) {
  if (!orcamento && focado) {
    return (
      <>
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

function CampoMedida({ nome, unidade, doIfc, manual, salvar }) {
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
  const [todas, setTodas] = useState(iguais.length > 1)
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
