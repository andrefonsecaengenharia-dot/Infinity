import { useState } from 'react'
import { Cabecalho, Estados, Selo, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { listarContratos } from '../lib/dados.js'
import { formatarDataCompleta, hojeISO } from '../lib/datas.js'
import { formatarReaisCurto } from '../lib/formato.js'
import { seloContrato, situacaoContrato } from '../lib/regras.js'

// Contratos com aviso de vencimento. Só o engenheiro abre esta tela.
export function Contratos() {
  const avisar = useAviso()
  const { carregando, erro, data } = useCarregar(listarContratos)
  const [verEncerrados, setVerEncerrados] = useState(false)
  const hoje = hojeISO()

  return (
    <>
      <Cabecalho rotulo="Contratos" titulo="Contratos da obra" sub="O vencimento mais próximo aparece primeiro."
        acao={<button className="link" onClick={() => avisar('Novo contrato: em breve')}>Novo contrato</button>} />
      <div className="abas" role="group" aria-label="Filtrar contratos">
        <button aria-pressed={!verEncerrados} onClick={() => setVerEncerrados(false)}>Ativos</button>
        <button aria-pressed={verEncerrados} onClick={() => setVerEncerrados(true)}>Encerrados</button>
      </div>
      <Estados carregando={carregando} erro={erro}>
        {data && (() => {
          const lista = data.filter((c) => (situacaoContrato(c, hoje) === 'encerrado') === verEncerrados).sort((a, b) => a.vencimento.localeCompare(b.vencimento))
          if (lista.length === 0) return <Vazio icone="contratos" titulo={verEncerrados ? 'Nenhum contrato encerrado' : 'Nenhum contrato ativo'} texto="Cadastre o contrato e o sistema avisa 30 dias antes de vencer." />
          return lista.map((c) => (
            <div key={c.id} className="item">
              <div className="linha"><span className="titulo">{c.fornecedor}</span><span className="valor">{formatarReaisCurto(c.valor)}</span></div>
              <div className="meta"><Selo selo={seloContrato(c, hoje)} /><span>{c.objeto} · vence em {formatarDataCompleta(c.vencimento)}</span></div>
            </div>
          ))
        })()}
      </Estados>
    </>
  )
}
