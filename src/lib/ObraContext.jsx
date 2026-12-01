import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { carregarDadosDaObra, definirObraAtual, listarMinhasObras } from './dados.js'

const ObraContext = createContext(null)
const CHAVE = (usuarioId) => `infinity-obra-${usuarioId}`

// Guarda as obras que a pessoa pode ver e qual está aberta. Ao abrir uma obra, traz do
// servidor o que foi guardado dela antes de mostrar as telas.
export function ObraProvider({ usuario, children }) {
  const [obras, setObras] = useState(null)
  const [obraId, setObraId] = useState(null)
  const [erro, setErro] = useState(null)

  const pedido = useRef(0)

  // Trocar de obra no meio do carregamento: vale só o último pedido.
  async function abrir(id) {
    const meu = ++pedido.current
    definirObraAtual(id)
    const r = await carregarDadosDaObra()
    if (meu !== pedido.current) return
    if (r.erro) {
      try { localStorage.removeItem(CHAVE(usuario.id)) } catch { /* ignora */ } // o F5 abre outra obra, não a que falhou
      return setErro(r.erro)
    }
    setErro(null)
    setObraId(id)
  }

  useEffect(() => {
    listarMinhasObras().catch((x) => ({ erro: `Sem conexão com o servidor: ${x.message}` })).then(async ({ data, erro: e }) => {
      if (e) return setErro(e)
      let salva = null
      try { salva = localStorage.getItem(CHAVE(usuario.id)) } catch { /* sem armazenamento: usa a primeira */ }
      await abrir(data.find((o) => o.id === salva)?.id ?? data[0]?.id ?? null)
      setObras(data)
    })
  }, [usuario.id])

  function trocarObra(id) {
    setObraId(null)
    abrir(id)
    try { localStorage.setItem(CHAVE(usuario.id), id) } catch { /* ignora */ }
  }

  const obra = obras?.find((o) => o.id === obraId) ?? null
  return (
    <ObraContext.Provider value={{ obras, obraId, obra, trocarObra, erro }}>
      {children}
    </ObraContext.Provider>
  )
}

export function useObra() {
  return useContext(ObraContext)
}
