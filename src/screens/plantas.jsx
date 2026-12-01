import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Cabecalho, Estados, Folha, Icone, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import {
  abrirPlanta, apagarEtapaPlanta, apagarMarcacao, apagarPlanta, avancarMarcacao, criarMarcacao, criarPlanta,
  editarMarcacao, editarPlanta, listarPavimentos, listarPlantas, salvarEtapaPlanta,
  NUVEM,
} from '../lib/dados.js'
import { formatarData, hojeISO } from '../lib/datas.js'
import { formatarNumero } from '../lib/formato.js'
import { pode } from '../lib/permissoes.js'
import {
  agruparPorPavimento, andarPeriodo, bboxDe, binarizar, coresPorLote, detectarContorno, etapasComLegado, historicoDaPeca,
  htmlImpressao, legendaEtapas, lotesDoDia, nomeDoLote, marcacoesNaPlanta, periodo, resumoPeriodo, simplificarTraco, sugerirRotulo, UNIDADES,
} from '../lib/plantas.js'

// Gestão à Vista: a planta da obra com o avanço pintado por cima. A pintura é vetor
// guardado em pixels da imagem; a imagem nunca é alterada.
export function GestaoVisual({ usuario }) {
  const [abertaId, setAbertaId] = useState(null)
  if (abertaId) return <Editor id={abertaId} usuario={usuario} aoVoltar={() => setAbertaId(null)} />
  return <ListaPlantas usuario={usuario} abrir={setAbertaId} />
}

// ── Lista de plantas, agrupada por pavimento na ordem do prédio ──
function ListaPlantas({ usuario, abrir }) {
  const avisar = useAviso()
  const { carregando, erro, data, recarregar } = useCarregar(listarPlantas)
  const [subindo, setSubindo] = useState(false)
  const [editando, setEditando] = useState(null)
  const [apagando, setApagando] = useState(null)
  const engenheiro = pode(usuario.perfil, 'gerenciar_plantas')

  async function confirmarApagar() {
    const r = await apagarPlanta(apagando.id)
    setApagando(null)
    if (r.erro) return avisar(r.erro)
    avisar('Planta apagada')
    recarregar()
  }

  return (
    <>
      <Cabecalho rotulo="Gestão à Vista" titulo="Plantas da obra"
        sub="Suba a planta e pinte o avanço do dia em cima dela. A pintura vira número: quanto andou hoje e quanto falta."
        acao={engenheiro && <button className="link" onClick={() => setSubindo(true)}>+ Subir planta</button>} />
      <Estados carregando={carregando} erro={erro} tentar={recarregar}>
        {data && data.length === 0 && (engenheiro
          ? <Vazio icone="planta" titulo="Nenhuma planta nesta obra" texto="Suba a planta de fundação ou de um pavimento (imagem PNG ou JPG) para começar a marcar o avanço." botao="Subir planta" aoClicar={() => setSubindo(true)} />
          : <Vazio icone="planta" titulo="Nenhuma planta nesta obra" texto="O engenheiro ainda não subiu nenhuma planta. Quando subir, ela aparece aqui para você marcar o avanço." />)}
        {data && agruparPorPavimento(data).map((g) => (
          <section key={g.pavimento}>
            <h2>{g.pavimento}</h2>
            {g.plantas.map((p) => (
              <div key={p.id} className="cartao gv-planta">
                <button className="gv-abrir" onClick={() => abrir(p.id)}>
                  <strong>{p.nome}</strong>
                  <span className="sub">{p.marcacoes === 1 ? '1 marcação' : `${p.marcacoes} marcações`}</span>
                </button>
                {engenheiro && (
                  <div className="gv-acoes">
                    <button className="link" onClick={() => setEditando(p)}>Editar</button>
                    <button className="link" onClick={() => setApagando(p)}>Apagar</button>
                  </div>
                )}
              </div>
            ))}
          </section>
        ))}
      </Estados>
      {subindo && <SubirPlanta aoFechar={() => setSubindo(false)} aoSalvar={(p) => { setSubindo(false); avisar('Planta salva'); abrir(p.id) }} />}
      {editando && <EditarPlanta planta={editando} aoFechar={() => setEditando(null)} aoSalvar={() => { setEditando(null); avisar('Planta atualizada'); recarregar() }} />}
      {apagando && (
        <Folha titulo="Apagar a planta?" aoFechar={() => setApagando(null)}>
          <p className="sub">"{apagando.nome}" e as {apagando.marcacoes} marcações dela vão ser apagadas. Não dá para desfazer.</p>
          <div className="campo">
            <button className="btn" onClick={() => setApagando(null)} autoFocus>Manter a planta</button>
            <button className="btn leve" onClick={confirmarApagar}>Apagar a planta e as marcações</button>
          </div>
        </Folha>
      )}
    </>
  )
}

function CamposPlanta({ form, mudar, tentou }) {
  const { data: pavimentos } = useCarregar(listarPavimentos)
  const sugestoes = ['Subsolo', 'Fundação', ...(pavimentos ?? []).map((p) => p.nome), 'Cobertura']
  return (
    <>
      <div className="campo">
        <label htmlFor="gv-nome">Nome da planta</label>
        <input id="gv-nome" type="text" value={form.nome} onChange={(e) => mudar('nome', e.target.value)} placeholder="Fundação — sapatas e baldrames" aria-invalid={tentou && !form.nome.trim()} />
        {tentou && !form.nome.trim() && <p className="erro-campo">Dê um nome para a planta.</p>}
      </div>
      <div className="campo">
        <label htmlFor="gv-pav">Pavimento (se quiser)</label>
        <input id="gv-pav" type="text" list="gv-pavimentos" value={form.pavimento} onChange={(e) => mudar('pavimento', e.target.value)} placeholder="Fundação, Térreo, 1º…" />
        <datalist id="gv-pavimentos">{[...new Set(sugestoes)].map((s) => <option key={s} value={s} />)}</datalist>
      </div>
    </>
  )
}

// Lê a imagem no aparelho; acima de 4000 px no lado maior, redesenha nesse tamanho.
// A planta NÃO passa pelo encolhimento das fotos (1600 px): ali ela vira borrão.
const LADO_MAX_PLANTA = 4000
async function prepararImagem(arquivo) {
  const url = URL.createObjectURL(arquivo)
  const img = await new Promise((ok, falhou) => { const i = new Image(); i.onload = () => ok(i); i.onerror = falhou; i.src = url })
  const lado = Math.max(img.naturalWidth, img.naturalHeight)
  if (lado <= LADO_MAX_PLANTA) return { url, largura: img.naturalWidth, altura: img.naturalHeight }
  const escala = LADO_MAX_PLANTA / lado
  const tela = document.createElement('canvas')
  tela.width = Math.round(img.naturalWidth * escala)
  tela.height = Math.round(img.naturalHeight * escala)
  const ctx = tela.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, tela.width, tela.height)
  ctx.drawImage(img, 0, 0, tela.width, tela.height)
  URL.revokeObjectURL(url)
  const blob = await new Promise((ok) => tela.toBlob(ok, 'image/png'))
  return { url: URL.createObjectURL(blob), largura: tela.width, altura: tela.height }
}

function SubirPlanta({ aoFechar, aoSalvar }) {
  const [imagem, setImagem] = useState(null)
  const [lendo, setLendo] = useState(false)
  const [erroArquivo, setErroArquivo] = useState(null)
  const [form, setForm] = useState({ nome: '', pavimento: '' })
  const [tentou, setTentou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const mudar = (c, v) => setForm((f) => ({ ...f, [c]: v }))

  async function escolher(e) {
    const arquivo = e.target.files?.[0]
    e.target.value = ''
    if (!arquivo) return
    setErroArquivo(null)
    if (arquivo.type === 'application/pdf' || /\.pdf$/i.test(arquivo.name)) {
      return setErroArquivo('PDF ainda não entra: a leitura de PDF depende de liberar uma biblioteca nova. Por enquanto, exporte a planta como imagem (PNG ou JPG) e suba a imagem.')
    }
    if (!arquivo.type.startsWith('image/')) return setErroArquivo('Escolha uma imagem (PNG ou JPG).')
    setLendo(true)
    try {
      const lida = await prepararImagem(arquivo)
      if (imagem) URL.revokeObjectURL(imagem.url)
      setImagem(lida)
      setForm((f) => ({ ...f, nome: f.nome || arquivo.name.replace(/\.[^.]+$/, '') }))
    } catch {
      setErroArquivo('Não deu para abrir esta imagem. Tente salvar de novo como PNG ou JPG.')
    }
    setLendo(false)
  }

  function fechar() { if (imagem) URL.revokeObjectURL(imagem.url); aoFechar() }

  async function salvar(e) {
    e.preventDefault()
    setTentou(true)
    if (!imagem || !form.nome.trim() || salvando) return
    setSalvando(true)
    const r = await criarPlanta({ ...form, imagem_url: imagem.url, largura: imagem.largura, altura: imagem.altura })
    setSalvando(false)
    if (r.erro) return setErroArquivo(r.erro)
    aoSalvar(r.data)
  }

  return (
    <Folha titulo="Subir planta" aoFechar={fechar}>
      <form onSubmit={salvar} noValidate>
        <p className="sub" style={{ marginTop: 0 }}>{NUVEM ? "A planta vai para o servidor da obra ao salvar (JPG, PNG ou WebP, até 20 MB)." : "Sem o servidor ligado, a planta fica só neste aparelho e some ao recarregar a página."}</p>
        <fieldset className="campo">
          <legend>Imagem da planta</legend>
          {imagem && <img className="gv-previa" src={imagem.url} alt="Prévia da planta escolhida" />}
          {imagem && <p className="sub" style={{ margin: 0 }}>{imagem.largura} × {imagem.altura} pixels</p>}
          <label className="btn leve arquivo" aria-disabled={lendo}>
            <input type="file" accept="image/*,application/pdf" onChange={escolher} disabled={lendo} />
            <Icone nome="somar" />{lendo ? 'Lendo a imagem…' : imagem ? 'Trocar a imagem' : 'Escolher a imagem'}
          </label>
          {erroArquivo && <p className="erro-campo" role="alert">{erroArquivo}</p>}
          {tentou && !imagem && !erroArquivo && <p className="erro-campo">Escolha a imagem da planta.</p>}
        </fieldset>
        <CamposPlanta form={form} mudar={mudar} tentou={tentou} />
        <button type="submit" className="btn largo" style={{ marginTop: 20 }} disabled={salvando || lendo}>{salvando ? 'Salvando…' : 'Salvar a planta'}</button>
      </form>
    </Folha>
  )
}

function EditarPlanta({ planta, aoFechar, aoSalvar }) {
  const [form, setForm] = useState({ nome: planta.nome, pavimento: planta.pavimento ?? '' })
  const [tentou, setTentou] = useState(false)
  const [erro, setErro] = useState(null)
  const mudar = (c, v) => setForm((f) => ({ ...f, [c]: v }))
  async function salvar(e) {
    e.preventDefault()
    setTentou(true)
    if (!form.nome.trim()) return
    const r = await editarPlanta(planta.id, form)
    if (r.erro) return setErro(r.erro)
    aoSalvar()
  }
  return (
    <Folha titulo="Editar planta" aoFechar={aoFechar}>
      <form onSubmit={salvar} noValidate>
        <CamposPlanta form={form} mudar={mudar} tentou={tentou} />
        {erro && <p className="erro-campo" role="alert">{erro}</p>}
        <button type="submit" className="btn largo" style={{ marginTop: 20 }}>Salvar</button>
      </form>
    </Folha>
  )
}

// ── O editor ──
const FERRAMENTAS = [
  { id: 'mover', nome: 'Mover', tecla: 'V', simbolo: '✋' },
  { id: 'pincel', nome: 'Pincel', tecla: 'P', simbolo: '🖌' },
  { id: 'ret', nome: 'Retângulo', tecla: 'R', simbolo: '▭' },
  { id: 'seta', nome: 'Seta', tecla: 'S', simbolo: '↗' },
  { id: 'detectar', nome: 'Detectar', tecla: 'D', simbolo: '🪄' },
  { id: 'etapa', nome: 'Etapa', tecla: 'E', simbolo: '🔁' },
  { id: 'apagar', nome: 'Apagar', tecla: 'X', simbolo: '🧽' },
]
const TECLAS = { v: 'mover', m: 'mover', p: 'pincel', r: 'ret', s: 'seta', d: 'detectar', e: 'etapa', x: 'apagar' }
const DICA = {
  mover: 'Arraste para mover a planta. Toque num desenho para ver os dados dele.',
  pincel: 'Pinte a área com o dedo ou o mouse.',
  ret: 'Arraste de um canto ao outro da peça.',
  seta: 'Arraste do começo à ponta da seta.',
  detectar: 'Toque DENTRO de uma peça com contorno fechado: ela vira um retângulo sozinha.',
  etapa: 'Toque num desenho para ele avançar para a etapa escolhida, sem perder o histórico.',
  apagar: 'Toque numa marcação para apagar.',
}
const ZOOM_MIN = 0.35
const ZOOM_MAX = 6
const limitar = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z))

function Editor({ id, usuario, aoVoltar }) {
  const avisar = useAviso()
  const { carregando, erro, data, recarregar } = useCarregar(() => abrirPlanta(id))
  return (
    <>
      <div className="topo"><span className="rotulo">Gestão à Vista</span><button className="link" onClick={aoVoltar}>Todas as plantas</button></div>
      <Estados carregando={carregando} erro={erro} tentar={recarregar}>
        {data && <Prancheta data={data} usuario={usuario} recarregar={recarregar} avisar={avisar} />}
      </Estados>
    </>
  )
}

function Prancheta({ data, usuario, recarregar, avisar }) {
  const { planta } = data
  const W = planta.largura, H = planta.altura
  const hoje = hojeISO()
  const engenheiro = pode(usuario.perfil, 'gerenciar_plantas')

  const etapas = etapasComLegado(data.etapas, data.marcacoes)
  const ativas = etapas.filter((e) => e.ativa)
  const [ferramenta, setFerramenta] = useState('mover')
  const [etapaNome, setEtapaNome] = useState(ativas[0]?.nome ?? '')
  const etapa = etapas.find((e) => e.nome === etapaNome) ?? ativas[0] ?? null
  const [dataMarc, setDataMarc] = useState(hoje)
  const [espessura, setEspessura] = useState(1)
  const [qtdPadrao, setQtdPadrao] = useState('')
  const [lote, setLote] = useState('')
  const [nota, setNota] = useState('')
  const [ocultas, setOcultas] = useState(new Set())
  const [modoLote, setModoLote] = useState(false)
  const [nomes, setNomes] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [selId, setSelId] = useState(null)
  const [rascunho, setRascunho] = useState(null)
  const [janela, setJanela] = useState(null) // 'etapas' | 'resumo' | { historico: id }
  const [salvando, setSalvando] = useState(false)

  const area = useRef(null)
  const svgRef = useRef(null)
  const imgRef = useRef(null)
  const gesto = useRef({ toques: new Map() })
  const ancora = useRef(null)
  const zoomRef = useRef(zoom)
  const binRef = useRef(null)

  const naPlanta = marcacoesNaPlanta(data.marcacoes)
  const visiveis = naPlanta.filter((m) => !ocultas.has(m.etapa))
  const corLote = modoLote ? coresPorLote(data.marcacoes) : {}
  const legenda = legendaEtapas(etapas, data.marcacoes, hoje)
  const lotesHoje = lotesDoDia(data.marcacoes, dataMarc)
  const sel = data.marcacoes.find((m) => m.id === selId) ?? null
  const traco = (Math.max(W, H) / 500)
  const fonte = Math.max(W, H) / 70
  const precisaQtd = etapa && etapa.unidade !== 'un'

  // ── Zoom ancorado no cursor, estilo CAD ──
  function zoomPara(novo, clientX, clientY) {
    const el = area.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const ox = (clientX ?? r.left + r.width / 2) - r.left
    const oy = (clientY ?? r.top + r.height / 2) - r.top
    const z0 = zoomRef.current
    const z1 = limitar(novo)
    ancora.current = { fx: (el.scrollLeft + ox) / z0, fy: (el.scrollTop + oy) / z0, ox, oy }
    zoomRef.current = z1
    setZoom(z1)
  }
  useLayoutEffect(() => {
    const el = area.current
    const a = ancora.current
    if (!el || !a) return
    el.scrollLeft = a.fx * zoom - a.ox
    el.scrollTop = a.fy * zoom - a.oy
    ancora.current = null
  }, [zoom])

  // O React registra `wheel` como passivo: o preventDefault só funciona no listener nativo.
  useEffect(() => {
    const el = area.current
    const rodar = (e) => { e.preventDefault(); zoomPara(zoomRef.current * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY) }
    el.addEventListener('wheel', rodar, { passive: false })
    return () => el.removeEventListener('wheel', rodar)
  }, [])

  // Atalhos de teclado (fora de campo de texto e com nenhuma janela aberta).
  useEffect(() => {
    const tecla = (e) => {
      if (janela || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.target.closest?.('input, textarea, select')) return
      const k = e.key.toLowerCase()
      if (TECLAS[k]) { setFerramenta(TECLAS[k]); setRascunho(null); return }
      if (k === 'n') return setNomes((v) => !v)
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        if (e.target === document.body || e.target.closest?.('.gv-area')) e.preventDefault()
        setFerramenta('mover'); setRascunho(null)
      }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [janela])

  // Pixel da tela → pixel da IMAGEM. Zoom, rolagem e tamanho de tela não mexem na marcação.
  function ponto(ev) {
    const r = svgRef.current.getBoundingClientRect()
    return [Math.round(((ev.clientX - r.left) / r.width) * W), Math.round(((ev.clientY - r.top) / r.height) * H)]
  }

  async function executar(promessa, sucesso) {
    if (salvando) return null
    setSalvando(true)
    const r = await promessa
    setSalvando(false)
    if (r.erro) { avisar(r.erro); return null }
    if (sucesso) avisar(sucesso)
    recarregar()
    return r.data
  }

  function quantidadeAtual() {
    if (!precisaQtd) return { ok: true, valor: null }
    const v = Number(String(qtdPadrao).replace(',', '.'))
    if (qtdPadrao === '' || !(v >= 0)) return { ok: false }
    return { ok: true, valor: v }
  }

  async function salvarDesenho(tipo, pontos) {
    if (!etapa) return avisar('Crie uma etapa antes de marcar.')
    if (!etapa.ativa) return avisar('Esta etapa está arquivada. Escolha uma etapa ativa.')
    const q = quantidadeAtual()
    if (!q.ok) return avisar(`Informe a quantidade (${etapa.unidade}) antes de marcar em ${etapa.nome}.`)
    const caixa = bboxDe({ tipo, pontos })
    const nova = await executar(criarMarcacao(planta.id, {
      tipo, pontos, etapa: etapa.nome, cor: etapa.cor, data: dataMarc, rotulo: sugerirRotulo(planta.textos, caixa),
      quantidade: q.valor, espessura, lote, nota,
    }))
    if (nova) setSelId(nova.id)
  }

  async function avancar(alvoId) {
    if (!etapa?.ativa) return avisar('Escolha uma etapa ativa para avançar.')
    const q = quantidadeAtual()
    if (!q.ok) return avisar(`Informe a quantidade (${etapa.unidade}) antes de avançar para ${etapa.nome}.`)
    const nova = await executar(avancarMarcacao(alvoId, { etapa: etapa.nome, cor: etapa.cor, data: dataMarc, quantidade: q.valor, lote, nota }), `Peça em ${etapa.nome}`)
    if (nova) setSelId(nova.id)
  }

  async function apagar(alvoId) {
    const m = data.marcacoes.find((x) => x.id === alvoId)
    if (!m || !window.confirm(`Apagar a marcação ${m.rotulo ?? ''} (${m.etapa})?`)) return
    if (await executar(apagarMarcacao(alvoId), 'Marcação apagada')) setSelId(null)
  }

  // Varinha: imagem reduzida (lado ≤ 1400 px) em preto e branco, lida uma vez só.
  function mapaDaPlanta() {
    if (binRef.current) return binRef.current
    const img = imgRef.current
    const escala = Math.min(1, 1400 / Math.max(W, H))
    const w = Math.max(1, Math.round(W * escala)), h = Math.max(1, Math.round(H * escala))
    const tela = document.createElement('canvas')
    tela.width = w
    tela.height = h
    const ctx = tela.getContext('2d', { willReadFrequently: true })
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)
    binRef.current = { bin: binarizar(ctx.getImageData(0, 0, w, h).data), w, h, escala }
    return binRef.current
  }

  function detectar([x, y]) {
    let mapa
    try { mapa = mapaDaPlanta() } catch { return avisar('Não deu para ler a imagem desta planta. Use o retângulo.') }
    const r = detectarContorno(mapa.bin, mapa.w, mapa.h, x * mapa.escala, y * mapa.escala)
    if (r.erro) return avisar(r.erro)
    const c = r.caixa
    const pontos = { x: Math.max(0, Math.floor(c.x / mapa.escala) - 1), y: Math.max(0, Math.floor(c.y / mapa.escala) - 1), w: Math.ceil(c.w / mapa.escala) + 2, h: Math.ceil(c.h / mapa.escala) + 2 }
    if (pontos.w < 8 || pontos.h < 8) return avisar('A área ficou pequena demais. Dê zoom e toque de novo.')
    salvarDesenho('ret', pontos)
  }

  // ── Gestos ──
  function aoTocar(ev) {
    const g = gesto.current
    g.toques.set(ev.pointerId, [ev.clientX, ev.clientY])
    try { ev.currentTarget.setPointerCapture(ev.pointerId) } catch { /* toque que já acabou: segue sem captura */ }
    if (g.toques.size === 2) { // segundo dedo = pinça, nunca desenho
      const [a, b] = [...g.toques.values()]
      g.pinca = { dist: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoomRef.current }
      g.arrasto = null
      setRascunho(null)
      return
    }
    if (g.toques.size > 2) return
    // Com pointer capture, o clique seguinte vai para o <svg>: guarde quem estava embaixo agora.
    const alvo = ev.target.closest?.('[data-mid]')?.getAttribute('data-mid') ?? null
    const p = ponto(ev)
    if (['pincel', 'ret', 'seta'].includes(ferramenta)) {
      g.arrasto = null
      setRascunho({ tipo: ferramenta, inicio: p, pts: [p], fim: p })
      return
    }
    const el = area.current
    g.arrasto = { x: ev.clientX, y: ev.clientY, sl: el.scrollLeft, st: el.scrollTop, alvo, p, moveu: false }
  }

  function aoMover(ev) {
    const g = gesto.current
    if (!g.toques.has(ev.pointerId)) return
    g.toques.set(ev.pointerId, [ev.clientX, ev.clientY])
    if (g.pinca && g.toques.size === 2) {
      const [a, b] = [...g.toques.values()]
      const d = Math.hypot(a[0] - b[0], a[1] - b[1])
      zoomPara(g.pinca.z * (d / g.pinca.dist), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      return
    }
    if (g.arrasto) {
      const dx = ev.clientX - g.arrasto.x, dy = ev.clientY - g.arrasto.y
      if (Math.hypot(dx, dy) > 5) g.arrasto.moveu = true
      if (ferramenta === 'mover' && g.arrasto.moveu) {
        area.current.scrollLeft = g.arrasto.sl - dx
        area.current.scrollTop = g.arrasto.st - dy
      }
      return
    }
    if (rascunho) {
      const p = ponto(ev)
      setRascunho((r) => r && ({ ...r, fim: p, pts: r.tipo === 'pincel' ? [...r.pts, p] : r.pts }))
    }
  }

  function aoSoltar(ev) {
    const g = gesto.current
    g.toques.delete(ev.pointerId)
    if (g.pinca) { if (g.toques.size === 0) g.pinca = null; return }
    if (g.arrasto) {
      const { alvo, p, moveu } = g.arrasto
      g.arrasto = null
      if (moveu) return
      if (ferramenta === 'mover') return setSelId(alvo)
      if (ferramenta === 'detectar') return detectar(p)
      if (!alvo) return
      if (ferramenta === 'etapa') return avancar(alvo)
      if (ferramenta === 'apagar') return apagar(alvo)
      return
    }
    if (!rascunho) return
    const r = rascunho
    setRascunho(null)
    const [x1, y1] = r.inicio, [x2, y2] = r.fim
    const minimo = Math.max(4, Math.max(W, H) / 400)
    if (r.tipo === 'ret') {
      if (Math.abs(x2 - x1) < minimo || Math.abs(y2 - y1) < minimo) return avisar('Arraste para desenhar o retângulo.')
      return salvarDesenho('ret', { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) })
    }
    if (r.tipo === 'seta') {
      if (Math.hypot(x2 - x1, y2 - y1) < minimo) return avisar('Arraste para desenhar a seta.')
      return salvarDesenho('seta', { x1, y1, x2, y2 })
    }
    const pts = simplificarTraco(r.pts, Math.max(2, traco))
    if (pts.length < 3) return avisar('Pinte uma área (o traço ficou curto demais).')
    salvarDesenho('pincel', { pts })
  }

  function aoCancelar(ev) {
    gesto.current.toques.delete(ev.pointerId)
    gesto.current.arrasto = null
    gesto.current.pinca = null
    setRascunho(null)
  }

  // ── Impressão: o mesmo svg da tela, por cima da mesma imagem ──
  function imprimir() {
    const clone = svgRef.current.cloneNode(true)
    clone.querySelectorAll('.gv-sel, .gv-rascunho').forEach((n) => n.remove())
    const itensLegenda = modoLote
      ? lotesHoje.map((l) => ({ nome: nomeDoLote(l), cor: l.cor, texto: l.nomes.join(', ') || `${l.pecas} peças` }))
      : legenda.filter((e) => !ocultas.has(e.nome) && e.total > 0).map((e) => ({ nome: e.nome, cor: e.cor, texto: `${formatarNumero(e.total)} ${e.unidade}${e.pctMeta != null ? ` (${e.pctMeta}% da meta)` : ''}` }))
    const filtro = modoLote ? `Por caminhão · ${formatarData(dataMarc)}` : ocultas.size ? `Etapas: ${legenda.filter((e) => !ocultas.has(e.nome)).map((e) => e.nome).join(', ')}` : 'Todas as etapas'
    const agora = new Date()
    const html = htmlImpressao({
      planta, imagemUrl: new URL(planta.imagem_url, window.location.href).href, svg: clone.outerHTML, legenda: itensLegenda, filtro,
      geradoEm: `${formatarData(hojeISO(agora))} às ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
    })
    const w = window.open('', '_blank')
    if (!w) return avisar('O navegador bloqueou a janela de impressão. Libere as janelas deste site e tente de novo.')
    w.document.write(html)
    w.document.close()
    // Imprimir antes de a imagem carregar sai em branco: espera carregar, falhar ou 6 s.
    let feito = false
    const ir = () => { if (feito) return; feito = true; w.focus(); w.print() }
    const img = w.document.getElementById('planta')
    if (img?.complete) ir()
    else { if (img) { img.onload = ir; img.onerror = ir } setTimeout(ir, 6000) }
  }

  function alternarOculta(nome) {
    setOcultas((s) => { const n = new Set(s); if (n.has(nome)) n.delete(nome); else n.add(nome); return n })
  }

  return (
    <>
      <h1 style={{ marginBottom: 2 }}>{planta.nome}</h1>
      <p className="sub" style={{ marginTop: 0 }}>{planta.pavimento ?? 'Sem pavimento'} · {naPlanta.length} peças marcadas na planta</p>

      <div className="gv-ferramentas" role="toolbar" aria-label="Ferramentas">
        {FERRAMENTAS.map((f) => (
          <button key={f.id} aria-pressed={ferramenta === f.id} onClick={() => { setFerramenta(f.id); setRascunho(null) }} title={`${f.nome} (${f.tecla})`}>
            <span aria-hidden="true">{f.simbolo}</span>{f.nome}<kbd>{f.tecla}</kbd>
          </button>
        ))}
      </div>
      <p className="sub gv-dica">{DICA[ferramenta]} {salvando && <b>Salvando…</b>}</p>

      <div className="gv-controles">
        <div className="campo-filtro">
          <span>Etapa</span>
          <div className="gv-chips" role="radiogroup" aria-label="Etapa ativa">
            {ativas.map((e) => (
              <button key={e.nome} role="radio" aria-checked={etapa?.nome === e.nome} onClick={() => setEtapaNome(e.nome)}>
                <i style={{ background: e.cor }} />{e.nome}
              </button>
            ))}
            {engenheiro && <button className="gv-chip-mais" onClick={() => setJanela('etapas')}>Etapas…</button>}
          </div>
          {ativas.length === 0 && <p className="erro-campo">{engenheiro ? 'Crie uma etapa em "Etapas…" para começar a marcar.' : 'O engenheiro ainda não criou etapas para marcar.'}</p>}
        </div>
        <label className="gv-campo">Data<input type="date" value={dataMarc} max={hoje} onChange={(e) => setDataMarc(e.target.value || hoje)} /></label>
        <label className="gv-campo">Traço
          <select value={espessura} onChange={(e) => setEspessura(Number(e.target.value))}>
            <option value={0.5}>Fino</option><option value={1}>Normal</option><option value={2}>Grosso</option>
          </select>
        </label>
        {precisaQtd && (
          <label className="gv-campo">Quantidade ({etapa.unidade})
            <input type="text" inputMode="decimal" value={qtdPadrao} onChange={(e) => setQtdPadrao(e.target.value)} placeholder="Ex.: 1,4" aria-invalid={qtdPadrao !== '' && !(Number(qtdPadrao.replace(',', '.')) >= 0)} />
          </label>
        )}
        <label className="gv-campo">Placa (BT)<input type="text" value={lote} onChange={(e) => setLote(e.target.value)} placeholder="Ex.: BT-1111" /></label>
        <label className="gv-campo">Nota fiscal<input type="text" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ex.: 4410" /></label>
      </div>

      <div className="gv-barra">
        <button className="btn leve" aria-pressed={modoLote} onClick={() => setModoLote((v) => !v)}>{modoLote ? 'Cor por etapa' : 'Cor por caminhão'}</button>
        <button className="btn leve" aria-pressed={nomes} onClick={() => setNomes((v) => !v)}>{nomes ? 'Esconder nomes' : 'Mostrar nomes'} <kbd>N</kbd></button>
        <button className="btn leve" onClick={() => zoomPara(zoomRef.current * 1.25)} aria-label="Aproximar">+</button>
        <button className="btn leve" onClick={() => zoomPara(zoomRef.current / 1.25)} aria-label="Afastar">−</button>
        <button className="btn leve" onClick={() => zoomPara(1)}>Planta inteira</button>
        <button className="btn leve" onClick={() => setJanela('resumo')}>📊 Resumo</button>
        <button className="btn leve" onClick={imprimir}>🖨 Imprimir</button>
      </div>

      <div className={`gv-area gv-${ferramenta}`} ref={area}>
        <div className="gv-folha" style={{ width: `${zoom * 100}%` }}>
          <img ref={imgRef} src={planta.imagem_url} alt={`Planta ${planta.nome}`} draggable={false} onError={() => avisar('A imagem desta planta não abriu. Se foi enviada antes de recarregar a página, suba de novo.')} />
          <svg ref={svgRef} className="gv-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
            onPointerDown={aoTocar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={aoCancelar}>
            {visiveis.map((m) => <Desenho key={m.id} m={m} cor={modoLote ? corLote[m.id] : m.cor} traco={traco} />)}
            {nomes && visiveis.filter((m) => m.rotulo).map((m) => {
              const c = bboxDe(m)
              return <text key={`t-${m.id}`} x={c.x + c.w / 2} y={c.y + c.h / 2} fontSize={fonte} className="gv-nome">{m.rotulo}</text>
            })}
            {sel && !ocultas.has(sel.etapa) && <CaixaSelecao m={sel} traco={traco} />}
            {rascunho && <Rascunho r={rascunho} cor={etapa?.cor ?? '#00A3B4'} traco={traco * espessura} />}
          </svg>
        </div>
      </div>

      {sel && <PainelPeca m={sel} etapa={etapas.find((e) => e.nome === sel.etapa)} etapaAtiva={etapa} naPlanta={naPlanta.some((x) => x.id === sel.id)}
        executar={executar} avancar={() => avancar(sel.id)} apagar={() => apagar(sel.id)} historico={() => setJanela({ historico: sel.id })} fechar={() => setSelId(null)} />}

      <h2>Legenda</h2>
      {modoLote ? (
        <>
          <p className="sub">Caminhões de {formatarData(dataMarc)}, na ordem em que chegaram. Marcação sem placa nem nota fica cinza.</p>
          {lotesHoje.length === 0 && <p className="sub">Nenhuma marcação com placa ou nota neste dia.</p>}
          <ul className="gv-legenda">
            {lotesHoje.map((l) => (
              <li key={l.chave}><i style={{ background: l.cor }} /><b>{nomeDoLote(l)}</b>
                <span>{l.pecas} {l.pecas === 1 ? 'peça' : 'peças'} · {formatarNumero(l.quantidade)} · {l.nomes.join(', ')}</span></li>
            ))}
          </ul>
        </>
      ) : (
        <ul className="gv-legenda">
          {legenda.map((e) => (
            <li key={e.nome} className={ocultas.has(e.nome) ? 'gv-oculta' : ''}>
              <i style={{ background: e.cor }} /><b>{e.nome}</b>{e.legado && <small> (antiga)</small>}
              <span>{formatarNumero(e.total)} {e.unidade} no total · {formatarNumero(e.hoje)} hoje{e.pctMeta != null && ` · ${e.pctMeta}% da meta de ${formatarNumero(e.meta)}`}</span>
              <button className="link" aria-pressed={!ocultas.has(e.nome)} onClick={() => alternarOculta(e.nome)}>{ocultas.has(e.nome) ? 'Mostrar' : 'Esconder'}</button>
            </li>
          ))}
        </ul>
      )}

      {janela === 'resumo' && <Resumo etapas={etapas} marcacoes={data.marcacoes} hoje={hoje} aoFechar={() => setJanela(null)} />}
      {janela === 'etapas' && <ConfigurarEtapas etapas={data.etapas} marcacoes={data.marcacoes} recarregar={recarregar} aoFechar={() => setJanela(null)} />}
      {janela?.historico && <Historico marcacoes={data.marcacoes} id={janela.historico} aoFechar={() => setJanela(null)} />}
    </>
  )
}

function Desenho({ m, cor, traco }) {
  const p = m.pontos
  const sw = traco * (m.espessura || 1)
  const c = bboxDe(m)
  const giro = m.rotacao ? `rotate(${m.rotacao} ${c.x + c.w / 2} ${c.y + c.h / 2})` : undefined
  const comum = { 'data-mid': m.id, fill: cor, fillOpacity: 0.42, stroke: cor, strokeWidth: sw, transform: giro, className: 'gv-desenho' }
  if (m.tipo === 'ret') return <rect {...comum} x={p.x} y={p.y} width={p.w} height={p.h} />
  if (m.tipo === 'pincel') return <polygon {...comum} points={p.pts.map((q) => q.join(',')).join(' ')} strokeLinejoin="round" />
  return <Seta {...comum} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2} sw={sw} cor={cor} />
}

function Seta({ x1, y1, x2, y2, sw, cor, ...resto }) {
  const ang = Math.atan2(y2 - y1, x2 - x1)
  const tam = sw * 6
  const ponta = [[x2, y2], [x2 - tam * Math.cos(ang - 0.45), y2 - tam * Math.sin(ang - 0.45)], [x2 - tam * Math.cos(ang + 0.45), y2 - tam * Math.sin(ang + 0.45)]]
  return (
    <g {...resto} fillOpacity={1}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={cor} strokeWidth={sw * 1.5} strokeLinecap="round" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={sw * 8} />
      <polygon points={ponta.map((q) => q.join(',')).join(' ')} fill={cor} stroke="none" />
    </g>
  )
}

function CaixaSelecao({ m, traco }) {
  const c = bboxDe(m)
  const folga = traco * 3
  return <rect className="gv-sel" x={c.x - folga} y={c.y - folga} width={c.w + folga * 2} height={c.h + folga * 2} fill="none" stroke="#00A3B4" strokeWidth={traco * 1.5} strokeDasharray={`${traco * 4} ${traco * 3}`} pointerEvents="none" />
}

function Rascunho({ r, cor, traco }) {
  const comum = { className: 'gv-rascunho', fill: cor, fillOpacity: 0.3, stroke: cor, strokeWidth: traco, pointerEvents: 'none' }
  const [x1, y1] = r.inicio, [x2, y2] = r.fim
  if (r.tipo === 'ret') return <rect {...comum} x={Math.min(x1, x2)} y={Math.min(y1, y2)} width={Math.abs(x2 - x1)} height={Math.abs(y2 - y1)} />
  if (r.tipo === 'seta') return <line {...comum} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={traco * 1.5} />
  return <polyline {...comum} points={r.pts.map((q) => q.join(',')).join(' ')} />
}

function PainelPeca({ m, etapa, etapaAtiva, naPlanta, executar, avancar, apagar, historico, fechar }) {
  const [rotulo, setRotulo] = useState(m.rotulo ?? '')
  const [qtd, setQtd] = useState(m.quantidade == null ? '' : String(m.quantidade).replace('.', ','))
  useEffect(() => { setRotulo(m.rotulo ?? ''); setQtd(m.quantidade == null ? '' : String(m.quantidade).replace('.', ',')) }, [m.id])
  const medida = etapa && etapa.unidade !== 'un'

  function salvarRotulo() { if ((m.rotulo ?? '') !== rotulo.trim()) executar(editarMarcacao(m.id, { rotulo }), 'Nome da peça salvo') }
  function salvarQtd() {
    const v = qtd.trim() === '' ? null : Number(qtd.replace(',', '.'))
    if (v !== null && !(v >= 0)) return
    if (v !== m.quantidade) executar(editarMarcacao(m.id, { quantidade: v }), 'Quantidade salva')
  }

  return (
    <section className="cartao gv-peca" aria-live="polite">
      <div className="folha-topo">
        <p className="rotulo" style={{ margin: 0 }}><i className="gv-cor" style={{ background: m.cor }} />{m.etapa} · {formatarData(m.data)}</p>
        <button className="link" onClick={fechar}>Fechar</button>
      </div>
      <div className="gv-peca-campos">
        <label className="gv-campo">Nome da peça<input type="text" value={rotulo} onChange={(e) => setRotulo(e.target.value)} onBlur={salvarRotulo} placeholder="Ex.: P12" /></label>
        {medida && <label className="gv-campo">Quantidade ({etapa.unidade})<input type="text" inputMode="decimal" value={qtd} onChange={(e) => setQtd(e.target.value)} onBlur={salvarQtd} /></label>}
      </div>
      <p className="sub" style={{ margin: '8px 0' }}>
        Marcado por {m.criado_por_nome ?? '—'}{m.lote || m.nota ? ` · caminhão ${nomeDoLote({ lote: m.lote, nota: m.nota })}` : ''}
        {!naPlanta && ' · esta etapa já foi substituída por uma mais nova'}
      </p>
      <div className="gv-barra">
        <button className="btn leve" onClick={historico}>🕘 Histórico</button>
        {naPlanta && etapaAtiva && etapaAtiva.nome !== m.etapa && <button className="btn leve" onClick={avancar}>Avançar para {etapaAtiva.nome}</button>}
        {naPlanta && <button className="btn leve" onClick={apagar}>Apagar</button>}
      </div>
    </section>
  )
}

function Historico({ marcacoes, id, aoFechar }) {
  const cadeia = historicoDaPeca(marcacoes, id)
  const nome = cadeia.map((m) => m.rotulo).filter(Boolean).at(-1) ?? 'Peça sem nome'
  return (
    <Folha titulo={`Histórico · ${nome}`} aoFechar={aoFechar}>
      <ol className="linha-tempo">
        {cadeia.map((m) => (
          <li key={m.id}>
            <b><i className="gv-cor" style={{ background: m.cor }} />{m.etapa}</b> em {formatarData(m.data)}
            <small>por {m.criado_por_nome ?? '—'}{m.quantidade != null ? ` · ${formatarNumero(m.quantidade)}` : ''}{m.lote || m.nota ? ` · ${nomeDoLote({ lote: m.lote, nota: m.nota })}` : ''}</small>
          </li>
        ))}
      </ol>
    </Folha>
  )
}

const NOME_PERIODO = { semana: 'Semana', mes: 'Mês', tudo: 'Tudo' }
function Resumo({ etapas, marcacoes, hoje, aoFechar }) {
  const [p, setP] = useState(() => periodo('semana', hoje))
  const r = resumoPeriodo(etapas, marcacoes, p)
  const titulo = p.tipo === 'tudo' ? 'Desde o começo' : p.tipo === 'mes'
    ? new Date(`${p.inicio}T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    : `${formatarData(p.inicio)} a ${formatarData(p.fim)}`
  return (
    <Folha titulo="Resumo" aoFechar={aoFechar}>
      <div className="segmentado" role="tablist">
        {Object.entries(NOME_PERIODO).map(([t, n]) => <button key={t} role="tab" aria-selected={p.tipo === t} onClick={() => setP(periodo(t, hoje))}>{n}</button>)}
      </div>
      <div className="gv-nav">
        {p.tipo !== 'tudo' && <button className="btn leve" onClick={() => setP(andarPeriodo(p, -1))} aria-label="Período anterior">‹</button>}
        <strong>{titulo}</strong>
        {p.tipo !== 'tudo' && <button className="btn leve" onClick={() => setP(andarPeriodo(p, 1))} aria-label="Próximo período">›</button>}
      </div>
      {r.marcacoes === 0 && <p className="sub">Nada foi marcado neste período.</p>}
      {r.porEtapa.map((e) => (
        <div key={e.etapa} className="tabela-linha">
          <div className="linha"><span className="nome"><i className="gv-cor" style={{ background: e.cor }} />{e.etapa}</span>
            <span className="nums"><b>{formatarNumero(e.producao)} {e.unidade}</b> no período</span></div>
          <p className="sub" style={{ margin: '2px 0' }}>
            {e.dias > 0 ? `${e.dias} ${e.dias === 1 ? 'dia trabalhado' : 'dias trabalhados'} · média de ${formatarNumero(e.media)} ${e.unidade} por dia trabalhado` : 'Não andou neste período'}
            {` · acumulado ${formatarNumero(e.acumulado)} ${e.unidade}`}{e.pctMeta != null && ` (${e.pctMeta}% da meta)`}
          </p>
          {e.pecas.length > 0 && <p className="sub" style={{ margin: 0 }}>Peças: {e.pecas.join(', ')}{e.semNome ? ` e mais ${e.semNome} sem nome` : ''}</p>}
        </div>
      ))}
      {r.viagens.length > 0 && (
        <>
          <h3>Viagens de concreto</h3>
          <ul className="gv-legenda">
            {r.viagens.map((v) => (
              <li key={`${v.dia}-${v.chave}`}><i style={{ background: v.cor }} /><b>{formatarData(v.dia)} · {nomeDoLote(v)}</b>
                <span>{v.pecas} {v.pecas === 1 ? 'peça' : 'peças'} · {formatarNumero(v.quantidade)} · {v.nomes.join(', ') || 'sem nome'}</span></li>
            ))}
          </ul>
        </>
      )}
    </Folha>
  )
}

function ConfigurarEtapas({ etapas, marcacoes, recarregar, aoFechar }) {
  const ordenadas = [...etapas].sort((a, b) => a.ordem - b.ordem)
  const avisar = useAviso()
  async function salvar(dados, msg) {
    const r = await salvarEtapaPlanta(dados)
    if (r.erro) { avisar(r.erro); return false }
    if (msg) avisar(msg)
    recarregar()
    return true
  }
  async function mover(i, passo) {
    const a = ordenadas[i], b = ordenadas[i + passo]
    if (!b) return
    await salvarEtapaPlanta({ ...a, ordem: b.ordem })
    await salvar({ ...b, ordem: a.ordem })
  }
  async function apagar(e) {
    const usadas = marcacoes.filter((m) => m.etapa === e.nome).length
    const aviso = usadas ? `${usadas} marcações usam "${e.nome}". Elas continuam na planta como etapa antiga. Apagar a etapa?` : `Apagar a etapa "${e.nome}"?`
    if (!window.confirm(aviso)) return
    const r = await apagarEtapaPlanta(e.id)
    if (r.erro) return avisar(r.erro)
    avisar('Etapa apagada')
    recarregar()
  }
  return (
    <Folha titulo="Etapas da obra" aoFechar={aoFechar}>
      <p className="sub" style={{ marginTop: 0 }}>Valem para todas as plantas desta obra. Arquivar tira a etapa da escolha, mas as marcações continuam.</p>
      {ordenadas.map((e, i) => (
        <LinhaEtapa key={e.id} etapa={e} primeira={i === 0} ultima={i === ordenadas.length - 1}
          salvar={salvar} subir={() => mover(i, -1)} descer={() => mover(i, 1)} apagar={() => apagar(e)} />
      ))}
      <button className="btn leve" style={{ marginTop: 16 }} onClick={() => salvar({ nome: `Etapa ${ordenadas.length + 1}`, cor: '#00A3B4', unidade: 'un' }, 'Etapa criada')}><Icone nome="somar" />Nova etapa</button>
    </Folha>
  )
}

function LinhaEtapa({ etapa, primeira, ultima, salvar, subir, descer, apagar }) {
  const [form, setForm] = useState({ nome: etapa.nome, cor: etapa.cor, unidade: etapa.unidade, meta: etapa.meta == null ? '' : String(etapa.meta).replace('.', ','), ativa: etapa.ativa })
  const gravar = async (mudanca) => {
    const novo = { ...form, ...mudanca }
    setForm(novo)
    const ok = await salvar({ ...etapa, ...novo })
    if (!ok) setForm({ nome: etapa.nome, cor: etapa.cor, unidade: etapa.unidade, meta: etapa.meta == null ? '' : String(etapa.meta).replace('.', ','), ativa: etapa.ativa })
  }
  return (
    <div className={`gv-etapa ${form.ativa ? '' : 'gv-oculta'}`}>
      <input type="color" value={form.cor} onChange={(e) => gravar({ cor: e.target.value })} aria-label={`Cor de ${etapa.nome}`} />
      <input type="text" value={form.nome} onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))} onBlur={() => form.nome !== etapa.nome && gravar({})} aria-label="Nome da etapa" />
      <select value={form.unidade} onChange={(e) => gravar({ unidade: e.target.value })} aria-label={`Unidade de ${etapa.nome}`}>
        {UNIDADES.map((u) => <option key={u} value={u}>{u}</option>)}
      </select>
      <input type="text" inputMode="decimal" value={form.meta} placeholder="Meta" onChange={(e) => setForm((f) => ({ ...f, meta: e.target.value }))}
        onBlur={() => form.meta !== (etapa.meta == null ? '' : String(etapa.meta).replace('.', ',')) && gravar({})} aria-label={`Meta de ${etapa.nome}`} />
      <label className="gv-ativa"><input type="checkbox" checked={!form.ativa} onChange={(e) => gravar({ ativa: !e.target.checked })} />Arquivada</label>
      <span className="gv-ordem">
        <button className="link" disabled={primeira} onClick={subir} aria-label={`Subir ${etapa.nome}`}><Icone nome="cima" /></button>
        <button className="link" disabled={ultima} onClick={descer} aria-label={`Descer ${etapa.nome}`}><Icone nome="baixo" /></button>
        <button className="link" onClick={apagar}>Apagar</button>
      </span>
    </div>
  )
}
