import { Cabecalho, Estados, Selo, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { buscarVarios, listarContratos, listarMedicoes } from '../lib/dados.js'
import { formatarData } from '../lib/datas.js'
import { formatarReais } from '../lib/formato.js'
import { seloMedicao } from '../lib/regras.js'

// Medições por contrato. Só o engenheiro abre esta tela.
export function Medicoes() {
  const avisar = useAviso()
  const { carregando, erro, data } = useCarregar(() => buscarVarios({ medicoes: listarMedicoes, contratos: listarContratos }))

  return (
    <>
      <Cabecalho rotulo="Medições" titulo="Medições" sub="Agrupadas por contrato, a mais recente primeiro."
        acao={data?.contratos.length > 0 && <button className="link" onClick={() => avisar('Nova medição: em breve')}>Nova medição</button>} />
      <Estados carregando={carregando} erro={erro}>
        {data && data.medicoes.length === 0 && (
          <Vazio icone="medicoes" titulo="Nenhuma medição ainda" texto="Quando um empreiteiro executar serviço, a primeira medição dele aparece aqui."
            botao={data.contratos.length ? 'Criar a primeira medição' : null} aoClicar={() => avisar('Nova medição: em breve')} />
        )}
        {data && data.contratos.map((c) => {
          const doContrato = data.medicoes.filter((m) => m.contrato_id === c.id).sort((a, b) => b.numero - a.numero)
          if (doContrato.length === 0) return null
          return (
            <section key={c.id} className="quadro" style={{ marginTop: 32 }}>
              <h3>{c.fornecedor}<span>{doContrato[0].acumulado_pct}% medido</span></h3>
              {doContrato.map((m) => (
                <button key={m.id} className="item" onClick={() => avisar('Abrir a medição: em breve')}>
                  <div className="linha"><span className="titulo">Medição nº {m.numero}</span><span className="valor">{formatarReais(m.valor)}</span></div>
                  <div className="meta"><Selo selo={seloMedicao(m)} /><span>{formatarData(m.periodo_inicio)} a {formatarData(m.periodo_fim)} · acumulado {m.acumulado_pct}%</span></div>
                </button>
              ))}
            </section>
          )
        })}
      </Estados>
    </>
  )
}
