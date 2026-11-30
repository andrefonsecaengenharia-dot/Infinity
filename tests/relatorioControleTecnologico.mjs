// Relatório de controle tecnológico de um elemento.
import { htmlControleTecnologico, janelaDosCaminhoes } from '../src/lib/relatorioControleTecnologico.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const caminhoes = [
  { id: 'c2', data: '2026-11-10', chegada: '09:00', saida: '10:15', slump: 11, rompimentos: [] },
  { id: 'c1', data: '2026-11-10', chegada: '07:40', saida: '08:35', slump: 10, rompimentos: [{ id: 'r1', idade: 7, mpa: [18.4, 19.1] }, { id: 'r2', idade: 28, mpa: [null, 31.5] }] },
]
conferir('janela: primeira chegada à última saída', janelaDosCaminhoes(caminhoes), { inicio: '2026-11-10 07:40', fim: '2026-11-10 10:15', horas: 2.5833333333333335 })
conferir('janela sem saída', janelaDosCaminhoes([{ data: '2026-11-10', chegada: '07:00' }]), { inicio: '2026-11-10 07:00', fim: null, horas: null })
conferir('janela sem caminhão', janelaDosCaminhoes([]), null)

const base = { obra: 'Obra <x>', peca: { tipo: 'Fundações', nome: 'B1', andar: 'Fundação', volumeIfc: 2.4 }, caminhoes, hoje: '2026-11-30', geradoEm: 'agora',
  execucao: { inicio: '2026-11-10', horaInicio: '07:30', fim: '2026-11-10', horaFim: '10:30', m3: 2.5, m3Solicitado: 3, aco: 180 }, equipe: [{ nome: 'Ana (fictícia)', funcao: 'Armadora' }] }
const html = htmlControleTecnologico({ ...base, foto: 'data:image/jpeg;base64,AAAA' })
conferir('caminhões em ordem de chegada', html.indexOf('07:40') < html.indexOf('09:00'), true)
conferir('CP: resultado é o maior e situação', [html.includes('<b>19,1</b>'), html.includes('<b>31,5</b>'), html.includes('Vencido'), html.includes('Aguardando')], [true, true, true, true])
conferir('datas previstas das idades', [html.includes('17/11/2026'), html.includes('08/12/2026'), html.includes('11/01/2027')], [true, true, true])
conferir('equipe, m³, aço e tempo', [html.includes('Ana (fictícia)'), html.includes('2,500 m³'), html.includes('180,0 kg'), html.includes('3,0 h'), html.includes('2,6 h')], [true, true, true, true, true])
conferir('três volumes: projeto, solicitado e lançado', [html.includes('Volume de projeto<b>2,400 m³'), html.includes('Concreto solicitado<b>3,000 m³'), html.includes('Concreto lançado<b>2,500 m³')], [true, true, true])
conferir('foto entra', html.includes('<img src="data:image/jpeg;base64,AAAA"'), true)
conferir('escapa o nome da obra', html.includes('Obra &lt;x&gt;'), true)
conferir('foto que não é imagem é ignorada', htmlControleTecnologico({ ...base, foto: 'javascript:alert(1)' }).includes('<img'), false)
const vazio = htmlControleTecnologico({ ...base, caminhoes: [], equipe: [], execucao: null })
conferir('sem caminhão e sem equipe avisa', [vazio.includes('Nenhum caminhão registrado'), vazio.includes('Sem equipe registrada')], [true, true])

console.log(`${ok}/${tot} — relatório de controle tecnológico`)
process.exit(ok === tot ? 0 : 1)
