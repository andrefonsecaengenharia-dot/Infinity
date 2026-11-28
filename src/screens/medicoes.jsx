import { useState } from 'react'
import { Cabecalho, Estados, Selo, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { AbaMdo } from './mdo.jsx'
import { buscarVarios, listarContratos, listarMedicoes } from '../lib/dados.js'
import { formatarData } from '../lib/datas.js'
import { formatarReais } from '../lib/formato.js'
import { seloMedicao } from '../lib/regras.js'

// Medições: os boletins por contrato e a MDO (quem está fazendo cada peça do modelo).
// Só o engenheiro abre esta tela.
export function Medicoes({ goto, usuario }) {
  const [aba, setAba] = useState('boletins')
  return (
    <>
      <Cabecalho rotulo="Medições" titulo="Medições" sub={aba === 'mdo' ? 'Mão de obra: o modelo andar por andar, e quem está fazendo cada peça.' : 'Agrupadas por contrato, a mais recente primeiro.'} />
      <div className="segmentado" role="tablist" style={{ gridTemplateColumns: '1fr 1fr', maxWidth: 420 }}>
        <button role="tab" aria-selected={aba === 'boletins'} onClick={() => setAba('boletins')}>Boletins</button>
        <button role="tab" aria-selected={aba === 'mdo'} onClick={() => setAba('mdo')}>MDO</button>
      </div>
      {aba === 'boletins' ? <Boletins /> : <AbaMdo goto={goto} usuario={usuario} />}
    </>
  )
}

function Boletins() {
  const avisar = useAviso()
  const { carregando, erro, data } = useCarregar(() => buscarVarios({ medicoes: listarMedicoes, contratos: listarContratos }))

  return (
    <>
      {data?.contratos.length > 0 && <div className="topo" style={{ marginTop: 14 }}><span /><button className="link" onClick={() => avisar('Nova medição: em breve')}>Nova medição</button></div>}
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
