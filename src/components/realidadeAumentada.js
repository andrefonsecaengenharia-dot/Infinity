// O modelo na câmera do celular (pedido do dono, 30/12). Android: WebXR, dentro do app. iPhone: o Safari não tem WebXR;
// gera-se um USDZ, que abre no visualizador da Apple. As contas de lugar e escala são de src/lib/realidadeAumentada.js.
import * as THREE from 'three'
import { alinharPorDoisPontos, giroParaQuemOlha, posicaoDoModelo } from '../lib/realidadeAumentada.js'

// moveis: os objetos do modelo (saem da cena para um grupo que se move, e voltam no fim). recortados(): os materiais com
// planos de corte. pontos: [m1, m2] para alinhar em 1:1, ou null. aoMudar({ fase, passo, chao, erro, diferenca, escala }).
export async function iniciarRealidade({ desenho, cena, moveis, recortados, planosDaCaixa, raiz, base, pontos, escala, aoMudar, aoSair }) {
  // Tem de ser o primeiro passo: o navegador só deixa abrir a câmera logo depois do toque no botão.
  const sessao = await navigator.xr.requestSession('immersive-ar', { requiredFeatures: ['hit-test', 'dom-overlay'], domOverlay: { root: raiz } })
  const mundo = new THREE.Group()
  mundo.visible = false
  const escondidos = cena.children.filter((o) => !o.isLight && !moveis.includes(o) && o.visible)
  const fundo = cena.background
  const originais = new Map(recortados().map((m) => [m, m.clippingPlanes]))
  const camera = new THREE.PerspectiveCamera(60, 1, 0.05, 1000)
  camera.layers.enableAll()
  const alvo = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.09, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2EE668', depthTest: false, transparent: true }))
  const miolo = new THREE.Mesh(new THREE.CircleGeometry(0.012, 20).rotateX(-Math.PI / 2), alvo.material)
  alvo.add(miolo); alvo.visible = false; alvo.renderOrder = 5
  const marcas = []
  let lugar = { base, em: [0, 0, 0], giro: 0, escala, sobe: 0 }
  let fase = 'colocar' // 'colocar' | 'colocado'
  let feitos = [] // pontos da obra já marcados, ao alinhar
  let pts = pontos
  let chao = false, terminou = false, fonte = null

  const avisar = (extra = {}) => aoMudar({ fase, passo: pts ? feitos.length + 1 : 0, chao, escala: lugar.escala, ...extra })
  function posicionar() {
    mundo.position.set(...posicaoDoModelo(lugar))
    mundo.rotation.y = lugar.giro
    mundo.scale.setScalar(1 / lugar.escala)
    mundo.updateMatrixWorld(true)
    for (const [m, planos] of originais) m.clippingPlanes = planos.map((p) => p.clone().applyMatrix4(mundo.matrixWorld))
    desenho.clippingPlanes = planosDaCaixa().map((p) => p.clone().applyMatrix4(mundo.matrixWorld))
  }
  function terminar() {
    if (terminou) return
    terminou = true
    desenho.setAnimationLoop(null)
    fonte?.cancel?.()
    for (const o of moveis) { cena.add(o); o.matrixWorldNeedsUpdate = true }
    for (const [m, planos] of originais) m.clippingPlanes = planos
    for (const o of escondidos) o.visible = true
    cena.remove(mundo, alvo, ...marcas)
    alvo.geometry.dispose(); miolo.geometry.dispose(); alvo.material.dispose()
    desenho.clippingPlanes = []
    cena.background = fundo
    // o three devolve o tamanho da tela no mesmo aviso de fim: só depois dele se desenha de novo
    setTimeout(() => { desenho.xr.enabled = false; aoSair() })
  }
  sessao.addEventListener('end', terminar)

  try {
    for (const o of escondidos) o.visible = false
    for (const o of moveis) { mundo.add(o); o.matrixWorldNeedsUpdate = true }
    cena.add(mundo, alvo)
    cena.background = null // o fundo é a câmera
    desenho.autoClear = true
    desenho.xr.enabled = true
    desenho.xr.setReferenceSpaceType('local')
    await desenho.xr.setSession(sessao)
    fonte = await sessao.requestHitTestSource({ space: await sessao.requestReferenceSpace('viewer') })
  } catch (e) { terminar(); sessao.end().catch(() => {}); throw e }
  posicionar()
  avisar()

  const m = new THREE.Matrix4()
  desenho.setAnimationLoop((_, quadro) => {
    if (quadro && fase === 'colocar') {
      const pose = quadro.getHitTestResults(fonte).map((h) => h.getPose(desenho.xr.getReferenceSpace())).find((p) => p && p.transform.matrix[5] > 0.8) // só superfície deitada
      if (pose) alvo.position.setFromMatrixPosition(m.fromArray(pose.transform.matrix))
      alvo.visible = Boolean(pose)
      if (Boolean(pose) !== chao) { chao = Boolean(pose); avisar() }
    }
    desenho.render(cena, camera)
  })

  function limparMarcas() { cena.remove(...marcas); for (const x of marcas) { x.geometry.dispose(); x.material.dispose() } marcas.length = 0 }
  function mostrar(extra) { fase = 'colocado'; alvo.visible = false; mundo.visible = true; posicionar(); avisar(extra) }
  return {
    // Põe o modelo no alvo; alinhando, marca o ponto 1 e depois o 2.
    colocar() {
      if (fase !== 'colocar' || !chao) return
      const em = alvo.position.toArray()
      if (!pts) {
        const olho = desenho.xr.getCamera().getWorldPosition(new THREE.Vector3()).toArray()
        lugar = { ...lugar, em, giro: giroParaQuemOlha(em, olho) }
        return mostrar()
      }
      if (!feitos.length) {
        const x = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), new THREE.MeshBasicMaterial({ color: '#FF3B3B', depthTest: false, transparent: true }))
        x.position.copy(alvo.position); x.renderOrder = 6; marcas.push(x); cena.add(x)
        feitos = [em]
        return avisar()
      }
      const r = alinharPorDoisPontos(pts[0], pts[1], feitos[0], em)
      if (r.erro) return avisar({ erro: r.erro })
      lugar = r.lugar
      limparMarcas()
      mostrar({ diferenca: r.diferenca })
    },
    mudarDeLugar() { fase = 'colocar'; feitos = []; limparMarcas(); mundo.visible = false; avisar() },
    girar(graus) { lugar = { ...lugar, giro: lugar.giro + (graus * Math.PI) / 180 }; posicionar() },
    subir(metros) { lugar = { ...lugar, sobe: lugar.sobe + metros * lugar.escala }; posicionar() }, // metros na vista da pessoa
    // Maquete não se alinha pela obra: fora do 1:1 os dois pontos deixam de valer.
    mudarEscala(e) {
      const alinhava = pts && fase === 'colocar'
      pts = e === 1 ? pontos : null
      lugar = { ...lugar, escala: e, sobe: 0 }
      if (alinhava) { feitos = []; limparMarcas() }
      posicionar(); avisar()
    },
    sair() { sessao.end().catch(() => terminar()) },
  }
}

// O que aparece no 3D num arquivo do visualizador da Apple. pedacos: [{ pos, idx, matriz, cor: Color, opacidade }].
export async function gerarUsdz(pedacos, base, escala) {
  const { USDZExporter } = await import('three/examples/jsm/exporters/USDZExporter.js')
  const porCor = new Map()
  for (const p of pedacos) {
    const chave = `${p.cor.getHexString()}|${p.opacidade}`
    if (!porCor.has(chave)) porCor.set(chave, { cor: p.cor, opacidade: p.opacidade, pedacos: [], v: 0, i: 0 })
    const g = porCor.get(chave)
    g.pedacos.push(p); g.v += p.pos.length; g.i += p.idx.length
  }
  const cena = new THREE.Scene()
  const v = new THREE.Vector3()
  for (const g of porCor.values()) { // uma malha por cor: o iPhone desenha poucas, não milhares
    const pos = new Float32Array(g.v), idx = new Uint32Array(g.i)
    let a = 0, b = 0
    for (const p of g.pedacos) {
      const comeco = a / 3, espelhada = p.matriz.determinant() < 0
      for (let i = 0; i < p.pos.length; i += 3) {
        v.fromArray(p.pos, i).applyMatrix4(p.matriz)
        pos[a++] = (v.x - base[0]) / escala; pos[a++] = (v.y - base[1]) / escala; pos[a++] = (v.z - base[2]) / escala
      }
      for (let i = 0; i < p.idx.length; i += 3) { idx[b++] = comeco + p.idx[i]; idx[b++] = comeco + p.idx[i + (espelhada ? 2 : 1)]; idx[b++] = comeco + p.idx[i + (espelhada ? 1 : 2)] }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeVertexNormals()
    cena.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: g.cor, roughness: 0.9, metalness: 0, transparent: g.opacidade < 1, opacity: g.opacidade })))
  }
  cena.updateMatrixWorld(true)
  const dados = await new USDZExporter().parseAsync(cena, { quickLookCompatible: true })
  for (const x of cena.children) { x.geometry.dispose(); x.material.dispose() }
  return new Blob([dados], { type: 'model/vnd.usdz+zip' })
}
