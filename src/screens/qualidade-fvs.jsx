import { useEffect, useState } from 'react'
import { Estados, Folha, Foto, Icone, lerFotosLocais, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { resumoFotos } from '../lib/fotos.js'
import { finalizarVistoria, iniciarVistoria, listarFvs, mudarStatusNc, registrarNc, responderItem, salvarModeloFvs } from '../lib/dados.js'
import { hojeISO } from '../lib/datas.js'
import { pode } from '../lib/permissoes.js'
import {
  ACOES_NC, CATEGORIAS_FVS, GRUPOS_SUGERIDOS, RESPOSTAS, SEVERIDADES, STATUS_NC, conformidadeGeral, diasEmAberto,
  formatarQuando, itensNumerados, progressoVistoria, proximoCodigo, validarModeloFvs, validarNc,
} from '../lib/qualidade.js'

const PARTES = { vistorias: 'Vistorias', ncs: 'Não conformidades', modelos: 'Modelos' }
const SELO_SEVERIDADE = { alta: 'critico', media: 'atencao', baixa: 'neutro' }
const SELO_NC = { aberta: 'critico', encaminhada: 'atencao', corrigida: 'atencao', fechada: 'ok' }

// Aba FVS: vistorias com checklist, não conformidades com linha do tempo e modelos de ficha.
export function AbaFvs({ usuario }) {
  const avisar = useAviso()
  const hoje = hojeISO()
  const { carregando, erro, data, recarregar } = useCarregar(listarFvs)
  const [base, setBase] = useState(null)
  const [parte, setParte] = useState('vistorias')
  const [vistoriaId, setVistoriaId] = useState(null)
  const [ncId, setNcId] = useState(null)
  const [novaVistoria, setNovaVistoria] = useState(false)
  const [modeloAberto, setModeloAberto] = useState(null) // um modelo, ou {} para criar
  const engenheiro = pode(usuario.perfil, 'aprovar_qualidade')

  useEffect(() => { if (data) setBase(data) }, [data])

  const trocar = (lista, item) => (base[lista].some((x) => x.id === item.id) ? base[lista].map((x) => (x.id === item.id ? item : x)) : [...base[lista], item])
  const modeloDe = (v) => base.modelos.find((m) => m.id === v.modelo_id)
  const gruposDe = (v) => v.grupos ?? modeloDe(v)?.grupos ?? []

  async function responder(v, itemId, resposta) {
    const antes = base
    setBase((b) => ({ ...b, vistorias: b.vistorias.map((x) => (x.id === v.id ? { ...x, respostas: { ...x.respostas, [itemId]: resposta } } : x)) }))
    const r = await responderItem(v.id, itemId, resposta)
    if (r.erro) { setBase(antes); avisar(`Não salvou: ${r.erro}`) }
  }

  return (
    <Estados carregando={carregando} erro={erro} tentar={recarregar}>
      {base && (() => {
        const vistoria = base.vistorias.find((v) => v.id === vistoriaId)
        const nc = base.ncs.find((n) => n.id === ncId)
        const conforme = conformidadeGeral(base.vistorias, gruposDe)
        const abertas = base.ncs.filter((n) => n.status !== 'fechada').length
        const concluidas = base.vistorias.filter((v) => v.status === 'concluida').length
        return (
          <>
            {vistoria ? (
              <Checklist v={vistoria} grupos={gruposDe(vistoria)} modelo={modeloDe(vistoria)} ncs={base.ncs} voltar={() => setVistoriaId(null)}
                responder={(itemId, r) => responder(vistoria, itemId, r)} abrirNc={(id) => setNcId(id)} usuario={usuario}
                aoRegistrarNc={(r) => { setBase((b) => ({ ...b, ncs: [...b.ncs, r.nc], vistorias: b.vistorias.map((x) => (x.id === r.vistoria.id ? r.vistoria : x)) })); avisar(`${r.nc.codigo} registrada`) }}
                aoFinalizar={(v) => { setBase((b) => ({ ...b, vistorias: trocar('vistorias', v) })); avisar('Vistoria concluída') }} />
            ) : (
              <>
                <ul className="kpis kpis-3" aria-label="Resumo da FVS">
                  <li className="kpi ok"><b>{conforme == null ? '—' : `${conforme}%`}</b>Conforme no geral</li>
                  <li className="kpi critico"><b>{abertas}</b>NCs abertas</li>
                  <li className="kpi neutro"><b>{concluidas}</b>Vistorias concluídas</li>
                </ul>
                <div className="abas" role="tablist" aria-label="Partes da FVS" style={{ marginTop: 16 }}>
                  {Object.entries(PARTES).map(([id, nome]) => <button key={id} role="tab" aria-pressed={parte === id} aria-selected={parte === id} onClick={() => setParte(id)}>{nome}</button>)}
                </div>

                {parte === 'vistorias' && (
                  <>
                    <button className="btn largo" style={{ marginTop: 14 }} onClick={() => setNovaVistoria(true)} disabled={!base.modelos.length}><Icone nome="somar" />Nova vistoria</button>
                    {!base.modelos.length && <p className="sub">Crie primeiro um modelo de FVS{engenheiro ? ' na parte Modelos' : ' (pede ao engenheiro)'}.</p>}
                    {base.vistorias.length === 0 && base.modelos.length > 0 && <Vazio icone="qualidade" titulo="Nenhuma vistoria ainda" texto="Escolha um modelo de FVS e o ambiente para fazer a primeira vistoria." botao="Fazer a primeira vistoria" aoClicar={() => setNovaVistoria(true)} />}
                    {[...base.vistorias].sort((a, b) => b.iniciada_em.localeCompare(a.iniciada_em)).map((v) => {
                      const p = progressoVistoria(gruposDe(v), v.respostas)
                      return (
                        <button key={v.id} className="item" onClick={() => setVistoriaId(v.id)}>
                          <div className="linha"><span className="titulo">{v.ambiente}</span><span className="valor">{p.conformidade == null ? '—' : `${p.conformidade}%`}</span></div>
                          <BarraFvs p={p} />
                          <div className="meta">
                            {v.status === 'concluida' ? <span className="selo ok">Concluída</span> : <span className="selo atencao">Em andamento</span>}
                            <span>{modeloDe(v)?.codigo} {modeloDe(v)?.nome} · {p.verificados} de {p.total} itens · {v.vistoriado_por}</span>
                          </div>
                        </button>
                      )
                    })}
                  </>
                )}

                {parte === 'ncs' && (
                  base.ncs.length === 0
                    ? <Vazio icone="qualidade" titulo="Nenhuma não conformidade" texto="Quando um item da vistoria for marcado como NC, ela aparece aqui para ser tratada." />
                    : [...base.ncs].sort((a, b) => (a.status === 'fechada') - (b.status === 'fechada') || diasEmAberto(b, hoje) - diasEmAberto(a, hoje)).map((n) => {
                      const v = base.vistorias.find((x) => x.id === n.vistoria_id)
                      return (
                        <button key={n.id} className="item" onClick={() => setNcId(n.id)}>
                          <div className="linha"><span className="titulo">{n.codigo} · {n.titulo}</span></div>
                          <div className="meta">
                            <span className={`selo ${SELO_NC[n.status]}`}>{STATUS_NC[n.status]}</span>
                            <span className={`selo ${SELO_SEVERIDADE[n.severidade]}`}>{SEVERIDADES[n.severidade]}</span>
                            <span>{v ? `${modeloDe(v)?.nome ?? ''} · ${v.ambiente}` : ''}</span>
                            <span>{n.responsavel} · {n.status === 'fechada' ? `fechada em ${diasEmAberto(n, hoje)} dias` : `${diasEmAberto(n, hoje)} ${diasEmAberto(n, hoje) === 1 ? 'dia' : 'dias'} em aberto`}</span>
                          </div>
                        </button>
                      )
                    })
                )}

                {parte === 'modelos' && (
                  <>
                    {engenheiro && <button className="btn largo" style={{ marginTop: 14 }} onClick={() => setModeloAberto({})}><Icone nome="somar" />Novo modelo de FVS</button>}
                    {base.modelos.length === 0 && <Vazio icone="qualidade" titulo="Nenhum modelo de FVS" texto="O modelo é o checklist de um serviço: grupos (pré-execução, execução...) e os itens a conferir." botao={engenheiro ? 'Criar o primeiro modelo' : null} aoClicar={() => setModeloAberto({})} />}
                    {base.modelos.map((m) => (
                      <button key={m.id} className="item" onClick={() => setModeloAberto(m)}>
                        <div className="linha"><span className="titulo">{m.codigo} · {m.nome}</span></div>
                        <div className="meta"><span className="selo neutro">{m.categoria}</span><span>versão {m.versao} · {m.grupos.length} grupos · {itensNumerados(m.grupos).length} itens</span></div>
                      </button>
                    ))}
                  </>
                )}
              </>
            )}

            {novaVistoria && (
              <NovaVistoria modelos={base.modelos} aoFechar={() => setNovaVistoria(false)}
                aoCriar={(v) => { setBase((b) => ({ ...b, vistorias: [...b.vistorias, v] })); setNovaVistoria(false); setVistoriaId(v.id) }} />
            )}
            {nc && (
              <DetalheNc nc={nc} v={base.vistorias.find((x) => x.id === nc.vistoria_id)} modeloDe={modeloDe} hoje={hoje} engenheiro={engenheiro} aoFechar={() => setNcId(null)}
                aoMudar={(n, texto) => { setBase((b) => ({ ...b, ncs: b.ncs.map((x) => (x.id === n.id ? n : x)) })); avisar(texto) }} />
            )}
            {modeloAberto && (
              <EditorModelo modelo={modeloAberto} modelos={base.modelos} podeEditar={engenheiro} aoFechar={() => setModeloAberto(null)}
                aoSalvar={(m) => { setBase((b) => ({ ...b, modelos: trocar('modelos', m) })); setModeloAberto(null); avisar(`${m.codigo} salvo (versão ${m.versao})`) }} />
            )}
          </>
        )
      })()}
    </Estados>
  )
}

function BarraFvs({ p }) {
  const pct = (n) => (p.total ? (n / p.total) * 100 : 0)
  return (
    <div className="barra-fvs" role="img" aria-label={`${p.ok} OK, ${p.nc} NC, ${p.na} N.A., ${p.pendentes} pendentes`}>
      <span className="ok" style={{ width: `${pct(p.ok)}%` }} />
      <span className="nc" style={{ width: `${pct(p.nc)}%` }} />
      <span className="na" style={{ width: `${pct(p.na)}%` }} />
    </div>
  )
}

function Checklist({ v, grupos, modelo, ncs, voltar, responder, abrirNc, usuario, aoRegistrarNc, aoFinalizar }) {
  const avisar = useAviso()
  const [itemNc, setItemNc] = useState(null)
  const [finalizando, setFinalizando] = useState(false)
  const p = progressoVistoria(grupos, v.respostas)
  const travada = v.status === 'concluida'
  const numerados = itensNumerados(grupos)

  async function finalizar() {
    setFinalizando(true)
    const r = await finalizarVistoria(v.id)
    setFinalizando(false)
    if (r.erro) return avisar(r.erro)
    aoFinalizar(r.data)
  }

  return (
    <>
      <div className="topo" style={{ marginTop: 16 }}><span className="rotulo">{modelo?.codigo} · {modelo?.nome}</span><button className="link" onClick={voltar}>Voltar</button></div>
      <h2 style={{ marginTop: 0 }}>{v.ambiente}</h2>
      <p className="sub" style={{ marginTop: 0 }}>{v.vistoriado_por} · iniciada em {formatarQuando(v.iniciada_em)}{v.concluida_em ? ` · concluída em ${formatarQuando(v.concluida_em)}` : ''}</p>
      {travada && <p className="selo ok" style={{ marginTop: 8 }}><Icone nome="certo" /> Concluída</p>}

      <div className="progresso-fvs">
        <BarraFvs p={p} />
        <div className="linha">
          <span>{p.verificados} de {p.total} itens verificados</span>
          <b>Conformidade: {p.conformidade == null ? '—' : `${p.conformidade}%`}</b>
        </div>
      </div>

      {grupos.map((g, gi) => (
        <section key={gi} className="quadro" style={{ marginTop: 24 }}>
          <h3>{gi + 1}. {g.nome}<span>{g.itens.length}</span></h3>
          {numerados.filter((n) => n.grupo === g.nome && g.itens.includes(n.item)).map(({ numero, item }) => {
            const resposta = v.respostas[item.id]
            const ncDoItem = ncs.find((n) => n.vistoria_id === v.id && n.item_id === item.id)
            return (
              <div key={item.id} className="item-fvs">
                <p><b>{numero}</b> {item.titulo}</p>
                {ncDoItem ? (
                  <button className="selo critico" style={{ minHeight: 44, alignSelf: 'flex-start', padding: '0 14px' }} onClick={() => abrirNc(ncDoItem.id)}>NC · {ncDoItem.codigo} · ver</button>
                ) : (
                  <div className="respostas" role="radiogroup" aria-label={`Item ${numero}`}>
                    {Object.entries(RESPOSTAS).map(([r, rotulo]) => (
                      <button key={r} role="radio" aria-checked={resposta === r} data-r={r} disabled={travada}
                        onClick={() => (r === 'nc' ? setItemNc({ ...item, numero }) : responder(item.id, r))}>{rotulo}</button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </section>
      ))}

      {!travada && (
        <div style={{ marginTop: 24 }}>
          <button className="btn largo" disabled={p.pendentes > 0 || finalizando} onClick={finalizar}>{finalizando ? 'Finalizando…' : 'Finalizar vistoria'}</button>
          {p.pendentes > 0 && <p className="sub">Faltam {p.pendentes} {p.pendentes === 1 ? 'item' : 'itens'} para poder finalizar.</p>}
        </div>
      )}

      {itemNc && <FormNc item={itemNc} usuario={usuario} ncs={ncs} aoFechar={() => setItemNc(null)}
        aoSalvar={async (form) => {
          const r = await registrarNc(v.id, itemNc.id, form)
          if (r.erro) { avisar(`Não salvou: ${r.erro}`); return false }
          setItemNc(null)
          aoRegistrarNc(r.data)
          return true
        }} />}
    </>
  )
}

function FormNc({ item, usuario, ncs, aoFechar, aoSalvar }) {
  const [form, setForm] = useState({ descricao: '', solucao: '', severidade: '', responsavel: '', fotos: [] })
  const [tentou, setTentou] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const erros = validarNc(form)
  const mudar = (c, val) => setForm((f) => ({ ...f, [c]: val }))
  const preenchido = form.descricao || form.solucao || form.severidade || form.responsavel || form.fotos.length
  const descartar = () => { form.fotos.forEach((f) => URL.revokeObjectURL(f.url)); aoFechar() }
  const quem = [...new Set([usuario.nome, ...ncs.map((n) => n.responsavel)])]

  async function enviar(e) {
    e.preventDefault()
    setTentou(true)
    if (Object.keys(erros).length) return
    setSalvando(true)
    const ok = await aoSalvar(form)
    if (!ok) setSalvando(false)
  }

  return (
    <Folha titulo={`Não conformidade · item ${item.numero}`} aoFechar={() => (preenchido ? setConfirmar(true) : descartar())}>
      {confirmar ? (
        <div className="confirmar" role="alertdialog" aria-label="Descartar a não conformidade?">
          <p><b>Descartar a não conformidade?</b></p>
          <p className="sub">O item continua sem resposta. O que você escreveu e as fotos se perdem.</p>
          <div className="barra-3d"><button className="btn" onClick={() => setConfirmar(false)} autoFocus>Continuar preenchendo</button><button className="btn leve" onClick={descartar}>Descartar</button></div>
        </div>
      ) : (
        <form className="form-diario" onSubmit={enviar} noValidate>
          <p className="sub" style={{ marginTop: 0 }}>{item.titulo}</p>
          <fieldset className="campo">
            <legend>Fotos</legend>
            {form.fotos.length > 0 && <div className="fotos">{form.fotos.map((f, i) => (
              <div key={f.url} className="foto-mini"><img src={f.url} alt={f.nome} /><button type="button" className="link" onClick={() => { URL.revokeObjectURL(f.url); mudar('fotos', form.fotos.filter((_, j) => j !== i)) }}>Tirar</button></div>
            ))}</div>}
            {form.fotos.length > 0 && <p className="sub" style={{ margin: '6px 0 0' }}>{resumoFotos(form.fotos)}</p>}
            <label className="btn leve arquivo"><input type="file" accept="image/*" capture="environment" multiple onChange={(e) => lerFotosLocais(e).then((novas) => setForm((f) => ({ ...f, fotos: [...f.fotos, ...novas] })))} /><Icone nome="camera" />Tirar ou escolher fotos</label>
          </fieldset>
          <div className="campo">
            <label htmlFor="nc-desc">Problema encontrado</label>
            <textarea id="nc-desc" rows={3} value={form.descricao} aria-invalid={tentou && !!erros.descricao} onChange={(e) => mudar('descricao', e.target.value)} />
            {tentou && erros.descricao && <p className="erro-campo">{erros.descricao}</p>}
          </div>
          <div className="campo">
            <label htmlFor="nc-sol">Solução proposta</label>
            <textarea id="nc-sol" rows={2} value={form.solucao} onChange={(e) => mudar('solucao', e.target.value)} />
          </div>
          <fieldset className="campo">
            <legend>Severidade</legend>
            <div className="pills" role="radiogroup" aria-label="Severidade">
              {Object.entries(SEVERIDADES).map(([s, nome]) => <button key={s} type="button" role="radio" aria-checked={form.severidade === s} onClick={() => mudar('severidade', s)}>{nome}</button>)}
            </div>
            {tentou && erros.severidade && <p className="erro-campo">{erros.severidade}</p>}
          </fieldset>
          <div className="campo">
            <label htmlFor="nc-resp">Quem corrige</label>
            <input id="nc-resp" type="text" list="nc-pessoas" value={form.responsavel} aria-invalid={tentou && !!erros.responsavel} onChange={(e) => mudar('responsavel', e.target.value)} />
            <datalist id="nc-pessoas">{quem.map((q) => <option key={q} value={q} />)}</datalist>
            {tentou && erros.responsavel && <p className="erro-campo">{erros.responsavel}</p>}
          </div>
          <button type="submit" className="btn largo" style={{ marginTop: 20 }} disabled={salvando}>{salvando ? 'Salvando…' : 'Registrar NC'}</button>
        </form>
      )}
    </Folha>
  )
}

function NovaVistoria({ modelos, aoFechar, aoCriar }) {
  const avisar = useAviso()
  const [modeloId, setModeloId] = useState(modelos[0]?.id ?? '')
  const [ambiente, setAmbiente] = useState('')
  const [tentou, setTentou] = useState(false)
  async function enviar(e) {
    e.preventDefault()
    setTentou(true)
    if (!ambiente.trim()) return
    const r = await iniciarVistoria({ modelo_id: modeloId, ambiente })
    if (r.erro) return avisar(r.erro)
    aoCriar(r.data)
  }
  return (
    <Folha titulo="Nova vistoria" aoFechar={aoFechar}>
      <form className="form-diario" onSubmit={enviar} noValidate>
        <div className="campo">
          <label htmlFor="nv-modelo">Modelo de FVS</label>
          <select id="nv-modelo" className="campo-select" value={modeloId} onChange={(e) => setModeloId(e.target.value)}>
            {modelos.map((m) => <option key={m.id} value={m.id}>{m.codigo} · {m.nome}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="nv-amb">Ambiente</label>
          <input id="nv-amb" type="text" value={ambiente} placeholder="Banheiro social · Apto 94 · 9º" aria-invalid={tentou && !ambiente.trim()} onChange={(e) => setAmbiente(e.target.value)} />
          {tentou && !ambiente.trim() && <p className="erro-campo">Diga o ambiente (ex.: Banheiro social · Térreo).</p>}
        </div>
        <button type="submit" className="btn largo" style={{ marginTop: 20 }}>Abrir a ficha</button>
      </form>
    </Folha>
  )
}

function DetalheNc({ nc, v, modeloDe, hoje, engenheiro, aoFechar, aoMudar }) {
  const avisar = useAviso()
  const [motivo, setMotivo] = useState('')
  const [reprovando, setReprovando] = useState(false)
  const acoes = (ACOES_NC[nc.status] ?? []).filter((a) => engenheiro || !a.soEngenheiro)
  const esperaEngenheiro = !engenheiro && nc.status === 'corrigida'

  async function agir(a) {
    if (a.pedeMotivo && !reprovando) { setReprovando(true); return }
    const r = await mudarStatusNc(nc.id, a.acao, { motivo })
    if (r.erro) return avisar(r.erro)
    setReprovando(false); setMotivo('')
    aoMudar(r.data, `${nc.codigo}: ${STATUS_NC[r.data.status].toLowerCase()}`)
  }

  return (
    <Folha titulo={`${nc.codigo} · ${nc.titulo}`} aoFechar={aoFechar}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '4px 0 12px' }}>
        <span className={`selo ${SELO_NC[nc.status]}`}>{STATUS_NC[nc.status]}</span>
        <span className={`selo ${SELO_SEVERIDADE[nc.severidade]}`}>Severidade {SEVERIDADES[nc.severidade].toLowerCase()}</span>
      </div>
      <dl className="dados-pend">
        <div><dt>Serviço e ambiente</dt><dd>{v ? `${modeloDe(v)?.nome ?? ''} · ${v.ambiente}` : '—'}</dd></div>
        <div><dt>Quem corrige</dt><dd>{nc.responsavel}</dd></div>
        <div><dt>Em aberto</dt><dd>{diasEmAberto(nc, hoje)} dias</dd></div>
        <div><dt>Aberta em</dt><dd>{formatarQuando(nc.aberta_em)}</dd></div>
      </dl>
      <p className="rotulo" style={{ marginTop: 14 }}>Problema</p><p>{nc.descricao}</p>
      {nc.solucao && <><p className="rotulo" style={{ marginTop: 10 }}>Solução proposta</p><p>{nc.solucao}</p></>}
      {nc.fotos.length > 0 && <div className="fotos" style={{ marginTop: 12 }}>{nc.fotos.map((f, i) => <Foto key={i} foto={f} />)}</div>}

      {(acoes.length > 0 || esperaEngenheiro) && (
        <section className="cartao">
          {esperaEngenheiro && <p className="sub" style={{ marginTop: 0 }}>Corrigida: aguardando o engenheiro aprovar ou reprovar.</p>}
          {reprovando && (
            <div className="campo" style={{ marginTop: 0 }}>
              <label htmlFor="nc-motivo">Por que a correção foi reprovada?</label>
              <textarea id="nc-motivo" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            </div>
          )}
          <div className="barra-3d">
            {acoes.map((a) => (
              <button key={a.acao} className={`btn ${a.acao === 'reprovar' ? 'leve perigo' : ''}`} disabled={reprovando && a.acao === 'reprovar' && !motivo.trim()}
                onClick={() => agir(a)}>{reprovando && a.acao === 'reprovar' ? 'Confirmar reprovação' : a.rotulo}</button>
            ))}
            {reprovando && <button className="btn leve" onClick={() => { setReprovando(false); setMotivo('') }}>Cancelar</button>}
          </div>
        </section>
      )}

      <p className="rotulo" style={{ marginTop: 20 }}>Linha do tempo</p>
      <ol className="linha-tempo">
        {nc.timeline.map((t, i) => <li key={i}><b>{formatarQuando(t.em)}</b>{t.texto}</li>)}
      </ol>
    </Folha>
  )
}

function EditorModelo({ modelo, modelos, podeEditar, aoFechar, aoSalvar }) {
  const avisar = useAviso()
  const novo = !modelo.id
  const inicial = novo
    ? { codigo: proximoCodigo(modelos, 'FVS-'), nome: '', categoria: CATEGORIAS_FVS[0], grupos: [{ nome: GRUPOS_SUGERIDOS[0], itens: [{ id: '', titulo: '' }] }] }
    : JSON.parse(JSON.stringify(modelo))
  const [m, setM] = useState(inicial)
  const [tentou, setTentou] = useState(false)
  const [confirmar, setConfirmar] = useState(null) // 'fechar' | índice do grupo a tirar
  const erros = validarModeloFvs(m)
  const mudouAlgo = JSON.stringify(m) !== JSON.stringify(inicial)
  const mudarGrupo = (gi, fn) => setM((x) => ({ ...x, grupos: x.grupos.map((g, i) => (i === gi ? fn(g) : g)) }))

  if (!podeEditar) {
    return (
      <Folha titulo={`${modelo.codigo} · ${modelo.nome}`} aoFechar={aoFechar}>
        <p className="sub" style={{ marginTop: 0 }}>{modelo.categoria} · versão {modelo.versao}. Só o engenheiro edita os modelos.</p>
        {modelo.grupos.map((g, gi) => (
          <section key={gi} className="quadro" style={{ marginTop: 18 }}>
            <h3>{gi + 1}. {g.nome}<span>{g.itens.length}</span></h3>
            <ul className="lista-texto">{g.itens.map((it, ii) => <li key={it.id}><b>{gi + 1}.{ii + 1}</b> {it.titulo}</li>)}</ul>
          </section>
        ))}
      </Folha>
    )
  }

  async function salvar(e) {
    e.preventDefault()
    setTentou(true)
    if (Object.keys(erros).length) return
    const r = await salvarModeloFvs(m)
    if (r.erro) return avisar(r.erro)
    aoSalvar(r.data)
  }

  return (
    <Folha titulo={novo ? 'Novo modelo de FVS' : `Editar ${modelo.codigo}`} aoFechar={() => (mudouAlgo ? setConfirmar('fechar') : aoFechar())}>
      {confirmar === 'fechar' ? (
        <div className="confirmar" role="alertdialog" aria-label="Descartar as mudanças?">
          <p><b>Descartar as mudanças no modelo?</b></p>
          <div className="barra-3d"><button className="btn" onClick={() => setConfirmar(null)} autoFocus>Continuar editando</button><button className="btn leve" onClick={aoFechar}>Descartar</button></div>
        </div>
      ) : (
        <form className="form-diario" onSubmit={salvar} noValidate>
          {!novo && <p className="sub" style={{ marginTop: 0 }}>Ao salvar, o modelo passa para a versão {modelo.versao + 1}. As vistorias já feitas guardam a versão que usaram.</p>}
          <div className="campo"><label htmlFor="md-cod">Código</label><input id="md-cod" type="text" value={m.codigo} onChange={(e) => setM({ ...m, codigo: e.target.value })} />{tentou && erros.codigo && <p className="erro-campo">{erros.codigo}</p>}</div>
          <div className="campo"><label htmlFor="md-nome">Serviço</label><input id="md-nome" type="text" value={m.nome} placeholder="Revestimento cerâmico" onChange={(e) => setM({ ...m, nome: e.target.value })} />{tentou && erros.nome && <p className="erro-campo">{erros.nome}</p>}</div>
          <div className="campo"><label htmlFor="md-cat">Categoria</label>
            <select id="md-cat" className="campo-select" value={m.categoria} onChange={(e) => setM({ ...m, categoria: e.target.value })}>{CATEGORIAS_FVS.map((c) => <option key={c}>{c}</option>)}</select>
          </div>
          <datalist id="grupos-sugeridos">{GRUPOS_SUGERIDOS.map((g) => <option key={g} value={g} />)}</datalist>
          {m.grupos.map((g, gi) => (
            <fieldset key={gi} className="campo grupo-modelo">
              <legend>Grupo {gi + 1}</legend>
              <input type="text" aria-label={`Nome do grupo ${gi + 1}`} list="grupos-sugeridos" value={g.nome} onChange={(e) => mudarGrupo(gi, (x) => ({ ...x, nome: e.target.value }))} />
              {g.itens.map((it, ii) => (
                <div key={ii} className="linha-item">
                  <span>{gi + 1}.{ii + 1}</span>
                  <input type="text" aria-label={`Item ${gi + 1}.${ii + 1}`} value={it.titulo} placeholder="O que conferir" onChange={(e) => mudarGrupo(gi, (x) => ({ ...x, itens: x.itens.map((y, j) => (j === ii ? { ...y, titulo: e.target.value } : y)) }))} />
                  <button type="button" className="link" onClick={() => mudarGrupo(gi, (x) => ({ ...x, itens: x.itens.filter((_, j) => j !== ii) }))}>Tirar</button>
                </div>
              ))}
              <div className="barra-3d" style={{ marginTop: 6 }}>
                <button type="button" className="btn leve" onClick={() => mudarGrupo(gi, (x) => ({ ...x, itens: [...x.itens, { id: '', titulo: '' }] }))}><Icone nome="somar" />Item</button>
                {confirmar === gi ? (
                  <>
                    <button type="button" className="btn leve perigo" onClick={() => { setM({ ...m, grupos: m.grupos.filter((_, i) => i !== gi) }); setConfirmar(null) }}>Confirmar: tirar o grupo e os {g.itens.length} itens</button>
                    <button type="button" className="btn leve" onClick={() => setConfirmar(null)}>Manter</button>
                  </>
                ) : <button type="button" className="link" onClick={() => setConfirmar(gi)}>Tirar o grupo</button>}
              </div>
              {tentou && erros[`grupo_${gi}`] && <p className="erro-campo">{erros[`grupo_${gi}`]}</p>}
            </fieldset>
          ))}
          <button type="button" className="btn leve" style={{ marginTop: 12 }} onClick={() => setM({ ...m, grupos: [...m.grupos, { nome: GRUPOS_SUGERIDOS[Math.min(m.grupos.length, 2)], itens: [{ id: '', titulo: '' }] }] })}><Icone nome="somar" />Grupo</button>
          {tentou && erros.grupos && <p className="erro-campo">{erros.grupos}</p>}
          <button type="submit" className="btn largo" style={{ marginTop: 20 }}>Salvar o modelo</button>
          {tentou && Object.keys(erros).length > 0 && <p className="erro-campo" role="alert">Falta corrigir {Object.keys(erros).length === 1 ? 'um ponto' : `${Object.keys(erros).length} pontos`} acima.</p>}
        </form>
      )}
    </Folha>
  )
}
