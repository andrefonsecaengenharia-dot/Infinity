// Cronograma lido de CSV (MS Project ou Excel).
import { detectarColunasCronograma, lerDataCsv, montarCronogramaDoCsv } from '../src/lib/cronogramaCsv.js'
import { chaveDaTarefa } from '../src/lib/project.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

conferir('data do Project em português', lerDataCsv('seg 01/12/25'), '2025-12-01')
conferir('data com hora', lerDataCsv('01/12/2025 08:00'), '2025-12-01')
conferir('data ISO', lerDataCsv('2025-12-01'), '2025-12-01')
conferir('data inválida', lerDataCsv('NA'), null)
conferir('mês 13 é inválido', lerDataCsv('01/13/2025'), null)
conferir('31/02 não existe', lerDataCsv('31/02/2026'), null)
conferir('29/02 em ano bissexto existe', lerDataCsv('29/02/2028'), '2028-02-29')

// Project em português, com ponto e vírgula, Id exclusivo e nível.
const project = [
  'Id exclusivo;Nome;Duração;Início;Término;% concluída;Nível da estrutura de tópicos',
  '1;Obra fictícia;40 dias;seg 01/12/25;sex 23/01/26;10%;1',
  '2;Fundação;10 dias;seg 01/12/25;sex 12/12/25;100%;2',
  '3;Blocos do térreo;5 dias;seg 01/12/25;sex 05/12/25;100%;3',
  '4;Estrutura;20 dias;seg 15/12/25;sex 23/01/26;0%;2',
  '5;Pilares do 1º pavimento;5 dias;seg 15/12/25;sex 19/12/25;0%;3',
].join('\n')
const p = montarCronogramaDoCsv(project, 'Cronograma.csv')
conferir('tarefas, níveis e resumos', p.tarefas.map((t) => [t.nome, t.nivel, t.resumo]), [['Obra fictícia', 1, true], ['Fundação', 2, true], ['Blocos do térreo', 3, false], ['Estrutura', 2, true], ['Pilares do 1º pavimento', 3, false]])
conferir('datas e %', p.tarefas.map((t) => [t.inicio, t.fim, t.pct]).slice(1, 3), [['2025-12-01', '2025-12-12', 100], ['2025-12-01', '2025-12-05', 100]])
conferir('acima (caminho dos grupos)', p.tarefas[4].acima, ['Obra fictícia', 'Estrutura'])
conferir('Id exclusivo vira uid estável', [p.uidEstavel, p.tarefas[4].uid, chaveDaTarefa(p, p.tarefas[4])], [true, '5', 'uid:5'])
conferir('início e fim do projeto', [p.inicio, p.fim, p.nome, p.fonte], ['2025-12-01', '2026-01-23', 'Cronograma', 'csv'])

// Excel simples em inglês, com vírgula e EDT, sem Id exclusivo.
const excel = ['"Task Name",WBS,Start,Finish', '"Estrutura",1,2025-12-01,2025-12-20', '"Pilares, térreo",1.1,2025-12-01,2025-12-05', 'Sem data,1.2,,'].join('\r\n')
const e = montarCronogramaDoCsv(excel)
conferir('EDT vira nível e vírgula entre aspas não quebra', e.tarefas.map((t) => [t.nome, t.nivel]), [['Estrutura', 1], ['Pilares, térreo', 2]])
conferir('linha sem data é ignorada', e.tarefas.length, 2)
conferir('sem Id exclusivo: liga pelo nome', [e.uidEstavel, chaveDaTarefa(e, e.tarefas[1])], [false, 'Estrutura › Pilares, térreo'])
conferir('só a data de término vira início também', montarCronogramaDoCsv('Nome;Término\nMarco final;30/01/26').tarefas[0].inicio, '2026-01-30')

conferir('cabeçalho em outra linha', detectarColunasCronograma([['Relatório'], ['Nome', 'Início']])?.linha, 1)
let erro = null
try { montarCronogramaDoCsv('a;b\n1;2') } catch (x) { erro = x.message }
conferir('CSV sem colunas avisa', erro?.startsWith('Não achei as colunas do cronograma'), true)

console.log(`${ok}/${tot} — cronograma em CSV`)
process.exit(ok === tot ? 0 : 1)
