import { useState } from 'react'
import Login from './pages/Login.jsx'
import AppObra from './pages/AppObra.jsx'
import { AvisoProvider } from './components/index.jsx'
import { ObraProvider } from './lib/ObraContext.jsx'
import { definirObraAtual, definirUsuarioAtual, entrarComoDemo } from './lib/dados.js'

// Fase de mock: o login é de demonstração (escolhe um perfil). Na Etapa 7 vira o login
// do Supabase, com o perfil lido da tabela profiles.
export default function App() {
  const [usuario, setUsuario] = useState(null)
  const [erro, setErro] = useState(null)

  async function entrar(perfil) {
    const { data, erro: e } = await entrarComoDemo(perfil)
    if (e) return setErro(e)
    definirUsuarioAtual(data)
    setUsuario(data)
  }

  function sair() {
    definirUsuarioAtual(null)
    definirObraAtual(null)
    setUsuario(null)
  }

  return (
    <AvisoProvider>
      {!usuario
        ? <Login aoEntrar={entrar} erro={erro} />
        : <ObraProvider key={usuario.id} usuario={usuario}><AppObra usuario={usuario} aoSair={sair} /></ObraProvider>}
    </AvisoProvider>
  )
}
