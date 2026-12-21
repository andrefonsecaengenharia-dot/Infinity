import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { avisarNovidade, carregarDadosDaObra, definirObraAtual, lerNovidades, listarMinhasObras, marcarAtualizadoDeFora, temNovidadeNoServidor } from './dados.js'

const ObraContext = createContext(null)
const CHAVE = (usuarioId) => `infinity-obra-${usuarioId}`

// Guarda as obras que a pessoa pode ver e qual está aberta. Ao abrir uma obra, traz do
// servidor o que foi guardado dela antes de mostrar as telas.
export function ObraProvider({ usuario, children }) {
  const [obras, setObras] = useState(null)
  const [obraId, setObraId] = useState(null)
  const [erro, setErro] = useState(null)
  const [rodada, setRodada] = useState(0) // muda quando chegam dados de outro aparelho: as telas remontam

  const [lidoAs, setLidoAs] = useState(null) // hora da última leitura do servidor
  const anotarLeitura = () => setLidoAs(new Date().toTimeString().slice(0, 5))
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
    anotarLeitura()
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

  // Ao voltar para o app (trocou de aba, desbloqueou o celular), confere se outro aparelho salvou
  // algo desta obra; se salvou, o aviso oferece "Atualizar". Sem consulta repetida no relógio.
  useEffect(() => {
    if (!obraId) return undefined
    let conferindo = false
    async function conferir() {
      if (document.visibilityState !== 'visible' || conferindo) return
      conferindo = true
      if (await temNovidadeNoServidor()) avisarNovidade(true)
      conferindo = false
    }
    document.addEventListener('visibilitychange', conferir)
    window.addEventListener('focus', conferir)
    return () => { document.removeEventListener('visibilitychange', conferir); window.removeEventListener('focus', conferir) }
  }, [obraId])

  // Traz o que o outro aparelho salvou e remonta as telas (a tela aberta continua a mesma).
  async function atualizarComServidor() {
    const r = await carregarDadosDaObra()
    if (r.erro) return r
    anotarLeitura()
    setRodada((n) => n + 1)
    marcarAtualizadoDeFora()
    return r
  }

  // Tela ao vivo: lê só o que mudou, sem remontar; mudou o modelo, abre a obra de novo.
  async function buscarNovidades() {
    const r = await lerNovidades().catch(() => ({ erro: 'Sem conexão.' }))
    if (r.erro) return r
    if (r.data === 'completa') return atualizarComServidor()
    anotarLeitura()
    return r
  }

  function trocarObra(id) {
    setObraId(null)
    abrir(id)
    try { localStorage.setItem(CHAVE(usuario.id), id) } catch { /* ignora */ }
  }

  const obra = obras?.find((o) => o.id === obraId) ?? null
  return (
    <ObraContext.Provider value={{ obras, obraId, obra, trocarObra, erro, rodada, lidoAs, atualizarComServidor, buscarNovidades }}>
      {children}
    </ObraContext.Provider>
  )
}

export function useObra() {
  return useContext(ObraContext)
}
