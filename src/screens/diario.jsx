import { useEffect, useState } from 'react'
import { Cabecalho, Estados, Folha, Icone, lerFotosLocais, Selo, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { resumoFotos } from '../lib/fotos.js'
import { lancarDiario, listarDiarios, NUVEM } from '../lib/dados.js'
import { formatarData, hojeISO, nomeDoDia } from '../lib/datas.js'
import { CLIMAS, diarioEmBranco, montarDiario, temAlgoPreenchido, validarDiario } from '../lib/diario.js'
import { pode } from '../lib/permissoes.js'

// Diário de obra: a equipe de campo lança; o engenheiro revisa.
export function Diario({ params, goto, usuario }) {
  const avisar = useAviso()
  const { carregando, erro, data, recarregar } = useCarregar(listarDiarios)
  const hoje = hojeISO()
  const podeLancar = pode(usuario.perfil, 'lancar_diario')
  const [novos, setNovos] = useState([]) // lançados agora, antes da lista recarregar (otimista)
  const [formAberto, setFormAberto] = useState(false)

  const diarios = data ? [...novos.filter((n) => !data.some((d) => d.id === n.id)), ...data] : null

  async function salvar(registro) {
    const provisorio = { ...registro, id: `provisorio-${Date.now()}`, lancado_por: usuario.nome }
    setNovos((n) => [provisorio, ...n])
    setFormAberto(false)
    const r = await lancarDiario(registro)
    if (r.erro) {
      setNovos((n) => n.filter((x) => x.id !== provisorio.id))
      avisar(`Não salvou: ${r.erro}`)
      return
    }
    setNovos((n) => n.map((x) => (x.id === provisorio.id ? r.data : x)))
    avisar(`Diário de ${formatarData(r.data.data)} lançado`)
  }

  return (
    <Estados carregando={carregando} erro={erro} tentar={recarregar}>
      {diarios && (params?.id
        ? <Detalhe diario={diarios.find((d) => d.id === params.id)} voltar={() => goto('diario')} />
        : <Lista diarios={diarios} hoje={hoje} goto={goto} podeLancar={podeLancar} abrir={() => setFormAberto(true)} />)}
      {formAberto && (
        <FormDiario hoje={hoje} diariosDaObra={diarios ?? []} aoSalvar={salvar} aoFechar={() => setFormAberto(false)}
          abrirExistente={(id) => { setFormAberto(false); goto('diario', { id }) }} />
      )}
    </Estados>
  )
}

function Lista({ diarios, hoje, goto, podeLancar, abrir }) {
  const ordenados = [...diarios].sort((a, b) => b.data.localeCompare(a.data))
  const deHoje = ordenados.find((d) => d.data === hoje)
  return (
    <>
      <Cabecalho rotulo="Diário de obra" titulo={`Hoje, ${formatarData(hoje)}`} sub={deHoje ? `Lançado por ${deHoje.lancado_por}` : 'O diário de hoje ainda não foi lançado.'}
        acao={podeLancar && <button className="link" onClick={abrir}>Novo registro</button>} />
      <div className="traco" />
      {!deHoje && podeLancar && <button className="btn largo" style={{ marginTop: 16 }} onClick={abrir}><Icone nome="somar" />Lançar o diário de hoje</button>}
      {deHoje && <button className="btn leve largo" style={{ marginTop: 16 }} onClick={() => goto('diario', { id: deHoje.id })}>Ver o diário de hoje</button>}

      <h2>Dias anteriores</h2>
      {ordenados.length === 0 && <Vazio icone="diario" titulo="Nenhum diário ainda" texto="O primeiro diário lançado aparece aqui, com clima, efetivo e fotos do dia."
        botao={podeLancar ? 'Lançar o primeiro diário' : null} aoClicar={abrir} />}
      {ordenados.filter((d) => d.data !== hoje).map((d) => {
        const pessoas = d.efetivo.reduce((s, e) => s + e.qtd, 0)
        const pior = d.ocorrencias.find((o) => o.tipo === 'critico') ?? d.ocorrencias[0]
        return (
          <button key={d.id} className="item" onClick={() => goto('diario', { id: d.id })}>
            <div className="titulo">{nomeDoDia(d.data)}, {formatarData(d.data)}</div>
            <div className="meta">
              {pior ? <Selo selo={{ tipo: pior.tipo, texto: pior.titulo }} /> : <Selo selo={{ tipo: 'ok', texto: 'Sem ocorrências' }} />}
              <span>{pessoas} pessoas · {d.choveu ? 'com chuva' : 'sem chuva'} · {d.lancado_por}</span>
            </div>
          </button>
        )
      })}
    </>
  )
}

// O formulário do diário, dentro do painel. As regras moram em lib/diario.js.
function FormDiario({ hoje, diariosDaObra, aoSalvar, aoFechar, abrirExistente }) {
  const [form, setForm] = useState(() => diarioEmBranco(hoje))
  const [tocados, setTocados] = useState({})
  const [tentouSalvar, setTentouSalvar] = useState(false)
  const [confirmarFechar, setConfirmarFechar] = useState(false)

  const erros = validarDiario(form, { diariosDaObra })
  const ver = (campo) => (tentouSalvar || tocados[campo]) && erros[campo]
  const mudar = (campo, valor) => { setForm((f) => ({ ...f, [campo]: valor })); setTocados((t) => ({ ...t, [campo]: true })) }
  const mudarEfetivo = (i, campo, valor) => {
    setForm((f) => ({ ...f, efetivo: f.efetivo.map((e, j) => (j === i ? { ...e, [campo]: valor } : e)) }))
    setTocados((t) => ({ ...t, [`efetivo_${i}`]: true, efetivo: true }))
  }
  const existente = diariosDaObra.find((d) => d.data === form.data)

  // Miniaturas só no aparelho: ao descartar, libera a memória delas.
  const descartar = () => { form.fotos.forEach((f) => URL.revokeObjectURL(f.url)); aoFechar() }
  const pedirFechar = () => {
    if (temAlgoPreenchido(form, hoje)) setConfirmarFechar(true)
    else descartar()
  }

  useEffect(() => { document.getElementById('diario-data')?.focus() }, [])

  function escolherFotos(e) {
    lerFotosLocais(e).then((novas) => setForm((f) => ({ ...f, fotos: [...f.fotos, ...novas] })))
  }
  function tirarFoto(i) {
    URL.revokeObjectURL(form.fotos[i].url)
    setForm((f) => ({ ...f, fotos: f.fotos.filter((_, j) => j !== i) }))
  }
  function enviar(e) {
    e.preventDefault()
    setTentouSalvar(true)
    if (Object.keys(erros).length) {
      document.querySelector('.form-diario [aria-invalid="true"]')?.focus()
      return
    }
    aoSalvar(montarDiario(form, ''))
  }

  return (
    <Folha titulo="Lançar diário" aoFechar={pedirFechar}>
      {confirmarFechar ? (
        <div className="confirmar" role="alertdialog" aria-label="Descartar o que foi preenchido?">
          <p><b>Descartar o que você preencheu?</b></p>
          <p className="sub">O diário não foi salvo. Se descartar, tudo o que você digitou e as fotos escolhidas se perdem.</p>
          <div className="barra-3d">
            <button className="btn" onClick={() => setConfirmarFechar(false)} autoFocus>Continuar preenchendo</button>
            <button className="btn leve" onClick={descartar}>Descartar</button>
          </div>
        </div>
      ) : (
        <form className="form-diario" onSubmit={enviar} noValidate>
          <Campo id="diario-data" rotulo="Data" erro={ver('data')}>
            <input id="diario-data" type="date" value={form.data} max="2100-12-31" aria-invalid={!!ver('data')} aria-describedby="diario-data-erro"
              onChange={(e) => mudar('data', e.target.value)} />
          </Campo>
          {ver('data') && existente && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => abrirExistente(existente.id)}>Abrir o diário de {formatarData(existente.data)}</button>}

          {[['clima_manha', 'Clima da manhã'], ['clima_tarde', 'Clima da tarde']].map(([campo, rotulo]) => (
            <fieldset key={campo} className="campo">
              <legend>{rotulo}</legend>
              <div className="pills" role="radiogroup" aria-label={rotulo}>
                {CLIMAS.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={form[campo] === c} onClick={() => mudar(campo, c)}>{c}</button>
                ))}
              </div>
            </fieldset>
          ))}

          <Campo id="diario-temp" rotulo="Temperatura (°C), se souber" erro={ver('temperatura')}>
            <input id="diario-temp" type="text" inputMode="decimal" value={form.temperatura} placeholder="Ex.: 28" aria-invalid={!!ver('temperatura')}
              aria-describedby="diario-temp-erro" onChange={(e) => mudar('temperatura', e.target.value)} />
          </Campo>

          <fieldset className="campo">
            <legend>Efetivo: quantas pessoas trabalharam</legend>
            {form.efetivo.map((e, i) => (
              <div key={i} className="linha-efetivo">
                {e.padrao
                  ? <label htmlFor={`efetivo-${i}`} className="nome-equipe">{e.equipe}</label>
                  : <input aria-label="Nome da equipe" value={e.equipe} placeholder="Nome da equipe" onChange={(ev) => mudarEfetivo(i, 'equipe', ev.target.value)} />}
                <input id={`efetivo-${i}`} type="text" inputMode="numeric" pattern="[0-9]*" value={e.qtd} placeholder="0"
                  aria-label={e.padrao ? undefined : 'Quantidade de pessoas'} aria-invalid={!!ver(`efetivo_${i}`)}
                  onChange={(ev) => mudarEfetivo(i, 'qtd', ev.target.value)} />
                {!e.padrao && <button type="button" className="link" onClick={() => setForm((f) => ({ ...f, efetivo: f.efetivo.filter((_, j) => j !== i) }))}>Tirar</button>}
                {ver(`efetivo_${i}`) && <p className="erro-campo">{erros[`efetivo_${i}`]}</p>}
              </div>
            ))}
            <button type="button" className="btn leve" onClick={() => setForm((f) => ({ ...f, efetivo: [...f.efetivo, { equipe: '', qtd: '', padrao: false }] }))}>
              <Icone nome="somar" />Equipe
            </button>
            {ver('efetivo') && <p className="erro-campo" role="alert">{erros.efetivo}</p>}
          </fieldset>

          <Campo id="diario-servicos" rotulo="Serviços executados (um por linha)" erro={ver('servicos')}>
            <textarea id="diario-servicos" rows={4} value={form.servicos} placeholder={'Alvenaria do 14º, fachada norte\nArmação da laje do 23º'}
              aria-invalid={!!ver('servicos')} aria-describedby="diario-servicos-erro" onChange={(e) => mudar('servicos', e.target.value)} />
          </Campo>

          <Campo id="diario-ocorrencias" rotulo="Ocorrências (uma por linha), se houver">
            <textarea id="diario-ocorrencias" rows={3} value={form.ocorrencias} placeholder="Falta de bloco no 14º" onChange={(e) => mudar('ocorrencias', e.target.value)} />
            <label className="marcar-linha">
              <input type="checkbox" checked={form.parou} onChange={(e) => mudar('parou', e.target.checked)} />
              Alguma ocorrência parou um serviço (fica marcada como crítica)
            </label>
          </Campo>

          <fieldset className="campo">
            <legend>Fotos</legend>
            <p className="sub" style={{ marginTop: 0 }}>{NUVEM ? "As fotos vão para o servidor da obra ao salvar." : "Sem o servidor ligado, as fotos ficam só neste aparelho e somem ao recarregar a página."}</p>
            {form.fotos.length > 0 && (
              <div className="fotos">
                {form.fotos.map((f, i) => (
                  <div key={f.url} className="foto-mini">
                    <img src={f.url} alt={f.nome} />
                    <button type="button" className="link" onClick={() => tirarFoto(i)} aria-label={`Tirar a foto ${f.nome}`}>Tirar</button>
                  </div>
                ))}
              </div>
            )}
            {form.fotos.length > 0 && <p className="sub" style={{ margin: '6px 0 0' }}>{resumoFotos(form.fotos)}</p>}
            <label className="btn leve arquivo" style={{ marginTop: 10 }}>
              <input type="file" accept="image/*" multiple onChange={escolherFotos} />
              <Icone nome="somar" />Escolher fotos
            </label>
          </fieldset>

          <button type="submit" className="btn largo" style={{ marginTop: 20 }}>Salvar o diário</button>
          {tentouSalvar && Object.keys(erros).length > 0 && <p className="erro-campo" role="alert">Falta corrigir {Object.keys(erros).length === 1 ? 'um campo' : `${Object.keys(erros).length} campos`} acima.</p>}
        </form>
      )}
    </Folha>
  )
}

function Campo({ id, rotulo, erro, children }) {
  return (
    <div className="campo">
      <label htmlFor={id}>{rotulo}</label>
      {children}
      {erro && <p id={`${id}-erro`} className="erro-campo">{erro}</p>}
    </div>
  )
}

function Detalhe({ diario, voltar }) {
  if (!diario) return <Vazio icone="diario" titulo="Diário não encontrado" texto="Ele pode ter sido de outra obra." botao="Voltar para o diário" aoClicar={voltar} />
  const total = diario.efetivo.reduce((s, e) => s + e.qtd, 0)
  return (
    <>
      <Cabecalho rotulo="Diário de obra" titulo={`${nomeDoDia(diario.data)}, ${formatarData(diario.data)}`} sub={`Lançado por ${diario.lancado_por}`}
        acao={<button className="link" onClick={voltar}>Voltar</button>} />
      <div className="traco" />
      <section className="cartao">
        <p className="rotulo">Clima</p>
        <div className="clima">
          <div><b>{diario.temperatura == null ? '—' : `${diario.temperatura.toLocaleString('pt-BR')} °C`}</b>temperatura</div>
          <div><b>{diario.clima_manha}</b>manhã</div>
          <div><b>{diario.clima_tarde}</b>tarde</div>
          <div><b>{diario.choveu ? 'Choveu' : 'Sem chuva'}</b>chuva</div>
        </div>
      </section>
      <section className="cartao">
        <p className="rotulo">Efetivo · {total} pessoas</p>
        <ul className="efetivo">{diario.efetivo.map((e, i) => <li key={i}><b>{e.qtd}</b><span>{e.equipe}</span></li>)}</ul>
      </section>
      <section className="cartao">
        <p className="rotulo">Serviços executados</p>
        <ul className="lista-texto">{diario.servicos.map((s, i) => <li key={i}>{s.titulo}{s.detalhe && <small>{s.detalhe}</small>}</li>)}</ul>
      </section>
      <section className="cartao">
        <p className="rotulo">Ocorrências</p>
        {diario.ocorrencias.length === 0
          ? <p className="sub">Nenhuma ocorrência neste dia.</p>
          : <ul className="lista-texto">{diario.ocorrencias.map((o, i) => <li key={i}><Selo selo={{ tipo: o.tipo, texto: o.tipo === 'critico' ? 'Crítico' : 'Atenção' }} /> {o.titulo}{o.detalhe && <small>{o.detalhe}</small>}</li>)}</ul>}
      </section>
      <section className="cartao">
        <p className="rotulo">Fotos · {diario.fotos.length}</p>
        {diario.fotos.length === 0
          ? <p className="sub">Nenhuma foto neste dia.</p>
          : <div className="fotos">{diario.fotos.map((f, i) => (typeof f === 'string'
            ? <div key={i} className="foto">{f}</div>
            : <img key={i} className="foto" src={f.url} alt={f.nome} />))}</div>}
      </section>
    </>
  )
}
