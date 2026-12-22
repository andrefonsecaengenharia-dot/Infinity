// Carômetro: quem está onde na obra.
import { alfinetes, alocacoesValidas, alocar, corDoFuncionario, CORES_CAROMETRO, iniciais, pecasDoCarometro, resumoDoCarometro, tirarDoLugar, validarAlocacao } from '../src/lib/carometro.js'

let ok = 0, tot = 0
function conferir(nome, veio, esperado) {
  tot++
  if (JSON.stringify(veio) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${nome}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(veio)}`)
}

const funcs = [
  { id: 'f1', nome: 'João da Silva Souza', ativo: true },
  { id: 'f2', nome: 'Maria Pereira', ativo: true, foto: 'blob:x' },
  { id: 'f3', nome: 'Zé', ativo: true },
  { id: 'f4', nome: 'Antigo Fulano', ativo: false },
]
conferir('iniciais: primeiro e último nome, sem "da"', [iniciais('João da Silva Souza'), iniciais('Maria Pereira'), iniciais('Zé'), iniciais('  '), iniciais('ana de souza')], ['JS', 'MP', 'ZÉ', '?', 'AS'])
conferir('cor fica a mesma para o mesmo funcionário e é da paleta', [corDoFuncionario('f1') === corDoFuncionario('f1'), CORES_CAROMETRO.includes(corDoFuncionario('qualquer'))], [true, true])

conferir('validar: precisa de alguém e de um lugar', [
  validarAlocacao({ funcionarioIds: [] }, funcs),
  validarAlocacao({ funcionarioIds: ['f1'] }, funcs),
  validarAlocacao({ funcionarioIds: ['f4'], guids: ['g1'] }, funcs),
  validarAlocacao({ funcionarioIds: ['f1'], ponto: { x: 1, y: NaN, z: 0 } }, funcs),
  validarAlocacao({ funcionarioIds: ['f1'], guids: ['g1'] }, funcs),
  validarAlocacao({ funcionarioIds: ['f1'], ponto: { x: 1, y: 2, z: 3 } }, funcs),
], ['Escolha pelo menos um funcionário.', 'Escolha a região (peças no 3D) ou marque o ponto onde ele está.', 'Esse funcionário não está mais na obra.', 'Ponto inválido no 3D.', null, null])

let lista = alocar([], { funcionarioIds: ['f1', 'f2'], guids: ['g1', 'g2', 'g1'], atividade: ' Armação ' }, { hoje: '2026-12-22', por: 'Eng' })
conferir('alocar uma equipe: cada um com a região, sem peça repetida', lista.map((a) => [a.funcionarioId, a.guids, a.ponto, a.atividade, a.desde]), [['f1', ['g1', 'g2'], null, 'Armação', '2026-12-22'], ['f2', ['g1', 'g2'], null, 'Armação', '2026-12-22']])
lista = alocar(lista, { funcionarioIds: ['f1'], guids: ['g9'], ponto: { x: 5, y: 3, z: 1 } }, { hoje: '2026-12-23', por: 'Eng' })
conferir('alocar de novo troca o lugar (um lugar por pessoa)', [lista.length, lista.find((a) => a.funcionarioId === 'f1').guids, lista.find((a) => a.funcionarioId === 'f1').ponto], [2, ['g9'], { x: 5, y: 3, z: 1 }])
conferir('tirar do lugar', tirarDoLugar(lista, ['f2']).map((a) => a.funcionarioId), ['f1'])

const comAntigo = [...lista, { funcionarioId: 'f4', guids: ['g1'], ponto: null }]
const validas = alocacoesValidas(comAntigo, funcs)
conferir('quem saiu da obra some do carômetro', validas.map((a) => a.funcionarioId).sort(), ['f1', 'f2'])
const pecas = pecasDoCarometro(alocacoesValidas(alocar([], { funcionarioIds: ['f1', 'f2'], guids: ['g1'] }, { hoje: '', por: '' }), funcs))
conferir('peça de duas pessoas: cor da primeira e os dois nomes', [pecas.g1.cor, pecas.g1.nomes], [corDoFuncionario('f1'), ['João da Silva Souza', 'Maria Pereira']])

const centros = { g1: { x: 0, y: 0, z: 0, topo: 3 }, g2: { x: 4, y: 1, z: 2, topo: 6 } }
const al = alfinetes(alocacoesValidas(alocar([], { funcionarioIds: ['f2'], guids: ['g1', 'g2', 'sumiu'] }, { hoje: '', por: '' }), funcs), (g) => centros[g] ?? null)
conferir('alfinete sem ponto: no meio da região, no alto da peça mais alta', [al[0].x, al[0].y, al[0].z, al[0].texto, al[0].nome, al[0].foto], [2, 6, 1, 'MP', 'Maria', 'blob:x'])
const juntos = alfinetes(alocacoesValidas(alocar([], { funcionarioIds: ['f1', 'f2', 'f3'], ponto: { x: 10, y: 0, z: 0 } }, { hoje: '', por: '' }), funcs), () => null)
conferir('equipe no mesmo ponto: um alfinete para cada um, no ponto marcado', juntos.map((x) => [x.id, x.x]), [['f1', 10], ['f2', 10], ['f3', 10]])
conferir('região sem nenhuma peça no modelo e sem ponto: sem alfinete', alfinetes(alocacoesValidas(alocar([], { funcionarioIds: ['f1'], guids: ['sumiu'] }, { hoje: '', por: '' }), funcs), () => null).length, 0)

const res = resumoDoCarometro(alocacoesValidas(alocar(alocar([], { funcionarioIds: ['f1'], guids: ['g1', 'g2'] }, { hoje: '', por: '' }), { funcionarioIds: ['f2'], ponto: { x: 0, y: 0, z: 0 } }, { hoje: '', por: '' }), funcs), funcs, (g) => ({ g1: 'Térreo', g2: '1º Pavimento' })[g])
conferir('resumo: por andar, só ponto à parte e quem está sem lugar', [res.trabalhando, res.porAndar, res.semLugar.map((f) => f.id)], [2, [{ andar: 'Térreo', nomes: ['João da Silva Souza'] }, { andar: '1º Pavimento', nomes: ['João da Silva Souza'] }, { andar: 'Marcado só no ponto', nomes: ['Maria Pereira'] }], ['f3']])

console.log(`${ok}/${tot} — carômetro`)
process.exit(ok === tot ? 0 : 1)
