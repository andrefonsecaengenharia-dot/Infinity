// Cronograma montado a partir do texto de um PDF (tabela do Project impressa em PDF).
import { linhasDoPdf, montarCronogramaDoPdf, tarefaDaLinha } from '../src/lib/cronogramaPdf.js'
import { ligarTarefas, resumoDaLigacao } from '../src/lib/project.js'
import { lerIfc } from '../src/lib/ifc.js'
import { readFileSync } from 'node:fs'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// Uma linha como o Project imprime: Id, nome recuado, duração, início, término, %.
const linha = (y, id, recuo, nome, dur, ini, fim, pct) => [
  { s: String(id), x: 20, y, w: 10, h: 8 },
  { s: nome, x: 40 + recuo, y, w: nome.length * 4, h: 8 },
  { s: dur, x: 260, y, w: 30, h: 8 },
  { s: ini, x: 310, y, w: 50, h: 8 },
  { s: fim, x: 380, y, w: 50, h: 8 },
  ...(pct == null ? [] : [{ s: pct, x: 450, y, w: 20, h: 8 }]),
]
const cabecalho = [
  { s: 'Id', x: 20, y: 10, w: 8, h: 8 }, { s: 'Nome da tarefa', x: 40, y: 10, w: 60, h: 8 }, { s: 'Duração', x: 260, y: 10, w: 30, h: 8 },
  { s: 'Início', x: 310, y: 10, w: 25, h: 8 }, { s: 'Término', x: 380, y: 10, w: 30, h: 8 }, { s: '% concluída', x: 450, y: 10, w: 40, h: 8 },
]
const pagina1 = [
  ...cabecalho,
  ...linha(30, 1, 0, 'Estrutura', '40 dias', 'seg 31/08/26', 'sex 23/10/26', '75%'),
  ...linha(45, 2, 12, '2º Pavimento', '20 dias', 'seg 31/08/26', 'sex 25/09/26', '100%'),
  ...linha(60, 3, 24, 'Lajes', '7 dias', 'seg 14/09/26', 'ter 22/09/26', '100%'),
  ...linha(75, 4, 24, 'Pilares', '5 dias', '31/08/2026', '04/09/2026', '100%'),
  ...linha(90, 5, 12, '3º Pavimento', '20 dias', 'seg 28/09/26', 'sex 23/10/26', '50%'),
  ...linha(105, 6, 24, 'Vigas', '5 dias', '28/09/26', '02/10/26', '50%'),
  { s: 'Página 1', x: 250, y: 780, w: 30, h: 8 },
]
const pagina2 = [
  ...cabecalho,
  ...linha(30, 7, 0, 'Instalações elétricas', '60 dias', '02/11/26', '12/02/27', null),
]

// Linhas e células
const linhas = linhasDoPdf([pagina1])
conferir('uma linha por altura, células em ordem', linhas[1].map((c) => c.s), ['1', 'Estrutura', '40 dias', 'seg 31/08/26', 'sex 23/10/26', '75%'])
conferir('pedaços colados viram uma célula', linhasDoPdf([[{ s: 'Alvenaria', x: 10, y: 5, w: 36, h: 8 }, { s: 'do 2º', x: 48, y: 5, w: 20, h: 8 }, { s: '10/09/26', x: 200, y: 5, w: 40, h: 8 }]])[0].map((c) => c.s), ['Alvenaria do 2º', '10/09/26'])
conferir('pedaços quase na mesma altura ficam na mesma linha', linhasDoPdf([[{ s: 'A', x: 10, y: 5, w: 5, h: 8 }, { s: 'B', x: 100, y: 7, w: 5, h: 8 }]]).length, 1)

// Linha → tarefa
conferir('linha da tabela vira tarefa', tarefaDaLinha(linhas[1]), { nome: 'Estrutura', x: 40, inicio: '2026-08-31', fim: '2026-10-23', pct: 75 })
conferir('cabeçalho não vira tarefa', tarefaDaLinha(linhas[0]), null)
conferir('rodapé sem data não vira tarefa', tarefaDaLinha([{ s: 'Página 1', x: 250, w: 30 }]), null)
conferir('ano com 4 dígitos', tarefaDaLinha([{ s: 'Pilares', x: 40, w: 30 }, { s: '31/08/2026', x: 300, w: 40 }, { s: '04/09/2026', x: 380, w: 40 }]), { nome: 'Pilares', x: 40, inicio: '2026-08-31', fim: '2026-09-04', pct: 0 })
conferir('data impossível é ignorada', tarefaDaLinha([{ s: 'Tarefa', x: 40, w: 30 }, { s: '45/13/26', x: 300, w: 40 }]), null)

// Cronograma montado
const proj = montarCronogramaDoPdf([pagina1, pagina2], 'Obra fictícia.pdf')
conferir('todas as tarefas, das duas páginas', proj.tarefas.map((t) => t.nome), ['Estrutura', '2º Pavimento', 'Lajes', 'Pilares', '3º Pavimento', 'Vigas', 'Instalações elétricas'])
conferir('o recuo vira o nível e a EAP', proj.tarefas.map((t) => t.estrutura), ['1', '1.1', '1.1.1', '1.1.2', '1.2', '1.2.1', '2'])
conferir('quem tem filhos é resumo', proj.tarefas.map((t) => t.resumo), [true, true, false, false, true, false, false])
conferir('caminho acima, como no XML', proj.tarefas.find((t) => t.nome === 'Vigas').acima, ['Estrutura', '3º Pavimento'])
conferir('sem coluna de % fica 0', proj.tarefas.at(-1).pct, 0)
conferir('nome, início e fim do cronograma', [proj.nome, proj.inicio, proj.fim], ['Obra fictícia', '2026-08-31', '2027-02-12'])
let erro = null
try { montarCronogramaDoPdf([[{ s: 'Planta baixa', x: 10, y: 10, w: 40, h: 8 }]]) } catch (e) { erro = e.message }
conferir('PDF sem tabela de datas avisa', erro?.startsWith('Não achei nenhuma tarefa com data neste PDF.'), true)

// E liga ao IFC igual ao XML
const modelo = lerIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'))
const lig = ligarTarefas(proj, modelo)
conferir('lajes e pilares do 2º, vigas do 3º ligam sozinhas', resumoDaLigacao(lig, modelo), { tarefas: 4, tarefasLigadas: 3, pecas: 95, pecasLigadas: 11 })

console.log(`${ok}/${tot} — cronograma lido de PDF`)
process.exit(ok === tot ? 0 : 1)
