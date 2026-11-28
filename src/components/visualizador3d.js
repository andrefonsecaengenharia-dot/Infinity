// Desenha o IFC em 3D: web-ifc lê a geometria, three.js desenha. Carregado só quando a
// tela Modelo 3D abre (import dinâmico), para o resto do app continuar leve.
// shortcut: uma malha por peça; modelo com dezenas de milhares de peças fica lento —
// aí juntar as malhas por material (BatchedMesh) e destacar a seleção por índice.
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { IfcAPI, IFCSPACE, IFCOPENINGELEMENT } from 'web-ifc'
import wasmUrl from 'web-ifc/web-ifc.wasm?url'

const IGNORAR = new Set([IFCSPACE, IFCOPENINGELEMENT]) // volumes de ambiente e furos: atrapalham a vista

export async function criarVisualizador(pai, { texto, corDe, transparente, aoSelecionar, corSelecao }) {
  const api = new IfcAPI()
  await api.Init(() => wasmUrl, true)
  const modeloId = api.OpenModel(new TextEncoder().encode(texto))

  const cena = new THREE.Scene()
  cena.background = new THREE.Color('#08120C')
  cena.add(new THREE.HemisphereLight('#ffffff', '#5a6a62', 2.4))
  const sol = new THREE.DirectionalLight('#ffffff', 1.6)
  sol.position.set(30, 60, 40)
  cena.add(sol)

  const pecas = new Map() // id '#123' -> { malhas, classe, nome }
  const grupo = new THREE.Group()
  api.StreamAllMeshes(modeloId, (malha) => {
    const tipo = api.GetLineType(modeloId, malha.expressID)
    if (IGNORAR.has(tipo)) return
    const id = `#${malha.expressID}`
    const cor = corDe(id)
    const malhas = []
    for (let i = 0; i < malha.geometries.size(); i++) {
      const colocada = malha.geometries.get(i)
      const geo = api.GetGeometry(modeloId, colocada.geometryExpressID)
      const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize())
      const indices = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize())
      geo.delete()
      // web-ifc entrega x, y, z, nx, ny, nz por vértice
      const pos = new Float32Array(v.length / 2), nor = new Float32Array(v.length / 2)
      for (let k = 0, j = 0; k < v.length; k += 6, j += 3) {
        pos[j] = v[k]; pos[j + 1] = v[k + 1]; pos[j + 2] = v[k + 2]
        nor[j] = v[k + 3]; nor[j + 1] = v[k + 4]; nor[j + 2] = v[k + 5]
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
      g.setIndex(new THREE.BufferAttribute(indices, 1))
      const corPeca = cor ?? new THREE.Color(colocada.color.x, colocada.color.y, colocada.color.z)
      const vidro = transparente(id) || colocada.color.w < 1
      const mat = new THREE.MeshLambertMaterial({ color: corPeca, transparent: vidro, opacity: vidro ? 0.55 : 1, side: THREE.DoubleSide })
      const m = new THREE.Mesh(g, mat)
      m.matrixAutoUpdate = false
      m.matrix.fromArray(colocada.flatTransformation)
      m.userData.id = id
      m.userData.corOriginal = mat.color.clone()
      m.userData.base = { cor: mat.color.clone(), transparente: mat.transparent, opacidade: mat.opacity }
      grupo.add(m)
      malhas.push(m)
    }
    if (malhas.length) pecas.set(id, { malhas, classe: api.GetNameFromTypeCode(tipo), nome: api.GetLine(modeloId, malha.expressID)?.Name?.value ?? '' })
  })
  api.CloseModel(modeloId)
  cena.add(grupo)

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000)
  const desenho = new THREE.WebGLRenderer({ antialias: true })
  desenho.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  desenho.domElement.style.touchAction = 'none'
  desenho.domElement.setAttribute('aria-label', 'Modelo 3D do projeto. Arraste para girar.')
  pai.appendChild(desenho.domElement)
  const controles = new OrbitControls(camera, desenho.domElement)
  controles.enableDamping = false

  let pendente = false
  const desenhar = () => {
    if (pendente) return
    pendente = true
    requestAnimationFrame(() => { pendente = false; desenho.render(cena, camera) })
  }
  controles.addEventListener('change', desenhar)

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

  function enquadrar() {
    const caixa = new THREE.Box3()
    for (const m of grupo.children) if (m.visible) { m.geometry.computeBoundingBox(); caixa.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix)) }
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

  // Clique sem arrastar seleciona; arrastar só gira.
  const raio = new THREE.Raycaster()
  let inicio = null
  desenho.domElement.addEventListener('pointerdown', (e) => { inicio = [e.clientX, e.clientY] })
  desenho.domElement.addEventListener('pointerup', (e) => {
    if (!inicio || Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]) > 5) return
    const r = desenho.domElement.getBoundingClientRect()
    raio.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
    const acerto = raio.intersectObjects(grupo.children.filter((m) => m.visible))[0]
    const id = acerto ? acerto.object.userData.id : null
    aoSelecionar(id, id ? { classe: pecas.get(id).classe, nome: pecas.get(id).nome } : null)
  })

  let selecionado = null
  function selecionar(id) {
    for (const m of pecas.get(selecionado)?.malhas ?? []) m.material.color.copy(m.userData.corOriginal)
    selecionado = pecas.has(id) ? id : null
    for (const m of pecas.get(selecionado)?.malhas ?? []) m.material.color.set(corSelecao)
    desenhar()
  }

  // estiloDe(id) → { cor, opacidade } ou null (volta à cor do modelo).
  function pintar(estiloDe) {
    for (const [id, p] of pecas) {
      const e = estiloDe(id)
      for (const m of p.malhas) {
        const b = m.userData.base
        const cor = e ? new THREE.Color(e.cor) : b.cor
        const opacidade = e ? e.opacidade : b.opacidade
        m.material.transparent = e ? opacidade < 1 : b.transparente
        m.material.opacity = opacidade
        m.material.depthWrite = opacidade >= 0.5
        m.material.needsUpdate = true
        m.userData.corOriginal = cor.clone()
        m.material.color.copy(id === selecionado ? new THREE.Color(corSelecao) : cor)
      }
    }
    desenhar()
  }

  function definirVisiveis(visivel) {
    for (const [id, p] of pecas) for (const m of p.malhas) m.visible = visivel(id)
    desenhar()
  }

  ajustarTamanho()
  enquadrar()

  return {
    selecionar,
    definirVisiveis,
    pintar,
    enquadrar,
    destruir() {
      observador.disconnect()
      controles.dispose()
      for (const m of grupo.children) { m.geometry.dispose(); m.material.dispose() }
      desenho.dispose()
      desenho.domElement.remove()
    },
  }
}
