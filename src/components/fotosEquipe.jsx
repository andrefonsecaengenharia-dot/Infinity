import { useState } from 'react'
import { fotosPorNome } from '../lib/fotos.js'
import { corDoFuncionario, iniciais } from '../lib/carometro.js'
import { Folha, lerFotosDeRosto } from './index.jsx'

// Fotos 3x4 da equipe (pedido do dono, 29/12): várias de uma vez, cada arquivo vai para quem tem o nome dele; as que não
// casam a pessoa escolhe. Nada grava antes de "Salvar": dá para conferir se a foto caiu na pessoa certa.
// salvar({ funcionarioId: link | null }) → { erro? }.
export function FotosDaEquipe({ funcionarios, salvar, fechar }) {
  const [novas, setNovas] = useState({}) // funcionarioId → link da foto escolhida | null (tirar)
  const [sobras, setSobras] = useState([]) // [{ nome, url }] sem dono
  const [erro, setErro] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const fotoDe = (f) => (novas[f.id] !== undefined ? novas[f.id] : f.foto ?? null)
  const falhas = (lidas) => lidas.filter((x) => x.erro).map((x) => x.nome)
  const avisarFalhas = (nomes) => setErro(nomes.length ? `Não consegui abrir ${nomes.join(', ')}. Use JPG, PNG ou WebP.` : null)

  async function varias(e) {
    setOcupado(true)
    const lidas = await lerFotosDeRosto(e)
    setOcupado(false)
    avisarFalhas(falhas(lidas))
    const boas = lidas.filter((x) => !x.erro)
    const dono = fotosPorNome(boas.map((x) => x.nome), funcionarios)
    setNovas((n) => ({ ...n, ...Object.fromEntries(boas.flatMap((x, i) => (dono[i] ? [[dono[i], x.url]] : []))) }))
    setSobras((s) => [...s, ...boas.filter((_, i) => !dono[i])])
  }
  async function uma(id, e) {
    const [x] = await lerFotosDeRosto(e)
    if (!x) return
    avisarFalhas(falhas([x]))
    if (!x.erro) setNovas((n) => ({ ...n, [id]: x.url }))
  }
  const n = Object.keys(novas).length
  async function gravar() {
    setOcupado(true)
    const r = await salvar(novas)
    setOcupado(false)
    if (r.erro) return setErro(r.erro)
    fechar()
  }
  function sair() { if (!ocupado && (!(n || sobras.length) || window.confirm('Fechar sem salvar as fotos escolhidas?'))) fechar() }
  return (
    <Folha titulo="Fotos da equipe" aoFechar={sair}>
      <p className="sub">Escolha as fotos 3x4 de todos de uma vez. Se o arquivo tiver o nome da pessoa (por exemplo, <b>{funcionarios[0]?.nome ?? 'Nome Sobrenome'}.jpg</b>), ela já cai no lugar certo.</p>
      <label className="btn largo arquivo" style={{ marginTop: 10 }} aria-disabled={ocupado}>{ocupado ? 'Aguarde…' : 'Escolher várias fotos'}<input type="file" accept="image/*" multiple disabled={ocupado} onChange={varias} /></label>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      {sobras.length > 0 && (
        <div className="fotos-sobras">
          <p className="rotulo">De quem são estas?</p>
          {sobras.map((s) => (
            <div key={s.url} className="fotos-linha">
              <img className="foto-3x4" src={s.url} alt={s.nome} />
              <label className="gv-campo">{s.nome}
                <select value="" onChange={(e) => { setNovas({ ...novas, [e.target.value]: s.url }); setSobras(sobras.filter((x) => x !== s)) }}>
                  <option value="" disabled>Escolha a pessoa</option>
                  {funcionarios.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
                </select>
              </label>
              <button className="link" onClick={() => setSobras(sobras.filter((x) => x !== s))}>Descartar</button>
            </div>
          ))}
        </div>
      )}
      <ul className="fotos-equipe">
        {funcionarios.map((f) => (
          <li key={f.id} className={`fotos-linha ${novas[f.id] !== undefined ? 'nova' : ''}`}>
            {fotoDe(f) ? <img className="foto-3x4" src={fotoDe(f)} alt={`Foto de ${f.nome}`} crossOrigin="anonymous" /> : <span className="foto-3x4" style={{ color: corDoFuncionario(f.id) }} aria-hidden="true">{iniciais(f.nome)}</span>}
            <span className="caro-nome"><b>{f.nome}</b><small>{f.funcao}{novas[f.id] ? ' · foto nova' : novas[f.id] === null ? ' · vai ficar sem foto' : ''}</small></span>
            <label className="btn leve arquivo">{fotoDe(f) ? 'Trocar' : 'Colocar foto'}<input type="file" accept="image/*" aria-label={`Foto de ${f.nome}`} onChange={(e) => uma(f.id, e)} /></label>
            {fotoDe(f) && <button className="link" aria-label={`Tirar a foto de ${f.nome}`} onClick={() => setNovas((x) => { const y = { ...x }; if (f.foto) y[f.id] = null; else delete y[f.id]; return y })}>Tirar</button>}
          </li>
        ))}
      </ul>
      <button className="btn largo fotos-salvar" disabled={!n || ocupado} onClick={gravar}>{ocupado ? 'Salvando…' : n ? `Salvar ${n === 1 ? '1 mudança' : `${n} mudanças`}` : 'Nada para salvar'}</button>
    </Folha>
  )
}
