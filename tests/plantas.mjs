// Gestão à Vista: ordem da obra, lotes de concreto, legenda, resumo, histórico, traço e varinha.
import {
  agruparPorPavimento, andarPeriodo, binarizar, bboxDe, chaveDoLote, coresPorLote, detectarContorno, escaparHtml,
  etapasComLegado, historicoDaPeca, htmlImpressao, legendaEtapas, lotesDoDia, marcacoesNaPlanta, normalizarLote,
  nomeDoLote, orientacaoDaFolha, periodo, qtdDe, resumoPeriodo, simplificarTraco, sugerirRotulo, PALETA_LOTES,
} from '../src/lib/plantas.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// Ordem da obra, não do dicionário
const grupos = agruparPorPavimento([
  { id: 1, pavimento: '10º Pavimento' }, { id: 2, pavimento: 'Térreo' }, { id: 3, pavimento: 'Cobertura' },
  { id: 4, pavimento: '2º Pavimento' }, { id: 5, pavimento: 'Subsolo' }, { id: 6, pavimento: '' }, { id: 7, pavimento: 'Fundação' },
])
conferir('pavimentos na ordem do prédio', grupos.map((g) => g.pavimento), ['Subsolo', 'Fundação', 'Térreo', '2º Pavimento', '10º Pavimento', 'Cobertura', 'Sem pavimento'])

// Quantidade
conferir('etapa em unidade: cada marcação vale 1', qtdDe({ quantidade: null }), 1)
conferir('etapa em m³ vale a quantidade', qtdDe({ quantidade: '2.5' }), 2.5)

// Lotes
conferir('placa escrita de dois jeitos é uma só', [normalizarLote('bt 1111'), normalizarLote('BT-1111')], ['BT1111', 'BT1111'])
conferir('placa vazia não é lote', normalizarLote('  - '), null)
conferir('a nota manda na identidade do lote', chaveDoLote({ lote: 'BT-1111', nota: 'nf 552' }), 'NF552')
conferir('sem nota, vale a placa', chaveDoLote({ lote: 'bt1111' }), 'BT1111')
const dia = '2026-11-20'
const conc = [
  { id: 'a', data: dia, created_at: '1', lote: 'BT-2222', nota: '900', rotulo: 'P10', etapa: 'Concretado', quantidade: 2 },
  { id: 'b', data: dia, created_at: '2', lote: 'BT-1111', nota: '901', rotulo: 'P2', etapa: 'Concretado', quantidade: 1.5 },
  { id: 'c', data: dia, created_at: '3', lote: 'bt 2222', nota: '9-00', rotulo: 'P1', etapa: 'Concretado', quantidade: 1 },
  { id: 'd', data: dia, created_at: '4', lote: 'BT-2222', nota: '903', rotulo: 'P3', etapa: 'Concretado', quantidade: 3 },
  { id: 'e', data: '2026-11-21', created_at: '5', lote: 'BT-2222', nota: '900', rotulo: 'P4', etapa: 'Concretado', quantidade: 1 },
]
const lotes = lotesDoDia(conc, dia)
conferir('lotes na ordem do primeiro uso', lotes.map((l) => l.chave), ['900', '901', '903'])
conferir('mesma nota escrita de dois jeitos junta as peças, em ordem natural', lotes[0].nomes, ['P1', 'P10'])
conferir('mesma placa em outra nota é outra viagem', lotes.filter((l) => l.lote === 'BT2222').length, 2)
conferir('quantidade por viagem', lotes.map((l) => l.quantidade), [3, 1.5, 3])
conferir('cores na ordem da paleta', lotes.map((l) => l.cor), PALETA_LOTES.slice(0, 3))
conferir('cor escolhida à mão ganha da paleta', lotesDoDia([{ id: 'x', data: dia, created_at: '1', nota: '1', lote_cor: '#000000' }], dia)[0].cor, '#000000')
const onze = Array.from({ length: 11 }, (_, i) => ({ id: `l${i}`, data: dia, created_at: String(i).padStart(2, '0'), nota: `N${i}` }))
conferir('passando de 10 lotes a paleta recomeça', lotesDoDia(onze, dia)[10].cor, PALETA_LOTES[0])
conferir('cada dia recomeça a paleta e marcação sem lote fica cinza', coresPorLote([...conc, { id: 'z', data: dia, created_at: '9' }]).e + coresPorLote([{ id: 'z', data: dia }]).z, PALETA_LOTES[0] + '#9AA3A8')

conferir('nome do lote com nota e placa', nomeDoLote(lotes[0]), 'NF 900 · BT2222')
conferir('nota digitada com NF não repete o NF', nomeDoLote({ nota: normalizarLote('NF 4410'), lote: null }), 'NF 4410')
conferir('lote sem nada', nomeDoLote({}), 'Sem placa nem nota')

// Avanço de etapa sem perder histórico
const vida = [
  { id: 'm1', etapa: 'Escavado', data: '2026-11-03', rotulo: 'SAP-04', created_at: '1' },
  { id: 'm2', etapa: 'Forma', data: '2026-11-05', rotulo: 'SAP-04', substitui: 'm1', created_at: '2' },
  { id: 'm3', etapa: 'Concretado', data: '2026-11-08', rotulo: 'SAP-04', substitui: 'm2', created_at: '3' },
  { id: 'm4', etapa: 'Escavado', data: '2026-11-08', rotulo: 'SAP-05', created_at: '4' },
]
conferir('na planta só aparece o último elo de cada peça', marcacoesNaPlanta(vida).map((m) => m.id), ['m3', 'm4'])
conferir('histórico a partir de qualquer elo', historicoDaPeca(vida, 'm2').map((m) => m.etapa), ['Escavado', 'Forma', 'Concretado'])
conferir('histórico de peça sem avanço', historicoDaPeca(vida, 'm4').length, 1)
conferir('histórico com laço não trava', historicoDaPeca([{ id: 'x', substitui: 'y' }, { id: 'y', substitui: 'x' }], 'x').length <= 2, true)

// Etapas e legenda
const etapas = [
  { id: 'e2', nome: 'Forma', cor: '#2', ordem: 2, ativa: true, meta: null, unidade: 'un' },
  { id: 'e1', nome: 'Escavado', cor: '#1', ordem: 1, ativa: true, meta: 4, unidade: 'un' },
]
const comLegado = etapasComLegado(etapas, vida.map((m) => ({ ...m, cor: '#9' })))
conferir('etapa apagada volta como legado, sem sumir', comLegado.map((e) => [e.nome, e.ativa]), [['Escavado', true], ['Forma', true], ['Concretado', false]])
const leg = legendaEtapas(comLegado, vida, '2026-11-08')
conferir('legenda: total, hoje e % da meta', leg.map((e) => [e.nome, e.total, e.hoje, e.pctMeta]), [['Escavado', 2, 1, 50], ['Forma', 1, 0, null], ['Concretado', 1, 1, null]])

// Períodos
conferir('semana começa na segunda', periodo('semana', '2026-11-28'), { tipo: 'semana', inicio: '2026-11-23', fim: '2026-11-29' })
conferir('semana de domingo é a que começou na segunda anterior', periodo('semana', '2026-11-29').inicio, '2026-11-23')
conferir('mês de fevereiro', periodo('mes', '2028-02-10'), { tipo: 'mes', inicio: '2028-02-01', fim: '2028-02-29' })
conferir('voltar um mês na virada do ano', andarPeriodo(periodo('mes', '2027-01-15'), -1).inicio, '2026-12-01')
conferir('avançar uma semana', andarPeriodo(periodo('semana', '2026-11-28'), 1).inicio, '2026-11-30')

const r = resumoPeriodo(comLegado, [...vida, { id: 'm5', etapa: 'Escavado', data: '2026-11-08', rotulo: 'SAP-10', created_at: '5' }, { id: 'm6', etapa: 'Escavado', data: '2026-11-09', rotulo: 'SAP-2', created_at: '6' }], periodo('mes', '2026-11-01'))
const esc = r.porEtapa.find((x) => x.etapa === 'Escavado')
conferir('média real: produção ÷ dias em que a etapa andou', [esc.producao, esc.dias, esc.media], [4, 3, 1.333])
conferir('peças do período em ordem natural', esc.pecas, ['SAP-2', 'SAP-04', 'SAP-05', 'SAP-10'])
conferir('acumulado e % da meta', [esc.acumulado, esc.pctMeta], [4, 100])
conferir('semana sem nada: etapa sem produção mas com acumulado aparece zerada', resumoPeriodo(comLegado, vida, periodo('semana', '2026-12-10')).porEtapa.map((x) => x.producao), [0, 0, 0])
conferir('viagens do período', resumoPeriodo(etapas, conc, periodo('tudo')).viagens.map((v) => `${v.dia} ${v.chave}`), ['2026-11-20 900', '2026-11-20 901', '2026-11-20 903', '2026-11-21 900'])

// Traço
conferir('tremido em linha reta vira dois pontos', simplificarTraco([[0, 0], [10, 1], [20, -1], [30, 0.5], [40, 0]], 2), [[0, 0], [40, 0]])
conferir('canto do L fica', simplificarTraco([[0, 0], [10, 0.5], [20, 0], [20, 10], [20, 20]], 2), [[0, 0], [20, 0], [20, 20]])
conferir('bbox do retângulo desenhado de trás para frente', bboxDe({ tipo: 'ret', pontos: { x: 100, y: 50, w: -40, h: -20 } }), { x: 60, y: 30, w: 40, h: 20 })
conferir('bbox da seta', bboxDe({ tipo: 'seta', pontos: { x1: 90, y1: 10, x2: 10, y2: 50 } }), { x: 10, y: 10, w: 80, h: 40 })
conferir('bbox do pincel', bboxDe({ tipo: 'pincel', pontos: { pts: [[5, 9], [1, 3], [7, 2]] } }), { x: 1, y: 2, w: 6, h: 7 })

// Nome sugerido pelo texto do PDF
const textos = [{ s: 'P12', x: 52, y: 50 }, { s: '40x40', x: 50, y: 50 }, { s: 'P13', x: 90, y: 50 }, { s: 'SAP-04', x: 300, y: 300 }]
conferir('prefere o que parece nome de peça', sugerirRotulo(textos, { x: 30, y: 30, w: 40, h: 40 }), 'P12')
conferir('sem identificador, o mais central', sugerirRotulo([{ s: 'viga', x: 10, y: 10 }, { s: 'pilar', x: 50, y: 50 }], { x: 0, y: 0, w: 100, h: 100 }), 'pilar')
conferir('nada dentro: sem sugestão', sugerirRotulo(textos, { x: 500, y: 500, w: 10, h: 10 }), null)
conferir('imagem sem texto: sem sugestão', sugerirRotulo([], { x: 0, y: 0, w: 10, h: 10 }), null)

// Varinha: uma caixa fechada 5x5 numa imagem 20x20, e uma aberta
function imagem(w, h, linhas) {
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255)
  for (const [x, y] of linhas) { const i = (y * w + x) * 4; rgba[i] = rgba[i + 1] = rgba[i + 2] = 0 }
  return binarizar(rgba)
}
const caixa = []
for (let k = 2; k <= 8; k++) caixa.push([k, 2], [k, 8], [2, k], [8, k])
const fechada = imagem(20, 20, caixa)
conferir('varinha acha a caixa fechada', detectarContorno(fechada, 20, 20, 5, 5), { caixa: { x: 3, y: 3, w: 5, h: 5 } })
conferir('toque em cima da linha avisa', detectarContorno(fechada, 20, 20, 2, 5).erro, 'Você tocou em cima de uma linha. Toque dentro da área clara da peça.')
conferir('contorno aberto vaza e avisa', detectarContorno(imagem(20, 20, caixa.filter(([x, y]) => !(x === 8 && y === 5))), 20, 20, 5, 5).erro, 'O contorno está aberto e a pintura vazou. Use o retângulo para marcar esta peça.')
conferir('fora da planta avisa', detectarContorno(fechada, 20, 20, 25, 5).erro, 'Toque dentro da planta.')
// sem a trava da borda, a linha 0 continuaria na última coluna da linha de cima
const faixa = imagem(10, 3, [[4, 0], [4, 1], [4, 2]])
conferir('varinha não atravessa a borda lateral', detectarContorno(faixa, 10, 3, 1, 1, 1).caixa, { x: 0, y: 0, w: 4, h: 3 })

// Impressão
conferir('planta larga imprime deitada', orientacaoDaFolha(4000, 2800), 'landscape')
conferir('planta alta imprime em pé', orientacaoDaFolha(2000, 3000), 'portrait')
conferir('escapa o texto', escaparHtml('<b a="1">&'), '&lt;b a=&quot;1&quot;&gt;&amp;')
const html = htmlImpressao({ planta: { nome: 'Fundação <A>', pavimento: 'Térreo', largura: 400, altura: 200 }, imagemUrl: 'blob:x', svg: '<svg></svg>', legenda: [{ nome: 'Escavado', cor: '#123', texto: '2 de 4' }], filtro: 'Por etapa', geradoEm: '28/11/2026 10:00' })
conferir('impressão escapa o nome e usa a folha deitada', [html.includes('Fundação &lt;A&gt;'), html.includes('A4 landscape'), html.includes('<svg></svg>')], [true, true, true])

// Camada de dados: cada obra vê só as suas plantas, e cada perfil faz só o que pode
const dados = await import('../src/lib/dados.js')
const { definirUsuarioAtual, definirObraAtual, entrarComoDemo } = dados
const eng = (await entrarComoDemo('engenheiro')).data
const campo = (await entrarComoDemo('campo')).data
const cliente = (await entrarComoDemo('cliente')).data
definirUsuarioAtual(eng); definirObraAtual('o1')
const p1 = (await dados.listarPlantas()).data
conferir('obra 1 tem a planta de exemplo', p1.map((p) => [p.id, p.obra_id]), [['pl1', 'o1']])
definirObraAtual('o2')
conferir('obra 2 não vê a planta da obra 1', (await dados.listarPlantas()).data.length, 0)
conferir('obra 2 não abre a planta da obra 1 pelo id', (await dados.abrirPlanta('pl1')).erro, 'Planta não encontrada nesta obra.')
conferir('obra 2 não marca na planta da obra 1', (await dados.criarMarcacao('pl1', { tipo: 'ret', etapa: 'Escavado', data: '2026-11-28', pontos: { x: 1, y: 1, w: 5, h: 5 } })).erro, 'Planta não encontrada nesta obra.')
conferir('obra 2 não apaga marcação da obra 1', (await dados.apagarMarcacao('pm1')).erro, 'Marcação não encontrada nesta obra.')
const etapasO2 = (await dados.salvarEtapaPlanta({ nome: 'Forma', cor: '#123456' })).data
conferir('etapa nova nasce na obra atual, depois das outras', [etapasO2.obra_id, etapasO2.ordem], ['o2', 3])
definirObraAtual('o1')
const aberta = (await dados.abrirPlanta('pl1')).data
conferir('abrir a planta traz só etapas e marcações da obra', [aberta.etapas.every((e) => e.obra_id === 'o1'), aberta.marcacoes.every((m) => m.obra_id === 'o1')], [true, true])

definirUsuarioAtual(cliente)
conferir('cliente não abre a Gestão à Vista', (await dados.listarPlantas()).erro, 'Você não tem acesso à Gestão à Vista.')
definirUsuarioAtual(campo)
conferir('equipe de campo não sobe planta', (await dados.criarPlanta({ nome: 'X', imagem_url: 'x', largura: 1, altura: 1 })).erro, 'Só o engenheiro sobe plantas e configura etapas.')
conferir('equipe de campo não configura etapa', (await dados.salvarEtapaPlanta({ nome: 'Y', cor: '#000000' })).erro, 'Só o engenheiro sobe plantas e configura etapas.')
const nova = await dados.criarMarcacao('pl1', { tipo: 'ret', etapa: 'Escavado', cor: '#B07A3C', data: '2026-11-28', pontos: { x: 1550, y: 1100, w: 140, h: 140 }, rotulo: ' P24 ' })
conferir('equipe de campo marca, com o nome dela e o rótulo limpo', [nova.erro, nova.data.criado_por_nome, nova.data.rotulo, nova.data.obra_id], [null, 'Ricardo Alves', 'P24', 'o1'])
conferir('marcação sem data é recusada', (await dados.criarMarcacao('pl1', { tipo: 'ret', etapa: 'Escavado', data: '', pontos: { x: 1, y: 1, w: 5, h: 5 } })).erro, 'Escolha a data da marcação.')
conferir('pincel de um ponto só é recusado', (await dados.criarMarcacao('pl1', { tipo: 'pincel', etapa: 'Escavado', data: '2026-11-28', pontos: { pts: [[1, 1]] } })).erro, 'Traço curto demais.')

// Avançar cria registro novo e não apaga o anterior
const av = await dados.avancarMarcacao(nova.data.id, { etapa: 'Forma', cor: '#E0A030', data: '2026-11-29' })
conferir('avanço herda forma e nome e aponta o anterior', [av.data.substitui, av.data.rotulo, av.data.pontos.x, av.data.etapa], [nova.data.id, 'P24', 1550, 'Forma'])
conferir('o anterior continua guardado', (await dados.abrirPlanta('pl1')).data.marcacoes.some((m) => m.id === nova.data.id), true)
conferir('não avança duas vezes a mesma marcação', (await dados.avancarMarcacao(nova.data.id, { etapa: 'Armado', cor: '#3F7FB5', data: '2026-11-29' })).erro, 'Esta peça já avançou. Toque na marcação que está na planta.')
conferir('não avança para a mesma etapa', (await dados.avancarMarcacao(av.data.id, { etapa: 'Forma', cor: '#E0A030', data: '2026-11-29' })).erro, 'Esta peça já está em Forma.')
conferir('não apaga o elo antigo', (await dados.apagarMarcacao(nova.data.id)).erro, 'Esta peça já avançou de etapa. Apague primeiro a marcação mais nova.')
conferir('apagar o elo novo devolve o anterior para a planta', [(await dados.apagarMarcacao(av.data.id)).erro, marcacoesNaPlanta((await dados.abrirPlanta('pl1')).data.marcacoes).some((m) => m.id === nova.data.id)], [null, true])

definirUsuarioAtual(eng)
const pl = (await dados.criarPlanta({ nome: '  Térreo  ', pavimento: '', imagem_url: 'blob:x', largura: 100, altura: 50 })).data
conferir('planta nova limpa o nome e fica sem pavimento', [pl.nome, pl.pavimento, pl.obra_id], ['Térreo', null, 'o1'])
await dados.criarMarcacao(pl.id, { tipo: 'seta', etapa: 'Escavado', data: '2026-11-28', pontos: { x1: 1, y1: 1, x2: 9, y2: 9 } })
await dados.apagarPlanta(pl.id)
conferir('apagar a planta leva as marcações junto', (await dados.abrirPlanta('pl1')).data.marcacoes.some((m) => m.planta_id === pl.id), false)
const forma = aberta.etapas.find((e) => e.nome === 'Forma')
await dados.salvarEtapaPlanta({ ...forma, nome: 'Fôrma' })
conferir('renomear a etapa leva as marcações junto', (await dados.abrirPlanta('pl1')).data.marcacoes.filter((m) => m.etapa === 'Forma').length, 0)
conferir('não cria etapa com nome repetido', (await dados.salvarEtapaPlanta({ nome: 'escavado', cor: '#000000' })).erro, 'Já existe a etapa escavado.')

console.log(`${ok}/${tot} — gestão à vista (plantas)`)
process.exit(ok === tot ? 0 : 1)
