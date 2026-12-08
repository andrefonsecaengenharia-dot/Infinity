// Caminho crítico: folga total zero em dias úteis, pelas predecessoras.
import { caminhoCritico, diasUteisEntre } from '../src/lib/caminhoCritico.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// 07/12/2026 é segunda-feira.
conferir('sexta → segunda: nenhum dia útil no meio', diasUteisEntre('2026-12-11', '2026-12-14'), 0)
conferir('terça → segunda: qua, qui, sex', diasUteisEntre('2026-12-15', '2026-12-21'), 3)
conferir('começa antes de a anterior terminar: negativo', diasUteisEntre('2026-12-15', '2026-12-14') < 0, true)

// A → B → D (sem folga) e A → C → D (C termina 3 dias úteis antes de D começar); E solta.
const tarefas = [
  { uid: 'R', estrutura: '1', resumo: true, inicio: '2026-12-07', fim: '2026-12-18' },
  { uid: 'A', estrutura: '1.1', inicio: '2026-12-07', fim: '2026-12-11', predecessoras: [] },
  { uid: 'B', estrutura: '1.2', inicio: '2026-12-14', fim: '2026-12-18', predecessoras: ['A'] },
  { uid: 'C', estrutura: '3', inicio: '2026-12-14', fim: '2026-12-15', predecessoras: ['A'] },
  { uid: 'D', estrutura: '4', inicio: '2026-12-21', fim: '2026-12-24', predecessoras: ['B', 'C'] },
  { uid: 'E', estrutura: '5', inicio: '2026-12-14', fim: '2026-12-18', predecessoras: [] },
]
const r = caminhoCritico(tarefas)
conferir('críticas: A, B, D e o resumo delas', [...r.criticas].sort(), ['A', 'B', 'D', 'R'])
conferir('folga de C: 3 dias úteis; E: 4 até o fim da obra', [r.folga.C, r.folga.E], [3, 4])

// Vínculo no resumo vale para as tarefas dentro dele.
const r2 = caminhoCritico([
  { uid: 'G', estrutura: '1', resumo: true, inicio: '2026-12-07', fim: '2026-12-15' },
  { uid: 'F', estrutura: '1.1', inicio: '2026-12-07', fim: '2026-12-15' },
  { uid: 'H', estrutura: '2', inicio: '2026-12-16', fim: '2026-12-24', predecessoras: ['G'] },
])
conferir('a sucessora do resumo segura as filhas', [...r2.criticas].sort(), ['F', 'G', 'H'])

// Vínculo em círculo e tarefa sem data não travam a conta.
const r3 = caminhoCritico([
  { uid: 'X', inicio: '2026-12-07', fim: '2026-12-08', predecessoras: ['Y'] },
  { uid: 'Y', inicio: '2026-12-09', fim: '2026-12-10', predecessoras: ['X'] },
  { uid: 'Z', inicio: null, fim: null, predecessoras: ['X'] },
])
conferir('círculo não trava e devolve um resultado', r3.criticas instanceof Set, true)
conferir('sem tarefa nenhuma: nada crítico', caminhoCritico([]).criticas.size, 0)
conferir('avisa quando o cronograma não tem predecessoras', [r.semVinculos, caminhoCritico([{ uid: 'S', inicio: '2026-12-07', fim: '2026-12-08' }]).semVinculos], [false, true])

console.log(`${ok}/${tot} — caminho crítico`)
process.exit(ok === tot ? 0 : 1)
