// Versão leve do 3D: o que o computador grava o celular lê igual (com a posição a menos de 1 mm).
import { codificarMalha, decodificarMalha, ehMalhaLeve } from '../src/lib/malhaLeve.js'

let ok = 0, tot = 0
function conferir(nome, veio, esperado) {
  tot++
  if (JSON.stringify(veio) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${nome}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(veio)}`)
}

const laje = { pos: new Float32Array([0, 0, 0, 30, 0, 0, 30, 0.2, 12, 0, 0.2, 12]), idx: new Uint32Array([0, 1, 2, 0, 2, 3]) }
const ponto = { pos: new Float32Array([5, 5, 5]), idx: new Uint32Array([0, 0, 0]) } // caixa de tamanho zero
const muitos = 70000 // passa do Uint16: os índices vão em Uint32
const grande = { pos: new Float32Array(muitos * 3).map((_, i) => i % 7), idx: new Uint32Array([0, muitos - 1, 1]) }
const matriz = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10.5, -3, 2, 1]
const pecas = [
  { id: '#12', classe: 'IFCSLAB', nome: 'Laje L1 ção', partes: [{ forma: 0, matriz, cor: [1, 0.5, 0], vidro: false }, { forma: 1, matriz, cor: [0, 0, 1], vidro: true }] },
  { id: 'm2#7', classe: 'IFCWALL', nome: '', partes: [{ forma: 2, matriz, cor: [0.2, 0.2, 0.2], vidro: false }] },
]
const bytes = codificarMalha({ formas: [laje, ponto, grande], pecas })
const volta = decodificarMalha(bytes)
const erroMax = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0)

conferir('posições voltam a menos de 1 mm', erroMax(volta.formas[0].pos, laje.pos) < 0.001, true)
conferir('forma de tamanho zero volta no lugar', Array.from(volta.formas[1].pos), [5, 5, 5])
conferir('índices voltam iguais (Uint16 e Uint32)', [Array.from(volta.formas[0].idx), volta.formas[0].idx.constructor.name, volta.formas[2].idx[1], volta.formas[2].idx.constructor.name], [[0, 1, 2, 0, 2, 3], 'Uint16Array', muitos - 1, 'Uint32Array'])
conferir('peças: id, classe, nome com acento e vidro', volta.pecas.map((p) => [p.id, p.classe, p.nome, p.partes.map((x) => x.vidro)]), [['#12', 'IFCSLAB', 'Laje L1 ção', [false, true]], ['m2#7', 'IFCWALL', '', [false]]])
conferir('matriz e cor de cada pedaço', [volta.pecas[1].partes[0].matriz, volta.pecas[0].partes[0].cor.map((c) => Math.round(c * 100) / 100)], [matriz, [1, 0.5, 0]])
conferir('arquivo que não é do formato: null', [decodificarMalha(new TextEncoder().encode('ISO-10303-21;')), decodificarMalha(new Uint8Array(2))], [null, null])
// o que vem do aparelho pode começar fora do alinhamento de 4 bytes
const torto = new Uint8Array(bytes.length + 1); torto.set(bytes, 1)
conferir('lê também fora do alinhamento', decodificarMalha(torto.subarray(1)).pecas[0].nome, 'Laje L1 ção')
conferir('leve é menor que as formas cruas', bytes.length < (laje.pos.length + grande.pos.length) * 8, true)

conferir('confere o formato pelo começo', [ehMalhaLeve(bytes), ehMalhaLeve(new Uint8Array([1, 2, 3])), ehMalhaLeve(null)], [true, false, false])
console.log(`${ok}/${tot} — versão leve do 3D`)
process.exit(ok === tot ? 0 : 1)
