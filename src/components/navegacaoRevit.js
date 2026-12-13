// Controle de câmera do 3D com a navegação do Revit (pedido do dono, 12/12). Não sabe o que é IFC:
// recebe funções que dizem o que está debaixo do cursor e o tamanho do modelo, então serve para
// qualquer cena do three. As contas ficam em lib/navegacao3d.js; o cubo e a barra, em cuboDeVistas.js.
import * as THREE from 'three'
import { aproximar, ehTouchpad, eixos, encaixar, enquadrarCaixa, enquadrarRegiao, focar, girar, interpolar, mesmaVista, pontoEm, profundidade, suave } from '../lib/navegacao3d.js'

const CONFIG_NAVEGACAO = {
  campoDeVisao: 45, // graus, na vertical
  zoomPorDegrau: 0.2, // quanto cada degrau da rodinha aproxima (0.2 = uns 18%)
  zoomPinca: 0.01, // pinça no touchpad
  zoomArraste: 0.008, // Ctrl + rodinha apertada, por pixel
  suavidadeZoom: 16, // maior = o zoom chega mais rápido
  giroPorAltura: Math.PI, // arrastar a altura do quadro gira isto (radianos)
  pan: 1, // 1 = grudado no modelo
  perto: 0.4, // metros: até onde o zoom chega da superfície antes de passar para o outro lado
  zoomMaximoLonge: 12, // quantas vezes o tamanho do modelo a câmera pode se afastar
  alturaMinimaOrto: 0.1, // metros de altura da vista ortogonal no zoom máximo
  animacao: 400, // ms
  historico: 50, // vistas guardadas para a Vista anterior
  toqueLongo: 500, // ms
  toqueDuplo: 320, // ms
}

// op: {
//   pai, dom: o quadro e o canvas
//   desenhar(): pede um quadro; desenharJa(): desenha agora (já dentro de um quadro); aoComecar()/aoTerminar(): um movimento começou ou acabou
//   pontoSob(e) → Vector3 do modelo debaixo do cursor, ou null
//   caixaModelo() → Box3 do que está à vista; caixaSelecao() → Box3 ou null
//   chao() → altura do terreno, ou null; desligada() → true quando outra ferramenta manda na câmera
//   esquerdoLivre() → true se o botão esquerdo pode girar; toqueLivre() → idem para um dedo
//   reservado(e) → true se o botão esquerdo (ou o dedo) é de outra coisa ali, como a seta da caixa de corte
//   aoToqueLongo(e); conteudoDaTela: seletor dos painéis que rolam (liga a rodinha na tela toda)
// }
export function criarNavegacao(op, config = {}) {
  const cfg = { ...CONFIG_NAVEGACAO, ...config }
  const { pai, dom } = op
  const persp = new THREE.PerspectiveCamera(cfg.campoDeVisao, 1, 0.1, 5000)
  const orto = new THREE.OrthographicCamera()
  const lente = { tan: Math.tan((cfg.campoDeVisao * Math.PI) / 360), aspecto: 1, orto: false }
  let estado = { pos: [10, 8, 12], yaw: 0.7, pitch: -0.4, dist: 18 }
  const sobre = new THREE.Scene() // desenhada por cima do modelo, sem corte: pivô e setas
  const v3 = (p) => new THREE.Vector3(...p)

  // ── A câmera do three sai sempre do estado ──
  let esfera = null // { centro, raio } do modelo, refeita a cada gesto
  function medirModelo() {
    const c = op.caixaModelo()
    esfera = c.isEmpty() ? { centro: new THREE.Vector3(), raio: 20 } : { centro: c.getCenter(new THREE.Vector3()), raio: Math.max(1, c.getSize(new THREE.Vector3()).length() / 2) }
  }
  function aplicar() {
    if (!esfera) medirModelo()
    const cam = lente.orto ? orto : persp
    const pos = v3(estado.pos)
    // dist/300 evita faces vizinhas piscando de longe; de perto (ou dentro do prédio) chega a 2 cm.
    const longe = pos.distanceTo(esfera.centro) + esfera.raio * 4 + 200
    cam.quaternion.setFromEuler(new THREE.Euler(estado.pitch, estado.yaw, 0, 'YXZ'))
    if (lente.orto) { // recua: o modelo inteiro na frente da câmera (na ortogonal isso não muda a vista)
      const alto = estado.dist * lente.tan
      orto.position.copy(pos).addScaledVector(v3(eixos(estado).frente), -longe)
      orto.left = -alto * lente.aspecto; orto.right = alto * lente.aspecto; orto.top = alto; orto.bottom = -alto
      orto.near = 0.1; orto.far = longe * 2
    } else {
      persp.position.copy(pos)
      persp.aspect = lente.aspecto
      persp.far = longe
      persp.near = Math.max(0.02, estado.dist / 300)
    }
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
  function mudar(novo) { estado = novo; aplicar(); op.desenhar() }

  // ── Tela ──
  const naTela = (e) => { const r = dom.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2] }
  const noQuadro = (e) => { const [x, y] = naTela(e); return Math.abs(x) <= 1 && Math.abs(y) <= 1 }
  const metrosPorPixel = (ponto) => (2 * lente.tan * (lente.orto ? estado.dist : Math.max(0.01, profundidade(estado, ponto.toArray())))) / (dom.clientHeight || 1)
  // O ponto que um gesto segura: o do modelo debaixo do cursor; no vazio, um ponto à distância do foco.
  function segurar(e) {
    const dentro = noQuadro(e)
    const n = dentro ? naTela(e) : [0, 0]
    const achado = dentro ? op.pontoSob(e) : null
    return { n, ponto: achado ? achado.toArray() : pontoEm(estado, lente, n, Math.max(estado.dist, lente.orto ? 0 : esfera.raio * 0.1)), achou: Boolean(achado) }
  }
  const pivoDe = (s) => op.caixaSelecao()?.getCenter(new THREE.Vector3()).toArray() ?? (s?.achou ? s.ponto : esfera.centro.toArray())

  // ── Histórico e animação ──
  const historico = []
  function guardar() {
    const ultima = historico[historico.length - 1]
    if (!ultima || !mesmaVista(ultima, estado)) historico.push(estado)
    if (historico.length > cfg.historico) historico.shift()
  }
  let animacao = null // { de, para, inicio, duracao }
  let zoom = null // { falta, ponto, n } o que a rodinha ainda vai aproximar
  let quadro = 0, antes = 0
  function ligarLaco() { if (!quadro) { antes = performance.now(); quadro = requestAnimationFrame(passo); op.aoComecar() } }
  function passo(agora) {
    quadro = 0
    const dt = Math.min(0.05, Math.max(0, agora - antes) / 1000)
    antes = agora
    if (animacao) {
      const t = Math.min(1, Math.max(0, agora - animacao.inicio) / animacao.duracao)
      const { de, para } = animacao
      if (t >= 1) animacao = null
      mudar(interpolar(de, para, suave(t)))
    } else if (zoom && !arrasto) {
      const parte = Math.abs(zoom.falta) < 0.002 ? zoom.falta : zoom.falta * (1 - Math.exp(-dt * cfg.suavidadeZoom))
      zoom.falta -= parte
      const novo = limitarZoom(Math.exp(parte))
      if (novo) mudar(novo); else zoom.falta = 0
      if (!zoom.falta) zoom = null
    }
    if (animacao || (zoom && !arrasto)) quadro = requestAnimationFrame(passo)
    else if (!arrasto && !toque?.pinca) op.aoTerminar()
    op.desenharJa() // no mesmo quadro: mudar a resolução apaga o canvas
  }
  function parar() { animacao = null; zoom = null }
  function irPara(novo, { guardarAntes = true, duracao = cfg.animacao } = {}) {
    parar()
    medirModelo()
    if (mesmaVista(novo, estado)) return mudar(novo)
    if (guardarAntes) guardar()
    if (!duracao || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return mudar(novo)
    animacao = { de: estado, para: novo, inicio: performance.now(), duracao }
    ligarLaco()
  }

  // ── Zoom ──
  // Aproxima sem atravessar a superfície apontada; longe e perto têm limite pelo tamanho do modelo.
  function limitarZoom(fator) {
    const prof = profundidade(estado, zoom.ponto)
    if (fator < 1) {
      if (lente.orto) { if (estado.dist * fator * lente.tan * 2 < cfg.alturaMinimaOrto) return null }
      else { if (prof <= cfg.perto) return null; fator = Math.max(fator, cfg.perto / prof) }
    }
    const novo = aproximar(estado, lente, zoom.ponto, zoom.n, fator)
    const limite = esfera.raio * cfg.zoomMaximoLonge
    if (fator > 1 && (lente.orto ? novo.dist : v3(novo.pos).distanceTo(esfera.centro)) > limite) return null
    return novo
  }
  let ultimaRoda = { quando: 0, x: 0, y: 0 }, touchpad = false, pivoRolagem = null
  function darZoom(e, log) {
    const agora = performance.now()
    const gestoNovo = agora - ultimaRoda.quando > 250
    const mexeu = Math.hypot(e.clientX - ultimaRoda.x, e.clientY - ultimaRoda.y) > 4
    ultimaRoda = { quando: agora, x: e.clientX, y: e.clientY }
    animacao = null
    if (gestoNovo) { medirModelo(); guardar() }
    if (gestoNovo || mexeu || !zoom) {
      const s = segurar(e)
      // Já encostado na superfície e a pessoa insiste (nova rolagem): a câmera avança e passa por ela.
      if (gestoNovo && log < 0 && !lente.orto && s.achou && profundidade(estado, s.ponto) <= cfg.perto * 1.1) {
        const r = v3(s.ponto).sub(v3(estado.pos)).normalize()
        return irPara({ ...estado, pos: v3(estado.pos).addScaledVector(r, cfg.perto * 3).toArray() }, { guardarAntes: false, duracao: 180 })
      }
      zoom = { falta: zoom?.falta ?? 0, ponto: s.ponto, n: s.n }
    }
    zoom.falta += log
    ligarLaco()
  }

  // ── Pivô à vista enquanto gira ──
  const bolinha = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: '#2EE668', transparent: true, opacity: 0.9 }))
  bolinha.visible = false
  sobre.add(bolinha)

  // ── Arrastos ── modo: 'pan' | 'orbita' | 'zoom'. O Shift troca no meio do caminho, como no Revit.
  let arrasto = null // { id, modo, fixo, x, y, n, ponto, prof, pivo, andou }
  function comecarModo(modo, e) {
    Object.assign(arrasto, { modo, x: e.clientX, y: e.clientY })
    const s = segurar(e)
    bolinha.visible = false
    if (modo === 'orbita') {
      arrasto.pivo = pivoDe(s)
      bolinha.position.set(...arrasto.pivo)
      bolinha.visible = true
    } else if (modo === 'pan') {
      estado = focar(estado, lente, s.ponto)
      arrasto.n = naTela(e) // de fora do quadro também: o que vale é o quanto o mouse anda
      arrasto.ponto = noQuadro(e) ? s.ponto : pontoEm(estado, lente, arrasto.n, estado.dist)
      arrasto.prof = profundidade(estado, arrasto.ponto)
    } else zoom = { falta: 0, ponto: s.ponto, n: s.n }
    op.desenhar()
  }
  function comecar(e, modo, fixo = false) {
    if (arrasto) return
    parar()
    medirModelo()
    guardar()
    arrasto = { id: e.pointerId, fixo, andou: false }
    try { dom.setPointerCapture(e.pointerId) } catch { /* ponteiro já solto */ }
    op.aoComecar()
    comecarModo(modo, e)
  }
  function giro(pivo, dx, dy) {
    const k = cfg.giroPorAltura / (dom.clientHeight || 1)
    mudar(girar(estado, pivo, -dx * k, -dy * k, op.chao()))
  }
  function arrastar(e) {
    const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y
    if (Math.hypot(dx, dy) > 3) arrasto.andou = true
    const modo = arrasto.fixo ? arrasto.modo : e.shiftKey ? 'orbita' : e.ctrlKey || e.metaKey ? 'zoom' : 'pan'
    if (modo !== arrasto.modo) return comecarModo(modo, e)
    if (modo === 'pan') {
      const n = naTela(e).map((v, i) => arrasto.n[i] + (v - arrasto.n[i]) * cfg.pan)
      return mudar(encaixar(estado, lente, arrasto.ponto, n, arrasto.prof))
    }
    arrasto.x = e.clientX; arrasto.y = e.clientY
    if (modo === 'orbita') return giro(arrasto.pivo, dx, dy)
    const novo = limitarZoom(Math.exp(dy * cfg.zoomArraste))
    if (novo) mudar(novo)
  }
  function largar() {
    if (!arrasto) return
    arrasto = null
    zoom = null
    bolinha.visible = false
    op.aoTerminar()
    op.desenhar()
  }

  // ── Ferramentas da barra ── 'pan', 'orbita' (o botão esquerdo, ou um dedo, faz o gesto) e 'regiao'.
  let ferramenta = ''
  const avisos = new Set() // a barra acompanha o que mudou aqui
  const avisar = () => { for (const f of avisos) f() }
  const quadroRegiao = document.createElement('div')
  quadroRegiao.className = 'o3d-retangulo'
  quadroRegiao.style.display = 'none'
  pai.appendChild(quadroRegiao)
  let regiao = null // { id, x, y }
  function largarRegiao() { regiao = null; quadroRegiao.style.display = 'none' }
  function escolherFerramenta(f) {
    ferramenta = ferramenta === f ? '' : f
    largarRegiao()
    dom.style.cursor = { pan: 'grab', orbita: 'move', regiao: 'crosshair' }[ferramenta] ?? ''
    avisar()
  }
  function desenharRegiao(e) {
    const r = pai.getBoundingClientRect()
    Object.assign(quadroRegiao.style, { display: 'block', left: `${Math.min(regiao.x, e.clientX) - r.left}px`, top: `${Math.min(regiao.y, e.clientY) - r.top}px`, width: `${Math.abs(e.clientX - regiao.x)}px`, height: `${Math.abs(e.clientY - regiao.y)}px` })
  }
  function fecharRegiao(e) {
    const r = regiao
    escolherFerramenta('')
    if (Math.hypot(e.clientX - r.x, e.clientY - r.y) < 8) return
    medirModelo()
    const ponto = op.pontoSob({ clientX: (r.x + e.clientX) / 2, clientY: (r.y + e.clientY) / 2 })
    const prof = ponto ? profundidade(estado, ponto.toArray()) : estado.dist
    irPara(enquadrarRegiao(estado, lente, naTela({ clientX: r.x, clientY: r.y }), naTela(e), prof))
  }

  // ── Mouse ──
  const foraDoQuadro = (e) => !pai.contains(e.target)
  const valeFora = (e) => Boolean(op.conteudoDaTela) && !e.target.closest?.('.folha-fundo, [aria-modal="true"]') // janela aberta por cima: não
  let ultimoMeio = 0
  let esperaGiro = null // esquerdo apertado numa tela sem janela de seleção: gira se arrastar, senão é clique
  function aoApertar(e) {
    if (op.desligada()) return
    if (e.button === 0 && e.target === dom && !ferramenta && op.reservado(e)) return
    if (e.pointerType === 'touch') return e.target === dom ? aoEncostar(e) : undefined
    if (e.button === 1) {
      if (foraDoQuadro(e) && !valeFora(e)) return
      if (performance.now() - ultimoMeio < 350) { ultimoMeio = 0; return comandos.tudo() }
      return comecar(e, e.shiftKey ? 'orbita' : e.ctrlKey || e.metaKey ? 'zoom' : 'pan')
    }
    if (e.target !== dom || e.button !== 0) return
    if (ferramenta === 'regiao') { regiao = { id: e.pointerId, x: e.clientX, y: e.clientY }; dom.setPointerCapture(e.pointerId); return e.stopPropagation() }
    if (ferramenta) { comecar(e, ferramenta, true); return e.stopPropagation() }
    if (op.esquerdoLivre()) esperaGiro = e
  }
  function aoMover(e) {
    if (e.pointerType === 'touch') return aoDeslizar(e)
    if (arrasto && e.pointerId === arrasto.id) return arrastar(e)
    if (esperaGiro && Math.hypot(e.clientX - esperaGiro.clientX, e.clientY - esperaGiro.clientY) > 5) { const i = esperaGiro; esperaGiro = null; return comecar(i, 'orbita', true) }
    if (regiao) desenharRegiao(e)
  }
  function aoSoltar(e) {
    if (e.pointerType === 'touch') return aoTirarDedo(e)
    esperaGiro = null
    if (regiao && e.pointerId === regiao.id) return fecharRegiao(e)
    if (arrasto && e.pointerId === arrasto.id) {
      ultimoMeio = e.button === 1 && !arrasto.andou ? performance.now() : 0
      largar()
    }
  }
  function aoPerder(e) {
    dedos.delete(e.pointerId); clearTimeout(esperaLongo)
    if (!dedos.size) toque = null
    esperaGiro = null
    largarRegiao()
    largar()
  }

  function aoRolar(e) {
    if (op.desligada()) { if (pai.contains(e.target)) e.preventDefault(); return }
    const fora = foraDoQuadro(e)
    if (fora && (!valeFora(e) || (!e.ctrlKey && e.target.closest?.(op.conteudoDaTela)))) return
    if (e.target.closest?.('.o3d-menu')) return
    e.preventDefault()
    if (arrasto) return
    touchpad = ehTouchpad(e, touchpad)
    if (touchpad && !e.ctrlKey) { // dois dedos: move; com Shift, gira
      if (performance.now() - ultimaRoda.quando > 250) {
        parar(); medirModelo(); guardar()
        const s = segurar(e)
        pivoRolagem = pivoDe(s)
        if (!fora) estado = focar(estado, lente, s.ponto)
      }
      ultimaRoda = { quando: performance.now(), x: e.clientX, y: e.clientY }
      if (e.shiftKey && pivoRolagem) return giro(pivoRolagem, -e.deltaX, -e.deltaY)
      const meio = pontoEm(estado, lente, [0, 0], estado.dist)
      return mudar(encaixar(estado, lente, meio, [(-2 * e.deltaX * cfg.pan) / dom.clientWidth, (2 * e.deltaY * cfg.pan) / dom.clientHeight], estado.dist))
    }
    const delta = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1) // o Shift vira a rodinha para o lado
    const pinca = e.ctrlKey && Math.abs(delta) < 50
    darZoom(e, pinca ? delta * cfg.zoomPinca : Math.sign(delta) * Math.min(3, Math.abs(delta) / 100) * cfg.zoomPorDegrau)
  }

  // ── Toque ── um dedo gira, dois movem e aproximam, dois toques enquadram, segurar seleciona.
  const dedos = new Map() // pointerId → { x, y }
  let toque = null // { limpo, inicio, pinca }
  let esperaLongo = 0, ultimoToque = { quando: 0, x: 0, y: 0 }
  const centroDosDedos = () => { const [a, b] = [...dedos.values()]; return { clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2, abertura: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) } }
  function aoEncostar(e) {
    dedos.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try { dom.setPointerCapture(e.pointerId) } catch { /* ponteiro já solto */ }
    clearTimeout(esperaLongo)
    if (ferramenta === 'regiao' && dedos.size === 1) { regiao = { id: e.pointerId, x: e.clientX, y: e.clientY }; toque = { limpo: false }; return e.stopPropagation() }
    if (dedos.size === 1) {
      parar()
      toque = { limpo: true, inicio: e }
      esperaLongo = setTimeout(() => { if (toque?.limpo && !arrasto && op.toqueLivre()) { toque.limpo = false; op.aoToqueLongo(e) } }, cfg.toqueLongo)
    } else if (dedos.size === 2) {
      largar(); largarRegiao()
      medirModelo(); guardar()
      toque.limpo = false
      const c = centroDosDedos(), s = segurar(c)
      estado = focar(estado, lente, s.ponto)
      toque.pinca = { ponto: s.ponto, abertura: c.abertura, dist: estado.dist }
      op.aoComecar()
      op.desenhar()
    }
  }
  function aoDeslizar(e) {
    const d = dedos.get(e.pointerId)
    if (!d) return
    d.x = e.clientX; d.y = e.clientY
    if (regiao?.id === e.pointerId) return desenharRegiao(e)
    if (toque?.pinca && dedos.size === 2) {
      const c = centroDosDedos(), p = toque.pinca
      const longe = Math.max(p.dist, esfera.raio * cfg.zoomMaximoLonge)
      const dist = Math.min(longe, Math.max(Math.min(p.dist, lente.orto ? cfg.alturaMinimaOrto : cfg.perto), (p.dist * p.abertura) / c.abertura))
      return mudar(focar(encaixar({ ...estado, dist }, lente, p.ponto, naTela(c), lente.orto ? profundidade(estado, p.ponto) : dist), lente, p.ponto))
    }
    if (arrasto?.id === e.pointerId) return arrastar(e)
    if (toque?.inicio && toque.limpo && Math.hypot(e.clientX - toque.inicio.clientX, e.clientY - toque.inicio.clientY) > 8) {
      toque.limpo = false
      clearTimeout(esperaLongo)
      if (op.toqueLivre()) comecar(e, ferramenta === 'pan' ? 'pan' : 'orbita', true)
    }
  }
  function aoTirarDedo(e) {
    if (!dedos.delete(e.pointerId)) return
    clearTimeout(esperaLongo)
    if (regiao?.id === e.pointerId) return fecharRegiao(e)
    if (arrasto?.id === e.pointerId) largar()
    if (toque?.pinca) { if (dedos.size < 2) { toque.pinca = null; op.aoTerminar(); op.desenhar() } return } // o dedo que sobra não gira: evita pulo
    if (!toque?.limpo) return
    const agora = performance.now()
    if (agora - ultimoToque.quando < cfg.toqueDuplo && Math.hypot(e.clientX - ultimoToque.x, e.clientY - ultimoToque.y) < 30) {
      ultimoToque.quando = 0
      toque.limpo = false
      return comandos.tudo()
    }
    ultimoToque = { quando: agora, x: e.clientX, y: e.clientY }
  }

  // ── Comandos ── (barra, cubo e atalhos)
  function enquadrar(caixa, angulos = estado, opcoes) {
    if (caixa.isEmpty()) return op.desenhar()
    irPara(enquadrarCaixa(angulos, lente, { min: caixa.min.toArray(), max: caixa.max.toArray() }), opcoes)
  }
  const comandos = {
    tudo: () => enquadrar(op.caixaModelo()),
    selecao: () => { const c = op.caixaSelecao(); if (c) enquadrar(c) },
    regiao: () => escolherFerramenta('regiao'),
    pan: () => escolherFerramenta('pan'),
    orbita: () => escolherFerramenta('orbita'),
    anterior: () => { let v = historico.pop(); while (v && mesmaVista(v, estado)) v = historico.pop(); if (v) irPara(v, { guardarAntes: false }) },
    projecao: () => { parar(); lente.orto = !lente.orto; mudar(estado); avisar() },
  }

  // Na janela e na captura: vale na tela toda e chega antes dos cliques do visualizador.
  const ouvintes = [
    ['pointerdown', aoApertar], ['pointermove', aoMover], ['pointerup', aoSoltar], ['pointercancel', aoPerder],
    ['mousedown', (e) => { if (e.button === 1 && (pai.contains(e.target) || valeFora(e))) e.preventDefault() }], // sem a rolagem automática do navegador
    ['wheel', aoRolar],
  ]
  for (const [t, f] of ouvintes) window.addEventListener(t, f, { capture: true, passive: false })
  const semMenu = (e) => e.preventDefault()
  pai.addEventListener('contextmenu', semMenu)
  dom.style.touchAction = 'none'

  return {
    sobre, comandos, enquadrar, irPara, girarPelo: giro, metrosPorPixel, avisos, guardar,
    get camera() { return lente.orto ? orto : persp },
    get estado() { return estado },
    get ortogonal() { return lente.orto },
    get ferramenta() { return ferramenta },
    get pivo() { return pivoDe(null) },
    // O toque que acabou foi um toque curto, sem arrastar nem segurar? (quem cuida do clique pergunta)
    get toqueLimpo() { return Boolean(toque?.limpo) },
    ocupada: () => Boolean(arrasto || regiao || ferramenta || toque?.pinca),
    // Para quem leva a câmera na mão (o boneco que caminha): troca o estado sem histórico nem animação.
    levar(novo) { parar(); mudar({ ...estado, ...novo }) },
    esquecerMedidas() { esfera = null },
    emPerspectiva() { if (lente.orto) comandos.projecao() },
    tamanho(w, h) { lente.aspecto = w / h; aplicar() },
    antesDeDesenhar() { if (bolinha.visible) bolinha.scale.setScalar(metrosPorPixel(bolinha.position) * 6) },
    // Esc: larga o comando em andamento. Devolve true se havia um.
    cancelar() {
      if (!ferramenta && !arrasto && !regiao) return false
      if (ferramenta) escolherFerramenta('')
      largar()
      return true
    },
    destruir() {
      cancelAnimationFrame(quadro); clearTimeout(esperaLongo)
      for (const [t, f] of ouvintes) window.removeEventListener(t, f, { capture: true })
      pai.removeEventListener('contextmenu', semMenu)
      quadroRegiao.remove()
      bolinha.geometry.dispose(); bolinha.material.dispose()
    },
  }
}
