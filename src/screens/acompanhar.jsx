import { useEffect, useMemo, useRef, useState } from 'react'
import { Cronometro, Estados, Vazio, useCarregar } from '../components/index.jsx'
import { classeDaPeca } from '../lib/classeConcreto.js'
import { formatarData, hojeISO, nomeDoDia } from '../lib/datas.js'
import { umaPorVez } from '../lib/aoVivo.js'
import { textoMinutos } from '../lib/concretagem.js'
import { obterAcompanhamento, ouvirMudancas } from '../lib/dados.js'
import { cortesDoModelo, envolverDesenho, guidDaPeca, parteDoToque } from '../lib/divisaoPecas.js'
import { formatarNumero } from '../lib/formato.js'
import { volumeDeProjeto } from '../lib/lancamentoConcreto.js'
import { CORES_TIPO, COR_SEM_TIPO, pavimentosEmOrdem, pavimentosNaVista } from '../lib/modelo3d.js'
import { useObra } from '../lib/ObraContext.jsx'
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
  const [aberto, setAberto] = useState(null) // id da concretagem escolhida
  const [sel, setSel] = useState(null) // id da peça tocada
  const [andar, setAndar] = useState(null) // null = até o andar em que a obra está (o normal); '' = prédio inteiro; id = até o que a pessoa escolheu

  const c = useMemo(() => {
    const porId = Object.fromEntries(data.modelo.elementos.map((e) => [e.id, e]))
    const porGuid = Object.fromEntries(data.modelo.elementos.filter((e) => e.guid).map((e) => [e.guid, e]))
    const volumeDe = (g) => (porGuid[g] ? volumeDeProjeto(porGuid[g], data.pecasApp[g]?.medidas) : null)
    const classeDe = (g) => (porGuid[g] ? classeDaPeca(porGuid[g], data.modelo.parametros?.[porGuid[g].id], data.pecasApp[g]?.parametros ?? data.pecasApp[guidDaPeca(g)]?.parametros) : null)
    const itens = programacaoDasConcretagens(data.concretagens, { volumeDe, classeDe, hoje })
    return {
      porId, porGuid, volumeDe, classeDe, itens, blocos: blocosDaProgramacao(itens, hoje), resumo: resumoDaProgramacao(itens, hoje), itemDe: itemDasPecas(itens),
      nomePav: Object.fromEntries(data.modelo.pavimentos.map((p) => [p.id, p.nome])), soDesenho: new Set(data.modelo.soDesenho ?? []),
    }
  }, [data, hoje])
  const escolhido = c.itens.find((x) => x.id === aberto) ?? null
  const vista = andar ?? andarDaObra(c.itens, data.modelo.pavimentos, (g) => (c.porGuid[g]?.tipo === 'fundacao' ? null : c.porGuid[g]?.pavimentoId), escolhido) ?? ''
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
      .catch(() => { if (vivo) setEstado('erro') })
    return () => { vivo = false; viz.current?.destruir(); viz.current = null }
  }, [])

  useEffect(() => {
    // Escolhida na lista: as peças a concretar ficam em laranja (pedido do dono, 21/12).
    const doEscolhido = escolhido && new Set(escolhido.pecas)
    viz.current?.pintar((id) => {
      const g = c.porId[id]?.guid
      const item = g && c.itemDe[g]
      if (doEscolhido) return doEscolhido.has(g) ? { cor: SITUACOES_PROGRAMACAO[escolhido.situacao === 'programada' ? 'andamento' : escolhido.situacao].cor, opacidade: 1 } : FANTASMA
      return item ? { cor: SITUACOES_PROGRAMACAO[item.situacao].cor, opacidade: 1 } : vista ? FORA : FANTASMA
    })
  }, [estado, aberto, vista, c])
  useEffect(() => {
    const andares = pavimentosNaVista(data.modelo.pavimentos, vista, 'ate')
    viz.current?.definirVisiveis((id) => !c.soDesenho.has(id) && (!andares || andares.has(c.porId[id]?.pavimentoId) || c.porId[id]?.tipo === 'fundacao'))
  }, [estado, vista, c])
  useEffect(() => { viz.current?.selecionar(sel) }, [estado, sel])
  // A câmera só se ajusta quando muda o andar mostrado: escolher concretagem ou peça não dá zoom (pedido do dono, 21/12).
  useEffect(() => { if (!sel) viz.current?.enquadrar() }, [estado, vista])

  const r = c.resumo
  return (
    <>
      <ul className="acomp-resumo">
        <li><small>Próxima concretagem</small><b>{r.proxima ? `${formatarData(r.proxima.data)}${r.proxima.inicio ? ` às ${r.proxima.inicio}` : ''}` : '—'}</b><span>{r.proxima ? `${r.quando} · ${r.proxima.nome}` : 'nenhuma programada'}</span></li>
        <li><small>Em andamento</small><b>{r.andamento}</b><span>{r.andamento === 1 ? 'concretagem' : 'concretagens'}</span></li>
        <li><small>Concluídas</small><b>{r.concluidas} de {r.total}</b><span>concretagens do plano</span></li>
        <li><small>Concreto lançado</small><b>{m3(r.lancado)}</b><span>de {m3(r.volume)} do IFC, no plano</span></li>
      </ul>
      <div className="acomp-grade">
        <section className="acomp-3d" aria-label="Modelo 3D da obra">
          <div className="acomp-barra">
            <label className="acomp-andar"><span>Mostrando até</span>
              <select className="campo-select" value={vista} onChange={(e) => { setAndar(e.target.value); setAberto(null); setSel(null) }}>
                <option value="">Prédio inteiro</option>
                {pavimentosEmOrdem(data.modelo.pavimentos).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            </label>
            {(aberto || andar !== null || sel) && <button className="o3d-ferr" onClick={() => { setAberto(null); setAndar(null); setSel(null) }}>Voltar ao andar da obra</button>}
          </div>
          <div className="visor-3d" ref={area}>
            {estado === 'montando' && <p className="visor-msg" role="status">Montando o modelo 3D…</p>}
            {estado === 'erro' && <p className="visor-msg erro-tela" role="alert">Não deu para desenhar o modelo neste aparelho. A programação continua ao lado.</p>}
            {peca && (
              <div className="acomp-peca" role="status">
                <b>{TIPOS[peca.tipo]?.nome ?? 'Elemento'} · {peca.nome || 'sem nome'}</b>
                <span>{[c.nomePav[peca.pavimentoId], peca.guid && c.volumeDe(peca.guid) != null && m3(c.volumeDe(peca.guid)), peca.guid && c.classeDe(peca.guid)].filter(Boolean).join(' · ')}</span>
                <span>{itemDaPeca ? `${itemDaPeca.nome}: ${SITUACOES_PROGRAMACAO[itemDaPeca.situacao].nome.toLowerCase()}${itemDaPeca.data ? `, ${formatarData(itemDaPeca.data)}` : ''}` : 'Fora da programação de concretagem'}</span>
                {blocoTocado && <span><b>Lançado {m3(blocoTocado.lancado)}</b>{blocoTocado.projeto != null && ` de ${m3(blocoTocado.projeto)} do IFC`}</span>}
              </div>
            )}
          </div>
          <ul className="acomp-legenda" aria-label="Cores do 3D">
            {Object.entries(SITUACOES_PROGRAMACAO).map(([k, s]) => <li key={k}><i style={{ background: s.cor }} />{s.nome}</li>)}
            <li><i className="acomp-fora" />Fora da programação</li>
          </ul>
        </section>
        <section className="acomp-lista" aria-label="Programação das concretagens">
          <h2>Programação das concretagens</h2>
          {!c.itens.length && <p className="sub">O engenheiro ainda não programou nenhuma concretagem. Quando programar, ela aparece aqui com a data e as peças no 3D.</p>}
          {c.blocos.map((b) => (
            <div key={b.id}>
              <p className="rotulo">{b.nome} · {b.itens.length}</p>
              {b.itens.map((x) => <Item key={x.id} item={x} aberto={aberto === x.id} abrir={() => abrir(x)} tocarBloco={(g) => { setAberto(x.id); setSel(c.porGuid[g]?.id ?? null) }} sel={peca?.guid} hoje={hoje} c={c} />)}
            </div>
          ))}
        </section>
      </div>
    </>
  )
}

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
