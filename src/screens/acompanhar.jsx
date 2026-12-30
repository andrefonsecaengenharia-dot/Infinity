import { useEffect, useMemo, useRef, useState } from 'react'
import { RealidadeAumentada } from '../components/realidadeAumentada.jsx'
import { Cronometro, Estados, Vazio, useCarregar } from '../components/index.jsx'
import { classeDaPeca } from '../lib/classeConcreto.js'
import { formatarData, hojeISO, nomeDoDia } from '../lib/datas.js'
import { umaPorVez } from '../lib/aoVivo.js'
import { COR_CONCRETO, diaDoConcretoCompleto, ehConcretagemDoDia, pecasComLancamentoConcluido, textoMinutos } from '../lib/concretagem.js'
import { fimRealDasPecas, inicioRealDasPecas } from '../lib/acompanhamentoObra.js'
import { CORES_4D, cronogramaDasPecas, ligarTarefas } from '../lib/project.js'
import { indiceDaData, montarSimulacao4D, proximoInstante, rotuloDoInstante } from '../lib/simulacao.js'
import { obterAcompanhamento, ouvirMudancas } from '../lib/dados.js'
import { cortesDoModelo, envolverDesenho, guidDaPeca, parteDoToque } from '../lib/divisaoPecas.js'
import { formatarNumero } from '../lib/formato.js'
import { volumeDeProjeto } from '../lib/lancamentoConcreto.js'
import { CORES_TIPO, COR_SEM_TIPO, pavimentosEmOrdem, pavimentosNaVista } from '../lib/modelo3d.js'
import { useObra } from '../lib/ObraContext.jsx'
import { alfinetes, alocacoesDasConcretagens, alocacoesValidas, iniciais, juntarAlocacoes, noBlocoAtual, pecasDoCarometro, resumoDoCarometro } from '../lib/carometro.js'
import { TIPOS } from '../lib/orcamento4d.js'
import { podeAbrir } from '../lib/permissoes.js'
import { SITUACOES_PROGRAMACAO, andarDaObra, blocosDaProgramacao, itemDasPecas, programacaoDasConcretagens, quandoSera, resumoDaProgramacao } from '../lib/programacaoConcretagem.js'

const m3 = (v) => `${formatarNumero(v)} m³`
const FANTASMA = { cor: '#8FA39A', opacidade: 0.1 }
const FORA = { cor: '#4F5C55', opacidade: 1 } // peça fora da programação: cinza cheio, como no Plano do engenheiro

// Tela de quem só acompanha a obra (pedido do dono, 21/12): o 3D e a programação das concretagens. Não grava nada e
// não mostra valores. O engenheiro também abre, para ver o que a pessoa vê.
export function Acompanhar({ goto, usuario }) {
  const { obra, lidoAs, atualizarComServidor, buscarNovidades } = useObra()
  // Dando certo, a tela remonta com os dados novos.
  const [atualizando, setAtualizando] = useState(false)
  const [falhou, setFalhou] = useState(null)
  async function atualizar() {
    setAtualizando(true)
    const r = await atualizarComServidor().catch(() => ({ erro: 'confira a internet.' }))
    if (r.erro) { setFalhou(`Não atualizou: ${r.erro}`); setAtualizando(false) }
  }
  const { carregando, erro, data, recarregar } = useCarregar(obterAcompanhamento)
  // Ao vivo (pedido do dono, 21/12): cada lançamento do engenheiro chega sozinho; ao voltar para a tela, confere o que passou.
  const [aoVivo, setAoVivo] = useState(false)
  const [semLeitura, setSemLeitura] = useState(false)
  useEffect(() => {
    let tentar = null
    let vivo = true
    const puxar = umaPorVez(async () => {
      clearTimeout(tentar)
      const r = await buscarNovidades()
      if (!vivo) return
      setSemLeitura(Boolean(r.erro))
      if (r.erro) tentar = setTimeout(puxar, 5000) // o sinal veio e a leitura falhou: tenta de novo até conseguir
      else if (r.data === 'leve') recarregar()
    })
    const aoVoltar = () => { if (document.visibilityState === 'visible') puxar() }
    const parar = ouvirMudancas(puxar, setAoVivo)
    document.addEventListener('visibilitychange', aoVoltar)
    return () => { vivo = false; clearTimeout(tentar); parar(); document.removeEventListener('visibilitychange', aoVoltar) }
  }, [])
  const engenheiro = podeAbrir(usuario.perfil, 'obra3d')
  return (
    <div className="acomp">
      <div className="o3d-topo">
        <span className="rotulo">Acompanhamento</span><b>{obra?.nome}</b>
        <button className="btn leve" disabled={atualizando} onClick={atualizar}>{atualizando ? 'Atualizando…' : 'Atualizar'}</button>
        <small className="sub" role="status">{falhou ?? <>{semLeitura ? 'sem conexão, tentando de novo ·' : aoVivo && <b className="ao-vivo">● ao vivo</b>} lido às {lidoAs}</>}</small>
        <button className="link" onClick={() => goto(engenheiro ? 'obra3d' : 'conta')}>{engenheiro ? 'Voltar ao 4D-5D' : 'Minha conta'}</button>
      </div>
      <Estados carregando={carregando} erro={erro} tentar={recarregar}>
        {data && (data.modelo ? <Painel data={data} /> : <Vazio icone="cubo" titulo="O modelo 3D ainda não foi carregado" texto="Assim que o engenheiro carregar o modelo da obra, o 3D e a programação aparecem aqui." />)}
      </Estados>
    </div>
  )
}

function Painel({ data }) {
  const hoje = hojeISO()
  const area = useRef(null)
  const viz = useRef(null)
  const [estado, setEstado] = useState('montando') // montando | pronto | erro
  const [motivo, setMotivo] = useState('') // o erro técnico, para o engenheiro saber o que contar
  const [aberto, setAberto] = useState(null) // id da concretagem escolhida
  const [sel, setSel] = useState(null) // id da peça tocada
  const [andar, setAndar] = useState(null) // null = até o andar em que a obra está (o normal); '' = prédio inteiro; id = até o que a pessoa escolheu
  // Três abas: o acompanhamento da execução, a Interação 4D (22/12) e o Carômetro, onde está cada funcionário (29/12)
  const [aba, setAba] = useState('execucao')
  const [pessoa, setPessoa] = useState(null) // id do funcionário escolhido no Carômetro
  const [modo4d, setModo4d] = useState('plano') // 'plano' = pelo cronograma; 'real' = pelo que foi marcado na obra
  const [idx, setIdx] = useState(null) // posição da régua; null = hoje
  const [tocando, setTocando] = useState(false)
  const [vel, setVel] = useState(7)

  const c = useMemo(() => {
    const porId = Object.fromEntries(data.modelo.elementos.map((e) => [e.id, e]))
    const porGuid = Object.fromEntries(data.modelo.elementos.filter((e) => e.guid).map((e) => [e.guid, e]))
    const volumeDe = (g) => (porGuid[g] ? volumeDeProjeto(porGuid[g], data.pecasApp[g]?.medidas) : null)
    const classeDe = (g) => (porGuid[g] ? classeDaPeca(porGuid[g], data.modelo.parametros?.[porGuid[g].id], data.pecasApp[g]?.parametros ?? data.pecasApp[guidDaPeca(g)]?.parametros) : null)
    const itens = programacaoDasConcretagens(data.concretagens, { volumeDe, classeDe, hoje })
    // A equipe no 3D (pedido do dono, 22/12): a do carômetro e a da concretagem do dia, que anda para o próximo bloco
    // conforme o concreto é lançado. Só nome, função e foto chegam aqui (a parte pública do carômetro).
    const car = data.carometro
    const prontas = pecasComLancamentoConcluido(data.concretagens.filter(ehConcretagemDoDia), volumeDe)
    const equipe = alocacoesValidas(noBlocoAtual(juntarAlocacoes(car?.alocacoes, alocacoesDasConcretagens(data.concretagens, car?.publico?.abertos ?? [], hoje), car?.ocultos), prontas), car?.publico?.pessoas ?? [])
    const nomePav = Object.fromEntries(data.modelo.pavimentos.map((p) => [p.id, p.nome]))
    return {
      equipe, regiao: pecasDoCarometro(equipe), porAndar: resumoDoCarometro(equipe, [], (g) => nomePav[porGuid[g]?.pavimentoId] ?? null).porAndar,
      porId, porGuid, volumeDe, classeDe, itens, blocos: blocosDaProgramacao(itens, hoje), resumo: resumoDaProgramacao(itens, hoje), itemDe: itemDasPecas(itens),
      nomePav, soDesenho: new Set(data.modelo.soDesenho ?? []),
    }
  }, [data, hoje])
  const base4d = useMemo(() => {
    const projeto = data.cronograma?.projeto
    if (!projeto) return null
    const ligacoes = ligarTarefas(projeto, data.modelo, data.cronograma.ajustes, data.cronograma.pecas)
    const concs = data.concretagens.filter(ehConcretagemDoDia)
    return {
      projeto, pecas: cronogramaDasPecas(projeto, ligacoes), caminhoes: data.concretagens.filter((x) => x.data && x.chegada),
      fimReal: fimRealDasPecas(data.modelo.elementos, data.execucaoObra ?? [], []), inicioReal: inicioRealDasPecas(data.modelo.elementos, data.execucaoObra ?? [], []),
      diaConcreto: diaDoConcretoCompleto(concs, pecasComLancamentoConcluido(concs, c.volumeDe)),
    }
  }, [data, c])
  const sim = useMemo(() => base4d && montarSimulacao4D({ real: modo4d === 'real', tarefas: base4d.projeto.tarefas, elementos: data.modelo.elementos, pavimentos: data.modelo.pavimentos, hoje, ...base4d }), [base4d, modo4d, hoje])
  const iSim = sim?.instantes.length ? Math.min(idx ?? indiceDaData(sim.instantes, hoje), sim.instantes.length - 1) : 0
  const tSim = sim?.instantes[iSim]?.t ?? 0
  const no4d = aba === '4d' && sim?.instantes.length > 0
  useEffect(() => {
    if (!tocando || !sim?.instantes.length) return undefined
    const passo = setInterval(() => setIdx((i) => proximoInstante(sim.instantes, i ?? 0, vel)), 150) // só a tela anda; não consulta nada
    return () => clearInterval(passo)
  }, [tocando, vel, sim])
  useEffect(() => { if (tocando && sim && iSim >= sim.instantes.length - 1) setTocando(false) }, [iSim, tocando, sim])
  const escolhido = c.itens.find((x) => x.id === aberto) ?? null
  const noCaro = aba === 'carometro'
  const daPessoa = noCaro ? c.equipe.find((a) => a.funcionarioId === pessoa) ?? null : null
  const vista = andar ?? (noCaro ? '' : andarDaObra(c.itens, data.modelo.pavimentos, (g) => (c.porGuid[g]?.tipo === 'fundacao' ? null : c.porGuid[g]?.pavimentoId), escolhido)) ?? ''
  const peca = c.porId[sel] ?? null
  const blocoTocado = peca?.guid && c.itemDe[peca.guid]?.blocos.find((b) => b.guid === peca.guid)
  const itemDaPeca = peca?.guid ? c.itemDe[peca.guid] ?? null : null

  function abrir(item) {
    const novo = aberto === item.id ? null : item.id
    setAberto(novo)
    setSel(null)
    setAndar(null)
  }
  // Tocar na peça abre a concretagem dela na lista.
  function tocar(id) {
    const novo = id ? parteDoToque(id, sel, viz.current?.partes ?? {}) : null
    const item = novo && c.itemDe[c.porId[novo]?.guid]
    setSel(novo)
    if (noCaro) return setPessoa(c.equipe.find((a) => a.guids.includes(c.porId[novo]?.guid))?.funcionarioId ?? null)
    if (!item) return
    setAberto(item.id)
    setTimeout(() => document.getElementById(`prog-${item.id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60)
  }
  const aoTocar = useRef(tocar)
  useEffect(() => { aoTocar.current = tocar })

  useEffect(() => {
    let vivo = true
    import('../components/visualizador3d.js')
      .then(({ criarVisualizador }) => criarVisualizador(area.current, {
        arquivos: data.texto,
        corDe: (id) => (c.porId[id] ? CORES_TIPO[c.porId[id].tipo] ?? COR_SEM_TIPO : null),
        transparente: (id) => c.porId[id]?.tipo === 'janela',
        corSelecao: '#FFFFFF',
        aoSelecionar: (id) => aoTocar.current(id),
      }))
      .then((v) => {
        if (!vivo) return v.destruir()
        v.cortes(cortesDoModelo(data.modelo.elementos))
        v.modoFantasma(true)
        viz.current = envolverDesenho(v, data.modelo.elementos)
        setEstado('pronto')
      })
      .catch((e) => { if (vivo) { setMotivo(String(e?.message ?? e ?? '').slice(0, 160)); setEstado('erro') } })
    return () => { vivo = false; viz.current?.destruir(); viz.current = null }
  }, [])

  useEffect(() => {
    if (no4d) return viz.current?.pintar((id) => sim.estilo(id, tSim))
    // Carômetro: a região de cada um na cor dele e o resto apagado; com alguém escolhido, só a região dele acende.
    if (noCaro) {
      return viz.current?.pintar((id) => {
        const g = c.porId[id]?.guid
        if (daPessoa) return daPessoa.guids.includes(g) ? { cor: daPessoa.cor, opacidade: 1 } : FANTASMA
        return c.regiao[g] ? { cor: c.regiao[g].cor, opacidade: 1 } : FANTASMA
      })
    }
    // Escolhida na lista: as peças a concretar ficam em laranja (pedido do dono, 21/12).
    const doEscolhido = escolhido && new Set(escolhido.pecas)
    viz.current?.pintar((id) => {
      const g = c.porId[id]?.guid
      const item = g && c.itemDe[g]
      if (doEscolhido) return doEscolhido.has(g) ? { cor: SITUACOES_PROGRAMACAO[escolhido.situacao === 'programada' ? 'andamento' : escolhido.situacao].cor, opacidade: 1 } : FANTASMA
      return item ? { cor: SITUACOES_PROGRAMACAO[item.situacao].cor, opacidade: 1 } : vista ? FORA : FANTASMA
    })
  }, [estado, aberto, vista, c, no4d, sim, tSim, noCaro, daPessoa])
  useEffect(() => {
    const andares = no4d ? null : pavimentosNaVista(data.modelo.pavimentos, vista, 'ate') // no 4D, o prédio inteiro
    viz.current?.definirVisiveis((id) => !c.soDesenho.has(id) && (!andares || andares.has(c.porId[id]?.pavimentoId) || c.porId[id]?.tipo === 'fundacao'))
  }, [estado, vista, c, no4d])
  useEffect(() => { viz.current?.selecionar(sel) }, [estado, sel])
  // Tocar no rosto escolhe a pessoa (só no Carômetro; aqui ninguém muda de lugar)
  useEffect(() => { viz.current?.modoRostos?.(noCaro ? (id) => { setSel(null); setPessoa(id) } : null) }, [estado, noCaro])
  // Os alfinetes da equipe, no acompanhamento e no Carômetro e só nos andares mostrados
  useEffect(() => {
    const v = viz.current
    if (!v?.alfinetes) return
    const andares = no4d ? null : pavimentosNaVista(data.modelo.pavimentos, vista, 'ate')
    const centro = (g) => { const e = c.porGuid[g]; return e && (!andares || andares.has(e.pavimentoId)) ? v.centroDe(String(e.id).split('~')[0]) : null }
    v.alfinetes(no4d ? [] : alfinetes(c.equipe, centro))
  }, [estado, c, vista, no4d])
  // A câmera só se ajusta quando muda o andar mostrado (ou a aba): escolher concretagem ou peça não dá zoom (pedido do dono, 21/12).
  useEffect(() => { if (!sel) viz.current?.enquadrar() }, [estado, vista, no4d])

  const r = c.resumo
  return (
    <>
      {!noCaro && <ul className="acomp-resumo">
        <li><small>Próxima concretagem</small><b>{r.proxima ? `${formatarData(r.proxima.data)}${r.proxima.inicio ? ` às ${r.proxima.inicio}` : ''}` : '—'}</b><span>{r.proxima ? `${r.quando} · ${r.proxima.nome}` : 'nenhuma programada'}</span></li>
        <li><small>Em andamento</small><b>{r.andamento}</b><span>{r.andamento === 1 ? 'concretagem' : 'concretagens'}</span></li>
        <li><small>Concluídas</small><b>{r.concluidas} de {r.total}</b><span>concretagens do plano</span></li>
        <li><small>Concreto lançado</small><b>{m3(r.lancado)}</b><span>de {m3(r.volume)} do IFC, no plano</span></li>
      </ul>}
      <div className="acomp-abas" role="tablist">
        {[['execucao', 'Acompanhamento da execução'], ['carometro', 'Carômetro'], ['4d', 'Interação 4D']].map(([k, nome]) => (
          <button key={k} role="tab" aria-selected={aba === k} onClick={() => { setAba(k); setTocando(false); setSel(null); setAndar(null); setPessoa(null) }}>{nome}</button>
        ))}
      </div>
      <div className="acomp-grade">
        <section className="acomp-3d" aria-label="Modelo 3D da obra">
          {aba !== '4d' && <div className="acomp-barra">
            <label className="acomp-andar"><span>Mostrando até</span>
              <select className="campo-select" value={vista} onChange={(e) => { setAndar(e.target.value); setAberto(null); setSel(null) }}>
                <option value="">Prédio inteiro</option>
                {pavimentosEmOrdem(data.modelo.pavimentos).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            </label>
            {!noCaro && (aberto || andar !== null || sel) && <button className="o3d-ferr" onClick={() => { setAberto(null); setAndar(null); setSel(null) }}>Voltar ao andar da obra</button>}
          </div>}
          {no4d && <p className="acomp-data4d" role="status">{rotuloDoInstante(tSim, sim.instantes[iSim]?.hora)}</p>}
          {estado === 'pronto' && <div className="acomp-barra"><RealidadeAumentada obter={() => viz.current} /></div>}
          <div className="visor-3d" ref={area}>
            {estado === 'montando' && <p className="visor-msg" role="status">Montando o modelo 3D…</p>}
            {estado === 'erro' && <p className="visor-msg erro-tela" role="alert">Não deu para desenhar o modelo neste aparelho. A programação continua ao lado.{!data.texto?.every((a) => a.leve) && ' Abra o Infinity 4D-5D no computador uma vez: ele prepara uma versão leve do 3D para o celular.'}{motivo && <small className="sub"> Detalhe: {motivo}</small>}</p>}
            {daPessoa && (
              <div className="acomp-peca" role="status">
                <b>{daPessoa.funcionario.nome}</b>
                <span>{daPessoa.funcionario.funcao}</span>
                <span>{ondeEsta(daPessoa, c)}</span>
              </div>
            )}
            {peca && !daPessoa && (
              <div className="acomp-peca" role="status">
                <b>{TIPOS[peca.tipo]?.nome ?? 'Elemento'} · {peca.nome || 'sem nome'}</b>
                <span>{[c.nomePav[peca.pavimentoId], peca.guid && c.volumeDe(peca.guid) != null && m3(c.volumeDe(peca.guid)), peca.guid && c.classeDe(peca.guid)].filter(Boolean).join(' · ')}</span>
                <span>{itemDaPeca ? `${itemDaPeca.nome}: ${SITUACOES_PROGRAMACAO[itemDaPeca.situacao].nome.toLowerCase()}${itemDaPeca.data ? `, ${formatarData(itemDaPeca.data)}` : ''}` : 'Fora da programação de concretagem'}</span>
                {blocoTocado && <span><b>Lançado {m3(blocoTocado.lancado)}</b>{blocoTocado.projeto != null && ` de ${m3(blocoTocado.projeto)} do IFC`}</span>}
              </div>
            )}
          </div>
          {no4d ? <ul className="acomp-legenda" aria-label="Cores do 3D">{(sim.real ? LEGENDA_REAL : LEGENDA_PLANO).map(([cor, nome]) => <li key={nome}><i style={{ background: cor }} />{nome}</li>)}</ul> : noCaro ? <p className="sub">Cada pessoa tem uma cor: a do rosto e a do lugar onde ela está trabalhando.</p> : <ul className="acomp-legenda" aria-label="Cores do 3D">
            {Object.entries(SITUACOES_PROGRAMACAO).map(([k, s]) => <li key={k}><i style={{ background: s.cor }} />{s.nome}</li>)}
            <li><i className="acomp-fora" />Fora da programação</li>
          </ul>}
        </section>
        {noCaro && <OndeEstaCadaUm c={c} pessoa={daPessoa?.funcionarioId} escolher={(id) => {
          setSel(null)
          setAndar(null)
          setPessoa(id)
          if (id) area.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }) // no celular a lista fica embaixo do 3D
        }} />}
        {aba === '4d' && (
          <section className="acomp-lista" aria-label="Interação 4D">
            <h2>Interação 4D</h2>
            {!sim ? <p className="sub">O engenheiro ainda não carregou o cronograma da obra. Quando carregar, o prédio aparece aqui sendo construído no tempo.</p> : <>
              <div className="acomp-modos" role="group" aria-label="O que mostrar">
                <button aria-pressed={modo4d === 'plano'} onClick={() => { setModo4d('plano'); setIdx(null); setTocando(false) }}>Planejado</button>
                <button aria-pressed={modo4d === 'real'} onClick={() => { setModo4d('real'); setIdx(null); setTocando(false) }}>Executado</button>
              </div>
              <p className="sub">{sim.real ? 'Como a obra foi feita, pelo que o engenheiro marcou: cada peça aparece no dia em que começou e fica verde no dia em que terminou.' : 'Onde a obra deveria estar em cada data, pelo cronograma: verde o que já foi executado, vermelho o que passou do prazo, cor de concreto o que está dentro do prazo.'}</p>
              {!sim.instantes.length ? <p className="sub">{sim.real ? 'Ainda não há peça marcada como executada.' : 'O cronograma ainda não tem tarefas com datas.'}</p> : <>
                <p className="acomp-data4d grande">{rotuloDoInstante(tSim, sim.instantes[iSim]?.hora)}</p>
                <input className="acomp-regua" type="range" min={0} max={sim.instantes.length - 1} value={iSim} aria-label="Data" onChange={(e) => { setTocando(false); setIdx(Number(e.target.value)) }} />
                <div className="acomp-controles">
                  <button className="btn" onClick={() => { if (!tocando && iSim >= sim.instantes.length - 1) setIdx(0); setTocando(!tocando) }}>{tocando ? '❚❚ Pausar' : '▶ Tocar'}</button>
                  <button className="btn leve" onClick={() => { setTocando(false); setIdx(null) }}>Hoje</button>
                  <label className="acomp-andar"><span>Velocidade</span>
                    <select className="campo-select" value={vel} onChange={(e) => setVel(Number(e.target.value))}>
                      <option value={1}>passo a passo</option><option value={7}>7 dias</option><option value={30}>30 dias</option>
                    </select>
                  </label>
                </div>
              </>}
            </>}
          </section>
        )}
        {aba === 'execucao' && <section className="acomp-lista" aria-label="Programação das concretagens">
          <h2>Programação das concretagens</h2>
          {!c.itens.length && <p className="sub">O engenheiro ainda não programou nenhuma concretagem. Quando programar, ela aparece aqui com a data e as peças no 3D.</p>}
          {c.blocos.map((b) => (
            <div key={b.id}>
              <p className="rotulo">{b.nome} · {b.itens.length}</p>
              {b.itens.map((x) => <Item key={x.id} item={x} aberto={aberto === x.id} abrir={() => abrir(x)} tocarBloco={(g) => { setAberto(x.id); setSel(c.porGuid[g]?.id ?? null) }} sel={peca?.guid} hoje={hoje} c={c} />)}
            </div>
          ))}
        </section>}
      </div>
    </>
  )
}

// "Laje L2 · 2º Pavimento · bloco 1 de 3": o lugar da pessoa em palavras.
function ondeEsta(a, c) {
  const pecas = a.guids.map((g) => c.porGuid[g]).filter(Boolean)
  const nome = pecas[0] && (pecas[0].nome || TIPOS[pecas[0].tipo]?.nome || 'Elemento')
  return [
    nome ? `${nome}${pecas.length > 1 ? ` e mais ${pecas.length - 1}` : ''}` : 'Ponto marcado no 3D',
    [...new Set(pecas.map((e) => c.nomePav[e.pavimentoId]).filter(Boolean))].join(', '),
    a.bloco && `bloco ${a.bloco.n} de ${a.bloco.de}`,
  ].filter(Boolean).join(' · ')
}

// Carômetro de quem acompanha (pedido do dono, 29/12): só para ver. Tocar na pessoa mostra o lugar dela no 3D.
function OndeEstaCadaUm({ c, pessoa, escolher }) {
  const n = c.equipe.length
  return (
    <section className="acomp-lista" aria-label="Onde está cada funcionário">
      <h2>Onde está cada funcionário</h2>
      {!n ? <p className="sub">Ninguém está alocado na obra agora. Quando o engenheiro colocar a equipe no lugar, cada pessoa aparece aqui e no 3D.</p> : <>
        <p className="sub">{n === 1 ? '1 pessoa na obra' : `${n} pessoas na obra`}. Toque no nome ou no rosto para ver o lugar. {pessoa && <button className="link" onClick={() => escolher(null)}>Ver todos</button>}</p>
        <ul className="caro-resumo">{c.porAndar.map((x) => <li key={x.andar}><b>{x.nomes.length}</b><span>{x.andar}</span></li>)}</ul>
        <ul className="acomp-pessoas">
          {[...c.equipe].sort((a, b) => a.funcionario.nome.localeCompare(b.funcionario.nome, 'pt-BR')).map((a) => (
            <li key={a.funcionarioId}>
              <button aria-pressed={pessoa === a.funcionarioId} onClick={() => escolher(pessoa === a.funcionarioId ? null : a.funcionarioId)}>
                {a.funcionario.foto
                  ? <img className="caro-rosto" src={a.funcionario.foto} alt="" crossOrigin="anonymous" style={{ borderColor: a.cor }} />
                  : <span className="caro-rosto" style={{ color: a.cor, borderColor: a.cor }} aria-hidden="true">{iniciais(a.funcionario.nome)}</span>}
                <span className="caro-nome"><b>{a.funcionario.nome}</b><small>{[a.funcionario.funcao, a.atividade].filter(Boolean).join(' · ')}</small><small className="caro-onde">{ondeEsta(a, c)}</small></span>
              </button>
            </li>
          ))}
        </ul>
      </>}
    </section>
  )
}

const LEGENDA_PLANO = [[CORES_4D.concluida, 'Executada'], [CORES_4D.atrasada, 'Passou do prazo'], [COR_CONCRETO, 'Dentro do prazo']]
const LEGENDA_REAL = [[CORES_4D.concluida, 'Pronta'], [COR_CONCRETO, 'Em construção']]

// Horários de cada caminhão; na concretagem em andamento ficam à vista sem precisar abrir.
const HORARIOS = [['usina', 'Saiu da usina'], ['chegada', 'Chegou na obra'], ['inicio', 'Início da descarga'], ['fim', 'Fim da descarga']]
const DURACAO = { chegada: 'de viagem', inicio: 'de espera', fim: 'de descarga' }
function Caminhoes({ lista, nomeDe }) {
  return (
    <ul className="acomp-caminhoes" aria-label="Horários dos caminhões">
      {lista.map((k, i) => (
        <li key={k.id}>
          <p><b>{i + 1}º caminhão{k.numero ? ` · nº ${k.numero}` : ''}</b><span>{[k.m3 != null && `${m3(k.m3)} no caminhão`, k.situacao].filter(Boolean).join(' · ')}{k.desde && <> há <Cronometro desde={k.desde} /></>}</span></p>
          <dl>{HORARIOS.map(([c, nome]) => <div key={c}><dt>{nome}</dt><dd>{k[c] ?? '—'}{k[c] && k.min[c] != null && <small>{textoMinutos(k.min[c])} {DURACAO[c]}</small>}</dd></div>)}</dl>
          {k.desdeUsina && <p className="acomp-onde"><span>Desde a saída da usina</span><Cronometro desde={k.desdeUsina} /></p>}
          {/* o volume que vai saindo do caminhão para os elementos, atualizado a cada lançamento (pedido do dono, 22/12) */}
          {k.m3 > 0 && (k.lancado > 0 || k.situacao === 'descarregando') && <div className="acomp-despejo">
            <p><span>Lançado <b>{m3(k.lancado)}</b> de {m3(k.m3)}</span><span>resta {m3(Math.max(0, Math.round((k.m3 - k.lancado) * 1000) / 1000))}</span></p>
            <i className="acomp-progresso"><i style={{ width: `${Math.min(100, Math.round((k.lancado / k.m3) * 100))}%` }} /></i>
          </div>}
          {(k.lancado > 0 || k.total != null) && <p className="acomp-onde"><span>{[k.lancado > 0 && `em ${k.onde.map(nomeDe).join(', ')}`, k.total != null && `${textoMinutos(k.total)} da usina ao fim da descarga`].filter(Boolean).join(' · ')}</span></p>}
        </li>
      ))}
    </ul>
  )
}

// Volume do IFC, solicitado e lançado, no total e bloco a bloco (pedido do dono, 21/12). Tocar no bloco mostra ele no 3D.
function Volumes({ item: x, nomeDe, tocarBloco, sel }) {
  return (
    <div className="acomp-volumes">
      <dl>
        <div><dt>Volume do IFC</dt><dd>{m3(x.volume)}</dd></div>
        <div><dt>Solicitado</dt><dd>{x.solicitado != null ? m3(x.solicitado) : '—'}</dd></div>
        <div><dt>Lançado</dt><dd>{m3(x.lancado)}</dd></div>
      </dl>
      <ul aria-label="Volume em cada bloco">
        {x.blocos.map((b) => (
          <li key={b.guid}><button aria-pressed={sel === b.guid} onClick={() => tocarBloco(b.guid)}>
            <span><b>{nomeDe(b.guid)}</b><span>{m3(b.lancado)}{b.projeto != null && ` de ${m3(b.projeto)}`}</span></span>
            <i className="acomp-progresso"><i style={{ width: `${b.pct}%` }} /></i>
          </button></li>
        ))}
      </ul>
    </div>
  )
}

function Item({ item: x, aberto, abrir, tocarBloco, sel, hoje, c }) {
  const nomeDe = (g) => c.porGuid[g]?.nome || TIPOS[c.porGuid[g]?.tipo]?.nome || 'Bloco'
  const detalhar = aberto || x.situacao === 'andamento'
  const s = SITUACOES_PROGRAMACAO[x.situacao]
  const andares = [...new Set(x.pecas.map((g) => c.nomePav[c.porGuid[g]?.pavimentoId]).filter(Boolean))]
  const porTipo = {}
  for (const g of x.pecas) { const t = TIPOS[c.porGuid[g]?.tipo]?.nome ?? 'Outros'; porTipo[t] = (porTipo[t] ?? 0) + 1 }
  return (
    <article className="acomp-item" id={`prog-${x.id}`} style={{ '--cor': s.cor }} data-aberto={aberto || undefined}>
      <button aria-expanded={aberto} onClick={abrir}>
        <span className="acomp-dia">{x.data ? <><b>{formatarData(x.data)}</b><small>{nomeDoDia(x.data)}</small></> : <small>sem data</small>}</span>
        <span className="acomp-texto">
          <b>{x.nome}{x.numero ? ` · nº ${x.numero}` : ''}</b>
          <small>{[x.data && x.situacao === 'programada' && quandoSera(x.data, hoje), x.inicio && `início ${x.inicio}`, andares.join(', '), m3(x.volume)].filter(Boolean).join(' · ')}</small>
          {x.lancado > 0 && <><i className="acomp-progresso"><i style={{ width: `${x.pct}%` }} /></i><small>{m3(x.lancado)} lançados de {m3(x.volume)} · {x.pct}%</small></>}
        </span>
        <span className="acomp-selo">{s.nome}</span>
      </button>
      {x.cronometro && <p className="acomp-tempo"><span>Concretagem em andamento há</span><Cronometro desde={x.cronometro} /><small>desde as {x.cronometro}</small></p>}
      {x.duracao != null && <p className="acomp-tempo"><span>Tempo de concretagem</span><b>{textoMinutos(x.duracao)}</b></p>}
      <EquipeNaConcretagem equipe={c.equipe.filter((a) => a.origem === x.id)} nomeDe={nomeDe} />
      {detalhar && x.pecas.length > 0 && <Volumes item={x} nomeDe={nomeDe} tocarBloco={tocarBloco} sel={sel} />}
      {detalhar && x.caminhoes.length > 0 && <Caminhoes lista={x.caminhoes} nomeDe={nomeDe} />}
      {aberto && x.situacao === 'programada' && !x.caminhoes.length && <p className="acomp-aviso">Os caminhões aparecem aqui, com os horários, quando o primeiro sair da usina.</p>}
      {aberto && (
        <dl>
          <div><dt>Peças</dt><dd>{Object.entries(porTipo).map(([t, n]) => `${t}: ${n}`).join(' · ') || 'ainda não escolhidas'}</dd></div>
          {x.classes.length > 0 && <div><dt>Concreto do projeto</dt><dd>{x.classes.join(', ')}</dd></div>}
          {x.terminouEm && <div><dt>Terminou em</dt><dd>{formatarData(x.terminouEm)}{x.fim ? ` às ${x.fim}` : ''}</dd></div>}
          {x.motivo && <div><dt>Por que não aconteceu</dt><dd>{x.motivo}</dd></div>}
          {x.remarcadaDe && <div><dt>Remarcada</dt><dd>era para {formatarData(x.remarcadaDe)}</dd></div>}
        </dl>
      )}
    </article>
  )
}

// Quem está trabalhando na concretagem agora e em que bloco (a equipe passa para o próximo quando o bloco recebe todo o concreto).
function EquipeNaConcretagem({ equipe, nomeDe }) {
  if (!equipe.length) return null
  const porBloco = {}
  for (const a of equipe) (porBloco[a.guids[0]] ??= { bloco: a.bloco, nomes: [] }).nomes.push(a.funcionario.nome)
  return Object.entries(porBloco).map(([g, b]) => (
    <p key={g} className="acomp-equipe"><b>Equipe no {nomeDe(g)}</b>{b.bloco && <small> · bloco {b.bloco.n} de {b.bloco.de}</small>}<span>{b.nomes.join(', ')}</span></p>
  ))
}
