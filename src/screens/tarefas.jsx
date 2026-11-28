import { useState } from 'react'
import { Cabecalho, Estados, Icone, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { listarTarefas, marcarTarefa } from '../lib/dados.js'
import { formatarData, hojeISO, diasEntre } from '../lib/datas.js'
import { QUADRANTES } from '../lib/regras.js'
import { pode } from '../lib/permissoes.js'

// Lista de afazeres. A equipe de campo vê só as dela; o engenheiro vê todas.
export function Tarefas({ usuario }) {
  const avisar = useAviso()
  const { carregando, erro, data } = useCarregar(listarTarefas)
  const [filtro, setFiltro] = useState('abertas')
  const [marcadas, setMarcadas] = useState({}) // atualização otimista: id -> concluida

  async function alternar(t) {
    const nova = !(marcadas[t.id] ?? t.concluida)
    setMarcadas((m) => ({ ...m, [t.id]: nova }))
    const r = await marcarTarefa(t.id, nova)
    if (r.erro) {
      setMarcadas((m) => ({ ...m, [t.id]: !nova }))
      avisar(r.erro)
    } else avisar(nova ? 'Tarefa concluída' : 'Tarefa reaberta')
  }

  const ehEngenheiro = usuario.perfil === 'engenheiro'
  return (
    <>
      <Cabecalho rotulo="Tarefas" titulo={ehEngenheiro ? 'Lista de afazeres' : 'Minhas tarefas'}
        acao={pode(usuario.perfil, 'gerenciar_tarefas') && <button className="link" onClick={() => avisar('Nova tarefa: em breve')}>Nova tarefa</button>} />
      <div className="abas" role="group" aria-label="Filtrar tarefas">
        <button aria-pressed={filtro === 'abertas'} onClick={() => setFiltro('abertas')}>Abertas</button>
        <button aria-pressed={filtro === 'concluidas'} onClick={() => setFiltro('concluidas')}>Concluídas</button>
      </div>
      <Estados carregando={carregando} erro={erro}>
        {data && <Lista tarefas={data} filtro={filtro} marcadas={marcadas} alternar={alternar} podeMarcar={pode(usuario.perfil, 'concluir_tarefa')} />}
      </Estados>
    </>
  )
}

function Lista({ tarefas, filtro, marcadas, alternar, podeMarcar }) {
  const hoje = hojeISO()
  const concluida = (t) => marcadas[t.id] ?? t.concluida
  // A aba usa o estado de quando a tela abriu: a tarefa recém-marcada fica riscada à vista, sem sumir do dedo.
  const visiveis = tarefas.filter((t) => (filtro === 'abertas') === !t.concluida)
  if (visiveis.length === 0) {
    return <Vazio icone="tarefas" titulo={filtro === 'abertas' ? 'Nenhuma tarefa aberta' : 'Nenhuma tarefa concluída ainda'}
      texto={filtro === 'abertas' ? 'Tudo em dia por aqui.' : 'As tarefas que você marcar como feitas aparecem aqui.'} />
  }
  return QUADRANTES.map((q) => {
    const doQuadro = visiveis.filter((t) => t.quadrante === q.id).sort((a, b) => (a.prazo ?? '9').localeCompare(b.prazo ?? '9'))
    if (doQuadro.length === 0) return null
    return (
      <section key={q.id} className="quadro" style={{ marginTop: 28 }}>
        <h3>{q.nome}<span>{doQuadro.length}</span></h3>
        {doQuadro.map((t) => {
          const atraso = t.prazo ? diasEntre(t.prazo, hoje) : null
          return (
            <div key={t.id} className="marcar" data-feita={concluida(t)}>
              <button className="alvo" role="checkbox" aria-checked={concluida(t)} onClick={() => podeMarcar && alternar(t)} disabled={!podeMarcar}
                aria-label={t.titulo}>
                <span className="caixa">{concluida(t) && <Icone nome="certo" />}</span>
              </button>
              <div>
                <div className="titulo" style={{ fontFamily: 'var(--serif)', fontSize: 21 }}>{t.titulo}</div>
                <div className="meta" style={{ fontSize: 15, color: 'var(--tinta-2)', marginTop: 4 }}>
                  {t.responsavel} · {t.prazo
                    ? <span style={{ color: atraso > 0 && !concluida(t) ? 'var(--critico)' : undefined, fontWeight: atraso > 0 ? 600 : 400 }}>
                        {atraso > 0 ? `atrasada desde ${formatarData(t.prazo)}` : atraso === 0 ? 'para hoje' : `até ${formatarData(t.prazo)}`}
                      </span>
                    : 'sem prazo'}
                </div>
              </div>
            </div>
          )
        })}
      </section>
    )
  })
}
