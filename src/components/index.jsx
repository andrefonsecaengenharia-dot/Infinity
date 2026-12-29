import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useObra } from '../lib/ObraContext.jsx'
import { TELAS_POR_PERFIL } from '../lib/permissoes.js'
import { dispensarErroDeSalvamento, NUVEM, ouvirSalvamento, salvarTudo } from '../lib/dados.js'
import { tempoCorrido } from '../lib/concretagem.js'
import { FOTO_LADO_MAX, FOTO_QUALIDADE, MINIATURA_LADO_MAX, medidaEncolhida } from '../lib/fotos.js'

// ── Ícones (SVG próprio; nada de emoji) ──
const CAMINHOS = {
  inicio: <path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z" />,
  frentes: <><rect x="6" y="2.5" width="12" height="19" rx="1" /><path d="M6 7h12M6 11.5h12M6 16h12M10 21.5v-3h4v3" /></>,
  diario: <><path d="M5 3h11l3 3v15H5z" /><path d="M8 9h8M8 13h8M8 17h5" /></>,
  estoque: <><path d="M12 2.5 3 7v10l9 4.5 9-4.5V7z" /><path d="M3 7l9 4.5L21 7M12 11.5v10" /></>,
  tarefas: <path d="m4 7 2 2 4-4M4 16l2 2 4-4M13 7h7M13 16h7" />,
  contratos: <><path d="M6 2.5h9l4 4v15H6z" /><path d="M9 12h7M9 16h4" /></>,
  medicoes: <><path d="M3 17 17 3l4 4L7 21H3z" /><path d="m13 7 2 2M10 10l2 2M7 13l2 2" /></>,
  orcamento: <><rect x="4" y="2.5" width="16" height="19" rx="2" /><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2" /></>,
  conta: <><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
  qualidade: <><rect x="5" y="3.5" width="14" height="18" rx="2" /><path d="M9 3.5h6v3H9zM8.5 13l2.5 2.5 4.5-5" /></>,
  camera: <><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  planta: <><rect x="3" y="3" width="18" height="18" rx="1" /><path d="M3 10h7V3M14 21v-7h7" /><rect x="13" y="5" width="5" height="4" fill="currentColor" stroke="none" opacity=".45" /></>,
  cubo: <><path d="M12 2.5 3.5 7v10l8.5 4.5 8.5-4.5V7z" /><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10" /></>,
  mais: <path d="M4 7h16M4 12h16M4 17h16" />,
  somar: <path d="M12 5v14M5 12h14" />,
  certo: <path d="m5 12 5 5 9-10" />,
  cima: <path d="m6 15 6-6 6 6" />,
  baixo: <path d="m6 9 6 6 6-6" />,
}

export function Icone({ nome }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {CAMINHOS[nome]}
    </svg>
  )
}

export const TELAS_INFO = {
  obra3d: { nome: 'Infinity 4D - 5D', curto: 'Infinity 4D-5D', icone: 'cubo' },
  inicio: { nome: 'Painel do dia', icone: 'inicio' },
  frentes: { nome: 'Frentes', icone: 'frentes' },
  diario: { nome: 'Diário', icone: 'diario' },
  estoque: { nome: 'Estoque', icone: 'estoque' },
  tarefas: { nome: 'Tarefas', icone: 'tarefas' },
  contratos: { nome: 'Contratos', icone: 'contratos' },
  medicoes: { nome: 'Medições', icone: 'medicoes' },
  orcamento: { nome: 'Orçamento', icone: 'orcamento' },
  modelo3d: { nome: 'Modelo 3D', icone: 'cubo' },
  qualidade: { nome: 'Qualidade', icone: 'qualidade' },
  plantas: { nome: 'Gestão à Vista', icone: 'planta' },
  acompanhar: { nome: 'Acompanhamento', icone: 'cubo' },
  conta: { nome: 'Minha conta', icone: 'conta' },
  mais: { nome: 'Mais', icone: 'mais' },
}

export function Selo({ selo }) {
  return <span className={`selo ${selo.tipo}`}>{selo.texto}</span>
}

export function Cabecalho({ rotulo, titulo, sub, acao }) {
  return (
    <>
      <div className="topo"><span className="rotulo">{rotulo}</span>{acao}</div>
      <h1>{titulo}</h1>
      {sub && <p className="sub">{sub}</p>}
    </>
  )
}

export function Vazio({ icone, titulo, texto, botao, aoClicar }) {
  return (
    <div className="vazio">
      <Icone nome={icone} />
      <h3>{titulo}</h3>
      <p>{texto}</p>
      {botao && <button className="btn" onClick={aoClicar}><Icone nome="somar" />{botao}</button>}
    </div>
  )
}

// Os três estados de toda tela que busca dado: carregando, erro e pronto.
export function Estados({ carregando, erro, tentar, children }) {
  if (carregando) {
    return (
      <div className="carregando" role="status" aria-live="polite">
        Carregando…
        <div className="esqueleto" style={{ width: '70%' }} /><div className="esqueleto" style={{ width: '90%' }} /><div className="esqueleto" style={{ width: '55%' }} />
      </div>
    )
  }
  if (erro) {
    return (
      <div className="erro-tela" role="alert">
        <p style={{ margin: 0 }}>Não deu para carregar: {erro}</p>
        {tentar && <button className="btn leve" style={{ marginTop: 12 }} onClick={tentar}>Tentar de novo</button>}
      </div>
    )
  }
  return children
}

// Foto: texto do exemplo (sem imagem ainda), foto escolhida agora (miniatura local) ou nada.
export function Foto({ foto, classe = '' }) {
  if (!foto) return <div className={`foto-pend vazia ${classe}`}><Icone nome="camera" /><span>Sem foto</span></div>
  if (typeof foto === 'string') return <div className={`foto-pend exemplo ${classe}`}><span>{foto}</span></div>
  return <img className={`foto-pend ${classe}`} src={foto.url} alt={foto.nome} />
}

// Redesenha a imagem num tamanho menor e devolve um JPEG (fundo branco para PNG transparente).
async function redesenhar(imagem, ladoMax) {
  const { largura, altura } = medidaEncolhida(imagem.width, imagem.height, ladoMax)
  const tela = document.createElement('canvas')
  tela.width = largura
  tela.height = altura
  const ctx = tela.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, largura, altura)
  ctx.drawImage(imagem, 0, 0, largura, altura)
  const blob = await new Promise((ok) => tela.toBlob(ok, 'image/jpeg', FOTO_QUALIDADE))
  if (!blob) throw new Error('sem JPEG')
  return blob
}

// Fotos escolhidas são encolhidas aqui, antes de qualquer envio (custos/ESCALA.md):
// `arquivo` (1600 px) e `miniatura` (320 px) são o que vai para o banco na Etapa 7.
// Com o servidor ligado, sobem ao salvar (dados.js). Se o navegador não abrir a imagem, fica a original.
export async function lerFotosLocais(e) {
  const arquivos = [...(e.target.files ?? [])].filter((a) => a.type.startsWith('image/'))
  e.target.value = ''
  return Promise.all(arquivos.map(async (a) => {
    let arquivo = a
    let miniatura = null
    try {
      const imagem = await createImageBitmap(a, { imageOrientation: 'from-image' })
      const encolhida = await redesenhar(imagem, FOTO_LADO_MAX)
      miniatura = await redesenhar(imagem, MINIATURA_LADO_MAX)
      imagem.close()
      if (encolhida.size < a.size) arquivo = encolhida
    } catch { /* fica a original */ }
    return { nome: a.name, url: URL.createObjectURL(arquivo), arquivo, miniatura, tamanho: arquivo.size, tamanhoOriginal: a.size }
  }))
}

// Foto de rosto (3x4): só a miniatura, que sobra para o círculo do carômetro. O arquivo que o navegador não abre (HEIC no
// Windows, por exemplo) volta com erro, em vez de sumir. → [{ nome, url } | { nome, erro }]
export async function lerFotosDeRosto(e) {
  const arquivos = [...(e.target.files ?? [])]
  e.target.value = ''
  return Promise.all(arquivos.map(async (a) => {
    try {
      const imagem = await createImageBitmap(a, { imageOrientation: 'from-image' })
      const blob = await redesenhar(imagem, MINIATURA_LADO_MAX)
      imagem.close()
      return { nome: a.name, url: URL.createObjectURL(blob) }
    } catch { return { nome: a.name, erro: true } }
  }))
}

// Todos os parâmetros que o IFC traz para a peça. Quantidades abertas; o resto recolhido.
export function Parametros({ params }) {
  const grupos = [
    ...params.conjuntos,
    { nome: 'Identificação no IFC', origem: 'atributos', itens: params.atributos },
  ].filter((c) => c.itens.length)
  return (
    <div className="parametros">
      <p className="rotulo" style={{ marginTop: 18 }}>Parâmetros do IFC</p>
      {params.tipo && <p className="sub" style={{ margin: '2px 0 8px' }}>Tipo: <b>{params.tipo}</b></p>}
      {grupos.length === 0 && <p className="sub">O IFC não traz quantidades nem propriedades para esta peça.</p>}
      {grupos.map((c) => (
        <details key={c.nome} open={c.origem === 'quantidades'}>
          <summary>{c.nome}<span>{c.itens.length}</span></summary>
          <dl>
            {c.itens.map((it, i) => (
              <div key={i}>
                <dt>{it.nome}{it.original && <small>{it.original}</small>}</dt>
                <dd>{it.valor}</dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
    </div>
  )
}

// Painel que sobe de baixo no celular e abre ao lado no computador.
export function Folha({ titulo, aoFechar, children }) {
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') aoFechar() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [aoFechar])
  return (
    <div className="folha-fundo" onClick={(e) => { if (e.target === e.currentTarget) aoFechar() }}>
      <div className="folha" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="folha-topo">
          <h2 style={{ margin: 0 }}>{titulo}</h2>
          <button className="link" onClick={aoFechar}>Fechar</button>
        </div>
        {children}
      </div>
    </div>
  )
}

// Busca os dados da tela e oferece recarregar(). A obra atual já vem da camada de dados.
export function useCarregar(buscar) {
  const [estado, setEstado] = useState({ carregando: true, erro: null, data: null })
  const [versao, setVersao] = useState(0)
  useEffect(() => {
    let vivo = true
    buscar().then((r) => { if (vivo) setEstado({ carregando: false, erro: r.erro, data: r.data }) })
    return () => { vivo = false }
  }, [versao])
  const recarregar = useCallback(() => setVersao((v) => v + 1), [])
  return { ...estado, recarregar }
}

// Cronômetro ao vivo: conta de "07:10" até agora. O relógio é só da tela, não consulta nada.
export function Cronometro({ desde }) {
  const [agora, setAgora] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 1000); return () => clearInterval(t) }, [])
  const texto = tempoCorrido(desde, agora)
  return texto && <span className="cronometro">{texto}</span>
}

// ── Mensagem rápida ("em breve", "salvo", erro) ──
const AvisoContext = createContext(() => {})
export function AvisoProvider({ children }) {
  const [texto, setTexto] = useState(null)
  const timer = useRef(null)
  const avisar = useCallback((t) => {
    setTexto(t)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setTexto(null), 2600)
  }, [])
  return (
    <AvisoContext.Provider value={avisar}>
      {children}
      <div aria-live="polite" role="status">{texto && <div className="toast">{texto}</div>}</div>
    </AvisoContext.Provider>
  )
}
export const useAviso = () => useContext(AvisoContext)

// ── Seletor de obra: só aparece para quem tem acesso a mais de uma ──
export function SeletorObra({ classe = '' }) {
  const { obras, obraId, trocarObra } = useObra()
  if (!obras || obras.length < 2) return null
  return (
    <label className={`seletor-obra ${classe}`}>
      <span className="rotulo">Obra</span>
      <select value={obraId ?? ''} onChange={(e) => trocarObra(e.target.value)} className="campo-select">
        {obras.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
      </select>
    </label>
  )
}

// ── Moldura: só a barra inferior no celular (até 5 itens). Sem menu lateral: o dono pediu a
// ferramenta compacta em 29/11/2026, com a tela inteira para o 3D. ──
export function itensDaBarra(perfil) {
  const telas = TELAS_POR_PERFIL[perfil] ?? []
  return telas.length <= 5 ? telas : [...telas.slice(0, 4), 'mais']
}

// Canto da tela: "Salvando…", "Salvo às 14:32" ou "Não salvou" com o botão "Salvar agora".
// Só aparece com o servidor ligado.
// Quem só acompanha não salva nada: para essa pessoa só aparece o aviso de que há novidade.
function SituacaoDoSalvamento({ soLeitura }) {
  const { atualizarComServidor } = useObra() ?? {}
  const [s, setS] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => (NUVEM ? ouvirSalvamento(setS) : undefined), [])
  if (!NUVEM || !s || (soLeitura && !s.novidade && !ocupado)) return null
  async function fazer(acao) {
    setOcupado(true)
    await acao()
    setOcupado(false)
  }
  const ocupando = s.pendentes || ocupado
  const erro = s.erro && !ocupando
  const texto = soLeitura ? (ocupado ? 'Atualizando…' : 'A obra tem novidade') : ocupando ? 'Salvando…' : erro ? 'Não salvou a última mudança: refaça' : s.novidade ? 'Outro aparelho salvou' : s.atualizadoDeFora ? 'Atualizado com o outro aparelho' : s.salvoEm ? `Salvo às ${s.salvoEm}` : 'Tudo salvo no servidor'
  return (
    <div className={`salvamento${erro ? ' erro' : ''}`} role="status" title={s.erro ?? 'Cada mudança é salva no servidor na hora.'}>
      <span>{texto}</span>
      {!ocupando && erro && <button className="link" onClick={dispensarErroDeSalvamento}>Ok</button>}
      {!ocupando && !erro && s.novidade && atualizarComServidor && <button className="link" onClick={() => fazer(atualizarComServidor)}>Atualizar</button>}
      {!ocupando && !erro && !s.novidade && <button className="link" onClick={() => fazer(salvarTudo)}>Salvar agora</button>}
    </div>
  )
}

export function Moldura({ usuario, telaAtual, goto, aoSair, children }) {
  const barra = itensDaBarra(usuario.perfil)
  const naBarra = (t) => t === telaAtual || (t === 'mais' && !barra.includes(telaAtual))
  return (
    <div className="app">
      <SituacaoDoSalvamento soLeitura={usuario.perfil === 'cliente'} />
      {/* sair no canto, em toda tela, para entrar com outro usuário (pedido do dono, 22/12) */}
      {aoSair && <div className="sair-canto"><span>{usuario.nome}</span><button className="link" onClick={() => window.confirm('Sair da conta para entrar com outro usuário?') && aoSair()}>Sair</button></div>}
      <main className="conteudo" id="conteudo" tabIndex={-1}>{children}</main>
      <nav className="barra" aria-label="Menu principal">
        {barra.map((t) => (
          <button key={t} aria-current={naBarra(t) ? 'page' : undefined} onClick={() => goto(t)}>
            <Icone nome={TELAS_INFO[t].icone} />{t === 'conta' ? 'Conta' : TELAS_INFO[t].curto ?? TELAS_INFO[t].nome}
          </button>
        ))}
      </nav>
    </div>
  )
}
