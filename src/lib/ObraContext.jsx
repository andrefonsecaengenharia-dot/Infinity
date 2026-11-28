import { createContext, useContext, useEffect, useState } from 'react'
import { listarMinhasObras, definirObraAtual } from './dados.js'

const ObraContext = createContext(null)
const CHAVE = (usuarioId) => `infinity-obra-${usuarioId}`

// Guarda as obras que a pessoa pode ver e qual está aberta.
export function ObraProvider({ usuario, children }) {
  const [obras, setObras] = useState(null)
  const [obraId, setObraId] = useState(null)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    listarMinhasObras().then(({ data, erro: e }) => {
      if (e) return setErro(e)
      let salva = null
      try { salva = localStorage.getItem(CHAVE(usuario.id)) } catch { /* sem armazenamento: usa a primeira */ }
      const inicial = data.find((o) => o.id === salva)?.id ?? data[0]?.id ?? null
      definirObraAtual(inicial)
      setObras(data)
      setObraId(inicial)
    })
  }, [usuario.id])

  function trocarObra(id) {
    definirObraAtual(id)
    setObraId(id)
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
