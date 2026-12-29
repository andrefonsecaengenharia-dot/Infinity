// Aba Incompatibilidades do 4D-5D (pedido do dono, 29/12): escolhe as disciplinas, procura e lista o que se cruza.
// A conta é de src/lib/incompatibilidades.js; quem tem a forma das peças é o 3D.
import { useState } from 'react'
import { DISCIPLINAS } from '../lib/federacao.js'
import { contarPares } from '../lib/incompatibilidades.js'

export const COR_A = '#3DA5FF', COR_B = '#FF8A3D'
const POR_VEZ = 50
const FOLGAS = [[0.005, '5 mm'], [0.01, '1 cm'], [0.02, '2 cm'], [0.05, '5 cm']]
const Bola = ({ cor }) => <i aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, marginRight: 6, background: cor }} />

// itens: os achados que passam nos filtros; todos: antes do filtro de par; busca: null | { pct } | { longe, a, b }
export function AbaIncompatibilidades({ modelos, busca, procurar, todos, itens, repetidas, verRepetidas, mudarRepetidas, par, mudarPar, escolhida, escolher, nomeAndar }) {
  const nomeDe = (m) => `${DISCIPLINAS[m.disciplina] ?? 'Outra'} · ${m.arquivo}`
  const [a, setA] = useState((modelos.find((m) => m.disciplina === 'estrutura') ?? modelos[0]).id)
  const [b, setB] = useState('')
  const [folga, setFolga] = useState(0.02)
  const [ate, setAte] = useState(POR_VEZ)
  const outros = modelos.filter((m) => m.id !== a)
  const comB = outros.some((m) => m.id === b) ? b : ''
  const rodando = busca?.pct != null
  const pos = itens.findIndex((x) => x.id === escolhida)
  const ir = (n) => { setAte((v) => Math.max(v, n + 1)); escolher(itens[n].id) }
  return (
    <>
      <p className="sub">Procura peças de uma disciplina que atravessam as de outra, como tubo passando na viga. Vale a forma da peça, não a caixa em volta.</p>
      <div className="o3d-datas" style={{ alignItems: 'flex-end' }}>
        <label className="gv-campo"><span><Bola cor={COR_A} />Comparar</span>
          <select value={a} onChange={(e) => setA(e.target.value)} disabled={rodando} style={{ width: 230 }}>{modelos.map((m) => <option key={m.id} value={m.id}>{nomeDe(m)}</option>)}</select>
        </label>
        <label className="gv-campo"><span><Bola cor={COR_B} />Com</span>
          <select value={comB} onChange={(e) => setB(e.target.value)} disabled={rodando} style={{ width: 230 }}>
            {outros.length > 1 && <option value="">Todas as outras</option>}
            {outros.map((m) => <option key={m.id} value={outros.length > 1 ? m.id : ''}>{nomeDe(m)}</option>)}
          </select>
        </label>
        <label className="gv-campo">Não contar encosto de até
          <select value={folga} onChange={(e) => setFolga(Number(e.target.value))} disabled={rodando}>{FOLGAS.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}</select>
        </label>
        <button className="btn" disabled={rodando} onClick={() => { setAte(POR_VEZ); procurar([a], comB ? [comB] : outros.map((m) => m.id), folga) }}>{rodando ? `Procurando… ${Math.round(busca.pct * 100)}%` : 'Detectar incompatibilidades'}</button>
      </div>
      {busca && !rodando && (
        <div role="status" style={{ marginTop: 14 }}>
          {busca.longe ? <ul className="o3d-avisos"><li className="critico"><b>As duas disciplinas não estão no mesmo lugar no 3D.</b> Os arquivos foram exportados com origens diferentes. Exporte os dois com o mesmo ponto de origem (coordenadas compartilhadas, no Revit) e abra de novo.</li></ul>
            : <p><b>{todos.length === 0 ? 'Nenhum cruzamento encontrado' : todos.length === 1 ? '1 cruzamento' : `${todos.length} cruzamentos`}</b>{nomeAndar ? ` no ${nomeAndar}` : ''}{todos.length ? '. Toque numa linha para ver no 3D.' : '.'}</p>}
          {repetidas > 0 && (
            <label className="marcar-linha" style={{ padding: 0, border: 0 }}>
              <input type="checkbox" checked={verRepetidas} onChange={(e) => mudarRepetidas(e.target.checked)} />
              Mostrar também {repetidas === 1 ? '1 par do mesmo tipo' : `${repetidas} pares do mesmo tipo`} (pilar com pilar, viga com viga): costuma ser a mesma peça nos dois projetos
            </label>
          )}
        </div>
      )}
      {!rodando && todos.length > 0 && (
        <>
          <div className="o3d-datas" style={{ alignItems: 'flex-end', marginTop: 10 }}>
            <label className="gv-campo">Mostrar
              <select value={par} onChange={(e) => { setAte(POR_VEZ); mudarPar(e.target.value) }} style={{ width: 300 }}>
                <option value="">Todos ({todos.length})</option>
                {contarPares(todos).map(([p, n]) => <option key={p} value={p}>{p} ({n})</option>)}
              </select>
            </label>
            {pos >= 0 && (
              <>
                <button className="btn leve" disabled={pos === 0} onClick={() => ir(pos - 1)}>Anterior</button>
                <button className="btn leve" disabled={pos === itens.length - 1} onClick={() => ir(pos + 1)}>Próximo</button>
                <button className="link" onClick={() => escolher(null)}>Ver todos no 3D</button>
              </>
            )}
          </div>
          <div style={{ marginTop: 8 }}>
            {itens.slice(0, ate).map((x) => (
              <button key={x.id} className="o3d-linha" aria-pressed={x.id === escolhida} onClick={() => escolher(x.id === escolhida ? null : x.id)}>
                <span><Bola cor={COR_A} />{x.nomeA} <small style={{ display: 'inline' }}>cruza</small> <Bola cor={COR_B} />{x.nomeB}<small>{x.par}</small></span>
                <small>{x.andar}</small>
              </button>
            ))}
          </div>
          {itens.length > ate && <button className="link" onClick={() => setAte(ate + POR_VEZ)}>Mostrar mais ({itens.length - ate})</button>}
        </>
      )}
    </>
  )
}
