import { useState } from 'react'
import { Cabecalho, Estados, Icone, Selo, useCarregar, useAviso } from '../components/index.jsx'
import { buscarVarios, listarFrentes, listarPavimentos } from '../lib/dados.js'
import { hojeISO } from '../lib/datas.js'
import { formatarReaisCurto } from '../lib/formato.js'
import { STATUS_PAVIMENTO, resumoPavimento, seloFrente, statusPavimento } from '../lib/regras.js'
import { pode } from '../lib/permissoes.js'

// Frentes de serviço e cronograma: o prédio em corte (o "4D" simplificado da v1).
export function Frentes({ params, usuario }) {
  const { carregando, erro, data } = useCarregar(() => buscarVarios({ pavimentos: listarPavimentos, frentes: listarFrentes }))
  return (
    <>
      <Cabecalho rotulo="Frentes de serviço" titulo="O prédio hoje" sub="Toque num pavimento, ou use Acima e Abaixo, para ver as frentes dele." />
      <div className="legenda">
        <span><i className="s-concluido" />Concluído</span><span><i className="s-andamento" />Em andamento</span>
        <span><i className="s-parado" />Parado</span><span><i className="s-nao_iniciado" />Não iniciado</span>
      </div>
      <Estados carregando={carregando} erro={erro}>
        {data && <Predio data={data} inicial={params?.pavimentoId} usuario={usuario} />}
      </Estados>
    </>
  )
}

function Predio({ data, inicial, usuario }) {
  const avisar = useAviso()
  const hoje = hojeISO()
  const deCimaParaBaixo = [...data.pavimentos].sort((a, b) => b.ordem - a.ordem)
  const frentesDe = (pavId) => data.frentes.filter((f) => f.pavimento_id === pavId)
  const status = Object.fromEntries(deCimaParaBaixo.map((p) => [p.id, statusPavimento(frentesDe(p.id))]))
  const padrao = deCimaParaBaixo.find((p) => status[p.id] === 'parado') ?? deCimaParaBaixo.find((p) => status[p.id] === 'andamento') ?? deCimaParaBaixo.at(-1)
  const [selId, setSelId] = useState(inicial && status[inicial] ? inicial : padrao?.id)

  if (deCimaParaBaixo.length === 0) return <p className="sub">Esta obra ainda não tem pavimentos cadastrados.</p>

  const idx = deCimaParaBaixo.findIndex((p) => p.id === selId)
  const sel = deCimaParaBaixo[idx]
  const frentes = frentesDe(sel.id)
  const resumo = resumoPavimento(frentes)
  const verValores = pode(usuario.perfil, 'ver_valores')
  // Nos andares tipo, só alguns nomes aparecem, para o desenho não virar uma parede de texto.
  const mostrarNome = (p) => p.tipo !== 'tipo' || p.id === selId || p.ordem % 5 === 0 || status[p.id] === 'parado'
  const grupos = ['especial-topo', 'tipo', 'baixo', 'especial-base'].map((g) => deCimaParaBaixo.filter((p) =>
    g === 'especial-topo' ? p.tipo === 'especial' && p.ordem > 0 : g === 'especial-base' ? p.tipo === 'especial' && p.ordem === 0 : p.tipo === g))

  return (
    <div className="obra-grade">
      <div className="predio" role="group" aria-label="Corte do prédio, de cima até o térreo">
        {grupos.filter((g) => g.length).map((g, i) => (
          <div className="grupo" key={i}>
            {g.map((p) => (
              <button key={p.id} className={`pav ${p.tipo}`} aria-pressed={p.id === selId} onClick={() => setSelId(p.id)}
                aria-label={`${p.nome}: ${STATUS_PAVIMENTO[status[p.id]]}`}>
                <span className="nome">{mostrarNome(p) ? p.nome : ''}</span><span className={`laje s-${status[p.id]}`} />
              </button>
            ))}
          </div>
        ))}
        <div className="chao" />
      </div>

      <section className="painel-pav" aria-live="polite">
        <div className="passo-pav">
          <button className="btn leve" disabled={idx === 0} onClick={() => setSelId(deCimaParaBaixo[idx - 1].id)}><Icone nome="cima" />Acima</button>
          <button className="btn leve" disabled={idx === deCimaParaBaixo.length - 1} onClick={() => setSelId(deCimaParaBaixo[idx + 1].id)}>Abaixo<Icone nome="baixo" /></button>
        </div>
        <p className="rotulo">{STATUS_PAVIMENTO[status[sel.id]]}</p>
        <h3>{/º$/.test(sel.nome) ? `${sel.nome} pavimento` : sel.nome}</h3>
        <div className="resumo">
          <div><b>{resumo.fisico}%</b>avanço físico</div>
          {verValores && <div><b>{formatarReaisCurto(resumo.executado)}</b>executado de {formatarReaisCurto(resumo.orcado)}</div>}
        </div>
        <div className="barra-prog" aria-hidden="true"><span style={{ width: `${resumo.fisico}%` }} /></div>
        <div style={{ marginTop: 22 }}>
          {frentes.length === 0 && <p className="sub">Nenhuma frente neste pavimento.</p>}
          {frentes.map((f) => (
            <div className="frente" key={f.id}>
              <div className="linha"><span className="titulo">{f.servico}</span><span className="pct">{f.percentual}%</span></div>
              <div className="meta">
                <Selo selo={seloFrente(f, hoje)} />
                <span>{f.responsavel}</span>
                {f.motivo_parada && <b>{f.motivo_parada}</b>}
              </div>
            </div>
          ))}
        </div>
        {pode(usuario.perfil, 'editar_cronograma') && (
          <button className="btn leve largo" style={{ marginTop: 20 }} onClick={() => avisar('Nova frente: em breve')}><Icone nome="somar" />Nova frente neste pavimento</button>
        )}
      </section>
    </div>
  )
}
