// Desenha o IFC em 3D: web-ifc lê a geometria, three.js desenha. Carregado só quando a
// tela Modelo 3D abre (import dinâmico), para o resto do app continuar leve.
// As peças vão em dois BatchedMesh (sólido e transparente): poucas chamadas de desenho por quadro,
// em vez de uma por pedaço de peça, o que deixa girar um IFC real leve. Cada pedaço é uma
// instância nos dois; a peça aparece em um ou no outro conforme a opacidade, com a cor por instância.
// Formas repetidas do IFC (mesma geometria) vão para a placa de vídeo uma vez só.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { IfcAPI, IFCSPACE, IFCOPENINGELEMENT } from 'web-ifc'
import wasmUrl from 'web-ifc/web-ifc.wasm?url'

const IGNORAR = new Set([IFCSPACE, IFCOPENINGELEMENT]) // volumes de ambiente e furos: atrapalham a vista
const OPACIDADE_VIDRO = 0.32 // a camada transparente tem uma opacidade só (vidro, peças apagadas)
const SOLIDO_A_PARTIR = 0.9 // opacidade pedida igual ou acima disto é desenhada sólida

// arquivos: [{ prefixo, texto }] — os IFCs da obra juntos (arquitetura + estrutura…). O id de
// cada peça é prefixo + '#' + número do IFC, o mesmo que a camada de dados usa.
export async function criarVisualizador(pai, { arquivos, corDe, transparente, aoSelecionar, corSelecao }) {
  const api = new IfcAPI()
  await api.Init(() => wasmUrl, true)

  const cena = new THREE.Scene()
  cena.background = new THREE.Color('#08120C')
  cena.add(new THREE.HemisphereLight('#ffffff', '#5a6a62', 2.4))
  const sol = new THREE.DirectionalLight('#ffffff', 1.6)
  sol.position.set(30, 60, 40)
  cena.add(sol)

  const cores = new Map() // texto da cor → THREE.Color, para não criar uma por peça
  const corDoTexto = (txt) => { let c = cores.get(txt); if (!c) { c = new THREE.Color(txt); cores.set(txt, c) } return c }

  // 1. Lê tudo: as formas (uma vez cada) e os pedaços de cada peça (forma + posição + cor).
  const formas = [] // { g: BufferGeometry }
  const formaDe = new Map() // 'prefixo:geometryExpressID' → índice em formas
  const pecas = new Map() // id → { partes: [{ forma, matriz, cor, vidro, iS, iV }], classe, nome, caixa, visivel, estilo, pintura }
  for (const { prefixo, texto } of arquivos) {
    const modeloId = api.OpenModel(new TextEncoder().encode(texto))
    api.StreamAllMeshes(modeloId, (malha) => {
      const tipo = api.GetLineType(modeloId, malha.expressID)
      if (IGNORAR.has(tipo)) return
      const id = `${prefixo}#${malha.expressID}`
      const cor = corDe(id)
      const partes = []
      for (let i = 0; i < malha.geometries.size(); i++) {
        const colocada = malha.geometries.get(i)
        const chave = `${prefixo}:${colocada.geometryExpressID}`
        let forma = formaDe.get(chave)
        if (forma === undefined) {
          const geo = api.GetGeometry(modeloId, colocada.geometryExpressID)
          const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize())
          const indices = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize())
          geo.delete()
          if (!indices.length) continue
          // web-ifc entrega x, y, z, nx, ny, nz por vértice
          const pos = new Float32Array(v.length / 2), nor = new Float32Array(v.length / 2)
          for (let k = 0, j = 0; k < v.length; k += 6, j += 3) {
            pos[j] = v[k]; pos[j + 1] = v[k + 1]; pos[j + 2] = v[k + 2]
            nor[j] = v[k + 3]; nor[j + 1] = v[k + 4]; nor[j + 2] = v[k + 5]
          }
          const g = new THREE.BufferGeometry()
          g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
          g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
          g.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1))
          g.computeBoundingBox()
          forma = formas.length
          formas.push({ g })
          formaDe.set(chave, forma)
        }
        partes.push({
          forma,
          matriz: new THREE.Matrix4().fromArray(colocada.flatTransformation),
          cor: cor != null ? corDoTexto(cor) : new THREE.Color(colocada.color.x, colocada.color.y, colocada.color.z), // corDe devolve texto ("#3BDC6C")
          vidro: transparente(id) || colocada.color.w < 1,
        })
      }
      if (partes.length) pecas.set(id, { partes, classe: api.GetNameFromTypeCode(tipo), nome: api.GetLine(modeloId, malha.expressID)?.Name?.value ?? '', visivel: true, estilo: null })
    })
    api.CloseModel(modeloId)
  }

  // 2. Monta os dois blocos com o tamanho certo e põe cada pedaço como instância nos dois.
  let vertices = 0, indicesTot = 0, instancias = 0
  for (const f of formas) { vertices += f.g.attributes.position.count; indicesTot += f.g.index.count }
  for (const p of pecas.values()) instancias += p.partes.length
  const matSolido = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide })
  const matVidro = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, transparent: true, opacity: OPACIDADE_VIDRO, depthWrite: false })
  const solido = new THREE.BatchedMesh(Math.max(1, instancias), Math.max(3, vertices), Math.max(3, indicesTot), matSolido)
  const vidro = new THREE.BatchedMesh(Math.max(1, instancias), Math.max(3, vertices), Math.max(3, indicesTot), matVidro)
  solido.frustumCulled = false; vidro.frustumCulled = false // o recorte é feito por instância (perObjectFrustumCulled)
  vidro.renderOrder = 1
  const geoS = formas.map((f) => solido.addGeometry(f.g))
  const geoV = formas.map((f) => vidro.addGeometry(f.g))
  formas.forEach((f) => f.g.dispose()) // os blocos guardam a própria cópia
  const idDaInstancia = { s: [], v: [] }
  const caixaTmp = new THREE.Box3()
  for (const [id, p] of pecas) {
    p.caixa = new THREE.Box3()
    for (const parte of p.partes) {
      parte.iS = solido.addInstance(geoS[parte.forma]); solido.setMatrixAt(parte.iS, parte.matriz); idDaInstancia.s[parte.iS] = id
      parte.iV = vidro.addInstance(geoV[parte.forma]); vidro.setMatrixAt(parte.iV, parte.matriz); idDaInstancia.v[parte.iV] = id
      p.caixa.union(caixaTmp.copy(formas[parte.forma].g.boundingBox).applyMatrix4(parte.matriz))
    }
  }
  cena.add(solido, vidro)

  // Cor e camada de cada pedaço pelo estado da peça: visível?, estilo pintado, selecionada?
  let selecionado = null
  function aplicar(id) {
    const p = pecas.get(id)
    if (!p) return
    const sel = id === selecionado
    for (const parte of p.partes) {
      const opacidade = p.estilo ? p.estilo.opacidade : parte.vidro ? 0.55 : 1
      const cor = sel ? corDoTexto(corSelecao) : p.estilo ? corDoTexto(p.estilo.cor) : parte.cor
      const noSolido = p.visivel && opacidade >= SOLIDO_A_PARTIR
      const noVidro = p.visivel && !noSolido && opacidade > 0.02
      solido.setVisibleAt(parte.iS, noSolido)
      vidro.setVisibleAt(parte.iV, noVidro)
      if (noSolido) solido.setColorAt(parte.iS, cor)
      if (noVidro) vidro.setColorAt(parte.iV, cor)
    }
  }
  for (const id of pecas.keys()) aplicar(id)

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000)
  const desenho = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false })
  desenho.setPixelRatio(Math.min(window.devicePixelRatio, 2)) // ao girar cai para 1 (ver os controles)
  desenho.domElement.style.touchAction = 'none'
  desenho.domElement.setAttribute('aria-label', 'Modelo 3D do projeto. Arraste para girar.')
  pai.appendChild(desenho.domElement)
  const controles = new OrbitControls(camera, desenho.domElement)
  controles.enableDamping = false

  let pendente = false
  let destruido = false // depois de destruir, um quadro já agendado não pode desenhar (os blocos já foram liberados)
  let quadro = 0
  const desenhar = () => {
    if (pendente || destruido) return
    pendente = true
    quadro = requestAnimationFrame(() => { pendente = false; if (!destruido) desenho.render(cena, camera) })
  }
  controles.addEventListener('change', desenhar)
  // Enquanto gira, desenha em resolução 1 (mais leve); ao soltar, volta à cheia.
  const resolucaoCheia = Math.min(window.devicePixelRatio, 2)
  controles.addEventListener('start', () => { if (resolucaoCheia > 1) desenho.setPixelRatio(1) })
  controles.addEventListener('end', () => { if (resolucaoCheia > 1) { desenho.setPixelRatio(resolucaoCheia); desenhar() } })

  function ajustarTamanho() {
    const { clientWidth: w, clientHeight: h } = pai
    if (!w || !h) return
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    desenho.setSize(w, h)
    desenhar()
  }
  const observador = new ResizeObserver(ajustarTamanho)
  observador.observe(pai)

  const caixaDe = (ids) => { const c = new THREE.Box3(); for (const id of ids) c.union(pecas.get(id).caixa); return c }
  const visiveis = () => [...pecas.keys()].filter((id) => pecas.get(id).visivel)

  function enquadrar() {
    const caixa = caixaDe(visiveis())
    if (caixa.isEmpty()) return desenhar()
    const centro = caixa.getCenter(new THREE.Vector3())
    const raio = caixa.getSize(new THREE.Vector3()).length() / 2
    const dist = raio / Math.sin((camera.fov * Math.PI) / 360) * 1.05
    camera.position.copy(centro).add(new THREE.Vector3(1, 0.8, 1.2).normalize().multiplyScalar(dist))
    camera.near = Math.max(0.05, dist / 500); camera.far = dist * 20
    camera.updateProjectionMatrix()
    controles.target.copy(centro)
    controles.update()
    desenhar()
  }

  // Clique sem arrastar seleciona; arrastar só gira. O raio só acerta instância visível.
  const raio = new THREE.Raycaster()
  let inicio = null
  desenho.domElement.addEventListener('pointerdown', (e) => { inicio = [e.clientX, e.clientY] })
  desenho.domElement.addEventListener('pointerup', (e) => {
    if (!inicio || Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) > 5) return
    const r = desenho.domElement.getBoundingClientRect()
    raio.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
    const acerto = raio.intersectObjects([solido, vidro], false)[0]
    const id = acerto ? (acerto.object === solido ? idDaInstancia.s : idDaInstancia.v)[acerto.batchId] ?? null : null
    aoSelecionar(id, id ? { classe: pecas.get(id).classe, nome: pecas.get(id).nome } : null)
  })

  function selecionar(id) {
    const anterior = selecionado
    selecionado = pecas.has(id) ? id : null
    if (anterior) aplicar(anterior)
    if (selecionado) aplicar(selecionado)
    desenhar()
  }

  // estiloDe(id) → { cor, opacidade } ou null (volta à cor do modelo). Só mexe na peça cujo estilo mudou.
  function pintar(estiloDe) {
    for (const [id, p] of pecas) {
      const e = estiloDe(id)
      const chave = e ? `${e.cor}|${e.opacidade}` : 'base'
      if (p.pintura === chave) continue
      p.pintura = chave
      p.estilo = e ?? null
      aplicar(id)
    }
    desenhar()
  }

  function definirVisiveis(visivel) {
    for (const [id, p] of pecas) {
      const v = Boolean(visivel(id))
      if (p.visivel === v) continue
      p.visivel = v
      aplicar(id)
    }
    desenhar()
  }

  // Desenha uma vez com a câmera olhando para a caixa, em fundo claro, e devolve a imagem.
  function fotografar(caixa, direcao, folga) {
    const antes = { pos: camera.position.clone(), alvo: controles.target.clone(), near: camera.near, far: camera.far }
    const centro = caixa.getCenter(new THREE.Vector3())
    const raioCaixa = Math.max(caixa.getSize(new THREE.Vector3()).length() / 2, 0.5)
    const dist = (raioCaixa / Math.sin((camera.fov * Math.PI) / 360)) * folga
    camera.position.copy(centro).add(direcao.clone().normalize().multiplyScalar(dist))
    camera.near = Math.max(0.05, dist / 500); camera.far = dist * 50
    camera.updateProjectionMatrix()
    camera.lookAt(centro)
    const fundo = cena.background
    cena.background = new THREE.Color('#F4F6F5') // fundo claro: o relatório é impresso em papel branco
    desenho.render(cena, camera)
    const imagem = desenho.domElement.toDataURL('image/jpeg', 0.85)
    cena.background = fundo
    camera.position.copy(antes.pos); camera.near = antes.near; camera.far = antes.far
    camera.updateProjectionMatrix()
    controles.target.copy(antes.alvo); controles.update()
    return imagem
  }

  // Foto da peça para o relatório: enquadra a peça (com um pouco do entorno) e devolve a câmera.
  function foto(id) {
    if (!pecas.has(id)) return null
    const anterior = selecionado
    selecionar(id)
    const imagem = fotografar(pecas.get(id).caixa, new THREE.Vector3(1, 0.8, 1.2), 2.6)
    selecionar(anterior)
    return imagem
  }

  // Foto de um conjunto de peças (um andar): só as de visivel(id) aparecem, cada uma com
  // estiloDe(id) → { cor, opacidade }; devolve tudo (visibilidade, cores, câmera, seleção) como estava.
  function fotoDoConjunto(visivel, estiloDe) {
    const anterior = selecionado
    const guardado = new Map()
    selecionado = null
    if (anterior) aplicar(anterior)
    const ids = []
    for (const [id, p] of pecas) {
      guardado.set(id, [p.visivel, p.estilo, p.pintura])
      p.visivel = Boolean(visivel(id))
      p.estilo = p.visivel ? estiloDe(id) ?? null : p.estilo
      if (p.visivel) ids.push(id)
      aplicar(id)
    }
    const imagem = ids.length ? fotografar(caixaDe(ids), new THREE.Vector3(1, 1.3, 1.2), 1.1) : null
    for (const [id, [v, e, k]] of guardado) { const p = pecas.get(id); p.visivel = v; p.estilo = e; p.pintura = k; aplicar(id) }
    selecionar(anterior)
    return imagem
  }

  ajustarTamanho()
  enquadrar()

  return {
    fotoDoConjunto,
    selecionar,
    definirVisiveis,
    pintar,
    enquadrar,
    foto,
    destruir() {
      destruido = true
      cancelAnimationFrame(quadro)
      observador.disconnect()
      controles.dispose()
      solido.dispose(); vidro.dispose(); matSolido.dispose(); matVidro.dispose()
      desenho.dispose()
      desenho.domElement.remove()
    },
  }
}
