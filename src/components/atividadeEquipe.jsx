import { useEffect, useRef, useState } from 'react'
import { formatarData } from '../lib/datas.js'
import { corDoFuncionario, iniciais } from '../lib/carometro.js'
import { lerFotosDeRosto } from './index.jsx'
import { SITUACOES_COLABORADOR, distribuicaoAgora, filtrarAtividades, horasDoPeriodo, minutosDaAtividade, momento, semTermino, situacaoDaAtividade, textoDoTempo, validarAtividade } from '../lib/atividadesEquipe.js'

// Atividades da equipe no Carômetro (pedido do dono, 29/12): a bandeja de fotos que se arrastam para o 3D, a aba lateral
// "Descrição da Atividade", o histórico e a distribuição. Regras em lib/atividadesEquipe.js; gravação em dados.js.

const NOME_SITUACAO = { ...Object.fromEntries(Object.entries(SITUACOES_COLABORADOR).map(([k, v]) => [k, v.nome])), programada: 'Programada' }
const corDa = (s) => SITUACOES_COLABORADOR[s]?.cor ?? '#9AA5A0'

// Foto (ou iniciais, na cor da pessoa: a mesma da região dela) num círculo com a borda na cor da situação, como no 3D.
export function Rosto({ f, situacao }) {
  const borda = corDa(situacao)
  return f.foto
    ? <img className="caro-rosto" src={f.foto} alt="" draggable="false" crossOrigin="anonymous" style={{ borderColor: borda }} />
    : <span className="caro-rosto" style={{ color: corDoFuncionario(f.id), borderColor: borda }} aria-hidden="true">{iniciais(f.nome)}</span>
}

// Arrastar um rosto com o mouse, o dedo ou a caneta (o arrastar do HTML não funciona no toque). O rosto anda com o dedo, em
// cima dele, com a ponta no lugar onde vai ficar. Sem andar é clique; Esc ou o navegador tomar o gesto (rolagem) desiste.
export function arrastarRosto(e, { f, situacao }, { soltar, clicar }) {
  const { pointerId, clientX: x0, clientY: y0 } = e
  let fantasma = null
  const alvo = document.querySelector('.visor-3d')
  function mover(ev) {
    if (ev.pointerId !== pointerId) return
    ev.stopPropagation()
    if (!fantasma) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return
      fantasma = document.createElement(f.foto ? 'img' : 'div')
      if (f.foto) { fantasma.crossOrigin = 'anonymous'; fantasma.src = f.foto; fantasma.alt = '' } else { fantasma.textContent = iniciais(f.nome); fantasma.style.color = corDoFuncionario(f.id) }
      fantasma.className = 'caro-rosto caro-fantasma'
      fantasma.style.borderColor = corDa(situacao)
      document.body.appendChild(fantasma)
      alvo?.classList.add('caro-alvo')
    }
    fantasma.style.left = `${ev.clientX}px`; fantasma.style.top = `${ev.clientY}px`
  }
  function fim() {
    fantasma?.remove()
    alvo?.classList.remove('caro-alvo')
    for (const [t, fn] of ouvintes) window.removeEventListener(t, fn, true)
  }
  function largar(ev) {
    if (ev.pointerId !== pointerId) return
    ev.stopPropagation()
    const andou = Boolean(fantasma)
    fim()
    if (!andou) return clicar(f.id)
    const q = alvo?.getBoundingClientRect() // pelo quadro, não pelo que está por cima: aviso, cubo e botões não recusam a foto
    const dentro = q && ev.clientX >= q.left && ev.clientX <= q.right && ev.clientY >= q.top && ev.clientY <= q.bottom
    soltar(f.id, ev, Boolean(dentro && !document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.caro-lateral, .caro-bandeja')))
  }
  const cancelar = (ev) => { if (ev.pointerId === pointerId) fim() }
  const tecla = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); fim() } }
  const semNativo = (ev) => ev.preventDefault() // com texto selecionado, o navegador começaria o arrastar dele e cancelaria este
  const ouvintes = [['pointermove', mover], ['pointerup', largar], ['pointercancel', cancelar], ['keydown', tecla], ['dragstart', semNativo], ['selectstart', semNativo]]
  for (const [t, fn] of ouvintes) window.addEventListener(t, fn, true)
}

// A bandeja, logo embaixo do 3D: arraste para a obra; tocar abre a atividade.
export function BandejaDeRostos({ funcionarios, situacaoDe, comLugar, soltar, abrir, marcandoDe, desistir, abrirFotos }) {
  if (!funcionarios.length) return null
  const ordem = [...funcionarios].sort((a, b) => comLugar.has(a.id) - comLugar.has(b.id))
  const conta = {}
  for (const f of funcionarios) { const s = situacaoDe[f.id]?.situacao ?? 'sem'; conta[s] = (conta[s] ?? 0) + 1 }
  return (
    <div className="caro-bandeja">
      {marcandoDe
        ? <p className="caro-dica" role="status">Toque no 3D onde <b>{marcandoDe}</b> está trabalhando. <button className="link" onClick={desistir}>Cancelar</button></p>
        : <p className="caro-dica">Arraste a foto para o lugar da obra. Toque nela para abrir a atividade. <button className="link" onClick={abrirFotos}>Fotos da equipe</button></p>}
      <ul className="caro-fila">
        {ordem.map((f) => {
          const s = situacaoDe[f.id]
          return (
            <li key={f.id}>
              <button className={comLugar.has(f.id) ? 'no-lugar' : ''} aria-label={`${f.nome}: ${NOME_SITUACAO[s?.situacao ?? 'sem']}${comLugar.has(f.id) ? ', no 3D' : ', sem lugar'}. Abrir a atividade`}
                onPointerDown={(e) => { if (e.button === 0) arrastarRosto(e, { f, situacao: s?.situacao ?? 'sem' }, { soltar, clicar: abrir }) }}
                onClick={(e) => { if (e.detail === 0) abrir(f.id) } /* só o teclado: o toque e o mouse já abriram ao soltar */}>
                <Rosto f={f} situacao={s?.situacao ?? 'sem'} />
                <small>{f.nome.split(/\s+/)[0]}</small>
              </button>
            </li>
          )
        })}
      </ul>
      <ul className="caro-legenda">
        {Object.entries(SITUACOES_COLABORADOR).map(([k, v]) => <li key={k}><i style={{ borderColor: v.cor }} />{v.nome}<b>{conta[k] ?? 0}</b></li>)}
      </ul>
    </div>
  )
}

// Aba lateral "Descrição da Atividade". Salva sozinho 1,2 s depois de digitar (e ao fechar); o botão Salvar conclui a edição.
// estado: situacaoDoColaborador(); dela: as atividades da pessoa; lugar: { local, frente, uid, pavimento, guids, ponto } de onde está | null.
export function DescricaoDaAtividade({ f, estado, dela, todas, lugar, sugestao, tarefas, agora, salvar, mudar, excluir, reler, marcarNo3D, verNo3D, tirarDoLugar, trocarFoto, fechar }) {
  const [vista, setVista] = useState(estado.atividade?.id ?? null) // a atividade aberta na aba; null = nova
  const [novaId, setNovaId] = useState(() => `at-${crypto.randomUUID()}`)
  const gravada = dela.find((a) => a.id === (vista ?? novaId)) ?? null
  const [editando, setEditando] = useState(!estado.atividade && !estado.doConcreto)
  const [mudancas, setMudancas] = useState({})
  const [aviso, setAviso] = useState(null) // { erro } ou { ok }
  const [ocupado, setOcupado] = useState(false)
  const fila = useRef(Promise.resolve())
  const relerDepois = useRef(false)
  const [salvas, setSalvas] = useState(null) // as mudanças que já foram gravadas
  const base = gravada ?? { data: agora.slice(0, 10), inicio: agora.slice(11, 16), fim: null, descricao: sugestao ?? '', local: lugar?.local ?? '', frente: lugar?.frente ?? '', uid: lugar?.uid ?? null, observacoes: '' }
  const [inicioNovo] = useState(base.inicio) // o relógio anda; o início sugerido fica o de quando abriu
  const campos = { ...base, ...(gravada ? {} : { inicio: inicioNovo }), ...mudancas }
  const completa = { ...campos, id: gravada?.id ?? novaId, funcionarioId: f.id }

  function gravar(c = completa, m = mudancas) {
    const dados = gravada
      ? { id: c.id, funcionarioId: f.id, ...m }
      : { ...c, pavimento: lugar?.pavimento ?? '', localSugerido: lugar?.local ?? '', frenteSugerida: lugar?.frente ?? '', guids: lugar?.guids ?? [], ponto: lugar?.ponto ?? null }
    fila.current = fila.current.then(() => salvar(dados))
    return fila.current
  }
  const pendente = Object.keys(mudancas).length > 0 && mudancas !== salvas
  const ultimo = useRef(null)
  useEffect(() => { ultimo.current = { pendente, gravar, valida: !validarAtividade(completa, todas, agora) } })
  // Salvar sozinho: só quando já dá para gravar (o que falta aparece ao tocar em Salvar).
  useEffect(() => {
    if (!pendente) return undefined
    const t = setTimeout(async () => {
      if (!ultimo.current.valida) return
      const eraNova = !gravada
      const r = await ultimo.current.gravar()
      if (r.erro) return setAviso({ erro: r.erro })
      setSalvas(mudancas)
      setAviso({ ok: `Salvo automaticamente às ${momento().slice(11, 16)}` })
      if (eraNova) reler(); else relerDepois.current = true // reler a obra inteira a cada pausa na digitação pesaria
    }, 1200)
    return () => clearTimeout(t)
  }, [mudancas])
  useEffect(() => () => { // fechou (ou trocou de pessoa) no meio da digitação: grava o que já vale
    const u = ultimo.current
    if (u?.pendente && u.valida) u.gravar().then(() => reler())
    else if (relerDepois.current) reler()
  }, [])
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) fechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [fechar])

  const por = (c) => { setAviso(null); setMudancas((m) => ({ ...m, ...c })) }
  async function concluirEdicao(e) {
    e.preventDefault()
    const invalido = validarAtividade(completa, todas, agora)
    if (invalido) return setAviso({ erro: invalido })
    setOcupado(true)
    const r = await gravar()
    setOcupado(false)
    if (r.erro) return setAviso({ erro: r.erro })
    setVista(completa.id); setMudancas({}); setEditando(false); setAviso({ ok: 'Atividade salva' })
    relerDepois.current = false
    reler()
  }
  async function agir(acao) {
    setOcupado(true)
    const r = await mudar(gravada.id, acao)
    setOcupado(false)
    setAviso(r.erro ? { erro: r.erro } : null)
  }
  async function apagar() {
    if (!window.confirm(`Excluir a atividade "${gravada.descricao}" de ${f.nome}? Ela sai também do histórico.`)) return
    setMudancas({}); ultimo.current = null
    setOcupado(true)
    const r = await excluir(gravada.id)
    setOcupado(false)
    if (r.erro) return setAviso({ erro: r.erro })
    nova()
  }
  function nova() { setVista(null); setNovaId(`at-${crypto.randomUUID()}`); setMudancas({}); setEditando(true); setAviso(null) }

  const sit = gravada ? situacaoDaAtividade(gravada, agora) : null
  const esquecida = gravada && semTermino(gravada, agora)
  const daTarefa = tarefas.find((t) => String(t.uid) === String(campos.uid))
  return (
    <aside className="caro-lateral" role="dialog" aria-label="Descrição da Atividade">
      <div className="caro-lateral-topo"><h2>Descrição da Atividade</h2><button className="link" onClick={fechar}>Fechar</button></div>
      <div className="caro-pessoa">
        <Rosto f={f} situacao={estado.situacao} />
        <span><b>{f.nome}</b><small>{f.funcao}</small>
          <label className="link arquivo caro-trocar">{f.foto ? 'Trocar a foto' : 'Colocar foto 3x4'}<input type="file" accept="image/*" aria-label={`Foto de ${f.nome}`} onChange={async (e) => {
            const [x] = await lerFotosDeRosto(e)
            if (!x) return
            const r = x.erro ? { erro: 'Não consegui abrir essa imagem. Use JPG, PNG ou WebP.' } : await trocarFoto({ [f.id]: x.url })
            setAviso(r.erro ? { erro: r.erro } : { ok: 'Foto salva' })
          }} /></label>
        </span>
        <span className="caro-selo" style={{ borderColor: corDa(estado.situacao) }}>{NOME_SITUACAO[estado.situacao]}</span>
      </div>
      {estado.doConcreto && <p className="caro-nota">Na equipe da concretagem{estado.doConcreto.numero ? ` nº ${estado.doConcreto.numero}` : ''} desde {estado.doConcreto.inicio} ({textoDoTempo(estado.minutos)}).</p>}
      {!lugar && <p className="caro-nota">Ainda sem lugar no 3D: arraste a foto para a obra ou toque em Marcar no 3D.</p>}

      {editando ? (
        <form onSubmit={concluirEdicao}>
          <label className="gv-campo">Descrição da atividade<textarea rows={2} value={campos.descricao} onChange={(e) => por({ descricao: e.target.value })} placeholder="Ex.: armação da laje" /></label>
          <div className="caro-horas">
            <label className="gv-campo">Data<input type="date" value={campos.data} onChange={(e) => por({ data: e.target.value })} /></label>
            <label className="gv-campo">Início<input type="time" value={campos.inicio} onChange={(e) => por({ inicio: e.target.value })} /></label>
            <label className="gv-campo">Término<input type="time" value={campos.fim ?? ''} onChange={(e) => por({ fim: e.target.value || null })} /></label>
          </div>
          <label className="gv-campo">Local de execução<input value={campos.local} onChange={(e) => por({ local: e.target.value })} /></label>
          <label className="gv-campo">Frente de serviço (tarefa do cronograma ou outro nome)
            <input list="caro-frentes" value={campos.frente} onChange={(e) => { const t = tarefas.find((x) => x.nome === e.target.value); por({ frente: e.target.value, uid: t?.uid ?? null }) }} />
          </label>
          <datalist id="caro-frentes">{[...new Set(tarefas.map((t) => t.nome))].map((n) => <option key={n} value={n} />)}</datalist>
          <label className="gv-campo">Observações<textarea rows={2} value={campos.observacoes} onChange={(e) => por({ observacoes: e.target.value })} /></label>
          <button className="btn largo" disabled={ocupado}>{ocupado ? 'Salvando…' : 'Salvar'}</button>
        </form>
      ) : gravada ? (
        <>
          <p className="caro-tempo" style={{ borderColor: corDa(sit) }}><small>{NOME_SITUACAO[sit]}</small><b>{esquecida ? 'sem término' : textoDoTempo(minutosDaAtividade(gravada, agora))}</b><small>{gravada.pausas?.length ? `tempo sem as ${gravada.pausas.length === 1 ? 'pausa' : `${gravada.pausas.length} pausas`}` : 'tempo de execução'}</small></p>
          {esquecida && <p className="erro-campo">Aberta desde {formatarData(gravada.data)} às {gravada.inicio}. Toque em Editar e informe o término; até lá ela não soma horas.</p>}
          <dl className="caro-dados">
            <dt>Atividade</dt><dd>{gravada.descricao}</dd>
            <dt>Data</dt><dd>{formatarData(gravada.data)} · {gravada.inicio} às {gravada.fim ?? '—'}</dd>
            <dt>Local</dt><dd>{gravada.local || '—'}</dd>
            <dt>Frente</dt><dd>{gravada.frente || '—'}{daTarefa && <small>Cronograma: {formatarData(daTarefa.inicio)} a {formatarData(daTarefa.fim)}</small>}</dd>
            <dt>Observações</dt><dd>{gravada.observacoes || '—'}</dd>
          </dl>
          <div className="caro-botoes">
            {sit === 'andamento' && !esquecida && <button className="btn leve" disabled={ocupado} onClick={() => agir('pausar')}>❚❚ Pausar</button>}
            {sit === 'pausada' && !esquecida && <button className="btn leve" disabled={ocupado} onClick={() => agir('retomar')}>▶ Retomar</button>}
            {['andamento', 'pausada'].includes(sit) && !esquecida && <button className="btn" disabled={ocupado} onClick={() => agir('concluir')}>✓ Concluir</button>}
            {sit === 'concluida' && <button className="btn" onClick={nova}>+ Nova atividade</button>}
          </div>
          <div className="caro-botoes">
            <button className="btn leve" onClick={() => { setAviso(null); setEditando(true) }}>Editar</button>
            <button className="btn leve caro-excluir" disabled={ocupado} onClick={apagar}>Excluir</button>
          </div>
        </>
      ) : <button className="btn largo" onClick={nova}>+ Registrar uma atividade</button>}
      {editando && gravada && <button type="button" className="link caro-excluir" disabled={ocupado} onClick={apagar}>Excluir a atividade</button>}
      {aviso && <p className={aviso.erro ? 'erro-campo' : 'caro-salvo'} role={aviso.erro ? 'alert' : 'status'}>{aviso.erro ?? `✓ ${aviso.ok}`}</p>}

      <div className="caro-botoes caro-lugar">
        <button className="link" onClick={marcarNo3D}>{lugar ? 'Mudar o lugar no 3D' : 'Marcar no 3D'}</button>
        {lugar && <button className="link" onClick={verNo3D}>Ver no 3D</button>}
        {lugar && <button className="link" onClick={tirarDoLugar}>Tirar do lugar</button>}
      </div>
      {dela.length > 0 && (
        <details className="caro-antes">
          <summary>Histórico de {f.nome.split(/\s+/)[0]} ({dela.length})</summary>
          <ListaDeAtividades lista={filtrarAtividades(dela).slice(0, 20)} agora={agora} abrir={(a) => { setMudancas({}); setVista(a.id); setEditando(false); setAviso(null) }} />
        </details>
      )}
    </aside>
  )
}

function ListaDeAtividades({ lista, agora, abrir, comNome = false }) {
  return (
    <ul className="caro-historico">
      {lista.map((a) => {
        const s = situacaoDaAtividade(a, agora)
        return (
          <li key={a.id}><button onClick={() => abrir(a)} style={{ borderLeftColor: corDa(s) }}>
            <span><b>{comNome ? a.nome : a.descricao}</b><small>{comNome ? `${a.descricao}${a.local ? ` · ${a.local}` : ''}` : a.local}</small></span>
            <span><b>{semTermino(a, agora) ? 'sem término' : textoDoTempo(minutosDaAtividade(a, agora))}</b><small>{formatarData(a.data)} · {a.inicio}–{a.fim ?? (s === 'programada' ? '' : 'agora')}</small></span>
          </button></li>
        )
      })}
    </ul>
  )
}

const Barras = ({ titulo, linhas, valor, texto }) => {
  const maior = Math.max(1, ...linhas.map(valor))
  return (
    <div className="caro-barras">
      <p className="rotulo">{titulo}</p>
      {!linhas.length && <p className="sub">Nada ainda.</p>}
      {linhas.map((x) => <div key={x.nome}><span>{x.nome}</span><b>{texto(x)}</b><i style={{ width: `${(valor(x) / maior) * 100}%` }} />{x.gente && <small>{x.gente.map((g) => g.nome).join(', ')}</small>}</div>)}
    </div>
  )
}

// Onde está a mão de obra agora, por pavimento e por frente de serviço.
export function DistribuicaoDaEquipe({ colocados }) {
  if (!colocados.length) return <p className="sub">Ninguém no 3D ainda. Arraste as fotos para a obra.</p>
  const d = distribuicaoAgora(colocados)
  const pessoas = (x) => `${x.gente.length} ${x.gente.length === 1 ? 'pessoa' : 'pessoas'}`
  return (
    <div className="caro-duas">
      <Barras titulo="Por pavimento, agora" linhas={d.porPavimento} valor={(x) => x.gente.length} texto={pessoas} />
      <Barras titulo="Por frente de serviço, agora" linhas={d.porFrente} valor={(x) => x.gente.length} texto={pessoas} />
    </div>
  )
}

// Histórico por colaborador e por data, com as horas de cada pessoa, pavimento e frente no período.
export function HistoricoDaEquipe({ atividades, agora, abrir }) {
  const [filtro, setFiltro] = useState({ funcionarioId: '', de: agora.slice(0, 10), ate: agora.slice(0, 10) })
  const [mostrar, setMostrar] = useState(50)
  const mudar = (c) => { setFiltro((x) => ({ ...x, ...c })); setMostrar(50) }
  const lista = filtrarAtividades(atividades, filtro)
  const h = horasDoPeriodo(lista, agora)
  const pessoas = [...new Map(atividades.map((a) => [a.funcionarioId, a.nome])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
  const horas = (x) => textoDoTempo(x.minutos)
  return (
    <>
      <div className="caro-filtros">
        <label className="gv-campo">Colaborador<select value={filtro.funcionarioId} onChange={(e) => mudar({ funcionarioId: e.target.value })}><option value="">Todos</option>{pessoas.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}</select></label>
        <label className="gv-campo">De<input type="date" value={filtro.de} onChange={(e) => mudar({ de: e.target.value })} /></label>
        <label className="gv-campo">Até<input type="date" value={filtro.ate} onChange={(e) => mudar({ ate: e.target.value })} /></label>
        <button className="link" onClick={() => mudar({ funcionarioId: '', de: '', ate: '' })}>Ver tudo</button>
      </div>
      {!lista.length ? <p className="sub">Nenhuma atividade nesse período.</p> : (
        <>
          <p className="caro-total"><b>{textoDoTempo(h.total)}</b> em {lista.length} {lista.length === 1 ? 'atividade' : 'atividades'}{h.semTermino > 0 && ` · ${h.semTermino} sem término, fora da soma`}</p>
          <ListaDeAtividades lista={lista.slice(0, mostrar)} agora={agora} abrir={abrir} comNome />
          {lista.length > mostrar && <button className="link" onClick={() => setMostrar(mostrar + 50)}>Mostrar mais {Math.min(50, lista.length - mostrar)}</button>}
          <div className="caro-duas">
            <Barras titulo="Horas por colaborador" linhas={h.porPessoa} valor={(x) => x.minutos} texto={horas} />
            <Barras titulo="Horas por pavimento" linhas={h.porPavimento} valor={(x) => x.minutos} texto={horas} />
            <Barras titulo="Horas por frente de serviço" linhas={h.porFrente} valor={(x) => x.minutos} texto={horas} />
          </div>
        </>
      )}
    </>
  )
}

// Cronograma e Simulação 4D: quem trabalhou na tarefa escolhida, ou no dia da régua.
export function EquipeRegistrada({ titulo, lista, agora, vazio }) {
  if (!lista.length) return vazio ? <p className="sub">{vazio}</p> : null
  const h = horasDoPeriodo(lista, agora)
  return <p className="caro-equipe"><b>{titulo}</b> {h.porPessoa.map((x) => `${x.nome} (${textoDoTempo(x.minutos)})`).join(', ') || lista.map((a) => a.nome).join(', ')}{h.porPessoa.length > 1 && ` · total ${textoDoTempo(h.total)}`}</p>
}
