import { useState } from 'react'
import { Cabecalho, Estados, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { alterarVisibilidadeRelatorio, listarRelatorios } from '../lib/dados.js'
import { formatarData } from '../lib/datas.js'
import { pode } from '../lib/permissoes.js'

// Relatórios. O engenheiro escolhe quem vê cada um; equipe e cliente só veem o que foi liberado.
export function Relatorios({ usuario }) {
  const avisar = useAviso()
  const { carregando, erro, data } = useCarregar(listarRelatorios)
  const [mudancas, setMudancas] = useState({}) // otimista: "id:campo" -> visivel
  const gerencia = pode(usuario.perfil, 'gerenciar_relatorios')

  async function alternar(r, campo) {
    const chave = `${r.id}:${campo}`
    const novo = !(mudancas[chave] ?? r[campo])
    setMudancas((m) => ({ ...m, [chave]: novo }))
    const res = await alterarVisibilidadeRelatorio(r.id, campo, novo)
    if (res.erro) {
      setMudancas((m) => ({ ...m, [chave]: !novo }))
      avisar(res.erro)
    }
  }
  const valor = (r, campo) => mudancas[`${r.id}:${campo}`] ?? r[campo]

  return (
    <>
      <Cabecalho rotulo="Relatórios" titulo={gerencia ? 'Relatórios' : 'Relatórios da obra'}
        sub={gerencia ? 'Escolha quem vê cada relatório.' : 'Os relatórios que o engenheiro liberou para você.'}
        acao={gerencia && <button className="link" onClick={() => avisar('Gerar relatório: em breve')}>Gerar</button>} />
      <Estados carregando={carregando} erro={erro}>
        {data && data.length === 0 && (
          <Vazio icone="relatorios" titulo="Nenhum relatório por aqui"
            texto={gerencia ? 'Gere o primeiro relatório da obra e escolha quem pode ver.' : 'Quando o engenheiro liberar um relatório para você, ele aparece aqui.'}
            botao={gerencia ? 'Gerar o primeiro relatório' : null} aoClicar={() => avisar('Gerar relatório: em breve')} />
        )}
        {data && [...data].sort((a, b) => b.gerado_em.localeCompare(a.gerado_em)).map((r) => (
          <div key={r.id} className="item">
            <div className="linha">
              <span className="titulo">{r.titulo}</span>
              <button className="btn leve" style={{ minHeight: 44, padding: '0 14px', fontSize: 15 }} onClick={() => avisar('Baixar o PDF: em breve')}>Abrir</button>
            </div>
            <div className="meta"><span>{r.tipo} · gerado em {formatarData(r.gerado_em)}</span></div>
            {gerencia && (
              <div className="meta" style={{ marginTop: 8 }}>
                <button className="liberar" role="switch" aria-checked={valor(r, 'visivel_campo')} onClick={() => alternar(r, 'visivel_campo')}>
                  <span className="trilho" />Equipe vê
                </button>
                <button className="liberar" role="switch" aria-checked={valor(r, 'visivel_cliente')} onClick={() => alternar(r, 'visivel_cliente')}>
                  <span className="trilho" />Cliente vê
                </button>
              </div>
            )}
          </div>
        ))}
      </Estados>
    </>
  )
}
