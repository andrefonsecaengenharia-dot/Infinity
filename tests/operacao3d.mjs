import assert from 'node:assert/strict'
import { VISTA_LIMPA, isolar, lerAtalho, novaSelecao, ocultar, pegaNaJanela, vistaAlterada } from '../src/lib/operacao3d.js'

let n = 0
const ok = (cond, msg) => { assert.ok(cond, msg); n++ }
const igual = (a, b, msg) => { assert.deepEqual(a, b, msg); n++ }

// Caixa de 10 a 20 na tela (sem profundidade).
const reta = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? 20 : 10, i & 2 ? 20 : 10])
ok(pegaNaJanela(reta, { x0: 5, y0: 5, x1: 25, y1: 25 }), 'janela em volta pega')
ok(pegaNaJanela(reta, { x0: 5, y0: 25, x1: 25, y1: 5 }), 'janela de baixo para cima também')
ok(!pegaNaJanela(reta, { x0: 5, y0: 5, x1: 15, y1: 25 }), 'janela que corta a peça não pega')
ok(pegaNaJanela(reta, { x0: 15, y0: 5, x1: 5, y1: 25 }), 'cruzamento que corta a peça pega')
ok(pegaNaJanela(reta, { x0: 16, y0: 14, x1: 14, y1: 16 }), 'cruzamento dentro da peça pega')
ok(!pegaNaJanela(reta, { x0: 9, y0: 5, x1: 5, y1: 25 }), 'cruzamento sem encostar não pega')
// Peça comprida na diagonal: o canto vazio do retângulo que a envolve não conta.
const diagonal = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const u = i & 1 ? 100 : 0, v = i & 2 ? 2 : 0; return [u + v, u - v] })
ok(!pegaNaJanela(diagonal, { x0: 100, y0: 0, x1: 80, y1: 20 }), 'diagonal: canto vazio não pega')
ok(pegaNaJanela(diagonal, { x0: 60, y0: 40, x1: 40, y1: 60 }), 'diagonal: no meio pega')

igual(novaSelecao(['a', 'b'], ['c']), ['c'], 'clique sozinho troca')
igual(novaSelecao(['a', 'b'], ['b', 'c'], { somar: true }), ['a', 'b', 'c'], 'Ctrl junta sem repetir')
igual(novaSelecao(['a', 'b'], ['b', 'c'], { tirar: true }), ['a'], 'Shift tira')
igual(novaSelecao(['a'], []), [], 'clique no vazio limpa')

igual(lerAtalho('', 'z'), { comando: null, antes: 'Z' }, 'guarda a primeira letra')
igual([lerAtalho('', 'g').comando, lerAtalho('H', 'g').comando], ['grupo', 'grupo'], 'G sozinho abre o grupo')
igual(lerAtalho('Z', 'f'), { comando: 'tudo', antes: '' }, 'ZF')
igual(lerAtalho('Z', 'p'), { comando: 'anterior', antes: '' }, 'ZP')
igual(lerAtalho('X', 'h'), { comando: null, antes: 'H' }, 'letra errada recomeça')
igual(lerAtalho('H', 'Shift'), { comando: null, antes: '' }, 'tecla que não é letra limpa')

igual(ocultar(ocultar(VISTA_LIMPA, ['a']), ['a', 'b']).ocultas, ['a', 'b'], 'ocultar soma')
ok(vistaAlterada(isolar(VISTA_LIMPA, ['a'])) && !vistaAlterada(VISTA_LIMPA), 'diz quando há algo escondido')
console.log(`${n}/${n} — operação do 3D como no Revit`)
