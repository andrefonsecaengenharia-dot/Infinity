// Cubo de vistas (26 posições: faces, arestas e vértices) e barra de navegação do 3D, como no Revit.
// No three, +Z é o sul do IFC: é de onde se vê a Frente.
import { anguloDe } from '../lib/navegacao3d.js'

const FACES = [ // nome, giro no CSS, para onde aponta, e o "direita" e o "cima" de quem olha a face
  ['Frente', '', [0, 0, 1], [1, 0, 0], [0, 1, 0]], ['Direita', 'rotateY(90deg)', [1, 0, 0], [0, 0, -1], [0, 1, 0]],
  ['Trás', 'rotateY(180deg)', [0, 0, -1], [-1, 0, 0], [0, 1, 0]], ['Esquerda', 'rotateY(-90deg)', [-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  ['Topo', 'rotateX(90deg)', [0, 1, 0], [1, 0, 0], [0, 0, -1]], ['Base', 'rotateX(-90deg)', [0, -1, 0], [1, 0, 0], [0, 0, 1]],
]
const nomeDa = (d) => FACES.filter(([, , f]) => f.some((v, i) => v && v === d[i])).map(([n]) => n.toLowerCase()).join(', ')
const ICONES = {
  tudo: 'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M8 8h8v8H8z',
  regiao: 'M3 3h11v11H3zM15 15l6 6',
  pan: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  orbita: 'M20 12a8 8 0 1 1-3-6.2M17 2v4h4',
  anterior: 'M9 7L4 12l5 5M4 12h11a5 5 0 0 1 5 5',
  casa: 'M3 11l9-8 9 8M6 9v11h12V9',
  projecao: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  fundo: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 3v18M15 4v16M18 6v12',
  corte: 'M3 8h13v13H3zM8 3h13v13M2 14h15',
}
const icone = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`

// op: { caixa() → Box3 a enquadrar, irParaCasa(), definirCasa(), corte: { ligada(), alternar() }, fundo: { branco(), alternar() } }
export function criarCuboDeVistas(pai, nav, op) {
  const botao = (classe, rotulo, fazer) => {
    const b = document.createElement('button')
    b.type = 'button'
    if (classe) b.className = classe
    b.title = rotulo
    b.setAttribute('aria-label', rotulo)
    b.addEventListener('click', fazer)
    return b
  }
  const cubo = document.createElement('div')
  cubo.className = 'o3d-cubo'
  const dado = document.createElement('div')
  dado.className = 'o3d-cubo-dado'
  let arrastou = false
  for (const [nome, giro, f, dir, cima] of FACES) {
    const face = document.createElement('div')
    face.style.transform = `${giro} translateZ(32px)`
    for (const lin of [1, 0, -1]) for (const col of [-1, 0, 1]) { // 3 × 3: o meio é a face; em volta, arestas e vértices
      const d = f.map((v, i) => v + dir[i] * col + cima[i] * lin)
      const b = botao('', `Vista ${nomeDa(d)}`, () => { if (!arrastou) nav.enquadrar(op.caixa(), anguloDe(d)) })
      b.dataset.vista = d.map((v) => v + 0).join()
      if (lin || col) b.tabIndex = -1; else b.textContent = nome
      face.appendChild(b)
    }
    dado.appendChild(face)
  }
  // A aresta aparece em duas faces e o vértice em três: acendem juntos.
  const acender = (e) => { const v = e.type === 'pointerover' ? e.target.dataset?.vista : null; for (const b of dado.querySelectorAll('button')) b.classList.toggle('aceso', b.dataset.vista === v) }
  dado.addEventListener('pointerover', acender)
  dado.addEventListener('pointerleave', acender)

  let soltarGiro = null
  dado.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    soltarGiro?.()
    let x = e.clientX, y = e.clientY
    const pivo = nav.pivo
    arrastou = false
    const mover = (ev) => {
      if (!arrastou && Math.hypot(ev.clientX - x, ev.clientY - y) < 4) return
      if (!arrastou) nav.guardar()
      arrastou = true
      nav.girarPelo(pivo, (ev.clientX - x) * 1.5, (ev.clientY - y) * 1.5)
      x = ev.clientX; y = ev.clientY
    }
    const soltar = () => { for (const [t, f] of [['pointermove', mover], ['pointerup', soltar], ['pointercancel', soltar]]) window.removeEventListener(t, f); soltarGiro = null }
    soltarGiro = soltar
    window.addEventListener('pointermove', mover); window.addEventListener('pointerup', soltar); window.addEventListener('pointercancel', soltar)
  })

  // Botão direito no cubo.
  const menu = document.createElement('div')
  menu.className = 'o3d-menu o3d-cubo-menu'
  menu.setAttribute('role', 'menu')
  const abrirMenu = (sim) => { menu.style.display = sim ? '' : 'none' }
  abrirMenu(false)
  const fechar = (e) => { if (!menu.contains(e.target)) abrirMenu(false) }
  const teclou = (e) => { if (e.key === 'Escape') abrirMenu(false) }
  window.addEventListener('pointerdown', fechar, true)
  window.addEventListener('keydown', teclou)
  const item = (rotulo, fazer) => {
    const b = botao('', rotulo, () => { abrirMenu(false); fazer() })
    b.setAttribute('role', 'menuitem')
    b.textContent = rotulo
    menu.appendChild(b)
    return b
  }
  item('Ir para a Home', op.irParaCasa)
  item('Definir vista atual como Home', op.definirCasa)
  const itemProjecao = item('Alternar perspectiva/ortogonal', nav.comandos.projecao)
  const itemFundo = item('Fundo preto', op.fundo.alternar)
  cubo.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); abrirMenu(true) })
  const casa = botao('o3d-cubo-casa', 'Vista inicial (Home)', op.irParaCasa)
  casa.innerHTML = icone(ICONES.casa)
  const fundo = botao('o3d-cubo-casa o3d-cubo-fundo', 'Fundo do 3D', op.fundo.alternar)
  fundo.innerHTML = icone(ICONES.fundo)
  cubo.append(casa, fundo, dado)

  const barra = document.createElement('div')
  barra.className = 'o3d-nav'
  barra.setAttribute('role', 'toolbar')
  barra.setAttribute('aria-label', 'Navegação do 3D')
  const b = {}
  for (const [id, rotulo, fazer] of [
    ['tudo', 'Caber tudo na tela (ZF)', nav.comandos.tudo], ['regiao', 'Zoom por região (ZR)', nav.comandos.regiao],
    ['pan', 'Mover (Pan)', nav.comandos.pan], ['orbita', 'Girar (Orbit)', nav.comandos.orbita],
    ['anterior', 'Vista anterior (ZP)', nav.comandos.anterior], ['casa', 'Vista inicial (Home)', op.irParaCasa],
    ['projecao', 'Perspectiva ou ortogonal', nav.comandos.projecao], ['corte', 'Caixa de corte', op.corte.alternar],
  ]) { b[id] = botao('', rotulo, fazer); b[id].innerHTML = icone(ICONES[id]); barra.appendChild(b[id]) }
  function atualizar() {
    for (const f of ['regiao', 'pan', 'orbita']) b[f].setAttribute('aria-pressed', nav.ferramenta === f)
    b.projecao.setAttribute('aria-pressed', nav.ortogonal)
    b.projecao.title = nav.ortogonal ? 'Ortogonal · trocar para perspectiva' : 'Perspectiva · trocar para ortogonal'
    itemProjecao.textContent = nav.ortogonal ? 'Alternar para perspectiva' : 'Alternar para ortogonal'
    fundo.title = op.fundo.branco() ? 'Fundo branco · trocar para preto' : 'Fundo preto · trocar para branco'
    fundo.setAttribute('aria-label', fundo.title)
    itemFundo.textContent = op.fundo.branco() ? 'Fundo preto' : 'Fundo branco'
    b.corte.setAttribute('aria-pressed', op.corte.ligada())
  }
  nav.avisos.add(atualizar)
  atualizar()
  pai.append(cubo, barra, menu)

  let aberto = true
  return {
    alternar() { aberto = !aberto }, // F8
    desenhar(escondido) {
      const sumir = escondido || !aberto
      cubo.style.display = barra.style.display = sumir ? 'none' : ''
      if (sumir) return abrirMenu(false)
      const m = nav.camera.matrixWorldInverse.elements
      // O CSS tem o Y para baixo: troca o sinal do que cruza com ele.
      dado.style.transform = `matrix3d(${m[0]},${-m[1]},${m[2]},0,${-m[4]},${m[5]},${-m[6]},0,${m[8]},${-m[9]},${m[10]},0,0,0,0,1)`
    },
    destruir() {
      soltarGiro?.()
      window.removeEventListener('pointerdown', fechar, true)
      window.removeEventListener('keydown', teclou)
      cubo.remove(); barra.remove(); menu.remove()
    },
  }
}
