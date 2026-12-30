// Desenha o IFC em 3D: web-ifc lê a geometria, three.js desenha. Carregado só quando a
// tela Modelo 3D abre (import dinâmico), para o resto do app continuar leve.
// As peças vão em dois BatchedMesh (sólido e transparente): poucas chamadas de desenho por quadro,
// em vez de uma por pedaço de peça, o que deixa girar um IFC real leve. Cada pedaço é uma
// instância nos dois; a peça aparece em um ou no outro conforme a opacidade, com a cor por instância.
// Formas repetidas do IFC (mesma geometria) vão para a placa de vídeo uma vez só.
import * as THREE from 'three'
import { IfcAPI, IFCSPACE, IFCOPENINGELEMENT } from 'web-ifc'
import wasmUrl from 'web-ifc/web-ifc.wasm?url'
import { ROSTO_COM_NOME, afastarRostos, tamanhoDoRosto } from '../lib/atividadesEquipe.js'
import { pctsPelaArea, regiaoNoPonto } from '../lib/divisaoPecas.js'
import { procurar } from '../lib/incompatibilidades.js'
import { codificarMalha, decodificarMalha } from '../lib/malhaLeve.js'
import { anguloDe, forcaDoContorno, pontoSolto } from '../lib/navegacao3d.js'
import { quadradoDoRosto } from '../lib/fotos.js'
import { ehCruzamento, pegaNaJanela } from '../lib/operacao3d.js'
import { criarCaixaDeCorte } from './caixaDeCorte.js'
import { criarCuboDeVistas } from './cuboDeVistas.js'
import { criarNavegacao } from './navegacaoRevit.js'
import { gerarUsdz, iniciarRealidade } from './realidadeAumentada.js'

const IGNORAR = new Set([IFCSPACE, IFCOPENINGELEMENT]) // volumes de ambiente e furos: atrapalham a vista
const OPACIDADE_VIDRO = 0.32 // a camada transparente tem uma opacidade só (vidro, peças apagadas)
const CAMADA_LINHAS = 1 // o contorno das peças: só a câmera da tela o vê (a foto do relatório e o toque, não)
// Fundo do 3D como no Revit (pedido do dono, 29/12): branco com contorno escuro (padrão) ou preto com contorno claro.
const FUNDOS = {
  branco: { fundo: '#FFFFFF', contorno: '#1B2420', forca: 0.9, neutra: '#4A5650', neutraForca: 1.7, apoio: '#1B2420', fantasma: 0.3, escolhida: '#B5D6FF' },
  preto: { fundo: '#000000', contorno: '#E4ECE8', forca: 0.4, neutra: '#C8D6CF', neutraForca: 1, apoio: '#FFFFFF', fantasma: 0.16, escolhida: '#FFFFFF' },
}
const CHAVE_FUNDO = 'infinity:fundo3d'
const SOLIDO_A_PARTIR = 0.9 // opacidade pedida igual ou acima disto é desenhada sólida
// Cor de cada parte de uma peça cortada (trim), quando a aba não pinta: uma diferente da outra.
const CORES_PARTES = ['#F5A524', '#B36BFF', '#FF5C8A', '#FFE14D', '#5C7CFF', '#FF8A3D', '#E8E8E8', '#2EE668', '#A0522D'] // nada perto do azul da seleção

// arquivos: [{ prefixo, texto, leve }] — os IFCs da obra juntos (arquitetura + estrutura…). O id de
// cada peça é prefixo + '#' + número do IFC, o mesmo que a camada de dados usa. Com `leve` (malhaLeve.js, gravada
// pelo computador) o 3D desenha dela sem ler o IFC: é o que deixa abrir no celular (22/12).
// conteudoDaTela (opcional): liga a rodinha na tela toda (ver navegacaoRevit.js) e diz, por seletor, quais
// partes continuam rolando com ela (os painéis).
export async function criarVisualizador(pai, { arquivos, corDe, transparente, aoSelecionar, aoDuplo, aoMenu, corSelecao, conteudoDaTela }) {
  const leves = new Map(arquivos.map((a) => [a.prefixo, a.leve ? decodificarMalha(a.leve) : null]))
  // o leitor de IFC (wasm) só é carregado se algum arquivo não tem a versão leve
  const api = [...leves.values()].some((l) => !l) ? new IfcAPI() : null
  if (api) await api.Init(() => wasmUrl, true)
  // Tudo pela versão leve: sem normais na memória (um terço a menos); o material calcula a luz de cada face na hora.
  const semNormais = !api

  const cena = new THREE.Scene()
  let nomeFundo = 'branco'
  try { if (localStorage.getItem(CHAVE_FUNDO) === 'preto') nomeFundo = 'preto' } catch { /* sem acesso ao aparelho: branco */ }
  const fundoAtual = () => FUNDOS[nomeFundo]
  cena.background = new THREE.Color(fundoAtual().fundo)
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
  const novaForma = (prefixo, pos, nor, indices) => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    if (nor) g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    g.setIndex(new THREE.BufferAttribute(indices, 1))
    if (!nor && !semNormais) g.computeVertexNormals()
    g.computeBoundingBox()
    formas.push({ g, prefixo })
    return formas.length - 1
  }
  for (const { prefixo, texto } of arquivos) {
    const leve = leves.get(prefixo)
    if (leve) {
      const primeira = formas.length
      for (const f of leve.formas) novaForma(prefixo, f.pos, null, f.idx)
      for (const p of leve.pecas) {
        const cor = corDe(p.id)
        const partes = p.partes.map((x) => ({
          forma: primeira + x.forma, matriz: new THREE.Matrix4().fromArray(x.matriz), corIfc: x.cor, vidroIfc: x.vidro,
          cor: cor != null ? corDoTexto(cor) : new THREE.Color(...x.cor), vidro: transparente(p.id) || x.vidro,
        }))
        if (partes.length) pecas.set(p.id, { partes, classe: p.classe, nome: p.nome, visivel: true, estilo: null })
      }
      continue
    }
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
          forma = novaForma(prefixo, pos, nor, new Uint32Array(indices))
          formaDe.set(chave, forma)
        }
        partes.push({
          forma,
          matriz: new THREE.Matrix4().fromArray(colocada.flatTransformation),
          cor: cor != null ? corDoTexto(cor) : new THREE.Color(colocada.color.x, colocada.color.y, colocada.color.z), // corDe devolve texto ("#3BDC6C")
          vidro: transparente(id) || colocada.color.w < 1,
          corIfc: [colocada.color.x, colocada.color.y, colocada.color.z], vidroIfc: colocada.color.w < 1, // para a versão leve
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
  const ATRAS_DA_LINHA = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 } // a face recua um nada: o contorno não pisca
  const matSolido = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: semNormais, ...ATRAS_DA_LINHA })
  const matVidro = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, transparent: true, opacity: OPACIDADE_VIDRO, depthWrite: false, flatShading: semNormais })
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

  // Modo fantasma (pedido do dono, 17/12): com milhares de peças transparentes uma atrás da outra, o vidro comum
  // soma até tapar o que está dentro. Aqui a da frente é desenhada primeiro e esconde as outras apagadas, e o que é
  // sólido (executado) aparece através dela.
  let fantasma = false
  const opacidadeDoVidro = () => (fantasma ? fundoAtual().fantasma : OPACIDADE_VIDRO) // fantasma: uma camada só por pixel, não soma as de trás
  function porFantasma(ligado) {
    fantasma = Boolean(ligado)
    matVidro.opacity = opacidadeDoVidro()
    matVidro.depthWrite = fantasma
    vidro.setCustomSort(fantasma ? (lista) => lista.sort((a, b) => a.z - b.z) : null)
    for (const [id, p] of pecas) if (p.malhas) aplicar(id)
  }
  function modoFantasma(ligado) {
    if (fantasma === Boolean(ligado)) return
    porFantasma(ligado)
    desenhar()
  }

  // Cor e camada de cada pedaço pelo estado da peça: visível?, estilo pintado, selecionada?
  let selecionado = null
  let emFoto = false
  // A peça escolhida é branca; no fundo branco sumiria: fica azul bem claro (menos na foto do relatório).
  const corPintada = (txt) => { const c = corDoTexto(txt); return ehBranca(c) && !emFoto ? corDoTexto(fundoAtual().escolhida) : c }
  let semPintura = false // na câmera, com as cores do projeto: a pintura da aba não vale (o escondido segue escondido)
  const estiloDe = (p) => (semPintura && !(p.estilo?.opacidade <= 0.02) ? null : p.estilo)
  function aplicar(id) {
    const p = pecas.get(id)
    if (!p) return
    const sel = id === selecionado, estilo = estiloDe(p)
    if (p.malhas) { // parte de peça cortada: malhas próprias, recortadas pelos planos do corte
      const opacidade = estilo ? estilo.opacidade : 1
      const transparente = opacidade < SOLIDO_A_PARTIR
      if (p.mat.transparent !== transparente) { p.mat.transparent = transparente; p.mat.needsUpdate = true }
      p.mat.depthWrite = !transparente || fantasma
      p.mat.opacity = transparente ? opacidadeDoVidro() : 1
      p.mat.color.copy(sel ? corPintada(corSelecao) : estilo ? corPintada(estilo.cor) : corDoTexto(p.corBase))
      p.mat.wireframe = Boolean(p.linha)
      p.matLinha.color.set((sel || estilo) && ehBranca(corDoTexto(sel ? corSelecao : estilo.cor)) ? COR_REALCE : fundoAtual().contorno)
      p.matLinha.opacity = fundoAtual().forca
      for (const m of p.malhas) { m.visible = p.visivel && opacidade > 0.02; m.children[0].visible = !transparente && !p.linha }
      return
    }
    for (const parte of p.partes) {
      const opacidade = estilo ? estilo.opacidade : parte.vidro ? 0.55 : 1
      const cor = sel ? corPintada(corSelecao) : estilo ? corPintada(estilo.cor) : parte.cor
      const noSolido = p.visivel && !p.cortada && !p.linha && opacidade >= SOLIDO_A_PARTIR
      const noVidro = p.visivel && !p.cortada && !p.linha && !noSolido && opacidade > 0.02
      solido.setVisibleAt(parte.iS, noSolido)
      vidro.setVisibleAt(parte.iV, noVidro)
      if (noSolido) solido.setColorAt(parte.iS, cor)
      if (noVidro) vidro.setColorAt(parte.iV, cor)
    }
    corNasGrades(id)
  }

  // ── Arestas: o contorno da peça preenchida, como no Revit (29/12), e a peça em grade (10/12), só com elas ──
  // Uma linha só para o modelo todo; cada pedaço guarda a faixa dele.
  let grades = null
  let emLinhaDe = () => false // id → a peça fica em grade?
  let temGrade = false
  // Visual técnico (pedido do dono, 10/12): peça neutra (sem pintura ou pintada de cinza/apagada) vira traço
  // claro e suave; apagada (transparente) também; peça com cor de destaque (azul, verde, vermelho…) fica cheia.
  const COR_REALCE = '#4DA3FF'
  const ehBranca = (cor) => cor.r + cor.g + cor.b > 2.9 // a peça escolhida: ganha contorno azul
  const hslTmp = {}
  function corNasGrades(id) {
    const p = pecas.get(id)
    if (!grades || !p?.partes) return
    const c = grades.cor.array, estilo = estiloDe(p)
    for (const parte of p.partes) {
      const opacidade = estilo ? estilo.opacidade : parte.vidro ? 0.55 : 1
      let cor = id === selecionado ? corDoTexto(corSelecao) : estilo ? corDoTexto(estilo.cor) : parte.cor
      const neutra = id !== selecionado && (!estilo || opacidade < SOLIDO_A_PARTIR || cor.getHSL(hslTmp).s < 0.2) // apagada é contexto
      let alfa = 0
      if (!p.visivel || p.cortada || opacidade <= 0.02) alfa = 0
      else if (p.linha) {
        if (neutra) cor = corDoTexto(fundoAtual().neutra)
        alfa = neutra ? (opacidade < 0.2 ? 0.16 : 0.3) * fundoAtual().neutraForca : 1
      } else if (opacidade >= SOLIDO_A_PARTIR) { // preenchida: o contorno; a apagada fica sem, senão as de trás viram um emaranhado
        const escolhida = (id === selecionado || estilo) && ehBranca(cor)
        cor = corDoTexto(escolhida ? COR_REALCE : fundoAtual().contorno)
        alfa = escolhida ? 1 : fundoAtual().forca
      }
      const r = cor.r * 255, g = cor.g * 255, b = cor.b * 255
      for (let i = parte.grade[0] * 4; i < parte.grade[1] * 4; i += 4) { c[i] = r; c[i + 1] = g; c[i + 2] = b; c[i + 3] = alfa * 255 }
    }
    grades.cor.needsUpdate = true
  }
  // Montar as arestas de um IFC grande demora: vai aos pedaços (cada yield é uma pausa), com o 3D já na tela.
  // limite: passou dele, desiste (memória do celular); a peça em grade, que a pessoa pediu, não tem limite.
  function* montarGrades(limite) {
    const arestas = new Map() // forma → posições das arestas (a forma repetida é calculada uma vez)
    let total = 0
    for (const p of pecas.values()) for (const parte of p.partes ?? []) {
      if (!arestas.has(parte.forma)) { arestas.set(parte.forma, new THREE.EdgesGeometry(formas[parte.forma].g, 20).attributes.position.array); yield }
      const n = arestas.get(parte.forma).length / 3
      parte.grade = [total, total + n]
      total += n
      if (total > limite) return
    }
    const pos = new Float32Array(total * 3)
    const v = new THREE.Vector3()
    for (const p of pecas.values()) {
      for (const parte of p.partes ?? []) {
        const a = arestas.get(parte.forma)
        for (let i = 0, j = parte.grade[0] * 3; i < a.length; i += 3, j += 3) {
          v.set(a[i], a[i + 1], a[i + 2]).applyMatrix4(parte.matriz)
          pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z
        }
      }
      yield
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const cor = new THREE.BufferAttribute(new Uint8Array(total * 4), 4, true)
    g.setAttribute('color', cor)
    const linhas = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }))
    linhas.frustumCulled = false
    linhas.layers.set(CAMADA_LINHAS) // o toque continua achando a peça pelas faces
    cena.add(linhas)
    grades = { linhas, cor, total }
    for (const id of pecas.keys()) corNasGrades(id)
  }
  let esperaMontagem = 0
  function montarContornos() {
    const montagem = montarGrades(window.matchMedia?.('(pointer: coarse)').matches ? 1.2e6 : 6e6)
    const seguir = () => {
      const ate = performance.now() + 10
      while (performance.now() < ate) if (montagem.next().done) return desenhar()
      esperaMontagem = setTimeout(seguir)
    }
    esperaMontagem = setTimeout(seguir, 300)
  }
  // modoGrades(true/false) vale para todas; modoGrades(id => boolean) escolhe peça por peça.
  function modoGrades(qual) {
    emLinhaDe = typeof qual === 'function' ? qual : () => Boolean(qual)
    const mudou = []
    for (const [id, p] of pecas) { const v = Boolean(emLinhaDe(id)); if (Boolean(p.linha) !== v) { p.linha = v; mudou.push(id) } }
    temGrade = [...pecas.values()].some((p) => p.linha)
    if (!grades && temGrade) { // pediu agora: monta de uma vez
      clearTimeout(esperaMontagem)
      for (const _ of montarGrades(Infinity));
    }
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

  const desenho = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false })
  desenho.localClippingEnabled = true // as partes de uma peça cortada são a peça recortada por planos
  desenho.setPixelRatio(Math.min(window.devicePixelRatio, 2)) // ao navegar cai para 1 (ver aoComecar)
  desenho.domElement.setAttribute('aria-label', 'Modelo 3D do projeto. Rodinha aproxima; apertada, move; com Shift, gira.')
  pai.appendChild(desenho.domElement)

  // Navegação do Revit: a câmera mora em navegacaoRevit.js (nav.camera); aqui ficam as peças e o desenho.
  const resolucaoCheia = Math.min(window.devicePixelRatio, 2)
  const nav = criarNavegacao({
    pai, dom: desenho.domElement, conteudoDaTela,
    desenhar: () => desenhar(), desenharJa: () => desenharJa(),
    aoComecar() { limparRealce(); if (grades?.total > 1e6 && !temGrade) grades.linhas.visible = false; if (resolucaoCheia > 1) desenho.setPixelRatio(1) }, // andando, mais leve
    aoTerminar() { if (grades) grades.linhas.visible = true; if (resolucaoCheia > 1) desenho.setPixelRatio(resolucaoCheia) },
    pontoSob: (e) => pecasSob(e).ponto,
    caixaModelo: () => caixaAVista(),
    caixaSelecao: () => caixaDaSelecao(),
    chao: () => alturaDoChao(),
    desligada: () => Boolean(caminhar),
    reservado: (e) => caixaCorte.setaSob(e) !== null || alfineteSob(e) !== null,
    esquerdoLivre: () => !aoJanela && !aoLivre, // com a janela de seleção, o esquerdo é dela
    toqueLivre: () => !aoLivre,
    aoToqueLongo: (e) => { if (!aoTocarChao && !corte) escolher(e, {}) },
  })
  const caixaCorte = criarCaixaDeCorte({ dom: desenho.domElement, nav, desenhar: () => desenhar() })

  let naCamera = null // realidade aumentada aberta: quem desenha é ela
  let pendente = false
  let destruido = false // depois de destruir, um quadro já agendado não pode desenhar (os blocos já foram liberados)
  let quadro = 0
  function desenharJa() {
    cancelAnimationFrame(quadro)
    pendente = false
    if (destruido || naCamera) return
    nav.antesDeDesenhar(); caixaCorte.antesDeDesenhar(); arrumarAlfinetes()
    nav.camera.layers.enable(CAMADA_LINHAS)
    if (grades) { // de longe o contorno afina, senão a torre vira uma mancha
      const cam = nav.camera, h = desenho.domElement.clientHeight || 1
      const mPorPixel = nav.ortogonal ? (cam.top - cam.bottom) / h : (2 * Math.tan((cam.fov * Math.PI) / 360) * nav.estado.dist) / h
      grades.linhas.material.opacity = temGrade ? 1 : forcaDoContorno(mPorPixel)
    }
    desenho.clippingPlanes = caixaCorte.planos()
    desenho.autoClear = true
    desenho.render(cena, nav.camera)
    desenho.clippingPlanes = [] // o pivô e as setas da caixa vão por cima, inteiros
    desenho.autoClear = false
    desenho.clearDepth()
    desenho.render(nav.sobre, nav.camera)
    cubo.desenhar(Boolean(caminhar))
  }
  function desenhar() {
    if (pendente || destruido || naCamera) return
    pendente = true
    quadro = requestAnimationFrame(desenharJa)
  }

  function ajustarTamanho() {
    const { clientWidth: w, clientHeight: h } = pai
    if (!w || !h || naCamera) return
    nav.tamanho(w, h)
    desenho.setSize(w, h)
    desenhar()
  }
  const observador = new ResizeObserver(ajustarTamanho)
  observador.observe(pai)

  const caixaDe = (ids) => { const c = new THREE.Box3(); for (const id of ids) c.union(pecas.get(id).caixa); return c }
  const visiveis = () => [...pecas.keys()].filter((id) => pecas.get(id).visivel && !pecas.get(id).cortada)

  // O que dá para ver agora: sem as escondidas, as apagadas e o que a caixa de corte tirou.
  function caixaAVista(ids) {
    const lista = ids?.length ? ids : visiveis()
    const acesas = lista.filter((id) => !(pecas.get(id).estilo?.opacidade <= 0.02))
    const c = caixaCorte.recortar(caixaDe(acesas.length ? acesas : lista))
    return c.isEmpty() ? caixaDe(lista) : c
  }
  let pivoIds = []
  const definirPivo = (ids) => { pivoIds = ids }
  function caixaDaSelecao() {
    const ids = (pivoIds.length ? pivoIds : [selecionado]).filter((id) => pecas.has(id))
    return ids.length ? caixaDe(ids) : null
  }
  // Com terreno (IFCSITE à vista ou a grade do canteiro), a câmera não gira para baixo do chão.
  function alturaDoChao() {
    if (grade) return chaoY
    const terreno = visiveis().filter((id) => pecas.get(id).classe === 'IFCSITE')
    return terreno.length ? caixaDe(terreno).max.y : null
  }

  // ids: enquadra só essas peças (a simulação enquadra o prédio, não o terreno todo).
  // direcao: de onde olhar (padrão = a vista 3D inicial); 'atual' mantém a vista e só ajusta à tela.
  const VISTA_3D = [1, 0.8, 1.2]
  function enquadrar(ids, direcao, opcoes) {
    if (caminhar) return desenhar() // caminhando, a câmera é o boneco
    nav.enquadrar(caixaAVista(ids?.filter((id) => pecas.has(id))), direcao === 'atual' ? nav.estado : anguloDe(direcao ?? VISTA_3D), opcoes)
  }
  // Home: a vista que a pessoa guardou (fica neste aparelho, por modelo) ou a vista 3D inicial.
  const chaveCasa = `infinity:home3d:${arquivos.map((a) => a.texto?.length ?? a.leve?.length ?? 0).join('-')}`
  function lerCasa() {
    try {
      const c = JSON.parse(localStorage.getItem(chaveCasa))
      return c && [...c.pos, c.yaw, c.pitch, c.dist].every(Number.isFinite) && c.pos.length === 3 && c.dist > 0 ? c : null
    } catch { return null }
  }
  function irParaCasa() {
    const c = lerCasa()
    if (!c) return enquadrar()
    if (Boolean(c.orto) !== nav.ortogonal) nav.comandos.projecao()
    nav.irPara({ pos: c.pos, yaw: c.yaw, pitch: c.pitch, dist: c.dist })
  }
  function definirCasa() { try { localStorage.setItem(chaveCasa, JSON.stringify({ ...nav.estado, orto: nav.ortogonal })) } catch { /* sem espaço no aparelho: fica a inicial */ } }
  function trocarFundo() { // vale para todos os 3D e fica guardado neste aparelho
    nomeFundo = nomeFundo === 'branco' ? 'preto' : 'branco'
    try { localStorage.setItem(CHAVE_FUNDO, nomeFundo) } catch { /* sem espaço no aparelho: vale só agora */ }
    cena.background = new THREE.Color(fundoAtual().fundo)
    plano.material.color.set(fundoAtual().apoio); fios.material.color.set(fundoAtual().apoio)
    matVidro.opacity = opacidadeDoVidro()
    for (const id of pecas.keys()) aplicar(id)
    for (const f of nav.avisos) f()
    desenhar()
  }
  function alternarCaixa() {
    if (caixaCorte.ligada()) caixaCorte.desligar(); else caixaCorte.ligar(caixaDaSelecao() ?? caixaAVista())
    for (const f of nav.avisos) f()
  }
  const cubo = criarCuboDeVistas(pai, nav, { caixa: () => caixaAVista(), irParaCasa, definirCasa, corte: { ligada: caixaCorte.ligada, alternar: alternarCaixa }, fundo: { branco: () => nomeFundo === 'branco', alternar: trocarFundo } })
  // Atalhos: 'tudo', 'selecao', 'regiao', 'anterior'… (ver comandos em navegacaoRevit.js)
  function navegar(comando) { if (!caminhar) nav.comandos[comando]?.() }

  const raio = new THREE.Raycaster()
  function mirar(e) {
    const r = desenho.domElement.getBoundingClientRect()
    raio.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), nav.camera)
  }
  // Peças debaixo do mouse, da mais perto para a mais longe (sem repetir). O raio só acerta instância
  // visível; nas partes cortadas ele não sabe do recorte: só vale o ponto do lado de dentro dos planos.
  function pecasSob(e) {
    mirar(e)
    const acertos = comFacesDasGrades(() => raio.intersectObjects([solido, vidro, ...malhasCortadas], false))
      .filter((h) => caixaCorte.tem(h.point) && (!h.object.userData.id || (h.object.visible && h.object.material.clippingPlanes.every((pl) => pl.distanceToPoint(h.point) >= -1e-4))))
    const ids = [...new Set(acertos.map((h) => h.object.userData.id ?? (h.object === solido ? idDaInstancia.s : idDaInstancia.v)[h.batchId]).filter(Boolean))]
    return { ids, ponto: acertos[0]?.point ?? null }
  }
  // Realce: o contorno azul da peça debaixo do mouse, antes do clique. Tab passa para a que está atrás.
  const matRealce = new THREE.LineBasicMaterial({ color: COR_REALCE, depthTest: false })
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
    if (e.key === 'F8') { e.preventDefault(); cubo.alternar(); return desenhar() }
    if (e.key === 'Escape' && nav.cancelar()) return e.stopImmediatePropagation() // o Esc larga o comando antes de tirar a seleção
    if (e.key !== 'Tab' || !sob.length || ehCampo(document.activeElement)) return
    e.preventDefault()
    vez = (vez + (e.shiftKey ? sob.length - 1 : 1)) % sob.length
    realcar(sob[vez])
  }
  window.addEventListener('keydown', aoTab, true)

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
  let gesto = null // o que o arrasto atual faz: 'ret', 'laco' ou nada
  function modoJanela(fn) { aoJanela = fn }
  function modoLivre(fn) { aoLivre = fn; laco2d.style.display = 'none' } // a rodinha segue navegando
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
    const naTela = () => { pontoDaTela.project(nav.camera); return pontoDaTela.z > 1 ? null : [(pontoDaTela.x + 1) / 2 * r.width + r.left, (1 - pontoDaTela.y) / 2 * r.height + r.top] } // atrás da câmera não conta
    const ids = []
    for (const [id, p] of pecas) {
      if (!p.visivel || p.cortada || (p.estilo && p.estilo.opacidade <= 0.02) || !caixaCorte.toca(p.caixa)) continue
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
      return nav.levar({ yaw: caminhar.yaw, pitch: caminhar.pitch })
    }
    if (nav.ocupada()) return
    if (!e.buttons && e.pointerType === 'mouse' && !corte && !aoTocarChao && !caminhar) {
      clearTimeout(espera)
      espera = setTimeout(() => { if (destruido) return; const rosto = alfineteSob(e) !== null; if (alfinetesVistos.size) desenho.domElement.style.cursor = rosto ? 'grab' : ''; sob = rosto ? [] : pecasSob(e).ids; sobEm = [e.clientX, e.clientY]; vez = 0; realcar(sob[0] ?? null) }, 40) // no repouso do mouse: o raio pesa em IFC grande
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
  const infoDe = (id) => (id ? { classe: pecas.get(id).classe, nome: pecas.get(id).nome } : null)
  const pecaEm = (e) => (realcada && Math.hypot(e.clientX - sobEm[0], e.clientY - sobEm[1]) < 3 ? realcada : pecasSob(e).ids[0] ?? null) // parado, a realçada (com Tab, a de trás)
  function escolher(e, mods) { const id = pecaEm(e); aoSelecionar(id, infoDe(id), mods) }
  // Dois cliques na peça (no toque, dois toques enquadram).
  desenho.domElement.addEventListener('dblclick', (e) => {
    if (!aoDuplo || toque || e.button !== 0 || e.ctrlKey || e.shiftKey || aoTocarChao || caminhar || corte || nav.ocupada()) return
    const id = pecaEm(e)
    if (id) aoDuplo(id, infoDe(id))
  })
  let toque = false // o último toque foi com o dedo
  let esperaToque = null // { id, onde, fazer }
  function largarGesto() { gesto = null; olhar = null; quadro2d.hidden = true; laco2d.style.display = 'none' }
  desenho.domElement.addEventListener('pointercancel', () => { largarGesto(); inicio = null })
  desenho.domElement.addEventListener('pointerdown', (e) => {
    clearTimeout(espera)
    toque = e.pointerType === 'touch'
    if (esperaToque) { // toque logo depois de outro: no mesmo lugar é o duplo (enquadra); longe, vale o primeiro
      const { id, onde, fazer } = esperaToque
      clearTimeout(id); esperaToque = null
      if (Math.hypot(e.clientX - onde[0], e.clientY - onde[1]) >= 30) fazer()
    }
    if (nav.ocupada()) { largarGesto(); inicio = null; return } // a câmera está com o gesto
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
    if (e.button === 1 || (e.pointerType === 'touch' && !caminhar && !nav.toqueLimpo)) return // rodinha; toque longo ou duplo
    const livreParaEscolher = !aoTocarChao && !caminhar && !corte
    if (e.button === 2) {
      if (livreParaEscolher && aoMenu) { const id = pecaEm(e), r = pai.getBoundingClientRect(); aoMenu(id, infoDe(id), { x: e.clientX - r.left, y: e.clientY - r.top }) }
      return
    }
    if (livreParaEscolher) {
      if (e.pointerType !== 'touch') return escolher(e, mods)
      const fazer = () => { esperaToque = null; if (!destruido) escolher(e, mods) } // espera para ver se vem o toque duplo
      esperaToque = { id: setTimeout(fazer, 330), onde: [e.clientX, e.clientY], fazer }
      return
    }
    mirar(e)
    if (aoTocarChao) {
      if (tocarNoModelo) { const { ponto, id } = lugarEm(e); aoTocarChao(ponto, id); return }
      const ponto = raio.ray.intersectPlane(planoChao, new THREE.Vector3())
      if (ponto) aoTocarChao({ x: ponto.x, y: ponto.y, z: ponto.z }, null)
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
    const pos = new THREE.Vector3(...nav.estado.pos)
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
    nav.levar({ pos: pos.toArray() })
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
    caminhar.yaw = nav.estado.yaw
    caminhar.pitch = 0
    nav.levar({ pos: [ponto.x, ponto.y + OLHOS, ponto.z], yaw: caminhar.yaw, pitch: 0, dist: 5 })
    caminhar.aoMudar?.('andando')
  }
  function modoCaminhar(ligar, aoMudar, sair) {
    if (ligar && !caminhar) {
      nav.cancelar()
      caminhar = { esperando: true, aoMudar, sair, antes: nav.estado, orto: nav.ortogonal }
      nav.emPerspectiva()
      limparRealce()
      window.addEventListener('keydown', aoTeclar)
      window.addEventListener('keyup', aoTeclar)
      aoMudar?.('esperando')
    } else if (!ligar && caminhar) {
      cancelAnimationFrame(caminhar.quadro)
      const { antes, orto } = caminhar
      caminhar = null
      teclas.clear()
      window.removeEventListener('keydown', aoTeclar)
      window.removeEventListener('keyup', aoTeclar)
      nav.levar(antes)
      if (orto) nav.comandos.projecao()
    }
  }

  // ── Corte (trim): a peça é desenhada recortada em partes, cada uma com a sua cor ──
  // lista: [{ id (peça inteira), eixo: 'x'|'y'|'z', em: [posições 0 a 1], partes: [ids das partes] }]
  const malhasCortadas = []
  const vetorDo = (eixo, sinal) => new THREE.Vector3(eixo === 'x' ? sinal : 0, eixo === 'y' ? sinal : 0, eixo === 'z' ? sinal : 0)
  function cortes(lista) {
    for (const [id, p] of [...pecas]) {
      if (p.malhas) { for (const m of p.malhas) m.removeFromParent(); p.mat.dispose(); p.matLinha.dispose(); pecas.delete(id); if (selecionado === id) selecionado = null }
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
        const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, clippingPlanes: planos, wireframe: Boolean(emLinhaDe(idParte)), flatShading: semNormais, ...ATRAS_DA_LINHA })
        const matLinha = new THREE.LineBasicMaterial({ clippingPlanes: planos, transparent: true, depthWrite: false })
        const malhas = inteira.partes.map((pedaco) => {
          const m = new THREE.Mesh(formas[pedaco.forma].g, mat)
          m.matrixAutoUpdate = false
          m.matrix.copy(pedaco.matriz)
          m.userData.id = idParte
          if (!contornos.has(m.geometry)) contornos.set(m.geometry, new THREE.EdgesGeometry(m.geometry, 20))
          const l = new THREE.LineSegments(contornos.get(m.geometry), matLinha)
          l.layers.set(CAMADA_LINHAS)
          m.add(l)
          cena.add(m)
          malhasCortadas.push(m)
          return m
        })
        const caixaParte = inteira.caixa.clone()
        for (const k of ['x', 'y', 'z']) { caixaParte.min[k] = real(k, g[k][0]); caixaParte.max[k] = real(k, g[k][1]) }
        pecas.set(idParte, { malhas, mat, matLinha, caixa: caixaParte, visivel: inteira.visivel, estilo: null, classe: inteira.classe, nome: inteira.nome, corBase: CORES_PARTES[i % CORES_PARTES.length], linha: Boolean(emLinhaDe(idParte)) })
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
  const plano = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: fundoAtual().apoio, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthTest: false }))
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
  let tocarNoModelo = false
  // fn(ponto, id) no próximo toque; noModelo: em qualquer lugar (lugarEm), não só no chão
  function escolherNoChao(fn, { noModelo = false } = {}) { aoTocarChao = fn; tocarNoModelo = noModelo }

  // Alfinetes do carômetro (22/12): foto ou iniciais num círculo da cor da pessoa, com o nome embaixo; sempre à vista
  // (por cima das peças). De longe são pequenos e sem o nome, para não poluir o 3D (pedido do dono, 29/12); crescem ao
  // aproximar (tamanhoDoRosto). lista: [{ id, x, y, z, cor, texto, nome, foto }].
  const grupoAlfinetes = new THREE.Group()
  grupoAlfinetes.renderOrder = 10
  cena.add(grupoAlfinetes)
  const alfinetesVistos = new Map() // id → { chave, sprite }
  const ALTO = 168 / 128, PONTA = 36 / 168 // proporção do desenho; a ponta que aponta o lugar fica nesta altura dele
  function desenharAlfinete(a, aoCarregar) {
    const tela = document.createElement('canvas')
    tela.width = 128; tela.height = 168
    const c = tela.getContext('2d')
    const circulo = (r = 56) => { c.beginPath(); c.arc(64, 60, r, 0, Math.PI * 2) }
    const fundo = () => {
      c.clearRect(0, 0, 128, 168)
      c.beginPath(); c.moveTo(48, 108); c.lineTo(64, 132); c.lineTo(80, 108); c.fillStyle = a.cor; c.fill() // a ponta aponta o lugar
      circulo(); c.fillStyle = a.cor; c.fill() // a borda: a situação da pessoa
      circulo(46); c.fillStyle = '#0D1A13'; c.fill()
      c.font = 'bold 22px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'
      c.lineWidth = 5; c.strokeStyle = '#08120C'; c.strokeText(a.nome, 64, 152); c.fillStyle = '#FFFFFF'; c.fillText(a.nome, 64, 152)
    }
    fundo()
    c.font = 'bold 42px system-ui, sans-serif'; c.fillStyle = a.fundo ?? a.cor; c.fillText(a.texto, 64, 62)
    const textura = new THREE.CanvasTexture(tela)
    textura.colorSpace = THREE.SRGBColorSpace
    if (a.foto) { // a foto entra quando carregar; sem foto (ou se não carregar), ficam as iniciais
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => {
        if (destruido) return
        fundo(); c.save(); circulo(44); c.clip()
        const q = quadradoDoRosto(img.width, img.height)
        c.drawImage(img, q.x, q.y, q.lado, q.lado, 20, 16, 88, 88)
        c.restore(); textura.needsUpdate = true; aoCarregar()
      }
      img.src = a.foto
    }
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: textura, depthTest: false, transparent: true, sizeAttenuation: false }))
    sprite.renderOrder = 10
    return sprite
  }
  function alfinetes(lista) {
    const vistos = new Set()
    for (const a of lista) {
      vistos.add(a.id)
      const chave = `${a.cor}|${a.fundo ?? ''}|${a.texto}|${a.nome}|${a.foto ?? ''}`
      let atual = alfinetesVistos.get(a.id)
      if (!atual || atual.chave !== chave) {
        if (atual) { grupoAlfinetes.remove(atual.sprite); atual.sprite.material.map.dispose(); atual.sprite.material.dispose() }
        atual = { chave, sprite: desenharAlfinete(a, desenhar) }
        alfinetesVistos.set(a.id, atual)
        grupoAlfinetes.add(atual.sprite)
      }
      const lugar = pontoNaObra(a)
      atual.junto = lugar.junto
      atual.sprite.position.copy(lugar.ponto) // o marcado fora do desenho (antes de 29/12) também vem para ele
    }
    for (const [id, o] of alfinetesVistos) if (!vistos.has(id)) { grupoAlfinetes.remove(o.sprite); o.sprite.material.map.dispose(); o.sprite.material.dispose(); alfinetesVistos.delete(id) }
    desenhar()
  }
  // Antes de cada desenho: o tamanho certo em pixels e os que ficariam por cima um do outro, afastados (só o desenho
  // anda; a posição no modelo é a mesma). Guarda onde cada rosto ficou, para achar o que está debaixo do dedo.
  const fios = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: fundoAtual().apoio, depthTest: false, transparent: true, opacity: 0.8 }))
  fios.renderOrder = 9; fios.frustumCulled = false; fios.visible = false
  cena.add(fios) // do rosto afastado até o lugar verdadeiro dele
  let rostosNaTela = [] // [{ id, x, y, raio }] centro do rosto, em pixels do quadro
  function arrumarAlfinetes() {
    rostosNaTela = []
    fios.visible = false
    if (!alfinetesVistos.size) return
    const w = desenho.domElement.clientWidth, h = desenho.domElement.clientHeight
    if (!w || !h) return
    const cam = nav.camera, k = nav.ortogonal ? (cam.top - cam.bottom) / h : (2 * Math.tan((cam.fov * Math.PI) / 360)) / h
    const pontos = []
    for (const [id, { sprite, junto }] of alfinetesVistos) {
      pontoDaTela.copy(sprite.position).project(cam)
      // atrás da câmera, não; nem num andar escondido (o rosto ficaria solto, fora do desenho)
      sprite.visible = pontoDaTela.z <= 1 && (!junto.length || junto.some((x) => pecas.get(x)?.visivel))
      if (sprite.visible) pontos.push({ id, z: pontoDaTela.z, x: ((pontoDaTela.x + 1) / 2) * w, y: ((1 - pontoDaTela.y) / 2) * h })
    }
    if (!pontos.length) return
    // um tamanho só para todos, pela distância média deles
    const olho = cam.getWorldDirection(new THREE.Vector3())
    const longe = nav.ortogonal ? 1 : pontos.reduce((s, { id }) => s + pontoDaTela.copy(alfinetesVistos.get(id).sprite.position).sub(cam.position).dot(olho), 0) / pontos.length
    const rosto = tamanhoDoRosto(k * longe), comNome = rosto >= ROSTO_COM_NOME
    const alto = comNome ? ALTO : ALTO * (1 - PONTA), ponta = comNome ? PONTA : 0 // sem o nome, o desenho acaba na ponta
    const fora = afastarRostos(pontos, rosto, rosto * alto, { w, h, acima: rosto * alto * (1 - ponta) })
    const linhas = []
    for (const { id, x, y, z } of pontos) {
      const { sprite } = alfinetesVistos.get(id), { dx, dy } = fora[id]
      sprite.scale.set(rosto * k, rosto * alto * k, 1)
      sprite.center.set(0.5 - dx / rosto, ponta + dy / (rosto * alto))
      sprite.material.map.repeat.y = comNome ? 1 : 1 - PONTA
      sprite.material.map.offset.y = comNome ? 0 : PONTA
      if (dx || dy) linhas.push(sprite.position, new THREE.Vector3(((x + dx) / w) * 2 - 1, 1 - ((y + dy) / h) * 2, z).unproject(cam))
      rostosNaTela.push({ id, x: x + dx, y: y + dy - (72 / 128) * rosto, raio: Math.max(18, rosto / 2) }) // o centro do círculo fica 72 px (de 128) acima da ponta
    }
    if (linhas.length) { fios.geometry.dispose(); fios.geometry = new THREE.BufferGeometry().setFromPoints(linhas); fios.visible = true }
  }
  let aoApertarRosto = null
  // fn(id, evento) quando se aperta num rosto: quem chama cuida do arrasto e do clique; a câmera e a seleção não veem o gesto.
  function modoRostos(fn) { aoApertarRosto = fn; if (!fn) desenho.domElement.style.cursor = '' }
  function alfineteSob(e) {
    if (!aoApertarRosto || aoTocarChao || corte || caminhar) return null
    const r = desenho.domElement.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
    const longe = (p) => Math.hypot(p.x - x, p.y - y)
    return rostosNaTela.filter((p) => longe(p) <= p.raio).sort((a, b) => longe(a) - longe(b))[0]?.id ?? null // pequeno, o dedo pega um pouco em volta
  }
  pai.addEventListener('pointerdown', (e) => {
    if (e.target !== desenho.domElement || e.button !== 0 || nav.ferramenta) return
    const id = alfineteSob(e)
    if (id === null) return
    e.stopPropagation(); e.preventDefault()
    limparRealce(); inicio = null
    aoApertarRosto(id, e)
  }, true)
  // O ponto das peças mais próximo de p, na face mesmo (a caixa só serve para descartar as longe). O terreno não conta.
  // → { ponto: Vector3, id } | null
  const tri = new THREE.Triangle(), pertoTmp = new THREE.Vector3()
  function maisPertoDaObra(p, vale = () => true) {
    const fila = []
    for (const [id, x] of pecas) if (x.partes && x.classe !== 'IFCSITE' && vale(id, x)) fila.push([x.caixa.distanceToPoint(p), id, x])
    fila.sort((a, b) => a[0] - b[0])
    let menor = Infinity, melhor = null
    for (const [d, id, x] of fila) {
      if (d >= menor) break
      for (const { forma, matriz } of x.partes) {
        const { index: { array: idx }, attributes: { position } } = formas[forma].g
        for (let i = 0; i < idx.length; i += 3) {
          tri.setFromAttributeAndIndices(position, idx[i], idx[i + 1], idx[i + 2])
          for (const v of [tri.a, tri.b, tri.c]) v.applyMatrix4(matriz)
          const dt = tri.closestPointToPoint(p, pertoTmp).distanceTo(p)
          if (dt < menor) { menor = dt; melhor = { ponto: pertoTmp.clone(), id } }
        }
      }
    }
    return melhor
  }
  const naObra = new Map() // 'x|y|z' guardado → { ponto na obra, ids das peças junto dele } (a conta é feita uma vez)
  function pontoNaObra({ x, y, z }) {
    const chave = `${x}|${y}|${z}`
    if (!naObra.has(chave)) {
      const ponto = maisPertoDaObra(new THREE.Vector3(x, y, z))?.ponto ?? new THREE.Vector3(x, y, z)
      naObra.set(chave, { ponto, junto: [...pecas].filter(([, p]) => p.partes && p.caixa.distanceToPoint(ponto) < 0.3).map(([id]) => id) })
    }
    return naObra.get(chave)
  }
  // O lugar debaixo do dedo, para pôr um rosto: a peça à vista; fora delas, o ponto mais próximo das que estão à vista
  // (o rosto fica sempre no desenho, pedido do dono). → { ponto, id }
  function lugarEm(e) {
    const { ids, ponto } = pecasSob(e)
    if (ponto) return { ponto: { x: ponto.x, y: ponto.y, z: ponto.z }, id: ids[0] ?? null }
    const [x, y, z] = pontoSolto(raio.ray.origin.toArray(), raio.ray.direction.toArray(), nav.camera.getWorldDirection(new THREE.Vector3()).toArray(), { centro: centroModelo.toArray(), tamanho: tamanhoModelo, chaoY })
    const perto = maisPertoDaObra(new THREE.Vector3(x, y, z), (_, p) => p.visivel && !(p.estilo?.opacidade <= 0.02) && caixaCorte.toca(p.caixa))
    return { ponto: perto ? { x: perto.ponto.x, y: perto.ponto.y, z: perto.ponto.z } : { x, y, z }, id: perto?.id ?? null }
  }
  const centroDe = (id) => { const c = pecas.get(id)?.caixa; if (!c) return null; const v = c.getCenter(new THREE.Vector3()); return { x: v.x, y: v.y, z: v.z, topo: c.max.y } }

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

  // Desenha uma vez, com uma câmera própria olhando para a caixa, em fundo claro, e devolve a imagem.
  function fotografar(caixa, direcao, folga) {
    limparRealce()
    const camera = new THREE.PerspectiveCamera(45, pai.clientWidth / (pai.clientHeight || 1))
    const centro = caixa.getCenter(new THREE.Vector3())
    const raioCaixa = Math.max(caixa.getSize(new THREE.Vector3()).length() / 2, 0.5)
    const dist = (raioCaixa / Math.sin((camera.fov * Math.PI) / 360)) * folga
    camera.position.copy(centro).add(direcao.clone().normalize().multiplyScalar(dist))
    camera.near = Math.max(0.05, dist / 500); camera.far = dist * 50
    camera.updateProjectionMatrix()
    camera.lookAt(centro)
    const fundo = cena.background
    cena.background = new THREE.Color('#F4F6F5') // fundo claro: o relatório é impresso em papel branco
    desenho.autoClear = true
    const eraFantasma = fantasma
    if (eraFantasma) porFantasma(false) // a foto do relatório não muda com a aba aberta
    semGrades(() => desenho.render(cena, camera)) // a foto sai sem a caixa de corte
    if (eraFantasma) porFantasma(true)
    const imagem = desenho.domElement.toDataURL('image/jpeg', 0.85)
    cena.background = fundo
    return imagem
  }

  // Foto da peça para o relatório: enquadra a peça (com um pouco do entorno).
  function foto(id) {
    if (!pecas.has(id)) return null
    const anterior = selecionado
    emFoto = true
    selecionar(id)
    aplicar(id)
    const imagem = fotografar(pecas.get(id).caixa, new THREE.Vector3(1, 0.8, 1.2), 2.6)
    emFoto = false
    aplicar(id)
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

  // Peças de um grupo que cruzam as do outro (incompatibilidades.js), aos pedaços para a tela não travar.
  // → { lista: [{ a, b, ponto, classeA, nomeA, classeB, nomeB }], longe }; null se o 3D foi fechado no meio.
  async function cruzamentos(noA, noB, folga, aoAndar) {
    const doGrupo = (vale) => [...pecas].filter(([id, p]) => p.partes && p.classe !== 'IFCSITE' && vale(id)).map(([id, p]) => ({
      id, caixa: { min: p.caixa.min.toArray(), max: p.caixa.max.toArray() },
      malha: () => p.partes.map((x) => ({ pos: formas[x.forma].g.attributes.position.array, idx: formas[x.forma].g.index.array, matriz: x.matriz.elements })),
    }))
    const busca = procurar(doGrupo(noA), doGrupo(noB), { folga })
    for (;;) {
      const ate = performance.now() + 30
      let passo
      do passo = busca.next(); while (!passo.done && performance.now() < ate)
      if (passo.done) return { ...passo.value, lista: passo.value.lista.map((x) => ({ ...x, classeA: pecas.get(x.a).classe, nomeA: pecas.get(x.a).nome, classeB: pecas.get(x.b).classe, nomeB: pecas.get(x.b).nome })) }
      aoAndar(passo.value)
      await new Promise((r) => { setTimeout(r) })
      if (destruido) return null
    }
  }
  // Leva a câmera para perto de um ponto, sem mudar de onde se olha.
  function focarEm([x, y, z], raioM = 2) {
    if (!caminhar) nav.enquadrar(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(raioM, raioM, raioM)), nav.estado)
  }

  // ── Realidade aumentada (pedido do dono, 30/12): na câmera vai o que está à vista no 3D ──
  const seVe = (p) => p.visivel && !(p.estilo?.opacidade <= 0.02)
  const caixaDaCamera = () => { const c = new THREE.Box3(); for (const p of pecas.values()) if (seVe(p) && !p.cortada) c.union(p.caixa); return c.isEmpty() ? caixaModelo.clone() : c }
  const baseDaCamera = () => { const c = caixaDaCamera(), m = c.getCenter(new THREE.Vector3()); return [m.x, c.min.y, m.z] } // o meio, no pé do que aparece
  // A quina da peça tocada mais perto do ponto (até 50 cm): o dedo erra, a quina não.
  function cantoPerto({ x, y, z }, id) {
    const ponto = new THREE.Vector3(x, y, z), melhor = ponto.clone(), v = new THREE.Vector3()
    let menor = 0.5
    const p = pecas.get(id)
    for (const { g, matriz } of p?.malhas ? [] : (p?.partes ?? []).map((q) => ({ g: formas[q.forma].g, matriz: q.matriz }))) {
      for (let i = 0; i < g.attributes.position.count; i++) {
        const d = v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(matriz).distanceTo(ponto)
        if (d < menor) { menor = d; melhor.copy(v) }
      }
    }
    return melhor.toArray()
  }
  const pontosMarcados = []
  function marcarPontos(lista) {
    for (const s of pontosMarcados) { cena.remove(s); s.material.map.dispose(); s.material.dispose() }
    pontosMarcados.length = 0
    lista.forEach((p, i) => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 64
      const x = c.getContext('2d')
      x.fillStyle = '#FF3B3B'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill()
      x.fillStyle = '#FFFFFF'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), 32, 34)
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, sizeAttenuation: false }))
      s.scale.setScalar(0.05); s.position.fromArray(p); s.renderOrder = 10
      cena.add(s); pontosMarcados.push(s)
    })
    desenhar()
  }
  function transparencia(ligar) {
    matSolido.transparent = ligar; matSolido.opacity = ligar ? 0.45 : 1; matSolido.needsUpdate = true
    for (const [id, p] of pecas) if (p.malhas) { aplicar(id); if (ligar) { p.mat.transparent = true; p.mat.opacity = 0.45; p.mat.needsUpdate = true } }
    desenhar()
  }
  function coresDoProjeto(ligar) { semPintura = ligar; for (const id of pecas.keys()) aplicar(id) }
  async function realidadeAumentada({ raiz, escala, doProjeto, pontos, aoMudar, aoSair }) {
    limparRealce()
    const recortados = () => [...pecas.values()].filter((p) => p.malhas).flatMap((p) => [p.mat, p.matLinha])
    const eraFantasma = fantasma
    const voltar = () => { naCamera = null; if (destruido) return; coresDoProjeto(false); if (eraFantasma) porFantasma(true); transparencia(false); ajustarTamanho() }
    naCamera = { sair() {} }
    const r = await iniciarRealidade({
      desenho, cena, raiz, base: baseDaCamera(), pontos, escala, aoMudar, recortados, planosDaCaixa: () => caixaCorte.planos(),
      moveis: [solido, vidro, ...malhasCortadas, ...(grades ? [grades.linhas] : [])],
      aoSair() { voltar(); if (!destruido) aoSair() },
    }).catch((e) => { voltar(); throw e })
    if (doProjeto && naCamera && !destruido) { if (eraFantasma) porFantasma(false); coresDoProjeto(true) }
    if (destruido) r.sair()
    naCamera = r
    return r
  }
  const pedacosAVista = (doProjeto) => [...pecas.values()].filter((p) => p.partes && seVe(p)).flatMap((p) => p.partes.map((x) => {
    const estilo = doProjeto ? null : p.estilo
    const opacidade = estilo ? estilo.opacidade : x.vidro ? 0.55 : 1
    return { g: formas[x.forma].g, matriz: x.matriz, cor: estilo ? corDoTexto(estilo.cor) : x.cor, opacidade: opacidade >= SOLIDO_A_PARTIR ? 1 : OPACIDADE_VIDRO }
  }))
  // A peça cortada vai inteira para o iPhone: o arquivo da Apple não tem plano de corte.
  const usdz = (escala, doProjeto) => gerarUsdz(pedacosAVista(doProjeto).map(({ g, ...p }) => ({ ...p, pos: g.attributes.position.array, idx: g.index.array })), baseDaCamera(), escala)

  ajustarTamanho()
  enquadrar(null, undefined, { duracao: 0, guardarAntes: false })
  montarContornos()

  // A versão leve de um dos arquivos (para o computador gravar e o celular abrir): só as formas e os pedaços dele.
  function versaoLeve(prefixo) {
    const local = new Map()
    const formasL = []
    const pecasL = []
    for (const [id, p] of pecas) {
      if (!id.startsWith(`${prefixo}#`)) continue
      pecasL.push({ id, classe: p.classe, nome: p.nome, partes: p.partes.map((x) => {
        if (!local.has(x.forma)) { const g = formas[x.forma].g; local.set(x.forma, formasL.length); formasL.push({ pos: g.attributes.position.array, idx: g.index.array }) }
        return { forma: local.get(x.forma), matriz: x.matriz.elements, cor: x.corIfc, vidro: x.vidroIfc }
      }) })
    }
    return pecasL.length ? codificarMalha({ formas: formasL, pecas: pecasL }) : null
  }

  return {
    versaoLeve,
    cruzamentos,
    focarEm,
    realidadeAumentada,
    usdz,
    triangulosAVista: () => pedacosAVista().reduce((n, p) => n + p.g.index.count / 3, 0),
    tamanhoAVista: () => caixaDaCamera().getSize(new THREE.Vector3()).toArray(),
    cantoPerto,
    marcarPontos,
    transparencia,
    alfinetes,
    modoRostos,
    lugarEm,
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
    navegar,
    modoCaminhar,
    teclaCaminhar: tecla,
    modoGrades,
    modoFantasma,
    destruir() {
      destruido = true
      naCamera?.sair()
      modoCaminhar(false)
      clearTimeout(espera); clearTimeout(esperaMontagem)
      window.removeEventListener('keydown', aoTab, true)
      if (esperaToque) clearTimeout(esperaToque.id)
      cancelAnimationFrame(quadro)
      observador.disconnect()
      cubo.destruir(); caixaCorte.destruir(); nav.destruir()
      solido.dispose(); vidro.dispose(); matSolido.dispose(); matVidro.dispose()
      for (const p of pecas.values()) if (p.mat) { p.mat.dispose(); p.matLinha.dispose() }
      for (const f of formas) f.g.dispose()
      plano.geometry.dispose(); plano.material.dispose(); fios.geometry.dispose(); fios.material.dispose()
      grupoCanteiro.traverse((o) => o.geometry?.dispose()); for (const m of matDe.values()) m.dispose()
      if (grade) { grade.geometry.dispose(); grade.material.dispose() }
      if (grades) { grades.linhas.geometry.dispose(); grades.linhas.material.dispose() }
      desenho.dispose()
      desenho.domElement.remove()
      quadro2d.remove(); laco2d.remove()
      matRealce.dispose(); for (const c of contornos.values()) c.dispose()
    },
  }
}
