// Caixa de corte (Section Box do Revit): seis planos em volta do modelo ou da seleção, com uma seta em
// cada face para arrastar. Os planos valem para a cena do modelo; as setas vão na cena de cima, sem corte.
import * as THREE from 'three'

export function criarCaixaDeCorte({ dom, nav, desenhar }) {
  const planos = [0, 1, 2].flatMap((k) => [1, -1].map((s) => new THREE.Plane(new THREE.Vector3().setComponent(k, s), 0))) // min e max de x, y, z
  let caixa = null
  const grupo = new THREE.Group()
  grupo.visible = false
  nav.sobre.add(grupo)
  const moldura = new THREE.Box3Helper(new THREE.Box3(), '#00D1FF')
  grupo.add(moldura)
  const cone = new THREE.ConeGeometry(0.5, 1.1, 18).translate(0, 1.1, 0), haste = new THREE.CylinderGeometry(0.16, 0.16, 1, 10).translate(0, 0.3, 0)
  const cor = new THREE.MeshBasicMaterial({ color: '#00D1FF' }), corAcesa = new THREE.MeshBasicMaterial({ color: '#FFFFFF' })
  const setas = planos.map((pl, i) => {
    const g = new THREE.Group()
    g.add(new THREE.Mesh(cone, cor), new THREE.Mesh(haste, cor))
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pl.normal.clone().negate()) // para fora da caixa
    g.userData = { k: i >> 1, lado: i % 2 ? 'max' : 'min' }
    grupo.add(g)
    return g
  })
  function atualizar() {
    planos.forEach((pl, i) => { const k = i >> 1; pl.constant = i % 2 ? caixa.max.getComponent(k) : -caixa.min.getComponent(k) })
    moldura.box.copy(caixa)
    const centro = caixa.getCenter(new THREE.Vector3())
    for (const s of setas) s.position.copy(centro).setComponent(s.userData.k, caixa[s.userData.lado].getComponent(s.userData.k))
    desenhar()
  }
  const raio = new THREE.Raycaster()
  function mirar(e) {
    const r = dom.getBoundingClientRect()
    raio.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), nav.camera)
  }
  function setaSob(e) {
    if (!caixa) return null
    mirar(e)
    return raio.intersectObjects(setas, true)[0]?.object.parent ?? null
  }
  // Onde o raio do mouse passa mais perto do eixo da seta: a posição ao longo do eixo.
  function aoLongo(s, e) {
    mirar(e)
    const eixo = new THREE.Vector3().setComponent(s.userData.k, 1), { origin, direction } = raio.ray
    const w = s.position.clone().sub(origin), b = eixo.dot(direction), div = 1 - b * b
    return div < 1e-3 ? null : s.position.getComponent(s.userData.k) + (b * direction.dot(w) - eixo.dot(w)) / div // olhando de ponta não dá para arrastar
  }
  let puxando = null, acesa = null
  function acender(s) {
    if (s === acesa) return
    for (const [g, m] of [[acesa, cor], [s, corAcesa]]) g?.children.forEach((x) => { x.material = m })
    acesa = s
    dom.style.cursor = s ? 'grab' : ''
    desenhar()
  }
  function apertar(e) {
    if (!caixa || e.target !== dom || e.button !== 0 || puxando || nav.ferramenta) return
    const s = setaSob(e)
    if (!s) return
    const ini = aoLongo(s, e)
    if (ini === null) return
    e.stopImmediatePropagation() // nem seleciona nem gira
    puxando = { s, id: e.pointerId, folga: s.position.getComponent(s.userData.k) - ini }
    try { dom.setPointerCapture(e.pointerId) } catch { /* ponteiro já solto */ }
    acender(s)
  }
  function mover(e) {
    if (!puxando) { if (caixa && !e.buttons && e.target === dom && !nav.ferramenta) acender(setaSob(e)); return }
    if (e.pointerId !== puxando.id) return
    e.stopImmediatePropagation()
    const { k, lado } = puxando.s.userData
    const v = aoLongo(puxando.s, e)
    if (v === null) return
    const outro = caixa[lado === 'min' ? 'max' : 'min'].getComponent(k)
    caixa[lado].setComponent(k, lado === 'min' ? Math.min(v + puxando.folga, outro - 0.05) : Math.max(v + puxando.folga, outro + 0.05))
    atualizar()
  }
  function soltar(e) {
    if (puxando?.id !== e.pointerId) return
    puxando = null
    acender(null)
    e.stopImmediatePropagation()
  }
  const ouvintes = [['pointerdown', apertar], ['pointermove', mover], ['pointerup', soltar], ['pointercancel', soltar]]
  for (const [t, f] of ouvintes) window.addEventListener(t, f, true)

  return {
    setaSob,
    ligada: () => Boolean(caixa),
    ligar(b) { caixa = b.clone().expandByScalar(0.1); grupo.visible = true; atualizar() },
    desligar() { caixa = null; grupo.visible = false; puxando = null; acender(null); desenhar() },
    planos: () => (caixa ? planos : []),
    tem: (ponto) => !caixa || planos.every((pl) => pl.distanceToPoint(ponto) >= -1e-4),
    toca: (b) => !caixa || caixa.intersectsBox(b),
    recortar: (b) => (caixa ? b.clone().intersect(caixa) : b),
    antesDeDesenhar() { if (caixa) for (const s of setas) s.scale.setScalar(nav.metrosPorPixel(s.position) * 16) },
    destruir() {
      for (const [t, f] of ouvintes) window.removeEventListener(t, f, true)
      cone.dispose(); haste.dispose(); cor.dispose(); corAcesa.dispose(); moldura.geometry.dispose(); moldura.material.dispose()
    },
  }
}
