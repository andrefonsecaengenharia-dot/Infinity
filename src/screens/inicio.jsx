import { Cabecalho, Estados, Icone, Selo, useCarregar, useAviso } from '../components/index.jsx'
import { buscarVarios, listarContratos, listarDiarios, listarFrentes, listarMateriais, listarPavimentos, listarTarefas } from '../lib/dados.js'
import { hojeISO, formatarData, formatarDataLonga } from '../lib/datas.js'
import { QUADRANTES, montarPainel, situacaoContrato } from '../lib/regras.js'
import { useObra } from '../lib/ObraContext.jsx'

// Painel do dia: o que está parado, o que vence e o que é urgente, pela Matriz de Eisenhower.
export function Inicio({ goto }) {
  const { obra } = useObra()
  const avisar = useAviso()
  const hoje = hojeISO()
  const { carregando, erro, data } = useCarregar(() => buscarVarios({
    frentes: listarFrentes, tarefas: listarTarefas, contratos: listarContratos,
    materiais: listarMateriais, diarios: listarDiarios, pavimentos: listarPavimentos,
  }))

  return (
    <>
      <Cabecalho
        rotulo={formatarDataLonga(hoje)}
        titulo={obra?.nome}
        sub={obra?.etapa_atual}
        acao={<button className="link" onClick={() => avisar('Editar a obra: em breve')}>Editar obra</button>}
      />
      <div className="traco" />
      <Estados carregando={carregando} erro={erro}>
        {data && <Painel data={data} hoje={hoje} goto={goto} />}
      </Estados>
    </>
  )
}

function Painel({ data, hoje, goto }) {
  const quadros = montarPainel({ ...data, hoje })
  const ultimo = [...data.diarios].sort((a, b) => b.data.localeCompare(a.data))[0]
  const lancadoHoje = data.diarios.some((d) => d.data === hoje)
  const pessoas = ultimo ? ultimo.efetivo.reduce((s, e) => s + e.qtd, 0) : 0
  const paradas = data.frentes.filter((f) => f.status === 'parada')
  const vencendo = data.contratos.filter((c) => ['vencido', 'vence_em_breve'].includes(situacaoContrato(c, hoje)))

  return (
    <>
      <ul className="numeros">
        <li>
          <span className="n">{pessoas}</span>
          <span className="t">pessoas no canteiro<small>{ultimo ? `pelo diário de ${ultimo.data === hoje ? 'hoje' : formatarData(ultimo.data)}` : 'nenhum diário lançado ainda'}</small></span>
        </li>
        <li>
          <span className={`n ${paradas.length ? 'critico' : ''}`}>{paradas.length}</span>
          <span className="t">{paradas.length === 1 ? 'frente parada' : 'frentes paradas'}<small>{paradas.length ? 'veja em "Fazer agora"' : 'tudo andando'}</small></span>
        </li>
        <li>
          <span className={`n ${vencendo.length ? 'atencao' : ''}`}>{vencendo.length}</span>
          <span className="t">{vencendo.length === 1 ? 'contrato vencendo' : 'contratos vencendo'}<small>em até 30 dias</small></span>
        </li>
      </ul>

      <section className="cartao acao-dia">
        <div><p className="rotulo">Diário de hoje</p><strong>{lancadoHoje ? 'Lançado' : 'Ainda não lançado'}</strong></div>
        <button className="btn" onClick={() => goto('diario')}><Icone nome="diario" />{lancadoHoje ? 'Ver o diário de hoje' : 'Ir para o diário'}</button>
      </section>

      <h2>O que fazer hoje</h2>
      <p className="sub">Organizado pela Matriz de Eisenhower</p>
      <div className="matriz">
        {QUADRANTES.map((q) => (
          <section key={q.id} className="quadro" aria-labelledby={`q-${q.id}`}>
            <h3 id={`q-${q.id}`}>{q.nome}<span>{quadros[q.id].length}</span></h3>
            <p className="dica">{q.dica}</p>
            {quadros[q.id].length === 0 && <p className="nada">Nada aqui hoje.</p>}
            {quadros[q.id].map((i) => (
              <button key={i.id} className="item" onClick={() => goto(i.alvo.tela, i.alvo.params)}>
                <div className="titulo">{i.titulo}</div>
                <div className="meta"><Selo selo={i.selo} />{i.meta && <span>{i.meta}</span>}</div>
              </button>
            ))}
          </section>
        ))}
      </div>
    </>
  )
}
