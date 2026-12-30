// Realidade aumentada: tamanho e lugar do modelo no mundo de verdade.
import * as THREE from 'three'
import { alinharPorDoisPontos, escalaDeMesa, giroParaQuemOlha, posicaoDoModelo, problemaDosPontos } from '../src/lib/realidadeAumentada.js'

let ok = 0, tot = 0
const arred = (v) => JSON.parse(JSON.stringify(v, (_, x) => (typeof x === 'number' ? Math.round(x * 1e4) / 1e4 + 0 : x)))
function conferir(nome, veio, esperado) {
  tot++
  if (JSON.stringify(arred(veio)) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${nome}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(arred(veio))}`)
}
// onde um ponto do modelo aparece, feito como o 3D faz
function aparece(p, lugar) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...posicaoDoModelo(lugar)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), lugar.giro ?? 0), new THREE.Vector3().setScalar(1 / (lugar.escala ?? 1)))
  return new THREE.Vector3(...p).applyMatrix4(m).toArray()
}

conferir('maquete que cabe na mesa: torre de 60 m, casa de 12 m, gigante', [escalaDeMesa([30, 60, 20]), escalaDeMesa([12, 9, 10]), escalaDeMesa([900, 5, 5])], [100, 20, 500])
conferir('a base cai no ponto marcado, em qualquer escala e giro', [1, 50].map((escala) => aparece([10, 2, -4], { base: [10, 2, -4], em: [1, 0.7, 3], giro: 0.8, escala })), [[1, 0.7, 3], [1, 0.7, 3]])
conferir('1:1: 3 m no modelo são 3 m na obra', aparece([3, 0, 0], { base: [0, 0, 0], em: [0, 0, 0] }), [3, 0, 0])
conferir('1:100: 3 m viram 3 cm', aparece([3, 0, 0], { base: [0, 0, 0], em: [0, 0, 0], escala: 100 }), [0.03, 0, 0])
conferir('subir 10 cm do modelo em 1:20', aparece([0, 0, 0], { base: [0, 0, 0], em: [0, 0, 0], escala: 20, sobe: 0.1 }), [0, 0.005, 0])
conferir('a frente vira para quem olha', aparece([0, 0, 1], { base: [0, 0, 0], em: [0, 0, 0], giro: giroParaQuemOlha([0, 0, 0], [5, 1.6, 0]) }), [1, 0, 0])

const m1 = [2, 2.88, 5], m2 = [8, 2.88, 1], obra = { base: [0, 0, 0], em: [4, -1.5, -7], giro: 2.1 }
const [r1, r2] = [aparece(m1, obra), aparece(m2, obra)]
const a = alinharPorDoisPontos(m1, m2, r1, r2)
conferir('dois pontos: os dois e qualquer outro caem no lugar certo', [aparece(m1, a.lugar), aparece(m2, a.lugar), aparece([20, 9, -3], a.lugar)], arred([r1, r2, aparece([20, 9, -3], obra)]))
conferir('sem diferença de medida', a.diferenca, 0)
conferir('marcou 12 cm além: avisa a diferença e o ponto 1 segue exato', (() => { const x = alinharPorDoisPontos([0, 0, 0], [4, 0, 0], [1, 0, 1], [1, 0, 5.12]); return [x.diferenca, aparece([0, 0, 0], x.lugar)] })(), [0.12, [1, 0, 1]])
conferir('o segundo ponto mais alto na obra não inclina o modelo', aparece([0, 3, 0], alinharPorDoisPontos([0, 0, 0], [4, 0, 0], [0, 0, 0], [4, 0.3, 0]).lugar), [0, 3, 0])
conferir('pontos perto demais: recusa, também um em cima do outro', [Boolean(problemaDosPontos([0, 0, 0], [0.3, 0, 0])), Boolean(problemaDosPontos([0, 0, 0], [0, 3, 0])), problemaDosPontos([0, 0, 0], [0, 0, 2]), Boolean(alinharPorDoisPontos(m1, m2, r1, r1).erro)], [true, true, null, true])

console.log(`${ok}/${tot} — realidade aumentada`)
process.exit(ok === tot ? 0 : 1)
