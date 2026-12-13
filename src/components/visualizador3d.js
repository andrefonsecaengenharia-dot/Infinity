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
import { pctsPelaArea, regiaoNoPonto } from '../lib/divisaoPecas.js'
import { ehCruzamento, pegaNaJanela } from '../lib/operacao3d.js'

const IGNORAR = new Set([IFCSPACE, IFCOPENINGELEMENT]) // volumes de ambiente e furos: atrapalham a vista
const OPACIDADE_VIDRO = 0.32 // a camada transparente tem uma opacidade só (vidro, peças apagadas)
const SOLIDO_A_PARTIR = 0.9 // opacidade pedida igual ou acima disto é desenhada sólida
// Cor de cada parte de uma peça cortada (trim), quando a aba não pinta: uma diferente da outra.
const CORES_PARTES = ['#F5A524', '#B36BFF', '#FF5C8A', '#FFE14D', '#5C7CFF', '#FF8A3D', '#E8E8E8', '#2EE668', '#A0522D'] // nada perto do azul da seleção

// arquivos: [{ prefixo, texto }] — os IFCs da obra juntos (arquitetura + estrutura…). O id de
// cada peça é prefixo + '#' + número do IFC, o mesmo que a camada de dados usa.
// conteudoDaTela (opcional): liga a rodinha na tela toda (ver rodinhaNaTelaToda) e diz, por seletor, quais
// partes continuam rolando com ela (os painéis).
export async function criarVisualizador(pai, { arquivos, corDe, transparente, aoSelecionar, aoMenu, corSelecao, conteudoDaTela }) {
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
    if (p.malhas) { // parte de peça cortada: malhas próprias, recortadas pelos planos do corte
      const opacidade = p.estilo ? p.estilo.opacidade : 1
      const transparente = opacidade < SOLIDO_A_PARTIR
      if (p.mat.transparent !== transparente) { p.mat.transparent = transparente; p.mat.depthWrite = !transparente; p.mat.needsUpdate = true }
      p.mat.opacity = transparente ? OPACIDADE_VIDRO : 1
      p.mat.color.copy(corDoTexto(sel ? corSelecao : p.estilo ? p.estilo.cor : p.corBase))
      p.mat.wireframe = Boolean(p.linha)
      for (const m of p.malhas) m.visible = p.visivel && opacidade > 0.02
      return
    }
    for (const parte of p.partes) {
      const opacidade = p.estilo ? p.estilo.opacidade : parte.vidro ? 0.55 : 1
      const cor = sel ? corDoTexto(corSelecao) : p.estilo ? corDoTexto(p.estilo.cor) : parte.cor
      const noSolido = p.visivel && !p.cortada && !p.linha && opacidade >= SOLIDO_A_PARTIR
      const noVidro = p.visivel && !p.cortada && !p.linha && !noSolido && opacidade > 0.02
      solido.setVisibleAt(parte.iS, noSolido)
      vidro.setVisibleAt(parte.iV, noVidro)
      if (noSolido) solido.setColorAt(parte.iS, cor)
      if (noVidro) vidro.setColorAt(parte.iV, cor)
    }
    corNasGrades(id)
  }

  // ── Grades (pedido do dono, 10/12): a peça só com as arestas, na sua cor; por peça (camadas) ──
  // Montadas na 1ª vez que se pedem: uma linha só para o modelo todo; cada pedaço guarda a faixa dele.
  let grades = null
  let emLinhaDe = () => false // id → a peça fica em grade?
  // Visual técnico (pedido do dono, 10/12): peça neutra (sem pintura ou pintada de cinza/apagada) vira traço
  // claro e suave; apagada (transparente) também; peça com cor de destaque (azul, verde, vermelho…) fica cheia.
  const LINHA_NEUTRA = new THREE.Color('#C8D6CF')
  const hslTmp = {}
  function corNasGrades(id) {
    const p = pecas.get(id)
    if (!grades || !p?.partes) return
    const c = grades.cor.array
    for (const parte of p.partes) {
      const opacidade = p.estilo ? p.estilo.opacidade : parte.vidro ? 0.55 : 1
      let cor = id === selecionado ? corDoTexto(corSelecao) : p.estilo ? corDoTexto(p.estilo.cor) : parte.cor
      const neutra = id !== selecionado && (!p.estilo || opacidade < SOLIDO_A_PARTIR || cor.getHSL(hslTmp).s < 0.2) // apagada é contexto
      if (neutra) cor = LINHA_NEUTRA
      const alfa = !p.linha || !p.visivel || p.cortada || opacidade <= 0.02 ? 0
        : neutra ? (opacidade < 0.2 ? 0.16 : 0.3)
        : 1
      for (let i = parte.grade[0] * 4; i < parte.grade[1] * 4; i += 4) { c[i] = cor.r; c[i + 1] = cor.g; c[i + 2] = cor.b; c[i + 3] = alfa }
    }
    grades.cor.needsUpdate = true
  }
  function montarGrades() {
    const arestas = new Map() // forma → posições das arestas (a forma repetida é calculada uma vez)
    let total = 0
    for (const p of pecas.values()) for (const parte of p.partes ?? []) {
      if (!arestas.has(parte.forma)) arestas.set(parte.forma, new THREE.EdgesGeometry(formas[parte.forma].g, 20).attributes.position.array)
      const n = arestas.get(parte.forma).length / 3
      parte.grade = [total, total + n]
      total += n
    }
    const pos = new Float32Array(total * 3)
    const v = new THREE.Vector3()
    for (const p of pecas.values()) for (const parte of p.partes ?? []) {
      const a = arestas.get(parte.forma)
      for (let i = 0, j = parte.grade[0] * 3; i < a.length; i += 3, j += 3) {
        v.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(parte.matriz)
        pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const cor = new THREE.BufferAttribute(new Float32Array(total * 4), 4)
    g.setAttribute('color', cor)
    const linhas = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
    linhas.frustumCulled = false
    linhas.raycast = () => {} // o toque continua achando a peça pelas faces (escondidas, mas no lugar)
    cena.add(linhas)
    grades = { linhas, cor }
    for (const id of pecas.keys()) corNasGrades(id)
  }
  // modoGrades(true/false) vale para todas; modoGrades(id => boolean) escolhe peça por peça.
  function modoGrades(qual) {
    emLinhaDe = typeof qual === 'function' ? qual : () => Boolean(qual)
    const mudou = []
    for (const [id, p] of pecas) { const v = Boolean(emLinhaDe(id)); if (Boolean(p.linha) !== v) { p.linha = v; mudou.push(id) } }
    if (!grades && [...pecas.values()].some((p) => p.linha && p.partes)) montarGrades()
    for (const id of mudou) aplicar(id)
    desenhar()
  }
  // A peça em grade tem as faces escondidas: para o toque achá-la, elas voltam só durante o raio.
  function comFacesDasGrades(fazer) {
    const ligadas = []
    for (const p of pecas.values()) {
      if (!p.linha || !p.partes || !p.visivel || p.cortada || (p.estilo && p.estilo.opacidade <= 0.02)) continue
      for (const parte of p.partes) { solido.setVisibleAt(parte.iS, true); ligadas.push(parte.iS) }
    }
    try { return fazer() } finally { for (const i of ligadas) solido.setVisibleAt(i, false) }
  }
  // A foto do relatório sai sempre preenchida.
  function semGrades(fazer) {
    const ids = [...pecas.keys()].filter((id) => pecas.get(id).linha)
    for (const id of ids) { pecas.get(id).linha = false; aplicar(id) }
    try { return fazer() } finally { for (const id of ids) { pecas.get(id).linha = true; aplicar(id) } }
  }
  for (const id of pecas.keys()) aplicar(id)

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000)
  const desenho = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false })
  desenho.localClippingEnabled = true // as partes de uma peça cortada são a peça recortada por planos
  desenho.setPixelRatio(Math.min(window.devicePixelRatio, 2)) // ao girar cai para 1 (ver os controles)
  desenho.domElement.style.touchAction = 'none'
  desenho.domElement.setAttribute('aria-label', 'Modelo 3D do projeto. Rodinha aproxima; apertada, move; com Shift, gira.')
  pai.appendChild(desenho.domElement)
  const controles = new OrbitControls(camera, desenho.domElement)
  controles.enableDamping = false
  // Mouse igual ao Revit (pedido do dono, 12/12): rodinha aproxima no cursor; apertada move; Shift + rodinha
  // gira em volta da seleção; Ctrl + rodinha apertada aproxima; dois cliques na rodinha ajustam à tela.
  // Com modoJanela, o esquerdo arrastado seleciona; sem ele, gira. No toque, um dedo gira.
  controles.zoomToCursor = true
  controles.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN }

  let pendente = false
  let destruido = false // depois de destruir, um quadro já agendado não pode desenhar (os blocos já foram liberados)
  let quadro = 0
  const desenhar = () => {
    if (pendente || destruido) return
    pendente = true
    quadro = requestAnimationFrame(() => { pendente = false; if (!destruido) { desenho.render(cena, camera); girarCubo() } })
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
  const visiveis = () => [...pecas.keys()].filter((id) => pecas.get(id).visivel && !pecas.get(id).cortada)

  // ids: enquadra só essas peças (a simulação enquadra o prédio, não o terreno todo).
  // direcao: de onde olhar (padrão = a vista 3D inicial); 'atual' mantém a vista e só ajusta à tela.
  function enquadrar(ids, direcao) {
    if (caminhar) return desenhar() // caminhando, a câmera é o boneco
    const lista = ids ? ids.filter((id) => pecas.has(id)) : visiveis()
    const caixa = caixaDe(lista.length ? lista : visiveis())
    if (caixa.isEmpty()) return desenhar()
    const centro = caixa.getCenter(new THREE.Vector3())
    const raio = caixa.getSize(new THREE.Vector3()).length() / 2
    const dist = raio / Math.sin((camera.fov * Math.PI) / 360) * 1.05
    const dir = direcao === 'atual' ? camera.position.clone().sub(controles.target) : new THREE.Vector3(...(direcao ?? [1, 0.8, 1.2]))
    camera.position.copy(centro).add(dir.normalize().multiplyScalar(dist))
    camera.near = Math.max(0.05, dist / 500); camera.far = dist * 20
    camera.updateProjectionMatrix()
    controles.target.copy(centro)
    controles.update()
    desenhar()
  }

  // ── Navegação do Revit ──
  const raio = new THREE.Raycaster()
  function mirar(e) {
    const r = desenho.domElement.getBoundingClientRect()
    raio.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
  }
  // Peças debaixo do mouse, da mais perto para a mais longe (sem repetir). O raio só acerta instância
  // visível; nas partes cortadas ele não sabe do recorte: só vale o ponto do lado de dentro dos planos.
  function pecasSob(e) {
    mirar(e)
    const acertos = comFacesDasGrades(() => raio.intersectObjects([solido, vidro, ...malhasCortadas], false))
      .filter((h) => !h.object.userData.id || (h.object.visible && h.object.material.clippingPlanes.every((pl) => pl.distanceToPoint(h.point) >= -1e-4)))
    const ids = [...new Set(acertos.map((h) => h.object.userData.id ?? (h.object === solido ? idDaInstancia.s : idDaInstancia.v)[h.batchId]).filter(Boolean))]
    return { ids, ponto: acertos[0]?.point ?? null }
  }
  // O alvo da câmera vai para a distância do que está debaixo do mouse: aproximar não trava no meio do
  // caminho e mover acompanha o cursor, perto ou longe.
  function alvoNaProfundidade(e) {
    const { ponto } = pecasSob(e)
    if (!ponto) return
    const dir = camera.getWorldDirection(new THREE.Vector3())
    const d = ponto.clone().sub(camera.position).dot(dir)
    if (d > camera.near) controles.target.copy(camera.position).addScaledVector(dir, d)
  }
  let pivoIds = []
  const definirPivo = (ids) => { pivoIds = ids }
  let giro = null // { x, y, pivo }
  function comecarGiro(e) {
    const ids = pivoIds.filter((id) => pecas.has(id))
    giro = { x: e.clientX, y: e.clientY, pivo: ids.length ? caixaDe(ids).getCenter(new THREE.Vector3()) : controles.target.clone() }
  }
  function girar(e) {
    const h = desenho.domElement.clientHeight || 1
    const dx = e.clientX - giro.x, dy = e.clientY - giro.y
    giro.x = e.clientX; giro.y = e.clientY
    const phi = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controles.target)).phi
    const novo = Math.min(Math.PI - 0.001, Math.max(0.001, phi - (2 * Math.PI * dy) / h))
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (-2 * Math.PI * dx) / h)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), novo - phi))
    for (const v of [camera.position, controles.target]) v.sub(giro.pivo).applyQuaternion(q).add(giro.pivo)
    controles.update()
    desenhar()
  }
  let ultimaRodinha = 0, cliqueRodinha = 0
  desenho.domElement.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault() }) // sem a rolagem automática do navegador
  // Na captura: antes dos controles, para escolher o que a rodinha apertada faz.
  pai.addEventListener('pointerdown', (e) => {
    if (e.target !== desenho.domElement || e.button !== 1 || caminhar) return
    if (performance.now() - cliqueRodinha < 350) enquadrar(null, 'atual')
    cliqueRodinha = 0
    controles.zoomToCursor = noQuadro(e) // de fora do quadro, aproxima pelo meio da vista
    if (e.shiftKey) comecarGiro(e); else if (controles.zoomToCursor) alvoNaProfundidade(e)
    controles.mouseButtons.MIDDLE = e.shiftKey ? null : e.ctrlKey || e.metaKey ? THREE.MOUSE.DOLLY : THREE.MOUSE.PAN
  }, true)
  // Shift apertado com a rodinha já arrastando: passa de mover para girar, como no Revit.
  pai.addEventListener('pointermove', (e) => {
    if (giro || !inicio || !(e.buttons & 4) || !e.shiftKey || e.target !== desenho.domElement || caminhar) return
    controles.state = -1 // os controles largam o arrasto (nenhum gesto)
    comecarGiro(e)
  }, true)
  pai.addEventListener('wheel', (e) => {
    if (e.target !== desenho.domElement || caminhar) return
    const agora = performance.now()
    if (agora - ultimaRodinha > 200) alvoNaProfundidade(e)
    ultimaRodinha = agora
    controles.zoomToCursor = true
    limparRealce()
  }, { capture: true, passive: true })
  function noQuadro(e) {
    const r = desenho.domElement.getBoundingClientRect()
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
  }
  // ── Rodinha na tela toda (pedido do dono, 12/12) ── fora do quadro, o gesto é repassado ao 3D: apertada,
  // de qualquer lugar; girando, aproxima em todo lugar menos nos painéis, que rolam (com Ctrl, neles também).
  // Janela aberta por cima fica de fora.
  const foraDo3D = (e) => conteudoDaTela && !caminhar && e.target !== desenho.domElement && !e.target.closest?.('.folha, .folha-fundo, [aria-modal="true"]')
  function aoApertarFora(e) {
    if (e.button !== 1 || e.pointerType !== 'mouse' || !foraDo3D(e)) return
    desenho.domElement.dispatchEvent(new PointerEvent('pointerdown', e)) // os controles capturam o mouse: o resto do arrasto já chega no 3D
  }
  function semRolagemAutomatica(e) { if (e.button === 1 && foraDo3D(e)) e.preventDefault() }
  function aoRolarFora(e) {
    if (!foraDo3D(e) || (!e.ctrlKey && e.target.closest?.(conteudoDaTela))) return
    e.preventDefault()
    const r = desenho.domElement.getBoundingClientRect()
    desenho.domElement.dispatchEvent(new WheelEvent('wheel', { deltaY: e.deltaY, deltaMode: e.deltaMode, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true }))
  }
  window.addEventListener('pointerdown', aoApertarFora, true)
  window.addEventListener('mousedown', semRolagemAutomatica, true)
  window.addEventListener('wheel', aoRolarFora, { capture: true, passive: false })

  // Cubo de vistas: mostra para onde a câmera olha; clicar numa face olha dali, arrastar gira.
  // No three, +Z é o sul do IFC: é de onde se vê a Frente.
  const cubo = document.createElement('div')
  cubo.className = 'o3d-cubo'
  const dado = document.createElement('div')
  dado.className = 'o3d-cubo-dado'
  let cuboArrastou = false
  for (const [nome, css, dir] of [
    ['Frente', '', [0, 0, 1]], ['Direita', 'rotateY(90deg)', [1, 0, 0]], ['Atrás', 'rotateY(180deg)', [0, 0, -1]], ['Esquerda', 'rotateY(-90deg)', [-1, 0, 0]],
    ['Superior', 'rotateX(90deg)', [0, 1, 0.001]], ['Inferior', 'rotateX(-90deg)', [0, -1, 0.001]],
  ]) {
    const f = document.createElement('button')
    f.type = 'button'; f.textContent = nome; f.title = `Vista ${nome.toLowerCase()}`
    f.style.transform = `${css} translateZ(32px)`
    f.addEventListener('click', () => { if (!cuboArrastou) enquadrar(null, dir) })
    dado.appendChild(f)
  }
  const casa = document.createElement('button')
  casa.type = 'button'; casa.className = 'o3d-cubo-casa'; casa.textContent = '⌂'; casa.title = 'Vista 3D inicial'
  casa.setAttribute('aria-label', 'Vista 3D inicial')
  casa.addEventListener('click', () => enquadrar())
  cubo.append(casa, dado)
  pai.appendChild(cubo)
  function girarCubo() {
    cubo.hidden = Boolean(caminhar)
    const m = camera.matrixWorldInverse.elements
    // O CSS tem o Y para baixo: troca o sinal do que cruza com ele.
    dado.style.transform = `matrix3d(${m[0]},${-m[1]},${m[2]},0,${-m[4]},${m[5]},${-m[6]},0,${m[8]},${-m[9]},${m[10]},0,0,0,0,1)`
  }
  dado.addEventListener('pointerdown', (e) => {
    const de = [e.clientX, e.clientY]
    cuboArrastou = false
    const mover = (ev) => {
      if (!cuboArrastou && Math.hypot(ev.clientX - de[0], ev.clientY - de[1]) < 4) return
      if (!giro) comecarGiro(ev)
      cuboArrastou = true
      girar(ev)
    }
    const soltar = () => { giro = null; for (const [t, f] of [['pointermove', mover], ['pointerup', soltar], ['pointercancel', soltar]]) window.removeEventListener(t, f) }
    window.addEventListener('pointermove', mover); window.addEventListener('pointerup', soltar); window.addEventListener('pointercancel', soltar)
  })

  // Realce: o contorno azul da peça debaixo do mouse, antes do clique. Tab passa para a que está atrás.
  const matRealce = new THREE.LineBasicMaterial({ color: '#4DA3FF', depthTest: false })
  const realce = new THREE.Group()
  realce.renderOrder = 9
  cena.add(realce)
  const contornos = new Map() // geometria → arestas (calculadas uma vez)
  let sob = [], sobEm = null, vez = 0, espera = 0, realcada = null
  function realcar(id) {
    if (id === realcada) return
    realcada = id
    realce.clear()
    const p = id && pecas.get(id)
    if (p) {
      matRealce.clippingPlanes = p.mat?.clippingPlanes ?? null
      matRealce.needsUpdate = true
      for (const [g, matriz] of p.malhas ? p.malhas.map((m) => [m.geometry, m.matrix]) : p.partes.map((x) => [formas[x.forma].g, x.matriz])) {
        if (!contornos.has(g)) contornos.set(g, new THREE.EdgesGeometry(g, 20))
        const l = new THREE.LineSegments(contornos.get(g), matRealce)
        l.matrixAutoUpdate = false; l.matrix.copy(matriz); l.renderOrder = 9
        realce.add(l)
      }
    }
    desenhar()
  }
  function limparRealce() { clearTimeout(espera); sob = []; vez = 0; realcar(null) }
  desenho.domElement.addEventListener('pointerleave', limparRealce)
  function aoTab(e) {
    if (e.key !== 'Tab' || !sob.length || ehCampo(document.activeElement)) return
    e.preventDefault()
    vez = (vez + (e.shiftKey ? sob.length - 1 : 1)) % sob.length
    realcar(sob[vez])
  }
  window.addEventListener('keydown', aoTab)

  // ── Seleção ── clique escolhe a peça; com modoJanela, arrastar com o esquerdo abre a janela do Revit
  // (esquerda → direita: só o que ficar inteiro dentro; direita → esquerda: o que encostar).
  // modoLivre (laço à mão, pedido do dono 10/12): o arrasto contorna e vale a peça com o centro dentro.
  let inicio = null
  let aoLivre = null
  let laco = []
  const quadro2d = document.createElement('div')
  quadro2d.className = 'o3d-retangulo'
  quadro2d.hidden = true
  pai.appendChild(quadro2d)
  const laco2d = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  laco2d.setAttribute('class', 'o3d-laco')
  const lacoLinha = document.createElementNS('http://www.w3.org/2000/svg', 'polygon')
  laco2d.appendChild(lacoLinha)
  laco2d.style.display = 'none'
  pai.appendChild(laco2d)
  let aoJanela = null
  let gesto = null // o que o arrasto atual faz: 'ret', 'laco' ou nada (gira)
  function modoJanela(fn) { aoJanela = fn; controles.mouseButtons.LEFT = fn ? null : THREE.MOUSE.ROTATE }
  function modoLivre(fn) { aoLivre = fn; controles.touches.ONE = fn ? null : THREE.TOUCH.ROTATE; laco2d.style.display = 'none' } // a rodinha segue navegando
  // Ponto dentro do polígono (raio para a direita, conta os cruzamentos).
  function dentro(x, y, pol) {
    let d = false
    for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
      const [xi, yi] = pol[i], [xj, yj] = pol[j]
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d
    }
    return d
  }
  const pontoDaTela = new THREE.Vector3()
  function pecasNoGesto(ret) { // ret = a janela; sem ela, o laço
    const r = desenho.domElement.getBoundingClientRect()
    const naTela = () => { pontoDaTela.project(camera); return pontoDaTela.z > 1 ? null : [(pontoDaTela.x + 1) / 2 * r.width + r.left, (1 - pontoDaTela.y) / 2 * r.height + r.top] } // atrás da câmera não conta
    const ids = []
    for (const [id, p] of pecas) {
      if (!p.visivel || p.cortada || (p.estilo && p.estilo.opacidade <= 0.02)) continue
      if (!ret) {
        p.caixa.getCenter(pontoDaTela)
        const c = naTela()
        if (c && dentro(c[0], c[1], laco)) ids.push(id)
        continue
      }
      const cantos = []
      for (let i = 0; i < 8; i++) {
        pontoDaTela.set(p.caixa[i & 1 ? 'max' : 'min'].x, p.caixa[i & 2 ? 'max' : 'min'].y, p.caixa[i & 4 ? 'max' : 'min'].z)
        const c = naTela()
        if (!c) break
        cantos.push(c)
      }
      if (cantos.length === 8 && pegaNaJanela(cantos, ret)) ids.push(id)
    }
    return ids
  }
  desenho.domElement.addEventListener('pointermove', (e) => {
    if (olhar) { // caminhando: arrastar olha em volta
      caminhar.yaw -= (e.clientX - olhar[0]) * 0.004
      caminhar.pitch = Math.max(-1.45, Math.min(1.45, caminhar.pitch - (e.clientY - olhar[1]) * 0.004))
      olhar = [e.clientX, e.clientY]
      camera.quaternion.setFromEuler(new THREE.Euler(caminhar.pitch, caminhar.yaw, 0, 'YXZ'))
      return desenhar()
    }
    if (giro) return girar(e)
    if (!e.buttons && e.pointerType === 'mouse' && !corte && !aoTocarChao && !caminhar) {
      clearTimeout(espera)
      espera = setTimeout(() => { if (destruido) return; sob = pecasSob(e).ids; sobEm = [e.clientX, e.clientY]; vez = 0; realcar(sob[0] ?? null) }, 40) // no repouso do mouse: o raio pesa em IFC grande
      return
    }
    if (!gesto || !inicio) return
    const r = pai.getBoundingClientRect()
    if (gesto === 'laco') {
      const ult = laco[laco.length - 1]
      if (!ult || Math.hypot(e.clientX - ult[0], e.clientY - ult[1]) > 3) laco.push([e.clientX, e.clientY])
      lacoLinha.setAttribute('points', laco.map(([x, y]) => `${x - r.left},${y - r.top}`).join(' '))
      laco2d.style.display = ''
      return
    }
    Object.assign(quadro2d.style, { left: `${Math.min(inicio[0], e.clientX) - r.left}px`, top: `${Math.min(inicio[1], e.clientY) - r.top}px`, width: `${Math.abs(e.clientX - inicio[0])}px`, height: `${Math.abs(e.clientY - inicio[1])}px` })
    quadro2d.classList.toggle('cruza', ehCruzamento({ x0: inicio[0], x1: e.clientX }))
    quadro2d.hidden = false
  })
  function largarGesto() { gesto = null; giro = null; olhar = null; quadro2d.hidden = true; laco2d.style.display = 'none' }
  desenho.domElement.addEventListener('pointercancel', () => { largarGesto(); inicio = null })
  desenho.domElement.addEventListener('pointerdown', (e) => {
    clearTimeout(espera)
    if (e.button === 1) limparRealce() // a vista vai mudar
    inicio = [e.clientX, e.clientY]; laco = [[e.clientX, e.clientY]]
    olhar = caminhar && !caminhar.esperando ? [e.clientX, e.clientY] : null
    gesto = caminhar || corte || aoTocarChao || e.button !== 0 ? null : aoLivre ? 'laco' : aoJanela && e.pointerType === 'mouse' ? 'ret' : null
  })
  desenho.domElement.addEventListener('pointerup', (e) => {
    const g = gesto
    largarGesto()
    if (!inicio) return
    const mods = { somar: e.ctrlKey || e.metaKey, tirar: e.shiftKey }
    const andou = Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) > 5
    if (g && (g === 'laco' ? laco.length > 3 : andou)) { // o laço fecha perto de onde começou
      const ids = pecasNoGesto(g === 'ret' ? { x0: inicio[0], y0: inicio[1], x1: e.clientX, y1: e.clientY } : null)
      inicio = null
      return (g === 'laco' ? aoLivre : aoJanela)(ids, mods)
    }
    if (andou) return
    if (e.button === 1) { cliqueRodinha = performance.now(); return } // clique sem arrastar: o próximo, logo em seguida, ajusta à tela
    const livreParaEscolher = !aoTocarChao && !caminhar && !corte
    const escolhida = () => (realcada && Math.hypot(e.clientX - sobEm[0], e.clientY - sobEm[1]) < 3 ? realcada : pecasSob(e).ids[0] ?? null) // parado, a realçada (com Tab, a de trás)
    const infoDe = (id) => (id ? { classe: pecas.get(id).classe, nome: pecas.get(id).nome } : null)
    if (e.button === 2) {
      if (livreParaEscolher && aoMenu) { const id = escolhida(), r = pai.getBoundingClientRect(); aoMenu(id, infoDe(id), { x: e.clientX - r.left, y: e.clientY - r.top }) }
      return
    }
    if (livreParaEscolher) { const id = escolhida(); return aoSelecionar(id, infoDe(id), mods) }
    mirar(e)
    if (aoTocarChao) {
      const ponto = raio.ray.intersectPlane(planoChao, new THREE.Vector3())
      if (ponto) aoTocarChao({ x: ponto.x, y: ponto.y, z: ponto.z })
      return
    }
    if (caminhar?.esperando) { // o boneco começa onde se clicou (no piso)
      const acerto = comFacesDasGrades(() => raio.intersectObjects([solido], false))[0]
      const ponto = acerto?.point ?? raio.ray.intersectPlane(planoChao, new THREE.Vector3())
      if (ponto) comecarACaminhar(ponto)
      return
    }
    if (corte) { // ferramenta de corte: o toque corta a peça ali
      const pos = posicaoNoCorte()
      if (pos != null) corte.aoCortar({ eixo: corte.eixo, em: pos.em, ponto: pos.ponto })
    }
  })

  // ── Caminhar (pedido do dono, 10/12): andar dentro do modelo na altura dos olhos ──
  // modoCaminhar(true, aoMudar) espera um clique no piso; depois W/A/S/D ou setas andam, arrastar olha,
  // Shift corre, Q/E (ou PageUp/PageDown) sobem e descem. O boneco segue o piso (degrau até 0,5 m) e
  // não atravessa parede (portas e vidros passam). modoCaminhar(false) volta à câmera de antes.
  const OLHOS = 1.6
  let caminhar = null
  let olhar = null
  const teclas = new Set()
  const MAPA_TECLAS = { KeyW: 'frente', ArrowUp: 'frente', KeyS: 'tras', ArrowDown: 'tras', KeyA: 'esq', ArrowLeft: 'esq', KeyD: 'dir', ArrowRight: 'dir', KeyE: 'sobe', PageUp: 'sobe', KeyQ: 'desce', PageDown: 'desce' }
  const raioPasso = new THREE.Raycaster()
  const baixo = new THREE.Vector3(0, -1, 0)
  function bloqueia(h) { const p = pecas.get(idDaInstancia.s[h.batchId]); return p && !/DOOR|WINDOW|OPENING|SPACE/i.test(p.classe) }
  function acertoEm(origem, dir, longe) {
    raioPasso.set(origem, dir); raioPasso.far = longe
    return raioPasso.intersectObject(solido, false)
  }
  function andarUmQuadro(agora) {
    if (!caminhar || caminhar.esperando) return
    const dt = Math.min(0.05, (agora - (caminhar.ultimo ?? agora)) / 1000)
    caminhar.ultimo = agora
    if (!teclas.size) { caminhar.ultimo = null; caminhar.quadro = 0; return }
    const vel = (teclas.has('corre') ? 4 : 1.5) * dt
    const frente = new THREE.Vector3(-Math.sin(caminhar.yaw), 0, -Math.cos(caminhar.yaw))
    const lado = new THREE.Vector3(-frente.z, 0, frente.x)
    const mov = new THREE.Vector3()
    if (teclas.has('frente')) mov.add(frente)
    if (teclas.has('tras')) mov.sub(frente)
    if (teclas.has('dir')) mov.add(lado)
    if (teclas.has('esq')) mov.sub(lado)
    const pos = camera.position
    if (mov.lengthSq()) {
      mov.normalize()
      const cintura = pos.clone(); cintura.y -= OLHOS * 0.55
      if (!acertoEm(cintura, mov, vel + 0.3).some(bloqueia)) pos.addScaledVector(mov, vel)
    }
    const subir = (teclas.has('sobe') ? 1 : 0) - (teclas.has('desce') ? 1 : 0)
    if (subir) pos.y += subir * 2 * dt
    else { // segue o piso: o que estiver abaixo dos pés (até 0,5 m acima deles, um degrau)
      const joelho = pos.clone(); joelho.y -= OLHOS - 0.5
      const piso = acertoEm(joelho, baixo, 6)[0]
      if (piso) pos.y = piso.point.y + OLHOS
    }
    desenhar()
    caminhar.quadro = requestAnimationFrame(andarUmQuadro)
  }
  function tecla(nome, apertada) {
    if (!caminhar || caminhar.esperando || !nome) return
    if (apertada) teclas.add(nome); else teclas.delete(nome)
    if (teclas.size && !caminhar.quadro) caminhar.quadro = requestAnimationFrame(andarUmQuadro)
  }
  const ehCampo = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
  function aoTeclar(e) {
    if (!caminhar || ehCampo(document.activeElement)) return
    if (e.key === 'Escape' && e.type === 'keydown') return caminhar.sair?.()
    const nome = e.code === 'ShiftLeft' || e.code === 'ShiftRight' ? 'corre' : MAPA_TECLAS[e.code]
    if (!nome) return
    e.preventDefault()
    tecla(nome, e.type === 'keydown')
  }
  function comecarACaminhar(ponto) {
    caminhar.esperando = false
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir)
    caminhar.yaw = Math.atan2(-dir.x, -dir.z)
    caminhar.pitch = 0
    camera.position.set(ponto.x, ponto.y + OLHOS, ponto.z)
    camera.near = 0.05; camera.far = Math.max(camera.far, 500)
    camera.updateProjectionMatrix()
    camera.quaternion.setFromEuler(new THREE.Euler(0, caminhar.yaw, 0, 'YXZ'))
    caminhar.aoMudar?.('andando')
    desenhar()
  }
  function modoCaminhar(ligar, aoMudar, sair) {
    if (ligar && !caminhar) {
      caminhar = { esperando: true, aoMudar, sair, antes: { pos: camera.position.clone(), alvo: controles.target.clone(), near: camera.near, far: camera.far } }
      controles.enabled = false
      limparRealce()
      window.addEventListener('keydown', aoTeclar)
      window.addEventListener('keyup', aoTeclar)
      aoMudar?.('esperando')
    } else if (!ligar && caminhar) {
      cancelAnimationFrame(caminhar.quadro)
      const a = caminhar.antes
      caminhar = null
      teclas.clear()
      window.removeEventListener('keydown', aoTeclar)
      window.removeEventListener('keyup', aoTeclar)
      camera.position.copy(a.pos); camera.near = a.near; camera.far = a.far
      camera.updateProjectionMatrix()
      controles.enabled = true
      controles.target.copy(a.alvo); controles.update()
      desenhar()
    }
  }

  // ── Corte (trim): a peça é desenhada recortada em partes, cada uma com a sua cor ──
  // lista: [{ id (peça inteira), eixo: 'x'|'y'|'z', em: [posições 0 a 1], partes: [ids das partes] }]
  const malhasCortadas = []
  const vetorDo = (eixo, sinal) => new THREE.Vector3(eixo === 'x' ? sinal : 0, eixo === 'y' ? sinal : 0, eixo === 'z' ? sinal : 0)
  function cortes(lista) {
    for (const [id, p] of [...pecas]) {
      if (p.malhas) { for (const m of p.malhas) cena.remove(m); p.mat.dispose(); pecas.delete(id); if (selecionado === id) selecionado = null }
      else if (p.cortada) { p.cortada = false; aplicar(id) }
    }
    malhasCortadas.length = 0
    limparRealce()
    for (const { id, regioes, partes } of lista) {
      const inteira = pecas.get(id)
      if (!inteira?.partes) continue
      inteira.cortada = true
      aplicar(id)
      const real = (k, f) => inteira.caixa.min[k] + f * (inteira.caixa.max[k] - inteira.caixa.min[k])
      partes.forEach((idParte, i) => {
        const g = regioes[i]
        if (!g) return
        // A parte é a peça recortada pela caixa dela: um plano de cada lado que não é a ponta da peça.
        const planos = ['x', 'y', 'z'].flatMap((k) => [
          ...(g[k][0] > 1e-6 ? [new THREE.Plane(vetorDo(k, 1), -real(k, g[k][0]))] : []),
          ...(g[k][1] < 1 - 1e-6 ? [new THREE.Plane(vetorDo(k, -1), real(k, g[k][1]))] : []),
        ])
        const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, clippingPlanes: planos, wireframe: Boolean(emLinhaDe(idParte)) })
        const malhas = inteira.partes.map((pedaco) => {
          const m = new THREE.Mesh(formas[pedaco.forma].g, mat)
          m.matrixAutoUpdate = false
          m.matrix.copy(pedaco.matriz)
          m.userData.id = idParte
          cena.add(m)
          malhasCortadas.push(m)
          return m
        })
        const caixaParte = inteira.caixa.clone()
        for (const k of ['x', 'y', 'z']) { caixaParte.min[k] = real(k, g[k][0]); caixaParte.max[k] = real(k, g[k][1]) }
        pecas.set(idParte, { malhas, mat, caixa: caixaParte, visivel: inteira.visivel, estilo: null, classe: inteira.classe, nome: inteira.nome, corBase: CORES_PARTES[i % CORES_PARTES.length], linha: Boolean(emLinhaDe(idParte)) })
        aplicar(idParte)
      })
    }
    desenhar()
  }

  // Ferramenta de corte: com uma peça, o plano de corte segue o mouse ao longo do eixo, do tamanho da
  // parte que está debaixo do mouse (regioes: as caixas das partes, de 0 a 1), e o toque chama
  // aoCortar({ eixo, em, ponto }) com a posição e o ponto de 0 a 1. eixo null = o lado mais comprido
  // da peça. Devolve o eixo usado. modoCortar(null) sai.
  let corte = null
  const plano = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthTest: false }))
  plano.renderOrder = 10
  plano.visible = false
  cena.add(plano)
  const pontoTmp = new THREE.Vector3()
  function posicaoNoCorte() {
    const c = pecas.get(corte.id).caixa
    if (!raio.ray.intersectBox(c, pontoTmp)) return null
    const fr = (k) => Math.min(1, Math.max(0, (pontoTmp[k] - c.min[k]) / (c.max[k] - c.min[k] || 1)))
    const ponto = { x: fr('x'), y: fr('y'), z: fr('z') }
    return { em: ponto[corte.eixo], ponto } // a beira da parte quem trata é o cortarEm
  }
  // % de cada parte pela área em planta das faces de cima/baixo (laje em L, recorte): a regra é da lib.
  function pctsDoCorte(id, regioes) {
    const p = pecas.get(id)
    if (!p?.partes) return null
    const tri = []
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), ab = new THREE.Vector3()
    for (const pedaco of p.partes) {
      const g = formas[pedaco.forma].g
      const pos = g.attributes.position, ind = g.index.array
      for (let i = 0; i + 2 < ind.length; i += 3) {
        a.fromBufferAttribute(pos, ind[i]).applyMatrix4(pedaco.matriz)
        b.fromBufferAttribute(pos, ind[i + 1]).applyMatrix4(pedaco.matriz)
        c.fromBufferAttribute(pos, ind[i + 2]).applyMatrix4(pedaco.matriz)
        n.subVectors(c, b).cross(ab.subVectors(a, b))
        const len = n.length()
        if (len > 0 && Math.abs(n.y) / len > 0.5) tri.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z) // de cima e de baixo (o IFC nem sempre vira as faces igual): somam em dobro, a proporção fica
      }
    }
    return pctsPelaArea(tri, p.caixa, regioes)
  }

  // O plano do tamanho da parte (caixa) i, na posição f ao longo do eixo.
  function encaixarPlano(i, f) {
    const c = pecas.get(corte.id).caixa
    const g = corte.regioes[i] ?? { x: [0, 1], y: [0, 1], z: [0, 1] }
    const real = (k, v) => c.min[k] + v * (c.max[k] - c.min[k])
    const tam = (k) => real(k, g[k][1]) - real(k, g[k][0])
    const e = corte.eixo
    plano.rotation.set(e === 'y' ? -Math.PI / 2 : 0, e === 'x' ? Math.PI / 2 : 0, 0)
    plano.scale.set((e === 'x' ? tam('z') : tam('x')) * 1.05 + 0.1, (e === 'y' ? tam('z') : tam('y')) * 1.05 + 0.1, 1)
    for (const k of ['x', 'y', 'z']) plano.position[k] = k === e ? real(k, f) : (real(k, g[k][0]) + real(k, g[k][1])) / 2
  }
  function modoCortar(id, eixo, aoCortar, regioes = null) {
    const p = id && pecas.get(id)
    if (!p) { corte = null; plano.visible = false; desenhar(); return null }
    const tam = p.caixa.getSize(new THREE.Vector3())
    const e = eixo ?? ['x', 'y', 'z'].reduce((m, k) => (tam[k] > tam[m] ? k : m), 'x')
    corte = { id, eixo: e, aoCortar, regioes: regioes ?? [{ x: [0, 1], y: [0, 1], z: [0, 1] }] }
    encaixarPlano(0, 0.5)
    plano.visible = true
    desenhar()
    return e
  }
  desenho.domElement.addEventListener('pointermove', (e) => {
    if (!corte) return
    mirar(e)
    const pos = posicaoNoCorte()
    if (pos == null) return
    const i = regiaoNoPonto(corte.regioes, corte.eixo, pos.em, pos.ponto)
    if (i < 0) return
    encaixarPlano(i, pos.em)
    desenhar()
  })

  // ── Canteiro: chão com grade, clique no chão e objetos (portão, pilhas de material, caminhões) ──
  const caixaModelo = caixaDe([...pecas.keys()])
  const chaoY = caixaModelo.isEmpty() ? 0 : caixaModelo.min.y
  const planoChao = new THREE.Plane(new THREE.Vector3(0, 1, 0), -chaoY)
  const tamanhoModelo = caixaModelo.isEmpty() ? 50 : Math.max(20, caixaModelo.getSize(new THREE.Vector3()).length())
  const centroModelo = caixaModelo.isEmpty() ? new THREE.Vector3() : caixaModelo.getCenter(new THREE.Vector3())
  let grade = null
  let aoTocarChao = null
  function mostrarChao(sim) {
    if (sim && !grade) {
      grade = new THREE.GridHelper(Math.ceil(tamanhoModelo * 3), Math.ceil(tamanhoModelo * 3 / 5), '#2EE668', '#1D3A27')
      grade.position.set(centroModelo.x, chaoY - 0.02, centroModelo.z)
      grade.material.transparent = true; grade.material.opacity = 0.35
      cena.add(grade)
    } else if (!sim && grade) { cena.remove(grade); grade.geometry.dispose(); grade.material.dispose(); grade = null }
    desenhar()
  }
  // Com uma função, o próximo toque no 3D vira um ponto no chão (em vez de escolher peça).
  function escolherNoChao(fn) { aoTocarChao = fn }
  const centroDe = (id) => { const c = pecas.get(id)?.caixa; if (!c) return null; const v = c.getCenter(new THREE.Vector3()); return { x: v.x, y: v.y, z: v.z } }

  const grupoCanteiro = new THREE.Group()
  cena.add(grupoCanteiro)
  const objetos = new Map() // id → { tipo, obj }
  const matDe = new Map()
  const material = (cor) => { let m = matDe.get(cor); if (!m) { m = new THREE.MeshLambertMaterial({ color: cor }); matDe.set(cor, m) } return m }
  const caixa = (l, a, p, cor, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(l, a, p), material(cor)); m.position.set(x, y, z); return m }
  function montar(tipo) {
    const g = new THREE.Group()
    if (tipo === 'portao') {
      g.add(caixa(0.4, 4, 0.4, '#2EE668', -3, 2, 0), caixa(0.4, 4, 0.4, '#2EE668', 3, 2, 0), caixa(6.4, 0.4, 0.4, '#2EE668', 0, 4, 0))
    } else if (tipo === 'caminhao') {
      g.add(caixa(2.5, 1, 9, '#3A3F3C', 0, 0.8, 0), caixa(2.4, 2.2, 2.2, '#F5C518', 0, 2.2, 3.2)) // chassi e cabine
      const balao = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.1, 4.6, 16), material('#D9DEDB'))
      balao.rotation.x = Math.PI / 2 - 0.25; balao.position.set(0, 2.7, -1.4)
      g.add(balao)
    } else {
      const pilha = caixa(3, 1, 3, '#3DA5FF', 0, 0.5, 0)
      pilha.name = 'pilha'
      g.add(pilha, caixa(3.2, 0.1, 3.2, '#55625B', 0, 0.05, 0)) // a base fica: mostra o lugar mesmo vazia
    }
    return g
  }
  const tirar = (obj) => { grupoCanteiro.remove(obj); obj.traverse((x) => x.geometry?.dispose()) } // as cores são compartilhadas: ficam
  // lista: [{ id, tipo: 'portao' | 'material' | 'caminhao', x, z, angulo?, altura? (0 a 1), cor? }].
  function canteiro(lista) {
    const vistos = new Set()
    for (const o of lista) {
      vistos.add(o.id)
      let atual = objetos.get(o.id)
      if (!atual || atual.tipo !== o.tipo) {
        if (atual) tirar(atual.obj)
        atual = { tipo: o.tipo, obj: montar(o.tipo) }
        objetos.set(o.id, atual)
        grupoCanteiro.add(atual.obj)
      }
      atual.obj.position.set(o.x, chaoY, o.z)
      atual.obj.rotation.y = o.angulo ?? 0
      if (o.tipo === 'material') {
        const pilha = atual.obj.getObjectByName('pilha')
        const h = Math.max(0.02, (o.altura ?? 0) * 2.5)
        pilha.scale.y = h; pilha.position.y = h / 2
        pilha.visible = (o.altura ?? 0) > 0
        pilha.material = material(o.cor ?? '#3DA5FF')
      }
    }
    for (const [id, o] of objetos) if (!vistos.has(id)) { tirar(o.obj); objetos.delete(id) }
    desenhar()
  }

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
    limparRealce()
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
    limparRealce()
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
    semGrades(() => desenho.render(cena, camera))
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
    mostrarChao,
    escolherNoChao,
    centroDe,
    canteiro,
    cortes,
    modoCortar,
    pctsDoCorte,
    modoJanela,
    modoLivre,
    definirPivo,
    modoCaminhar,
    teclaCaminhar: tecla,
    modoGrades,
    destruir() {
      destruido = true
      modoCaminhar(false)
      clearTimeout(espera)
      window.removeEventListener('keydown', aoTab)
      window.removeEventListener('pointerdown', aoApertarFora, true)
      window.removeEventListener('mousedown', semRolagemAutomatica, true)
      window.removeEventListener('wheel', aoRolarFora, true)
      cancelAnimationFrame(quadro)
      observador.disconnect()
      controles.dispose()
      solido.dispose(); vidro.dispose(); matSolido.dispose(); matVidro.dispose()
      for (const p of pecas.values()) if (p.mat) p.mat.dispose()
      for (const f of formas) f.g.dispose()
      plano.geometry.dispose(); plano.material.dispose()
      grupoCanteiro.traverse((o) => o.geometry?.dispose()); for (const m of matDe.values()) m.dispose()
      if (grade) { grade.geometry.dispose(); grade.material.dispose() }
      if (grades) { grades.linhas.geometry.dispose(); grades.linhas.material.dispose() }
      desenho.dispose()
      desenho.domElement.remove()
      cubo.remove(); quadro2d.remove(); laco2d.remove()
      matRealce.dispose(); for (const c of contornos.values()) c.dispose()
    },
  }
}
