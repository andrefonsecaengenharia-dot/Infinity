import { useEffect, useState } from 'react'
import Login from './pages/Login.jsx'
import AppObra from './pages/AppObra.jsx'
import { AvisoProvider } from './components/index.jsx'
import { ObraProvider } from './lib/ObraContext.jsx'
import { definirObraAtual, definirUsuarioAtual, entrarComoDemo, entrarComSenha, LOGIN_REAL, NUVEM, sairDaConta, sessaoSalva } from './lib/dados.js'

// Com o Supabase ligado, login de verdade (e-mail e senha) e o perfil lido da tabela profiles.
// Sem ele (no computador, dados fictícios), o login de demonstração.
export default function App() {
  const [usuario, setUsuario] = useState(null)
  const [erro, setErro] = useState(null)
  const [conferindo, setConferindo] = useState(NUVEM)

  useEffect(() => {
    if (!NUVEM) return
    sessaoSalva().catch(() => ({ data: null })).then(({ data }) => {
      if (data) { definirUsuarioAtual(data); setUsuario(data) }
      setConferindo(false)
    })
  }, [])

  function aceitar({ data, erro: e }) {
    if (e) return setErro(e)
    setErro(null)
    definirUsuarioAtual(data)
    setUsuario(data)
  }

  async function sair() {
    await sairDaConta()
    definirUsuarioAtual(null)
    definirObraAtual(null)
    setUsuario(null)
  }

  if (conferindo) return <p className="carregando" style={{ padding: 20 }}>Abrindo…</p>
  return (
    <AvisoProvider>
      {!usuario
        ? <Login nuvem={LOGIN_REAL} aoEntrar={async (perfil) => aceitar(await entrarComoDemo(perfil))} aoEntrarComSenha={async (email, senha) => aceitar(await entrarComSenha(email, senha))} erro={erro} />
        : <ObraProvider key={usuario.id} usuario={usuario}><AppObra usuario={usuario} aoSair={sair} /></ObraProvider>}
    </AvisoProvider>
  )
}
