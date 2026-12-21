import { useState } from 'react'

// Com o servidor ligado: e-mail e senha (só entra quem o engenheiro convidou).
// Sem servidor (no computador, com dados fictícios): o botão de demonstração.
export default function Login({ nuvem, aoEntrar, aoEntrarComSenha, erro }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [entrando, setEntrando] = useState(false)

  async function enviar(e) {
    e.preventDefault()
    if (entrando) return
    setEntrando(true)
    await aoEntrarComSenha(email, senha)
    setEntrando(false)
  }

  return (
    <main className="entrar">
      <div className="marca" style={{ padding: 0 }}><span className="infinito" aria-hidden="true">∞</span>Infinity</div>
      <h1 style={{ marginTop: 28 }}>Entrar</h1>
      {nuvem ? (
        <form onSubmit={enviar} className="form-entrar">
          <label>E-mail<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label>Senha<input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
          <button className="btn" type="submit" disabled={entrando}>{entrando ? 'Entrando…' : 'Entrar'}</button>
        </form>
      ) : (
        <>
          <p className="sub">Escolha como entrar.</p>
          <div className="perfis">
            <button onClick={() => aoEntrar('engenheiro')}>
              <b>Infinity</b><span>Infinity 4D - 5D: modelo, cronograma, orçamento e acompanhamento</span>
            </button>
            <button onClick={() => aoEntrar('cliente')}>
              <b>Acompanhamento</b><span>O que vê quem só acompanha: o 3D e a programação das concretagens</span>
            </button>
          </div>
        </>
      )}
      {erro && <p className="erro-tela" role="alert">{erro}</p>}
    </main>
  )
}
