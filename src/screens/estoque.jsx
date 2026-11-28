import { Cabecalho, Estados, Selo, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { listarMateriais } from '../lib/dados.js'
import { formatarData } from '../lib/datas.js'
import { formatarNumero } from '../lib/formato.js'
import { abaixoDoMinimo, seloMaterial } from '../lib/regras.js'
import { pode } from '../lib/permissoes.js'

// Estoque do canteiro: saldo, mínimo e última movimentação. Sem valores em reais.
export function Estoque({ usuario }) {
  const avisar = useAviso()
  const { carregando, erro, data } = useCarregar(listarMateriais)
  const podeMexer = pode(usuario.perfil, 'movimentar_estoque')

  return (
    <>
      <Cabecalho rotulo="Estoque" titulo="Materiais" sub="Saldo, mínimo e última movimentação do canteiro."
        acao={podeMexer && data?.length > 0 && <button className="link" onClick={() => avisar('Entrada e saída: em breve')}>Movimentar</button>} />
      <Estados carregando={carregando} erro={erro}>
        {data && data.length === 0 && (
          <Vazio icone="estoque" titulo="Nenhum material ainda"
            texto="Cadastre o primeiro material e o sistema passa a avisar quando o saldo ficar abaixo do mínimo."
            botao={podeMexer ? 'Cadastrar o primeiro material' : null} aoClicar={() => avisar('Cadastrar material: em breve')} />
        )}
        {data && data.length > 0 && (
          <>
            <p className="sub" style={{ marginTop: 18 }}>
              {data.filter(abaixoDoMinimo).length} de {data.length} materiais abaixo do mínimo
            </p>
            {[...data].sort((a, b) => a.saldo / a.minimo - b.saldo / b.minimo).map((m) => (
              <div key={m.id} className="item">
                <div className="linha"><span className="titulo">{m.nome}</span><span className="valor">{formatarNumero(m.saldo)} {m.unidade}</span></div>
                <div className="meta">
                  <Selo selo={seloMaterial(m)} />
                  <span>mínimo {formatarNumero(m.minimo)} {m.unidade} · mexido em {formatarData(m.ultima_movimentacao)}</span>
                </div>
              </div>
            ))}
          </>
        )}
      </Estados>
    </>
  )
}
