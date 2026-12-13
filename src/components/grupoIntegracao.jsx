import { useMemo, useState } from 'react'
import { formatarDataCompleta } from '../lib/datas.js'
import { planejarMudanca, textoDoResumo } from '../lib/grupoIntegracao.js'
import { Folha } from './index.jsx'

const NA_TELA = 150 // linhas da lista desenhadas por vez: grupo com milhares de peças não trava a tela
const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const ACOES = { datas: 'Alterar datas', mover: 'Mudar de tarefa', duplicar: 'Duplicar vínculo', desvincular: 'Desvincular' }
const elementosTxt = (n) => `${n} ${n === 1 ? 'elemento' : 'elementos'}`

// Painel "Elementos integrados juntos": a tarefa da peça tocada, todos os elementos dela e as mudanças em massa.
// itens: [{ guid, id, nome, categoria, pavimento, trecho, qtd }]; fora: Set de guids desmarcados (também pelo Ctrl + clique no 3D).
export function GrupoDeIntegracao({ tarefas, uid, trocarTarefa, itens, fora, mudarFora, total, acao, abrirAcao, contexto, aplicar, destacado, destacar, piscando, fechar }) {
  const [filtros, setFiltros] = useState({ pavimento: '', categoria: '', trecho: '' })
  const [quantos, setQuantos] = useState(NA_TELA)
  const tarefa = tarefas.find((t) => t.uid === uid)
  const opcoes = (campo) => [...new Set(itens.map((x) => x[campo]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }))
  const passa = (f) => (x) => Object.entries(f).every(([c, v]) => !v || x[c] === v)
  const naLista = itens.filter(passa(filtros))
  const marcados = itens.filter((x) => !fora.has(x.guid))
  const todosDaLista = naLista.length > 0 && naLista.every((x) => !fora.has(x.guid))
  // Escolher um filtro marca só o que passa nele: nada fica marcado fora da vista.
  function filtrar(campo, valor) {
    const f = { ...filtros, [campo]: valor }
    setFiltros(f); setQuantos(NA_TELA)
    mudarFora(new Set(itens.filter((x) => !passa(f)(x)).map((x) => x.guid)))
  }
  const alternar = (lista, marcar) => { const n = new Set(fora); for (const x of lista) if (marcar) n.delete(x.guid); else n.add(x.guid); mudarFora(n) }
  const filtro = (campo, rotulo) => {
    const lista = opcoes(campo)
    if (lista.length < 2) return null
    return <label className="gv-campo">{rotulo}<select value={filtros[campo]} onChange={(e) => filtrar(campo, e.target.value)}><option value="">Todos</option>{lista.map((v) => <option key={v}>{v}</option>)}</select></label>
  }
  return (
    <section className="cartao gi" id="grupo-integracao" aria-label="Elementos integrados juntos">
      <div className="gi-topo">
        <h3>Elementos integrados juntos</h3>
        <span>
          {!destacado && <button className="link" onClick={destacar}>Destacar o grupo no 3D</button>}
          <button className="link" onClick={fechar}>Fechar</button>
        </span>
      </div>
      {tarefas.length > 1 && (
        <div className="gi-abas" role="tablist" aria-label="Tarefas deste elemento">
          {tarefas.map((t) => <button key={t.uid} role="tab" aria-selected={t.uid === uid} onClick={() => trocarTarefa(t.uid)}>{t.eap ?? t.estrutura} {t.nome}</button>)}
        </div>
      )}
      <p className={`gi-tarefa${piscando ? ' gat-pisca' : ''}`}><span className="gat-codigo">{tarefa.eap ?? tarefa.estrutura}</span> <b>{tarefa.nome}</b> <span>{formatarDataCompleta(tarefa.inicio)} a {formatarDataCompleta(tarefa.fim)} · {tarefa.pct}%</span></p>
      <p className="gi-total"><b>{elementosTxt(itens.length)} nesta tarefa</b>{total ? ` · ${total}` : ''}{fora.size > 0 ? ` · ${marcados.length} marcados` : ''}</p>
      <div className="gi-filtros">{filtro('pavimento', 'Pavimento')}{filtro('categoria', 'Categoria')}{filtro('trecho', 'Trecho')}</div>
      <label className="marcar-linha"><input type="checkbox" checked={todosDaLista} onChange={() => alternar(naLista, !todosDaLista)} /><b>Marcar todos{naLista.length < itens.length ? ` (${naLista.length} do filtro)` : ''}</b></label>
      <div className="gi-lista" role="group" aria-label="Elementos da tarefa">
        {naLista.slice(0, quantos).map((x) => (
          <label key={x.guid} className={fora.has(x.guid) ? 'gi-fora' : ''}>
            <input type="checkbox" checked={!fora.has(x.guid)} onChange={() => alternar([x], fora.has(x.guid))} />
            <span><b>{x.nome}</b><small>{[x.categoria, x.pavimento, x.trecho && `trecho ${x.trecho}`].filter(Boolean).join(' · ')}</small></span><span className="gi-qtd">{x.qtd}</span>
          </label>
        ))}
        {naLista.length > quantos && <button className="link" onClick={() => setQuantos(quantos + NA_TELA)}>Mostrar mais ({naLista.length - quantos})</button>}
      </div>
      <ul className="gat-legenda gi-legenda"><li><span style={{ background: '#00D1FF' }} />marcados</li><li><span style={{ background: '#FFD60A' }} />desmarcados</li><li><span style={{ background: '#fff' }} />o que você tocou</li><li>Ctrl + clique no 3D marca e desmarca</li></ul>
      <div className="gi-acoes" role="toolbar" aria-label="Ações em massa">
        {Object.entries(ACOES).map(([id, nome]) => <button key={id} className={`btn${id === 'datas' ? '' : ' leve'}`} disabled={!marcados.length} onClick={() => abrirAcao(id)}>{nome}</button>)}
      </div>
      {acao && <JanelaDaAcao key={`${acao}-${uid}`} tipo={acao} tarefa={tarefa} marcados={marcados} todos={marcados.length === itens.length} contexto={contexto} aplicar={aplicar} fechar={() => abrirAcao(null)} trocar={abrirAcao} />}
    </section>
  )
}

// Preparar e conferir a mudança: o resumo é o mesmo plano que vai ser gravado.
function JanelaDaAcao({ tipo, tarefa, marcados, todos, contexto, aplicar, fechar, trocar }) {
  const [real, setReal] = useState(false)
  const [modo, setModo] = useState('dias')
  const [dias, setDias] = useState('')
  const [inicio, setInicio] = useState(tarefa.inicio ?? '')
  const [fim, setFim] = useState(tarefa.fim ?? '')
  const [sucessoras, setSucessoras] = useState(true)
  const [busca, setBusca] = useState('')
  // As tarefas em que os marcados já estão aparecem em cima, marcadas: desmarcar tira, marcar outra põe.
  const atuais = useMemo(() => {
    const ids = new Set(marcados.map((x) => x.id))
    return contexto.ligacoes.map((l) => ({ uid: l.uid, n: l.pecas.filter((id) => ids.has(id)).length })).filter((x) => x.n > 0)
  }, [contexto.ligacoes, marcados])
  const ehAtual = (uid) => atuais.some((x) => x.uid === uid)
  const [tirar, setTirar] = useState([])
  const [por, setPor] = useState([])
  const alternarAtual = (uid) => setTirar(tirar.includes(uid) ? tirar.filter((u) => u !== uid) : [...tirar, uid])
  const alternarNova = (uid) => setPor(por.includes(uid) ? por.filter((u) => u !== uid) : [...por, uid])
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(null)
  const acao = {
    tipo, uid: tarefa.uid, guids: marcados.map((x) => x.guid),
    ...(tipo === 'datas' ? { real, sucessoras, ...(modo === 'dias' ? { dias: dias.trim() === '' ? 0 : Number(dias.replace(',', '.')) } : { inicio, fim }) } : {}),
    ...(tipo === 'mover' ? { tirar, por } : tipo === 'duplicar' ? { por } : {}),
  }
  const chave = JSON.stringify([acao, contexto.versao])
  const pronto = tipo === 'datas' ? (modo === 'dias' ? dias.trim() !== '' && dias.trim() !== '-' : true) : tipo === 'desvincular' || por.length > 0 || tirar.length > 0
  const plano = useMemo(() => (pronto ? planejarMudanca({ ...contexto, acao }) : null), [chave, pronto])
  const termo = semAcento(busca.trim())
  const achadas = termo || tipo !== 'datas' ? contexto.cronograma.projeto.tarefas.filter((t) => (!termo || semAcento(`${t.eap ?? t.estrutura} ${t.acima.join(' ')} ${t.nome}`).includes(termo))) : []
  const tarefaDe = (uid) => contexto.cronograma.projeto.tarefas.find((t) => t.uid === uid)
  // A lista é o cronograma inteiro, na ordem do arquivo: resumo é título e marco não recebe peça.
  const itemDoCronograma = (t) => {
    const recuo = { paddingLeft: 10 + t.acima.length * 12 }
    if (t.resumo || t.marco) return <p key={t.uid} className="gi-titulo" style={recuo}>{t.eap ?? t.estrutura} {t.nome}{t.marco && !t.resumo ? ' (marco: não recebe peças)' : ''}</p>
    if (ehAtual(t.uid)) return linhaDaTarefa(t, !tirar.includes(t.uid), () => alternarAtual(t.uid), tipo === 'duplicar', 'tarefa atual', recuo)
    return linhaDaTarefa(t, por.includes(t.uid), () => alternarNova(t.uid), false, null, recuo)
  }
  const linhaDaTarefa = (t, marcada, alternar, travada = false, nota = null, style) => (
    <label key={t.uid} style={style} className={marcada ? 'gi-marcada' : ''}><input type="checkbox" checked={marcada} disabled={travada} onChange={alternar} />
      <span><b>{t.eap ?? t.estrutura} {t.nome}</b><small>{[t.acima.join(' › '), t.inicio && `${formatarDataCompleta(t.inicio)} a ${formatarDataCompleta(t.fim)}`, nota].filter(Boolean).join(' · ')}</small></span></label>
  )
  async function confirmar() {
    setSalvando(true); setErro(null)
    const r = await aplicar(acao)
    if (r?.erro) { setErro(r.erro); setSalvando(false) }
  }
  const r = plano?.resumo
  return (
    <Folha titulo={`${ACOES[tipo]} · ${elementosTxt(marcados.length)}`} aoFechar={fechar}>
      <div className="gi-janela">
        {tipo === 'datas' && (
          <>
            <div className="segmentado" role="tablist" aria-label="Quais datas">
              <button role="tab" aria-selected={!real} onClick={() => { setReal(false); setInicio(tarefa.inicio ?? ''); setFim(tarefa.fim ?? '') }}>Previstas</button>
              <button role="tab" aria-selected={real} onClick={() => { setReal(true); setInicio(''); setFim('') }}>Reais (obra)</button>
            </div>
            {!real && !todos && (
              <fieldset className="gi-parte">
                <legend>Só parte dos elementos da tarefa está marcada. O que fazer?</legend>
                <label className="marcar-linha"><input type="radio" name="gi-parte" checked readOnly />Dividir a tarefa: os marcados vão para uma tarefa nova, com as novas datas</label>
                <label className="marcar-linha"><input type="radio" name="gi-parte" checked={false} onChange={() => trocar('mover')} />Mover os marcados para outra tarefa que já existe</label>
              </fieldset>
            )}
            <label className="marcar-linha"><input type="radio" name="gi-modo" checked={modo === 'dias'} onChange={() => setModo('dias')} />Deslocar em X dias</label>
            {modo === 'dias' && <label className="gv-campo gi-recuo">Dias corridos (use - para adiantar)<input type="number" step="1" value={dias} placeholder="ex.: 5" onChange={(e) => setDias(e.target.value)} /></label>}
            <label className="marcar-linha"><input type="radio" name="gi-modo" checked={modo === 'exatas'} onChange={() => setModo('exatas')} />Definir datas exatas</label>
            {modo === 'exatas' && (
              <div className="o3d-datas gi-recuo">
                <label className="gv-campo">Início<input type="date" value={inicio} max={real ? contexto.hoje : undefined} onChange={(e) => setInicio(e.target.value)} /></label>
                <label className="gv-campo">Término{real ? ' (vazio = em andamento)' : ''}<input type="date" value={fim} min={inicio} max={real ? contexto.hoje : undefined} onChange={(e) => setFim(e.target.value)} /></label>
              </div>
            )}
            {!real && <label className="marcar-linha"><input type="checkbox" checked={sucessoras} onChange={() => setSucessoras(!sucessoras)} />Empurrar as sucessoras quando for preciso</label>}
          </>
        )}
        {(tipo === 'mover' || tipo === 'duplicar') && (
          <>
            <p className="gi-passo"><b>{tipo === 'mover' ? '1 · Tarefa marcada agora' : 'Já estão em'}</b>{tipo === 'mover' && ' — desmarque a errada'}</p>
            <div className="gi-lista" role="group" aria-label="Tarefas atuais">
              {atuais.map(({ uid, n }) => linhaDaTarefa(tarefaDe(uid), !tirar.includes(uid), () => alternarAtual(uid), tipo === 'duplicar', n < marcados.length ? `${n} dos ${marcados.length} elementos` : null))}
            </div>
            <p className="gi-passo"><b>{tipo === 'mover' ? '2 · Marque a tarefa certa' : 'Marque a outra tarefa'}</b>{por.length > 0 && ` · ${por.length} ${por.length === 1 ? 'marcada' : 'marcadas'}`}</p>
            <input className="gi-busca" type="search" autoFocus aria-label="Buscar a tarefa por EDT ou nome" value={busca} placeholder="Buscar por EDT ou nome (ex.: 1.3 ou pilares)" onChange={(e) => setBusca(e.target.value)} />
            <div className="gi-lista gi-lista-alta" role="group" aria-label="Cronograma inteiro">
              {por.filter((u) => !achadas.some((t) => t.uid === u)).map((u) => linhaDaTarefa(tarefaDe(u), true, () => alternarNova(u)))}
              {achadas.map(itemDoCronograma)}
              {!achadas.length && <small className="sub">Nenhuma tarefa encontrada.</small>}
            </div>
          </>
        )}
        {plano?.erro && <p className="erro-campo" role="alert">{plano.erro}</p>}
        {r && (
          <div className="gi-resumo" role="status">
            <p><b>{textoDoResumo(tipo, r)}</b></p>
            {r.sucessoras.length > 0 && (
              <ul>{r.sucessoras.slice(0, 12).map((s) => <li key={s.uid}>{s.nome}: {s.antes} → <b>{s.depois}</b></li>)}{r.sucessoras.length > 12 && <li>e mais {r.sucessoras.length - 12}</li>}</ul>
            )}
            {r.avisos.slice(0, 5).map((a) => <p key={a} className="gi-aviso">⚠ {a}</p>)}
          </div>
        )}
        {erro && <p className="erro-campo" role="alert">{erro}</p>}
        <div className="gi-botoes">
          <button className="btn" disabled={!r || salvando} onClick={confirmar}>{salvando ? 'Salvando…' : 'Confirmar'}</button>
          <button className="btn leve" disabled={salvando} onClick={fechar}>Cancelar</button>
        </div>
      </div>
    </Folha>
  )
}

// Quem mudou, quando, como era e como ficou. O desfazer volta a última ação inteira.
export function HistoricoDoGrupo({ historico = [], podeDesfazer, desfazer }) {
  const [aberto, setAberto] = useState(false)
  if (!historico.length) return null
  const quando = (em) => `${formatarDataCompleta(em.slice(0, 10))} às ${em.slice(11, 16)}`
  return (
    <div className="gi-historico">
      <div className="gi-topo">
        <button className="link" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{aberto ? '▾' : '▸'} Histórico de mudanças em massa ({historico.length})</button>
        {podeDesfazer && <button className="btn leve" onClick={desfazer}>↶ Desfazer a última (Ctrl+Z)</button>}
      </div>
      {aberto && (
        <ol>{historico.map((h) => (
          <li key={h.id} className={h.desfeito ? 'gi-desfeito' : ''}>
            <small>{quando(h.em)} · {h.por}{h.desfeito ? ` · desfeito em ${quando(h.desfeito.em)} por ${h.desfeito.por}` : ''}</small>
            <b>{h.acao}</b><span>{h.texto}</span>
            {h.sucessoras.map((s) => <small key={s.nome + s.antes}>Sucessora {s.nome}: {s.antes} → {s.depois}</small>)}
          </li>
        ))}</ol>
      )}
    </div>
  )
}
