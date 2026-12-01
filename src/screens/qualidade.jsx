import { useEffect, useState } from 'react'
import { Cabecalho, Estados, Folha, Foto, Icone, Selo, lerFotosLocais, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { resumoFotos } from '../lib/fotos.js'
import { AbaFvs } from './qualidade-fvs.jsx'
import { anotarPendencia, criarPendencia, excluirPendencia, listarPendencias, mudarStatusPendencia, NUVEM } from '../lib/dados.js'
import { formatarData, formatarDataCompleta, hojeISO } from '../lib/datas.js'
import { pode } from '../lib/permissoes.js'
import {
  ACAO_STATUS, FILTROS_PRAZO, PROXIMO_STATUS, STATUS_PENDENCIA, estaVencida, filtrarPendencias, kpisPendencias,
  ordenarPendencias, pendenciaEmBranco, pendentesPorResponsavel, temAlgoNaPendencia, validarPendencia,
} from '../lib/qualidade.js'

const ABAS = { pendencias: 'Pendências', fvs: 'FVS', gemba: 'Gemba Walk' }
const TIPO_SELO = { pendente: 'critico', em_andamento: 'atencao', resolvido: 'ok' }

// Qualidade: três abas. Pendências e FVS prontas; Gemba Walk e o Relatório vêm nas próximas etapas.
export function Qualidade({ usuario }) {
  const avisar = useAviso()
  const [aba, setAba] = useState('pendencias')
  return (
    <>
      <Cabecalho rotulo="Qualidade" titulo="Qualidade" sub="Pendências de vistoria, fichas de verificação e caça aos desperdícios."
        acao={<button className="link" onClick={() => avisar('O relatório imprimível chega na etapa 4')}>Relatório</button>} />
      <div className="segmentado" role="tablist" aria-label="Partes da Qualidade">
        {Object.entries(ABAS).map(([id, nome]) => (
          <button key={id} role="tab" aria-selected={aba === id} onClick={() => setAba(id)}>{nome}</button>
        ))}
      </div>
      {aba === 'pendencias' && <Pendencias usuario={usuario} />}
      {aba === 'fvs' && <AbaFvs usuario={usuario} />}
      {aba === 'gemba' && <Vazio icone="qualidade" titulo="Gemba Walk: em construção" texto="O Gemba Walk, com o ranking de desperdícios, chega na etapa 3." />}
    </>
  )
}

function Pendencias({ usuario }) {
  const avisar = useAviso()
  const hoje = hojeISO()
  const { carregando, erro, data, recarregar } = useCarregar(listarPendencias)
  const [lista, setLista] = useState([])
  const [filtros, setFiltros] = useState({ status: 'todos', responsavel: 'todos', prazo: 'todos', busca: '' })
  const [abertaId, setAbertaId] = useState(null)
  const [nova, setNova] = useState(false)

  useEffect(() => { if (data) setLista(data) }, [data])

  const kpis = kpisPendencias(lista)
  const porResp = pendentesPorResponsavel(lista)
  const visiveis = ordenarPendencias(filtrarPendencias(lista, filtros, hoje))
  const responsaveis = [...new Set(lista.map((p) => p.responsavel))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const aberta = lista.find((p) => p.id === abertaId)
  const mudarFiltro = (campo, valor) => setFiltros((f) => ({ ...f, [campo]: valor }))
  const filtrando = filtros.status !== 'todos' || filtros.responsavel !== 'todos' || filtros.prazo !== 'todos' || filtros.busca.trim()

  // Atualiza na hora; se a camada recusar, volta como estava e avisa.
  async function trocar(id, acao, sucesso) {
    const antes = lista
    const r = await acao()
    if (r.erro) { setLista(antes); avisar(`Não salvou: ${r.erro}`); return false }
    setLista((l) => l.map((p) => (p.id === id ? r.data : p)))
    if (sucesso) avisar(sucesso)
    return true
  }
  async function salvarNova(form) {
    const provisoria = { ...form, id: `provisoria-${crypto.randomUUID()}`, numero_registro: '…', status: 'pendente', data_vistoria: hoje, vistoriado_por: usuario.nome, observacoes: '' }
    setLista((l) => [provisoria, ...l])
    setNova(false)
    const r = await criarPendencia(form)
    if (r.erro) { setLista((l) => l.filter((p) => p.id !== provisoria.id)); avisar(`Não salvou: ${r.erro}`); return }
    setLista((l) => l.map((p) => (p.id === provisoria.id ? r.data : p)))
    avisar(`Pendência #${r.data.numero_registro} registrada`)
  }
  async function excluir(p) {
    const antes = lista
    setLista((l) => l.filter((x) => x.id !== p.id))
    setAbertaId(null)
    const r = await excluirPendencia(p.id)
    if (r.erro) { setLista(antes); avisar(`Não excluiu: ${r.erro}`) } else avisar(`Pendência #${p.numero_registro} excluída`)
  }

  return (
    <Estados carregando={carregando} erro={erro} tentar={recarregar}>
      {data && (
        <>
          <ul className="kpis" aria-label="Resumo das pendências">
            <li className="kpi neutro"><b>{kpis.total}</b>Total</li>
            <li className="kpi critico"><b>{kpis.pendentes}</b>Pendentes</li>
            <li className="kpi atencao"><b>{kpis.andamento}</b>Em andamento</li>
            <li className="kpi ok"><b>{kpis.resolvidos}</b>Resolvidos</li>
          </ul>

          {porResp.length > 0 && (
            <section className="cartao" aria-labelledby="titulo-resp">
              <p className="rotulo" id="titulo-resp">Pendentes por responsável</p>
              <div className="badges-rolagem">
                {porResp.map((r) => (
                  <button key={r.responsavel} className="badge-resp" aria-pressed={filtros.responsavel === r.responsavel}
                    onClick={() => mudarFiltro('responsavel', filtros.responsavel === r.responsavel ? 'todos' : r.responsavel)}>
                    {r.responsavel}<b>{r.total}</b>
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="filtros" role="search">
            <label className="campo-filtro busca">
              <span>Buscar</span>
              <input type="search" value={filtros.busca} placeholder="Descrição, local, empresa ou #número" onChange={(e) => mudarFiltro('busca', e.target.value)} />
            </label>
            <label className="campo-filtro">
              <span>Situação</span>
              <select className="campo-select" value={filtros.status} onChange={(e) => mudarFiltro('status', e.target.value)}>
                <option value="todos">Todas</option>
                {Object.entries(STATUS_PENDENCIA).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
              </select>
            </label>
            <label className="campo-filtro">
              <span>Responsável</span>
              <select className="campo-select" value={filtros.responsavel} onChange={(e) => mudarFiltro('responsavel', e.target.value)}>
                <option value="todos">Todos</option>
                {responsaveis.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <div className="campo-filtro">
              <span>Prazo</span>
              <div className="pills" role="radiogroup" aria-label="Prazo">
                {Object.entries(FILTROS_PRAZO).map(([v, n]) => <button key={v} role="radio" aria-checked={filtros.prazo === v} onClick={() => mudarFiltro('prazo', v)}>{n}</button>)}
              </div>
            </div>
            <button className="btn so-largo" onClick={() => setNova(true)}><Icone nome="camera" />Nova pendência</button>
          </div>

          {lista.length === 0 && (
            <Vazio icone="camera" titulo="Nenhuma pendência nesta obra" texto="Na vistoria, fotografe o problema e registre a primeira pendência. Ela fica aqui até alguém resolver."
              botao="Registrar a primeira pendência" aoClicar={() => setNova(true)} />
          )}
          {lista.length > 0 && visiveis.length === 0 && (
            <p className="sub" style={{ marginTop: 24 }}>Nenhuma pendência com esses filtros. {filtrando && <button className="link" onClick={() => setFiltros({ status: 'todos', responsavel: 'todos', prazo: 'todos', busca: '' })}>Limpar filtros</button>}</p>
          )}

          <div className="grade-pend">
            {visiveis.map((p) => (
              <button key={p.id} className="card-pend" data-status={p.status} onClick={() => setAbertaId(p.id)}>
                <div className="topo-card">
                  <b>#{p.numero_registro}</b>
                  <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {estaVencida(p, hoje) && <span className="selo critico">VENCIDO</span>}
                    <Selo selo={{ tipo: TIPO_SELO[p.status], texto: STATUS_PENDENCIA[p.status] }} />
                  </span>
                </div>
                <Foto foto={p.foto} />
                <span className="desc-card">{p.descricao}</span>
                <span className="meta-card">{p.local}{p.pavimento ? ` · ${p.pavimento}` : ''}</span>
                <span className="meta-card">{p.responsavel} · prazo {formatarData(p.prazo)}</span>
              </button>
            ))}
          </div>

          <button className="fab" onClick={() => setNova(true)} aria-label="Registrar nova pendência"><Icone nome="camera" /></button>

          {nova && <NovaPendencia hoje={hoje} lista={lista} usuario={usuario} aoSalvar={salvarNova} aoFechar={() => setNova(false)} />}
          {aberta && (
            <DetalhePendencia p={aberta} hoje={hoje} usuario={usuario} aoFechar={() => setAbertaId(null)}
              avancar={(foto) => trocar(aberta.id, () => mudarStatusPendencia(aberta.id, PROXIMO_STATUS[aberta.status], { foto_evidencia: foto }),
                PROXIMO_STATUS[aberta.status] === 'resolvido' ? `Pendência #${aberta.numero_registro} resolvida` : `Pendência #${aberta.numero_registro} em andamento`)}
              anotar={(nota) => trocar(aberta.id, () => anotarPendencia(aberta.id, nota), 'Observação adicionada')}
              excluir={() => excluir(aberta)} />
          )}
        </>
      )}
    </Estados>
  )
}

// Uma foto só: a primeira escolhida.
const escolherFoto = (e, aoEscolher) => lerFotosLocais(e).then(([f]) => { if (f) aoEscolher(f) })

function NovaPendencia({ hoje, lista, usuario, aoSalvar, aoFechar }) {
  const [form, setForm] = useState(() => pendenciaEmBranco(hoje))
  const [tocados, setTocados] = useState({})
  const [tentou, setTentou] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const erros = validarPendencia(form)
  const ver = (c) => (tentou || tocados[c]) && erros[c]
  const mudar = (c, v) => { setForm((f) => ({ ...f, [c]: v })); setTocados((t) => ({ ...t, [c]: true })) }
  const empresas = [...new Set(lista.map((p) => p.empresa).filter(Boolean))]
  const pessoas = [...new Set([usuario.nome, ...lista.map((p) => p.responsavel)].filter(Boolean))]
  const descartar = () => { if (form.foto) URL.revokeObjectURL(form.foto.url); aoFechar() }
  const pedirFechar = () => (temAlgoNaPendencia(form, hoje) ? setConfirmar(true) : descartar())

  function enviar(e) {
    e.preventDefault()
    setTentou(true)
    if (Object.keys(erros).length) { document.querySelector('.form-pend [aria-invalid="true"]')?.focus(); return }
    aoSalvar(form)
  }

  return (
    <Folha titulo="Nova pendência" aoFechar={pedirFechar}>
      {confirmar ? (
        <div className="confirmar" role="alertdialog" aria-label="Descartar a pendência?">
          <p><b>Descartar o que você preencheu?</b></p>
          <p className="sub">A pendência não foi salva. Se descartar, o texto e a foto se perdem.</p>
          <div className="barra-3d">
            <button className="btn" onClick={() => setConfirmar(false)} autoFocus>Continuar preenchendo</button>
            <button className="btn leve" onClick={descartar}>Descartar</button>
          </div>
        </div>
      ) : (
        <form className="form-pend form-diario" onSubmit={enviar} noValidate>
          <fieldset className="campo">
            <legend>Foto do problema</legend>
            {form.foto && <Foto foto={form.foto} classe="grande" />}
            {form.foto && <p className="sub" style={{ margin: 0 }}>{resumoFotos([form.foto])}</p>}
            <label className="btn leve arquivo">
              <input type="file" accept="image/*" capture="environment" onChange={(e) => escolherFoto(e, (f) => { if (form.foto) URL.revokeObjectURL(form.foto.url); mudar('foto', f) })} />
              <Icone nome="camera" />{form.foto ? 'Trocar a foto' : 'Tirar ou escolher a foto'}
            </label>
            <p className="sub" style={{ margin: 0 }}>{NUVEM ? "A foto vai para o servidor da obra ao salvar." : "Sem o servidor ligado, a foto fica só neste aparelho."}</p>
          </fieldset>
          <CampoTexto id="pend-desc" rotulo="O que está errado" erro={ver('descricao')} area valor={form.descricao} aoMudar={(v) => mudar('descricao', v)} dica="Fissura junto ao pilar P3" />
          <CampoTexto id="pend-local" rotulo="Onde" erro={ver('local')} valor={form.local} aoMudar={(v) => mudar('local', v)} dica="Apto 91 · sala" />
          <CampoTexto id="pend-pav" rotulo="Pavimento (se quiser)" valor={form.pavimento} aoMudar={(v) => mudar('pavimento', v)} dica="9º" />
          <CampoTexto id="pend-emp" rotulo="Empresa que corrige" erro={ver('empresa')} valor={form.empresa} aoMudar={(v) => mudar('empresa', v)} lista="lista-empresas" />
          <datalist id="lista-empresas">{empresas.map((e) => <option key={e} value={e} />)}</datalist>
          <CampoTexto id="pend-resp" rotulo="Quem acompanha" erro={ver('responsavel')} valor={form.responsavel} aoMudar={(v) => mudar('responsavel', v)} lista="lista-pessoas" />
          <datalist id="lista-pessoas">{pessoas.map((p) => <option key={p} value={p} />)}</datalist>
          <div className="campo">
            <label htmlFor="pend-prazo">Prazo para corrigir</label>
            <input id="pend-prazo" type="date" value={form.prazo} aria-invalid={!!ver('prazo')} onChange={(e) => mudar('prazo', e.target.value)} />
            {ver('prazo') && <p className="erro-campo">{erros.prazo}</p>}
          </div>
          <button type="submit" className="btn largo" style={{ marginTop: 20 }}>Registrar pendência</button>
          {tentou && Object.keys(erros).length > 0 && <p className="erro-campo" role="alert">Falta preencher {Object.keys(erros).length === 1 ? 'um campo' : `${Object.keys(erros).length} campos`} acima.</p>}
        </form>
      )}
    </Folha>
  )
}

function CampoTexto({ id, rotulo, erro, valor, aoMudar, dica, area, lista }) {
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      {area
        ? <textarea id={id} rows={3} value={valor} placeholder={dica} aria-invalid={!!erro} onChange={(e) => aoMudar(e.target.value)} />
        : <input id={id} type="text" value={valor} placeholder={dica} list={lista} aria-invalid={!!erro} onChange={(e) => aoMudar(e.target.value)} />}
      {erro && <p className="erro-campo">{erro}</p>}
    </div>
  )
}

function DetalhePendencia({ p, hoje, usuario, aoFechar, avancar, anotar, excluir }) {
  const [nota, setNota] = useState('')
  const [resolvendo, setResolvendo] = useState(false)
  const [evidencia, setEvidencia] = useState(null)
  const [confirmarExclusao, setConfirmarExclusao] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const proximo = PROXIMO_STATUS[p.status]

  async function clicarAvancar() {
    if (proximo === 'resolvido' && !resolvendo) { setResolvendo(true); return }
    setSalvando(true)
    const ok = await avancar(evidencia)
    setSalvando(false)
    if (ok) { setResolvendo(false); setEvidencia(null) }
  }
  async function enviarNota(e) {
    e.preventDefault()
    if (!nota.trim()) return
    setSalvando(true)
    const ok = await anotar(nota)
    setSalvando(false)
    if (ok) setNota('')
  }

  return (
    <Folha titulo={`Pendência #${p.numero_registro}`} aoFechar={aoFechar}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '4px 0 14px' }}>
        <Selo selo={{ tipo: TIPO_SELO[p.status], texto: STATUS_PENDENCIA[p.status] }} />
        {estaVencida(p, hoje) && <span className="selo critico">VENCIDO</span>}
      </div>
      {p.status === 'resolvido' && p.foto_evidencia ? (
        <div className="antes-depois">
          <figure><Foto foto={p.foto} /><figcaption>Antes</figcaption></figure>
          <figure><Foto foto={p.foto_evidencia} /><figcaption>Depois (correção)</figcaption></figure>
        </div>
      ) : <Foto foto={p.foto} classe="grande" />}
      <p style={{ fontFamily: 'var(--serif)', fontSize: 24, margin: '14px 0 6px', color: 'var(--escuro)' }}>{p.descricao}</p>
      <dl className="dados-pend">
        <div><dt>Onde</dt><dd>{p.local}{p.pavimento ? ` · ${p.pavimento}` : ''}</dd></div>
        <div><dt>Empresa</dt><dd>{p.empresa}</dd></div>
        <div><dt>Quem acompanha</dt><dd>{p.responsavel}</dd></div>
        <div><dt>Prazo</dt><dd>{formatarDataCompleta(p.prazo)}</dd></div>
        <div><dt>Vistoria</dt><dd>{formatarDataCompleta(p.data_vistoria)} · {p.vistoriado_por}</dd></div>
        {p.data_resolucao && <div><dt>Resolvida em</dt><dd>{formatarDataCompleta(p.data_resolucao)}</dd></div>}
      </dl>

      {proximo && (
        <section className="cartao">
          {resolvendo && (
            <>
              <p className="rotulo">Foto da correção</p>
              {evidencia && <Foto foto={evidencia} classe="grande" />}
              <label className="btn leve arquivo" style={{ margin: '10px 0' }}>
                <input type="file" accept="image/*" capture="environment" onChange={(e) => escolherFoto(e, (f) => { if (evidencia) URL.revokeObjectURL(evidencia.url); setEvidencia(f) })} />
                <Icone nome="camera" />{evidencia ? 'Trocar a foto' : 'Tirar ou escolher a foto da correção'}
              </label>
              {!evidencia && <p className="erro-campo">Para resolver, anexe a foto da correção.</p>}
            </>
          )}
          <div className="barra-3d">
            <button className="btn" disabled={salvando || (resolvendo && !evidencia)} onClick={clicarAvancar}>
              {salvando ? 'Salvando…' : resolvendo ? 'Confirmar resolução' : ACAO_STATUS[p.status]}
            </button>
            {resolvendo && <button className="btn leve" onClick={() => { setResolvendo(false); if (evidencia) URL.revokeObjectURL(evidencia.url); setEvidencia(null) }}>Cancelar</button>}
          </div>
        </section>
      )}

      <form className="campo" onSubmit={enviarNota}>
        <label htmlFor="pend-nota">Adicionar observação</label>
        <textarea id="pend-nota" rows={2} value={nota} placeholder="Ex.: empreiteiro pediu mais 2 dias" onChange={(e) => setNota(e.target.value)} />
        <button type="submit" className="btn leve" disabled={!nota.trim() || salvando} style={{ alignSelf: 'flex-start' }}>Adicionar observação</button>
      </form>

      <p className="rotulo" style={{ marginTop: 20 }}>Histórico</p>
      <ul className="lista-texto">{(p.observacoes || '').split('\n').filter(Boolean).map((linha, i) => {
        const m = /^(\[[^\]]+\])\s*(.*)$/.exec(linha)
        return <li key={i} style={{ fontSize: 16 }}>{m ? m[2] : linha}{m && <small>{m[1].slice(1, -1)}</small>}</li>
      })}</ul>

      {pode(usuario.perfil, 'apagar') && (
        confirmarExclusao ? (
          <div className="confirmar" role="alertdialog" aria-label="Excluir a pendência?">
            <p><b>Excluir a pendência #{p.numero_registro}?</b></p>
            <p className="sub">Ela some da lista e do relatório. Isso não pode ser desfeito.</p>
            <div className="barra-3d">
              <button className="btn" onClick={() => setConfirmarExclusao(false)} autoFocus>Manter</button>
              <button className="btn leve perigo" onClick={excluir}>Excluir</button>
            </div>
          </div>
        ) : <button className="link" style={{ marginTop: 16, color: 'var(--critico)' }} onClick={() => setConfirmarExclusao(true)}>Excluir pendência</button>
      )}
    </Folha>
  )
}
