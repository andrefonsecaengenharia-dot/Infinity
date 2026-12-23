// Concretagem do dia: várias peças, caminhões com nota, m³, classe, usina, lacre e placa, e o aceite pelo fck.
import { readFileSync } from 'node:fs'
import { caminhoesParaLancar, perdaDoCaminhao, validarUsoDoCaminhao, aceiteDoCaminhao, alertasDoCaminhao, fckDaClasse, htmlRelatorioConcretagem, lerClasse, minutosDesdeUsina, resumoDaConcretagem, situacaoDasPecasConcretadas, validarCaminhaoDoDia, validarConcretagem } from '../src/lib/concretagem.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

conferir('classe digitada de vários jeitos', [lerClasse('C30'), lerClasse('c 40'), lerClasse('35'), lerClasse('C30/37'), lerClasse(''), lerClasse('concreto')], ['C30', 'C40', 'C35', 'C30', null, null])
conferir('fck da classe', [fckDaClasse('C30'), fckDaClasse(null)], [30, null])
conferir('concretagem sem peça ou sem classe é recusada', [
  validarConcretagem({ data: '2026-12-08', classe: 'C30', pedidoM3: 40, pecas: ['a'] }),
  validarConcretagem({ data: '2026-12-08', classe: 'C30', pecas: [] }),
  validarConcretagem({ data: '2026-12-08', classe: 'x', pecas: ['a'] }),
  validarConcretagem({ data: '2026-12-08', classe: 'C30', pedidoM3: 0, pecas: ['a'] }),
], [null, 'Escolha as peças da concretagem no 3D.', 'Classe do concreto inválida (ex.: C30).', 'Volume pedido inválido: use um número em m³, como 42,5.'])

const cam = { nf: '1234', m3: 8, classe: 'C30', usina: '07:10', chegada: '07:50', saida: '08:30', slump: 10, abatimentos: [10] }
conferir('caminhão válido e os erros de cada campo', [
  validarCaminhaoDoDia(cam, '2026-12-08'),
  validarCaminhaoDoDia({ ...cam, nf: ' ' }, '2026-12-08'),
  validarCaminhaoDoDia({ ...cam, m3: 0 }, '2026-12-08'),
  validarCaminhaoDoDia({ ...cam, usina: '08:00' }, '2026-12-08'),
  validarCaminhaoDoDia({ ...cam, slump: null }, '2026-12-08'),
], [null, 'Informe o número da nota fiscal.', 'Informe os m³ do caminhão (maior que 0 e até 20).', 'A saída da usina não pode ser depois da chegada na obra.', 'Informe o slump em cm (maior que 0 e até 30).'])
conferir('tempo desde a usina até o fim da descarga (sem saída, até a chegada)', [minutosDesdeUsina(cam), minutosDesdeUsina({ ...cam, saida: null }), minutosDesdeUsina({ ...cam, usina: null })], [80, 40, null])
conferir('alertas: passou de 2h30 e classe da nota diferente', [alertasDoCaminhao(cam, 'C30'), alertasDoCaminhao({ ...cam, usina: '05:50', classe: 'C25' }, 'C30')], [[], ['2h40 desde a usina (limite 2h30)', 'nota com C25, projeto C30']])
conferir('classe e fck da nota fiscal contra a classe do projeto', [alertasDoCaminhao({ ...cam, classeNota: 'C25', fckNota: 25 }, 'C30'), alertasDoCaminhao({ ...cam, classeNota: 'C30', fckNota: 30 }, 'C30')], [['nota com C25, projeto C30', 'fck da nota 25 MPa abaixo do fck 30 MPa da classe C30'], []])
conferir('contra o fck solicitado: igual passa, abaixo avisa', [[40, 'C40'], [35, 'C35']].map(([f, c]) => alertasDoCaminhao({ ...cam, classe: 'C35', classeNota: c, fckNota: f }, 'C35', 40)), [[], ['fck da nota 35 MPa abaixo do solicitado (40 MPa)']])
conferir('classe e fck da nota inválidos são recusados', [validarCaminhaoDoDia({ ...cam, classeNota: 'X1' }, '2026-12-08'), validarCaminhaoDoDia({ ...cam, fckNota: NaN }, '2026-12-08')], ['Classe da nota fiscal inválida (ex.: C30).', 'fck da nota fiscal: um número em MPa (ex.: 30).'])

const rp = (idade, mpa) => ({ idade, mpa })
conferir('aceite pelo fck aos 28 dias (o maior CP); sem 28, a de 62', [
  aceiteDoCaminhao({ rompimentos: [rp(7, [20, 21])] }, 30).situacao,
  aceiteDoCaminhao({ rompimentos: [rp(28, [29, 31])] }, 30),
  aceiteDoCaminhao({ rompimentos: [rp(28, [28, null])] }, 30).situacao,
  aceiteDoCaminhao({ rompimentos: [rp(62, [33, 32])] }, 30).idade,
], ['aguardando', { situacao: 'aprovado', idade: 28, mpa: 31 }, 'reprovado', 62])

const conc = { data: '2026-12-08', classe: 'C30', pedidoM3: 20, pecas: ['g1', 'g2', 'g3'], caminhoes: [{ ...cam, rompimentos: [rp(28, [32, 31])] }, { ...cam, nf: '1235', m3: 7.5, rompimentos: [] }] }
const vol = { g1: 9, g2: 6 }
const r = resumoDaConcretagem(conc, (g) => vol[g] ?? null)
conferir('resumo: entregue × pedido × projeto, peça sem volume contada à parte', [r.entregue, r.pedido, r.sobraDoPedido, r.projeto, r.semVolume, r.difProjeto, r.situacao], [15.5, 20, 4.5, 15, 1, 0.5, 'aguardando'])
conc.caminhoes[1].rompimentos = [rp(28, [27, 26])]
conferir('um caminhão abaixo do fck reprova a concretagem', resumoDaConcretagem(conc, () => null).situacao, 'reprovado')
conferir('situação das peças: reprovado ganha de aprovado', situacaoDasPecasConcretadas([conc, { data: '2026-12-01', classe: 'C30', pecas: ['g1', 'g9'], caminhoes: [{ ...cam, rompimentos: [rp(28, [35, 34])] }] }, { guid: 'velho' }]), { g1: 'reprovado', g2: 'reprovado', g3: 'reprovado', g9: 'aprovado' })
const h = htmlRelatorioConcretagem({ obra: 'Obra <X>', conc: { ...conc, titulo: 'Laje <3>' }, pecas: [{ tipo: 'Laje', nome: 'L1', andar: '3º', volume: 9 }], resumo: resumoDaConcretagem(conc, () => null), hoje: '2026-12-08', geradoEm: '' })
conferir('relatório: texto escapado, nota, aceite e reprovação', [h.includes('Obra &lt;X&gt;'), h.includes('Laje &lt;3&gt;'), h.includes('1235'), h.includes('Reprovado'), h.includes('Aprovado (32,0 MPa aos 28 d)')], [true, true, true, true, true])

// Na camada de dados: criar, caminhão, rompimento, nota repetida, quem pode.
const dados = await import('../src/lib/dados.js')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data); dados.definirObraAtual('o1')
await dados.importarIfc(readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8'), 'exemplo.ifc')
const els = (await dados.obterModeloIfc()).data.elementos.filter((e) => e.tipo === 'laje' || e.tipo === 'viga').slice(0, 3)
const guids = els.map((e) => e.guid)
conferir('concretagem sem peça volta com o motivo', (await dados.salvarConcretagemDoDia({ data: '2026-12-08', classe: 'C30', pecas: [] })).erro, 'Escolha as peças da concretagem no 3D.')
const rc = await dados.salvarConcretagemDoDia({ data: '2026-12-08', titulo: 'Laje 3º', classe: 'c30', pedidoM3: 20, concreteira: 'Concreteira (fictícia)', pecas: [...guids, guids[0]] })
const c1 = rc.data.find((c) => c.pecas)
conferir('concretagem criada: classe normalizada e peça repetida uma vez só', [rc.erro, c1.classe, c1.pecas.length, c1.caminhoes], [null, 'C30', 3, []])
const rk = await dados.salvarCaminhaoDoDia(c1.id, { nf: '1234', placa: 'abc1d23', lacre: '998', classe: 'C30', m3: 8, usina: '07:10', chegada: '07:50', saida: '08:30', slump: 10, abatimentos: [10] })
const k1 = rk.data.find((c) => c.id === c1.id).caminhoes[0]
conferir('caminhão gravado na concretagem, placa em maiúsculas', [rk.erro, k1.nf, k1.placa, k1.m3], [null, '1234', 'ABC1D23', 8])
{
  const rc = await dados.salvarCaminhaoDoDia(c1.id, { nf: '7777', m3: 5, classe: 'C40', classeExtra: 'c35', chegada: '09:00', slump: 10, slumpTol: 1.5, abatimentos: [10, 11] })
  const k7 = rc.data.find((c) => c.id === c1.id).caminhoes.find((k) => k.nf === '7777')
  conferir('a classe do caminhão fica a da concretagem (IFC); a diferente vai como classe acrescentada', [k7.classe, k7.classeExtra, k7.abatimentos, k7.slumpTol], [lerClasse(c1.classe), 'C35', [10, 11], 1.5])
  await dados.apagarRegistroConcreto(k7.id)
  conferir('concretagem nova sem nº ganha o próximo', /^\d+$/.test(c1.numero ?? ''), true)
  conferir('a camada de dados recusa distribuir mais que o caminhão', (await dados.salvarCaminhaoDoDia(c1.id, { nf: '7778', m3: 5, chegada: '09:00', slump: 10, abatimentos: [10], distribuicao: [{ guid: c1.pecas[0], m3: 6 }] })).erro, 'A soma lançada nas peças (6 m³) passa do volume do caminhão (5 m³).')
}
// Caminhão salvo com todo o volume na peça: concluído sozinho com a hora (pedido do dono, 10/12).
{
  const pilar = (await dados.obterModeloIfc()).data.elementos.find((e) => e.tipo === 'pilar').guid
  const uma = (await dados.salvarConcretagemDoDia({ data: '2026-12-10', classe: 'C30', pecas: [pilar] })).data.filter((c) => c.pecas && !c.plano).at(-1)
  const k = (await dados.salvarCaminhaoDoDia(uma.id, { nf: '6060', m3: 4, chegada: '08:00', slump: 10, abatimentos: [10] }, '08:40')).data.find((c) => c.id === uma.id).caminhoes[0]
  conferir('caminhão zerado ao salvar: concluído, com a hora como fim do lançamento', [k.descarregado, k.concluidoEm, k.saida], [true, '08:40', '08:40'])
  await dados.apagarConcretagemDoDia(uma.id)
}
// Ao vivo, numa peça só: chegou, iniciou a descarga num toque e terminou ao lançar (pedido do dono, 21/12).
{
  const { hojeISO } = await import('../src/lib/datas.js')
  const pilar = (await dados.obterModeloIfc()).data.elementos.find((e) => e.tipo === 'pilar').guid
  const uma = (await dados.salvarConcretagemDoDia({ data: hojeISO(), classe: 'C30', pecas: [pilar] })).data.filter((c) => c.pecas && !c.plano).at(-1)
  const cam = (r) => r.data.find((c) => c.id === uma.id).caminhoes[0]
  const base = { nf: '6161', m3: 4, usina: '07:20', chegada: '08:00', slump: 10, abatimentos: [10] }
  const k = cam(await dados.salvarCaminhaoDoDia(uma.id, base, '08:02'))
  conferir('chegou agora: não termina sozinho', [k.descarregado ?? false, k.saida, k.inicioDescarga], [false, null, null])
  const est = (await import('../src/lib/concretagem.js')).estatisticasDaConcretagem({ ...uma, caminhoes: [k] })
  conferir('nada lançado ainda: o relatório não conta a nota como descarregada', est.porCaminhao[0].descarregado, 0)
  conferir('início antes da chegada é recusado', (await dados.marcarInicioDescarga(uma.id, k.id, '07:50')).erro, 'O início da descarga não pode ser antes da chegada na obra.')
  conferir('início marcado', cam(await dados.marcarInicioDescarga(uma.id, k.id, '08:10')).inicioDescarga, '08:10')
  conferir('corrigir sem falar do início mantém a hora', cam(await dados.salvarCaminhaoDoDia(uma.id, { ...base, id: k.id, placa: 'abc' }, '08:12')).inicioDescarga, '08:10')
  const fim = cam(await dados.usarCaminhaoNaPeca(uma.id, k.id, pilar, 4, '08:40'))
  conferir('lançou tudo: os quatro horários', [fim.usina, fim.chegada, fim.inicioDescarga, fim.saida, fim.descarregado], ['07:20', '08:00', '08:10', '08:40', true])
  const k2 = (await dados.salvarCaminhaoDoDia(uma.id, { ...base, nf: '6162' }, '09:00')).data.find((c) => c.id === uma.id).caminhoes[1]
  const f2 = (await dados.salvarCaminhaoDoDia(uma.id, { ...base, id: k2.id, nf: '6162', saida: '09:30' }, '09:31')).data.find((c) => c.id === uma.id).caminhoes[1]
  conferir('informar o fim no Corrigir conclui com o volume da nota', [f2.descarregado, f2.saida], [true, '09:30'])
  await dados.apagarConcretagemDoDia(uma.id)
}
// Caminhão a caminho (pedido do dono, 21/12): existe desde a saída da usina e não conta em nada até ser registrado.
{
  const m = await import('../src/lib/concretagem.js')
  const pilar = (await dados.obterModeloIfc()).data.elementos.find((e) => e.tipo === 'pilar').guid
  const uma = (await dados.salvarConcretagemDoDia({ data: '2026-12-10', classe: 'C30', pecas: [pilar] })).data.filter((c) => c.pecas && !c.plano).at(-1)
  const conc = (r) => r.data.find((c) => c.id === uma.id)
  conferir('sem hora nenhuma ainda não vai', (await dados.salvarACaminho(uma.id, { id: 'x', numero: '12' })).erro, 'Informe a hora de saída da usina.')
  await dados.salvarACaminho(uma.id, { id: 'x', usina: '07:10' })
  const c = conc(await dados.salvarACaminho(uma.id, { id: 'x', usina: '07:10', numero: '12', m3: NaN }))
  conferir('salvar enquanto digita não duplica; número incompleto fica vazio', [c.aCaminho.length, c.aCaminho[0].numero, c.aCaminho[0].m3, c.caminhoes.length], [1, '12', null, 0])
  conferir('não conta no volume nem no relatório', [m.resumoDaConcretagem(c, () => 4).caminhoes, m.estatisticasDaConcretagem(c).porCaminhao.length], [0, 0])
  const so = conc(await dados.salvarACaminho(uma.id, { id: 'x', placa: 'ABC', distribuicao: [{ guid: pilar, m3: 3 }, { guid: pilar, m3: NaN }] })).aCaminho[0]
  conferir('mudar um dado não apaga os outros', [so.usina, so.numero, so.placa, so.distribuicao, m.faseDoCaminhao(so).desde], ['07:10', '12', 'ABC', [{ guid: pilar, m3: 3 }], '07:10'])
  conferir('chegada antes da saída é recusada', (await dados.salvarACaminho(uma.id, { id: 'x', usina: '07:10', chegada: '07:00' })).erro, 'A saída da usina não pode ser depois da chegada na obra.')
  const f = conc(await dados.salvarCaminhaoDoDia(uma.id, { aCaminhoId: 'x', nf: '6363', m3: 4, usina: '07:10', chegada: '07:50', slump: 10, abatimentos: [10] }, '08:40'))
  conferir('completou: sai de "a caminho" e vira caminhão', [f.aCaminho.length, f.caminhoes.length], [0, 1])
  await dados.salvarACaminho(uma.id, { id: 'y', usina: '08:10' })
  conferir('apagar o que está a caminho', conc(await dados.apagarACaminho(uma.id, 'y')).aCaminho, [])
  await dados.apagarConcretagemDoDia(uma.id)
  conferir('fase e desde quando conta', [{ usina: '07:10' }, { usina: '07:10', chegada: '07:50' }, { chegada: '07:50', inicioDescarga: '08:00' }, { chegada: '07:50', saida: '08:30' }].map((k) => m.faseDoCaminhao(k)),
    [{ fase: 'a caminho da obra', desde: '07:10' }, { fase: 'na obra, esperando descarregar', desde: '07:50' }, { fase: 'descarregando', desde: '08:00' }, { fase: 'terminou', desde: null }])
  const as = (h, min, s) => new Date(2026, 11, 21, h, min, s)
  conferir('cronômetro', [m.tempoCorrido('07:10', as(7, 33, 14)), m.tempoCorrido('07:10', as(8, 12, 9)), m.tempoCorrido('23:50', as(0, 5, 0)), m.tempoCorrido('07:10', as(7, 5, 0)), m.tempoCorrido('', as(7, 5, 0))], ['23:14', '1:02:09', '15:00', null, null])
}
// Um caminhão em várias peças: lança um pouco em cada uma; o que sobra é perda (pedido do dono, 09/12).
{
  const so = (await dados.salvarConcretagemDoDia({ data: '2026-12-09', classe: 'C30', pecas: [guids[2]] })).data.filter((c) => c.pecas && !c.plano).at(-1)
  const r1 = await dados.salvarCaminhaoDoDia(so.id, { nf: '5050', m3: 8, chegada: '07:00', slump: 10, abatimentos: [10], distribuicao: [{ guid: guids[2], m3: 3 }] })
  const cam = r1.data.find((c) => c.id === so.id).caminhoes[0]
  const conc0 = r1.data.find((c) => c.id === so.id)
  conferir('caminhão com 3 de 8 m³ lançados: saldo 5 e nada de perda enquanto não está descarregado', [caminhoesParaLancar([conc0]).map((x) => [x.nf, x.saldo]), perdaDoCaminhao(cam, conc0)], [[['5050', 5]], 0])
  conferir('não lança mais que o saldo do caminhão', (await dados.usarCaminhaoNaPeca(so.id, cam.id, guids[1], 6)).erro, 'O caminhão (NF 5050) só tem 5 m³ para lançar.')
  const r2 = await dados.usarCaminhaoNaPeca(so.id, cam.id, guids[1], 4.5)
  const conc2 = r2.data.find((c) => c.id === so.id)
  const cam2 = conc2.caminhoes[0]
  conferir('a outra peça entra na concretagem e no caminhão; sobra 0,5 de saldo', [r2.erro, conc2.pecas.includes(guids[1]), cam2.distribuicao, perdaDoCaminhao(cam2, conc2), caminhoesParaLancar([conc2]).map((x) => x.saldo)], [null, true, [{ guid: guids[2], m3: 3 }, { guid: guids[1], m3: 4.5 }], 0, [0.5]])
  // Pedido do dono (10/12): marcar o caminhão descarregado faz o saldo virar perda e tira o caminhão da lista.
  const r3 = await dados.marcarCaminhaoDescarregado(so.id, cam.id)
  const conc3 = r3.data.find((c) => c.id === so.id)
  conferir('descarregado: o saldo de 0,5 vira perda e o caminhão sai da lista', [r3.erro, perdaDoCaminhao(conc3.caminhoes[0], conc3), caminhoesParaLancar([conc3]).length, (await dados.usarCaminhaoNaPeca(so.id, cam.id, guids[1], 4.6)).erro], [null, 0.5, 0, 'O caminhão (NF 5050) já foi marcado como descarregado: desfaça a marca para lançar mais.'])
  const r4 = await dados.marcarCaminhaoDescarregado(so.id, cam.id, false)
  const conc4 = r4.data.find((c) => c.id === so.id)
  conferir('desfazer descarregado volta o saldo', [perdaDoCaminhao(conc4.caminhoes[0], conc4), caminhoesParaLancar([conc4]).map((x) => x.saldo)], [0, [0.5]])
  conferir('corrigir o caminhão mantém a marca de descarregado', await (async () => { await dados.marcarCaminhaoDescarregado(so.id, cam.id); const k = (await dados.salvarCaminhaoDoDia(so.id, { ...conc4.caminhoes[0], descarregado: undefined })).data.find((c) => c.id === so.id).caminhoes[0]; await dados.marcarCaminhaoDescarregado(so.id, cam.id, false); return k.descarregado })(), true)
  conferir('caminhão que não existe', (await dados.marcarCaminhaoDescarregado(so.id, 'nao-existe')).erro, 'Caminhão não encontrado.')
  conferir('lançar de novo na mesma peça troca o valor (não soma)', perdaDoCaminhao((await dados.usarCaminhaoNaPeca(so.id, cam.id, guids[1], 5)).data.find((c) => c.id === so.id).caminhoes[0], conc2), 0)
  conferir('validar uso: volume zero', validarUsoDoCaminhao(cam, conc0, guids[1], 0), 'Volume na peça: maior que 0 e até 20 m³.')
}
// Alterar o volume lançado no elemento, também com o caminhão concluído (pedido do dono, 15/12).
{
  const ult = (r) => r.data.filter((c) => c.pecas && !c.plano).at(-1)
  const a = ult(await dados.salvarConcretagemDoDia({ data: '2026-12-11', classe: 'C30', pecas: [guids[0], guids[1]] }))
  const ler = (r) => r.data.find((c) => c.id === a.id).caminhoes[0]
  const k = ler(await dados.salvarCaminhaoDoDia(a.id, { nf: '7070', m3: 8.5, chegada: '08:20', slump: 14, abatimentos: [14], distribuicao: [{ guid: guids[0], m3: 8.5 }] }, '08:50'))
  const r = ler(await dados.alterarCaminhaoNaPeca(a.id, k.id, guids[0], 4.9, '09:00'))
  conferir('alterar de 8,5 para 4,9: reabre o caminhão com 3,6 de saldo e o mesmo fim da descarga', [k.descarregado, r.distribuicao, r.descarregado, r.saida, caminhoesParaLancar([{ ...a, caminhoes: [r] }]).map((x) => x.saldo)], [true, [{ guid: guids[0], m3: 4.9 }], undefined, '08:50', [3.6]])
  conferir('alterar não passa do volume do caminhão', (await dados.alterarCaminhaoNaPeca(a.id, k.id, guids[0], 9)).erro, 'O caminhão (NF 7070) só tem 8,5 m³ para este elemento.')
  conferir('alterar recusa elemento sem lançamento, texto e negativo', [(await dados.alterarCaminhaoNaPeca(a.id, k.id, guids[1], 1)).erro, (await dados.alterarCaminhaoNaPeca(a.id, k.id, guids[0], NaN)).erro, (await dados.alterarCaminhaoNaPeca(a.id, k.id, guids[0], -1)).erro], ['O caminhão (NF 7070) não tem concreto lançado neste elemento.', 'Volume no elemento: de 0 a 20 m³.', 'Volume no elemento: de 0 a 20 m³.'])
  await dados.marcarCaminhaoDescarregado(a.id, k.id, true, '09:10')
  const p = ler(await dados.alterarCaminhaoNaPeca(a.id, k.id, guids[0], 5))
  conferir('concluído com perda continua concluído e a perda muda', [p.descarregado, p.concluidoEm, perdaDoCaminhao(p, a)], [true, '09:10', 3.5])
  await dados.marcarCaminhaoDescarregado(a.id, k.id, false)
  const z = ler(await dados.alterarCaminhaoNaPeca(a.id, k.id, guids[0], 8.5, '09:20'))
  conferir('alterar até zerar conclui o caminhão', [z.descarregado, z.concluidoEm], [true, '09:20'])
  const t = ler(await dados.alterarCaminhaoNaPeca(a.id, k.id, guids[0], 0))
  conferir('0 tira o elemento e o caminhão volta inteiro', [t.distribuicao, caminhoesParaLancar([{ ...a, caminhoes: [t] }]).map((x) => x.saldo)], [[], [8.5]])
  await dados.apagarConcretagemDoDia(a.id)
  const u = ult(await dados.salvarConcretagemDoDia({ data: '2026-12-11', classe: 'C30', pecas: [guids[0]] }))
  const ku = (await dados.salvarCaminhaoDoDia(u.id, { nf: '7171', m3: 8, chegada: '08:20', slump: 14, abatimentos: [14] }, '08:50')).data.find((c) => c.id === u.id).caminhoes[0]
  const tirou = (await dados.alterarCaminhaoNaPeca(u.id, ku.id, guids[0], 0)).data.find((c) => c.id === u.id)
  conferir('concretagem de um elemento só: tirar funciona e o caminhão não volta sozinho para ele', [caminhoesParaLancar([tirou]).map((x) => x.saldo), (await import('../src/lib/concretagem.js')).caminhoesNoElemento([tirou], guids[0])], [[8], []])
  const volta = (await dados.usarCaminhaoNaPeca(u.id, ku.id, guids[0], 8, '15:00')).data.find((c) => c.id === u.id).caminhoes[0]
  conferir('corrigir horas depois mantém o fim da descarga', [volta.descarregado, volta.saida], [true, '08:50'])
  await dados.apagarConcretagemDoDia(u.id)
}
conferir('a mesma nota fiscal duas vezes é recusada', (await dados.salvarCaminhaoDoDia(c1.id, { nf: '1234', m3: 7, chegada: '08:40', slump: 10, abatimentos: [10] })).erro, 'A nota fiscal 1234 já está nesta concretagem.')
const rr = await dados.registrarRompimento(k1.id, { idade: 28, mpa: [31, 32] })
conferir('rompimento no caminhão da concretagem', rr.data.find((c) => c.id === c1.id).caminhoes[0].rompimentos.map((x) => [x.idade, x.mpa]), [[28, [31, 32]]])
conferir('editar a concretagem mantém os caminhões', (await dados.salvarConcretagemDoDia({ id: c1.id, data: '2026-12-08', classe: 'C30', pecas: guids.slice(0, 2) })).data.find((c) => c.id === c1.id).caminhoes.length, 1)
conferir('peça com concretagem não se divide', (await dados.dividirPeca(guids[0], [50, 50])).erro, 'Esta peça já tem execução, medição ou concreto lançado. Divida antes de lançar (ou apague os registros).')
dados.definirUsuarioAtual((await dados.entrarComoDemo('campo')).data)
conferir('a equipe de campo registra caminhão', (await dados.salvarCaminhaoDoDia(c1.id, { nf: '1235', m3: 7, chegada: '08:40', slump: 11, abatimentos: [11] })).erro, null)
dados.definirUsuarioAtual((await dados.entrarComoDemo('cliente')).data)
conferir('o cliente não registra', (await dados.salvarCaminhaoDoDia(c1.id, { nf: '1236', m3: 7, chegada: '09:40', slump: 11, abatimentos: [11] })).erro, 'Só o engenheiro e a equipe de campo registram a qualidade.')
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
const kc = (await dados.listarConcretagens()).data.find((c) => c.id === c1.id).caminhoes[1]
await dados.apagarRegistroConcreto(kc.id)
conferir('apagar um caminhão da concretagem', (await dados.listarConcretagens()).data.find((c) => c.id === c1.id).caminhoes.length, 1)
await dados.apagarConcretagemDoDia(c1.id)
conferir('apagar a concretagem inteira', (await dados.listarConcretagens()).data.some((c) => c.id === c1.id), false)

{
  const { cpsVencidos } = await import('../src/lib/concretagem.js')
  const c = { data: '2026-12-01', caminhoes: [{ rompimentos: [{ idade: 7, mpa: [] }, { idade: 28, mpa: [] }] }, { rompimentos: [{ idade: 7, mpa: [31] }] }] }
  conferir('CP vencido: só o de 7 dias sem resultado (o de 28 ainda não chegou, o outro rompeu)', cpsVencidos(c, '2026-12-10'), 1)
}
{
  const m = await import('../src/lib/concretagem.js')
  conferir('CPs por caminhão: o informado, senão 2 por idade; total na concretagem', [m.cpsDoCaminhao({ cps: 6 }), m.cpsDoCaminhao({}), m.resumoDaConcretagem({ classe: 'C30', pecas: [], caminhoes: [{ m3: 8, cps: 6 }, { m3: 8 }] }, () => null).cps], [6, 8, 14])
  conferir('CPs moldados inválidos são recusados', [m.validarCaminhaoDoDia({ nf: '1', m3: 8, cps: 2.5 }), m.validarCaminhaoDoDia({ nf: '1', m3: 8, cps: 40 })], Array(2).fill('Corpos de prova moldados: número inteiro de 0 a 30.'))
}
{
  const m = await import('../src/lib/concretagem.js')
  conferir('abatimento: o 1º é obrigatório, até 3, cada um até 30 cm; classe acrescentada válida', [
    m.validarCaminhaoDoDia({ ...cam, abatimentos: [] }, '2026-12-08'), m.validarCaminhaoDoDia({ ...cam, abatimentos: [10, 11, 12, 13] }, '2026-12-08'),
    m.validarCaminhaoDoDia({ ...cam, abatimentos: [10, 40] }, '2026-12-08'), m.validarCaminhaoDoDia({ ...cam, classeExtra: 'xx' }, '2026-12-08'),
    m.validarCaminhaoDoDia({ ...cam, abatimentos: [10, 12, 9] }, '2026-12-08'),
  ], ['Informe o abatimento constatado no campo (cm).', 'Abatimentos: até 3 medidas, cada uma maior que 0 e até 30 cm.', 'Abatimentos: até 3 medidas, cada uma maior que 0 e até 30 cm.', 'Classe acrescentada inválida (ex.: C35).', null])
  conferir('tolerância do abatimento (NBR 7212): slump 8 ±1, 12 ±2, 18 ±3', [m.toleranciaAbatimento(8), m.toleranciaAbatimento(12), m.toleranciaAbatimento(18)], [1, 2, 3])
  conferir('só o 2º abatimento fora (12 com slump 10 ± 2 está dentro; 13 fora)', m.abatimentosForaDaTolerancia({ slump: 10, abatimentos: [12, 13, 8] }), [{ n: 2, valor: 13 }])
  {
    const f = m.faixaDoAbatimento({ slump: 14, slumpTol: 2 })
    conferir('abatimento 14 ± 2: aceita de 12 a 16; tolerância da nota ganha da norma; caminhão antigo usa a da norma', [f.texto, f.min, f.max, m.faixaDoAbatimento({ slump: 14, slumpTol: 1.5 }).texto, m.faixaDoAbatimento({ slump: 8 }).texto, m.faixaDoAbatimento({})], ['14 ± 2', 12, 16, '14 ± 1,5', '8 ± 1', null])
    conferir('constatado no campo: 16 e 12 dentro de 14 ± 2; 16 fora de 14 ± 1; ± 0 só aceita igual', [m.abatimentosForaDaTolerancia({ slump: 14, slumpTol: 2, abatimentos: [16, 12] }).length, m.abatimentosForaDaTolerancia({ slump: 14, slumpTol: 1, abatimentos: [16] }).length, m.abatimentosForaDaTolerancia({ slump: 14, slumpTol: 0, abatimentos: [14, 15] }).map((x) => x.valor)], [0, 1, [15]])
    conferir('tolerância inválida é recusada', [NaN, -1, 11, 10].map((x) => m.validarCaminhaoDoDia({ ...cam, slumpTol: x }, '2026-12-08') !== null), [true, true, true, true])
  }
  conferir('avisos: abatimento fora e classe acrescentada diferente', m.alertasDoCaminhao({ classe: 'C30', classeExtra: 'C35', slump: 10, abatimentos: [14] }, 'C30'), ['classe acrescentada C35, projeto C30', 'abatimento constatado 14 cm fora de 10 ± 2 cm (aceita 8 a 12 cm)'])
}
{
  const m = await import('../src/lib/concretagem.js')
  const vol = { L1: 10, V1: 3, V2: 2 }
  const conc = { pecas: ['L1', 'V1', 'V2'], caminhoes: [
    { id: 'a', nf: '1', m3: 8, distribuicao: [{ guid: 'L1', m3: 8 }] },
    { id: 'b', nf: '2', m3: 8, distribuicao: [{ guid: 'L1', m3: 2 }, { guid: 'V1', m3: 3 }, { guid: 'V2', m3: 2.5 }] },
    { id: 'c', nf: '3', m3: 1 },
  ] }
  const v = m.volumesPorElemento(conc, (g) => vol[g])
  conferir('volume por elemento: um caminhão em várias peças e uma peça com vários caminhões', v.linhas.map((l) => [l.guid, l.lancado, l.dif, l.caminhoes]), [['L1', 10, 0, ['1', '2']], ['V1', 3, 0, ['2']], ['V2', 2.5, 0.5, ['2']]])
  conferir('o que foi entregue sem peça indicada (0,5 do 2º e 1 do 3º)', v.naoDistribuido, 1.5)
  conferir('concretagem de uma peça só: o caminhão inteiro vai nela', m.distribuicaoDoCaminhao({ m3: 7 }, { pecas: ['X'] }), [{ guid: 'X', m3: 7 }])
  conferir('preencher na ordem: enche a laje que falta e passa para as vigas', m.preencherNaOrdem({ pecas: ['L1', 'V1', 'V2'], caminhoes: [{ id: 'a', nf: '1', m3: 8, distribuicao: [{ guid: 'L1', m3: 8 }] }] }, 'novo', 8, (g) => vol[g]), [{ guid: 'L1', m3: 2 }, { guid: 'V1', m3: 3 }, { guid: 'V2', m3: 2 }, ].map((d, i, a) => (i === a.length - 1 ? { ...d, m3: 3 } : d)))
  conferir('distribuição inválida: soma acima do caminhão, peça de fora, repetida', [
    m.validarDistribuicao([{ guid: 'L1', m3: 5 }, { guid: 'V1', m3: 4 }], 8, ['L1', 'V1']), m.validarDistribuicao([{ guid: 'Z', m3: 1 }], 8, ['L1']),
    m.validarDistribuicao([{ guid: 'L1', m3: 1 }, { guid: 'L1', m3: 1 }], 8, ['L1']), m.validarDistribuicao([{ guid: 'L1', m3: 8 }], 8, ['L1']),
  ], ['A soma lançada nas peças (9 m³) passa do volume do caminhão (8 m³).', 'Peça fora desta concretagem.', 'Peça repetida na distribuição.', null])
}
{
  const m = await import('../src/lib/concretagem.js')
  conferir('nº da próxima concretagem: maior + 1; sem nenhuma, 1', [m.proximoNumeroConcretagem([{ numero: '3' }, { numero: '12A' }, {}]), m.proximoNumeroConcretagem([])], ['13', '1'])
  conferir('hora de início da equipe inválida é recusada', m.validarConcretagem({ data: '2026-12-08', classe: 'C30', pecas: ['x'], horaInicio: '25:00' }), 'Hora de início inválida (ex.: 07:00).')
}
{
  const m = await import('../src/lib/concretagem.js')
  const concs = [
    { id: 'a', pecas: ['L1', 'V1'], caminhoes: [{ id: '1', nf: '1', m3: 8, distribuicao: [{ guid: 'L1', m3: 8 }] }, { id: '2', nf: '2', m3: 8, distribuicao: [{ guid: 'L1', m3: 4 }, { guid: 'V1', m3: 4 }] }] },
    { id: 'b', pecas: ['P1'], caminhoes: [{ id: '3', nf: '3', m3: 2 }] },
  ]
  conferir('magenta: só a peça com mais de um caminhão', [...m.pecasComVariosCaminhoes(concs)], ['L1'])
  // L1 recebeu 12 de 12 (dois caminhões), V1 4 de 5 (falta), P1 2 de 2,05 (dentro dos 3%); sem volume de projeto fica de fora
  const vol = { L1: 12, V1: 5, P1: 2.05 }
  const comPlano = [...concs, { id: 'p', plano: true, pecas: ['V1'] }, { id: 'c', pecas: ['S1'], caminhoes: [{ id: '4', nf: '4', m3: 3 }] }]
  conferir('zerou: caminhão com todo o volume em peças; com saldo ou sem peça, não', [m.caminhaoZerou(concs[0].caminhoes[0], concs[0]), m.caminhaoZerou({ id: 'x', nf: 'x', m3: 8, distribuicao: [{ guid: 'L1', m3: 5 }] }, concs[0]), m.caminhaoZerou({ id: 'y', nf: 'y', m3: 8 }, { pecas: ['A', 'B'] })], [true, false, false])
  conferir('nº de caminhões: solicitado ÷ carga, para cima; sem solicitado, o projeto; sem carga, nada', [m.caminhoesDoPedido({ solicitado: 42.5, projeto: 40, carga: 8 }), m.caminhoesDoPedido({ projeto: 16, carga: 8 }), m.caminhoesDoPedido({ projeto: 16 })], [{ volume: 42.5, peloSolicitado: true, caminhoes: 6, ultimo: 2.5, cargas: [8, 8, 8, 8, 8, 2.5], cheios: 5 }, { volume: 16, peloSolicitado: false, caminhoes: 2, ultimo: 8, cargas: [8, 8], cheios: 2 }, null])
  conferir('término previsto antes do início e carga de caminhão absurda são recusados', [m.validarConcretagem({ data: '2026-12-10', classe: 'C30', pecas: ['x'], terminoPrevisto: '2026-12-09' }), m.validarConcretagem({ data: '2026-12-10', classe: 'C30', pecas: ['x'], cargaCaminhao: 50 }), m.validarConcretagem({ data: '2026-12-10', classe: 'C30', pecas: ['x'], terminoPrevisto: '2026-12-12', cargaCaminhao: 8 })], ['O término previsto não pode ser antes do início do serviço.', 'Carga de cada caminhão: um número em m³, maior que 0 e até 20 (ex.: 8).', null])
  conferir('saldo enquanto digita: resta, zera e passa; sem nada digitado, nada', [m.saldoDaDigitacao(8, [{ guid: 'a', m3: 3 }, { guid: 'b', m3: 2.5 }]), m.saldoDaDigitacao(8, [{ guid: 'a', m3: 5.4 }, { guid: 'b', m3: 2.6 }]).zerou, m.saldoDaDigitacao(8, [{ guid: 'a', m3: 9 }]).saldo, m.saldoDaDigitacao(8, [])], [{ soma: 5.5, saldo: 2.5, zerou: false }, true, -1, null])
  conferir('fck solicitado fora de 0–150 MPa é recusado', [m.validarConcretagem({ data: '2026-12-10', classe: 'C30', pecas: ['x'], fckSolicitado: 0 }), m.validarConcretagem({ data: '2026-12-10', classe: 'C30', pecas: ['x'], fckSolicitado: 35 })], ['fck solicitado: um número em MPa, maior que 0 e até 150 (ex.: 30).', null])
  conferir('lançamento concluído: lançado chegou ao projeto (folga de 3%)', [...m.pecasComLancamentoConcluido(comPlano, (g) => vol[g] ?? null)].sort(), ['L1', 'P1'])
}
{
  const m = await import('../src/lib/concretagem.js')
  const conc = { classe: 'C30', pecas: ['L1', 'V1', 'P1'], caminhoes: [
    { id: '1', nf: '10', m3: 8, classeExtra: 'C35', distribuicao: [{ guid: 'L1', m3: 8 }] },
    { id: '2', nf: '11', m3: 1, distribuicao: [{ guid: 'V1', m3: 1 }] },
  ] }
  const pecas = [
    { guid: 'L1', nome: 'L1', volumeIfc: 10, volumeDigitado: 10.2, classeIfc: 'C30', classeDigitada: null },
    { guid: 'V1', nome: 'V1', volumeIfc: 1, volumeDigitado: 1.2, classeIfc: 'C40', classeDigitada: 'C35' },
    { guid: 'P1', nome: 'P1', volumeIfc: null, volumeDigitado: 0.3, classeIfc: null, classeDigitada: 'C25' },
  ]
  conferir('divergências com o IFC: volume lançado, digitado, classes; dentro de 3% e sem IFC não acusa', m.divergenciasComIfc(conc, pecas).map((d) => `${d.nome}|${d.campo}|${d.informado}|${d.ifc}`), [
    'L1|Volume lançado|8,000 m³|10,000 m³', 'L1|Classe acrescentada (NF 10)|C35|C30',
    'V1|Volume digitado|1,200 m³|1,000 m³', 'V1|Classe digitada na peça|C35|C40', 'V1|Classe da concretagem|C30|C40',
  ])
  conferir('o relatório mostra a seção e marca a peça', (() => { const h = m.htmlRelatorioConcretagem({ obra: 'Obra (fictícia)', conc: { ...conc, data: '2026-12-08', titulo: 'T' }, pecas: pecas.map((p) => ({ ...p, tipo: 'Laje', andar: '1º', volume: p.volumeDigitado ?? p.volumeIfc })), resumo: m.resumoDaConcretagem({ ...conc, data: '2026-12-08' }, () => 1), hoje: '2026-12-08', geradoEm: 'agora' }); return [h.includes('Divergências com o IFC'), h.includes('⚠ Laje · V1')] })(), [true, true])
}
{
  const m = await import('../src/lib/concretagem.js')
  const conc = { horaInicio: '07:00', pedidoM3: 20, pecas: ['L1', 'V1'], caminhoes: [
    { id: '2', nf: '20', numero: 'B2', m3: 8, descarregado: true, usina: '07:40', chegada: '08:30', saida: '09:00', slump: 12, abatimentos: [12], distribuicao: [{ guid: 'L1', m3: 4 }, { guid: 'V1', m3: 3.5 }] },
    { id: '1', nf: '10', m3: 8, usina: '07:00', chegada: '07:30', saida: '08:00', slump: 10, abatimentos: [14] },
  ] }
  const e = m.estatisticasDaConcretagem(conc, (g) => ({ L1: 10, V1: 2 })[g])
  {
    const c3 = { data: '2026-11-28', classe: 'C35', fckSolicitado: 50, pedidoM3: 27, pecas: ['A', 'B'], caminhoes: [{ nf: '1', m3: 22, chegada: '08:00', classeNota: 'C50', distribuicao: [{ guid: 'A', m3: 10 }, { guid: 'B', m3: 12 }] }, { nf: '2', m3: 5, chegada: '09:00', distribuicao: [{ guid: 'A', m3: 2 }] }] }
    const ps = [{ guid: 'A', tipo: 'Bloco', nome: 'S1', andar: 'F', volume: 10, classeIfc: 'C35' }, { guid: 'B', tipo: 'Bloco', nome: 'S2', andar: 'F', volume: 11.896, classeIfc: 'C35' }]
    const res = (c) => m.resumoDaConcretagem(c, (g) => ps.find((p) => p.guid === g)?.volume ?? null)
    const q = m.quadroDaConcretagem(c3, ps, res(c3))
    conferir('quadro: classe IFC × solicitada, volume lançado e perda só do não lançado', [q.classesIfc, q.classesSolicitadas, q.volumeIfc, q.solicitado, q.lancado, q.difIfc, q.perda.total, q.perda.pct], [['C35'], ['C50'], 21.896, 27, 24, 2.104, 3, 11.1])
    const so1 = { ...c3, fckSolicitado: null, caminhoes: [{ ...c3.caminhoes[0], m3: 8, distribuicao: [] }] }
    conferir('sem fck solicitado vale a classe da nota; nada lançado = tudo perda, com o caminhão ainda aberto', [m.quadroDaConcretagem(so1, ps, res(so1)).classesSolicitadas, m.quadroDaConcretagem(so1, ps, res(so1)).pelaNota, m.quadroDaConcretagem(so1, ps, res(so1)).perda], [['C50'], true, { total: 8, pct: 100, abertos: 1 }])
    const html = m.htmlRelatorioConcretagem({ obra: 'Obra (fictícia)', conc: c3, pecas: ps, resumo: res(c3), hoje: '2026-12-17', geradoEm: '' })
    conferir('sem os quadros que o dono riscou', ['<div>Resultado<b', 'Entregue × pedido', 'Slump das notas'].filter((x) => html.includes(x)), [])
    conferir('o relatório traz as informações do quadro', ['Volume lançado<b>24,000 m³</b><small>2,104 a mais que o IFC', 'Classe do concreto (IFC)<b>C35', 'Classe solicitada<b class="reprovado">C50', 'Volume total dos elementos (IFC)<b>21,896 m³', 'Volume de concreto solicitado<b>27,000 m³', 'Perda total<b class="reprovado">3,000 m³ (11,1%)'].map((x) => html.includes(x)), [true, true, true, true, true, true])
  }
  conferir('estatística: volumes (caminhão sem distribuição conta a nota inteira)', e.volumes, { projeto: 12, nota: 16, descarregado: 15.5, difProjeto: 3.5, difProjetoPct: 29.2, naoDescarregado: 0.5, perdaPct: 3.1 })
  conferir('estatística: tempos (espera da equipe, lançamento, total, m³/h, parada entre caminhões)', e.tempos, { inicioEquipe: '07:00', primeiraChegada: '07:30', ultimoFim: '09:00', esperaInicial: 30, termino: '09:00', lancamento: 90, total: 120, m3PorHora: 10.3, paradas: 30 })
  conferir('estatística: melhor e pior trajeto, com a NF e a hora', [e.trajeto.melhor.nf, e.trajeto.melhor.chegada, e.trajeto.pior.nf, e.trajeto.media], ['10', '07:30', '20', 40])
  conferir('estatística: intervalo e acima de 2h30', [e.intervalo.media, e.acimaDoLimite], [60, 0])
  conferir('estatística: passa da meia-noite sem dar negativo', m.estatisticasDaConcretagem({ pecas: ['x'], caminhoes: [{ nf: '1', m3: 5, usina: '23:30', chegada: '00:10', saida: '00:40' }] }).porCaminhao[0].trajeto, 40)
  conferir('estatística: caminhão que chega antes do anterior terminar não conta obra parada', m.estatisticasDaConcretagem({ pecas: ['x'], caminhoes: [{ nf: '1', m3: 5, chegada: '08:00', saida: '08:30' }, { nf: '2', m3: 5, chegada: '08:10', saida: '08:40' }] }).tempos.paradas, 0)
  conferir('linha do tempo em SVG', m.graficoLinhaDoTempo(e).startsWith('<svg') && m.graficoLinhaDoTempo(e).includes('NF 20'), true)
}
{
  const m = await import('../src/lib/concretagem.js')
  const lista = [
    { id: 'a', numero: '2', data: '2026-12-08', pecas: ['x'], caminhoes: [] },
    { id: 'b', numero: '1', data: '2026-12-08', pecas: ['y'], caminhoes: [] },
    { id: 'c', numero: '3', data: '2026-12-09', pecas: ['z'], caminhoes: [] },
    { id: 'e', plano: true, numero: '1', data: '2026-12-08', pecas: ['x'] },
  ]
  conferir('relatório por nº: só aquela concretagem (a etapa do plano não entra)', m.concretagensPor(lista, { numero: ' 1 ' }).map((c) => c.id), ['b'])
  conferir('relatório por data: as do dia, na ordem do nº', m.concretagensPor(lista, { data: '2026-12-08' }).map((c) => c.id), ['b', 'a'])
  conferir('juntar relatórios: um documento, uma página por concretagem', (() => { const j = m.juntarRelatorios(['<html><head><style>x</style></head><body>A</body></html>', '<html><head></head><body>B</body></html>']); return [j.match(/<body>/g).length, j.includes('A</section><section style="break-before: page">B')] })(), [1, true])
}
{
  const m = await import('../src/lib/concretagem.js')
  const lista = [
    { id: 'a', numero: '10', data: '2026-12-01', pecas: ['x'], caminhoes: [{ nf: '1', m3: 8, chegada: '08:00', saida: '09:00' }] },
    { id: 'b', numero: '2', data: '2026-12-05', pecas: ['y'], caminhoes: [{ nf: '2', m3: 6, chegada: '10:00', saida: '10:30' }] },
    { id: 'c', numero: '', data: '2026-12-03', pecas: ['z'], caminhoes: [] },
  ]
  const vol = { x: 7, y: 6, z: 1 }
  conferir('todas por nº: 2, 10 e sem nº por último', m.resumoDasConcretagens(lista, (g) => vol[g]).linhas.map((l) => l.id), ['b', 'a', 'c'])
  conferir('todas por data, com período', m.resumoDasConcretagens(lista, (g) => vol[g], { ordem: 'data', de: '2026-12-02' }).linhas.map((l) => l.id), ['c', 'b'])
  conferir('totais de todas', (({ concretagens, caminhoes, nota, descarregado, projeto, difProjeto, m3PorHora }) => ({ concretagens, caminhoes, nota, descarregado, projeto, difProjeto, m3PorHora }))(m.resumoDasConcretagens(lista, (g) => vol[g]).totais), { concretagens: 3, caminhoes: 2, nota: 14, descarregado: 14, projeto: 14, difProjeto: 1, m3PorHora: 9.3 })
  conferir('juntar relatórios de tipos diferentes leva o estilo dos dois', (() => { const j = m.juntarRelatorios(['<html><head><style>a{}</style></head><body>A</body></html>', '<html><head><style>b{}</style></head><body>B</body></html>']); return [j.includes('a{}'), j.includes('b{}'), j.match(/<style>/g).length] })(), [true, true, 2])
  conferir('relatório de todas tem a tabela e o total', (() => { const h = m.htmlResumoDasConcretagens({ obra: 'Obra (fictícia)', resumo: m.resumoDasConcretagens(lista, (g) => vol[g]), ordem: 'numero', geradoEm: 'agora' }); return [h.includes('Concretagens da obra · por nº'), h.includes('Total · 3 concretagens')] })(), [true, true])
}
{
  const m = await import('../src/lib/concretagem.js')
  const conc = { horaInicio: '07:00', horaFim: '11:00', pecas: ['x'], caminhoes: [{ nf: '1', m3: 8, chegada: '08:00', saida: '09:00' }] }
  conferir('hora de término do Plano vale para a duração total', [m.estatisticasDaConcretagem(conc).tempos.total, m.estatisticasDaConcretagem(conc).tempos.termino], [240, '11:00'])
  conferir('hora de término inválida é recusada', m.validarConcretagem({ data: '2026-12-08', classe: 'C30', pecas: ['x'], horaFim: '9h' }), 'Hora de término inválida (ex.: 12:30).')
}
{
  // Plano em 3 passos: término previsto, carga do caminhão e fck solicitado ficam quando outra tela edita sem mandá-los
  const r = await dados.salvarConcretagemDoDia({ data: '2026-12-11', classe: 'C30', pecas: [guids[1]], terminoPrevisto: '2026-12-15', cargaCaminhao: 8, fckSolicitado: 35 })
  const c = r.data.filter((x) => x.pecas && !x.plano).at(-1)
  const ed = (await dados.salvarConcretagemDoDia({ id: c.id, data: '2026-12-11', classe: 'C30', pecas: c.pecas })).data.find((x) => x.id === c.id)
  conferir('editar sem os campos novos mantém término, carga e fck', [ed.terminoPrevisto, ed.cargaCaminhao, ed.fckSolicitado], ['2026-12-15', 8, 35])
  const fin = (await dados.salvarConcretagemDoDia({ ...ed, finalizada: '2026-12-11', horaFim: '16:42' })).data.find((x) => x.id === c.id)
  const semMandar = (await dados.salvarConcretagemDoDia({ id: c.id, data: '2026-12-11', classe: 'C30', pecas: c.pecas })).data.find((x) => x.id === c.id)
  conferir('finalizar grava dia e hora; editar sem mandar mantém', [fin.finalizada, fin.horaFim, semMandar.finalizada], ['2026-12-11', '16:42', '2026-12-11'])
  conferir('início depois do término já salvo é recusado', (await dados.salvarConcretagemDoDia({ id: c.id, data: '2026-12-20', classe: 'C30', pecas: c.pecas })).erro, 'O término previsto não pode ser antes do início do serviço.')
}
{
  const m = await import('../src/lib/concretagem.js')
  conferir('classe vazia passa (opcional); escrita errada não', [m.validarConcretagem({ data: '2026-12-10', classe: '', pecas: ['x'] }), m.validarConcretagem({ data: '2026-12-10', classe: 'abc', pecas: ['x'] })], [null, 'Classe do concreto inválida (ex.: C30).'])
  conferir('duração: mesmo dia, virando a noite, até agora e sem início', [
    m.duracaoDaConcretagem({ data: '2026-12-10', horaInicio: '07:00', finalizada: '2026-12-10', horaFim: '11:35' }),
    m.duracaoDaConcretagem({ data: '2026-12-10', horaInicio: '22:00', finalizada: '2026-12-11', horaFim: '01:30' }),
    m.duracaoDaConcretagem({ data: '2026-12-10', horaInicio: '07:00' }, { dia: '2026-12-10', hora: '07:40' }),
    m.duracaoDaConcretagem({ data: '2026-12-10', finalizada: '2026-12-10', horaFim: '11:00' }),
  ], [275, 210, 40, null])
  conferir('texto da duração', [m.textoMinutos(275), m.textoMinutos(40), m.textoMinutos(null)], ['4h35', '40 min', '—'])
}

{
  const m = await import('../src/lib/concretagem.js')
  const p = m.caminhoesDoPedido({ solicitado: 25, carga: 8.5 })
  conferir('25 m³ em caminhões de 8,5: dois cheios e o último quebrado com 8', [p.caminhoes, p.cargas, p.cheios], [3, [8.5, 8.5, 8], 2])
  const conc2 = { pecas: ['A', 'B', 'C'] }
  const cam = { id: 'k', nf: '1', m3: 8, distribuicao: [{ guid: 'A', m3: 3 }] }
  conferir('lançar nos blocos: saldo sem nada lançado = nota; com 3 lançados = 5; descarregado = 0',
    [m.saldoParaLancar({ id: 'n', nf: '2', m3: 8 }, conc2), m.saldoParaLancar(cam, conc2), m.saldoParaLancar({ ...cam, descarregado: true }, conc2)], [8, 5, 0])
  const concsE = [{ id: 'c1', data: '2026-12-10', pecas: ['A', 'B'], caminhoes: [cam, { id: 'z', nf: '9', m3: 2, distribuicao: [{ guid: 'B', m3: 2 }] }, { id: 'n', nf: '5', m3: 8 }] }]
  conferir('caminhões para lançar: com saldo (também sem nada lançado); o que zerou sai',
    m.caminhoesParaLancar(concsE).map((x) => [x.nf, x.saldo]), [['1', 5], ['5', 8]])
  conferir('caminhões no elemento: os que já lançaram nele, com o m³ e o que resta',
    m.caminhoesNoElemento(concsE, 'A').map((x) => [x.nf, x.noElemento, x.saldo]), [['1', 3, 5]])
  conferir('passou do projeto: 0,7 em 0,375 passa 0,325; dentro dos 3% não; sem projeto não',
    [m.passouDoProjeto(0.7, 0.375), m.passouDoProjeto(0.385, 0.375), m.passouDoProjeto(1, null)], [0.325, 0, 0])
  const conclu = m.concluirCaminhao({ id: 'k', nf: '1', m3: 8, chegada: '10:30' }, '11:20')
  conferir('concluir: marca descarregado com a hora, que vira o fim do lançamento; desfazer volta como era',
    [conclu.descarregado, conclu.concluidoEm, conclu.saida, m.desfazerConclusao(conclu)], [true, '11:20', '11:20', { id: 'k', nf: '1', m3: 8, chegada: '10:30' }])
  conferir('concluir mantém o fim do lançamento já informado', m.concluirCaminhao({ id: 'k', saida: '11:00' }, '11:20').saida, '11:00')
  conferir('concluído sem zerar: o que sobrou é perda; sem nada lançado, tudo', [m.perdaDoCaminhao({ ...cam, descarregado: true }, conc2), m.perdaDoCaminhao({ id: 'v', nf: '7', m3: 8, descarregado: true }, conc2)], [5, 8])
  conferir('início da concretagem: o informado, senão a 1ª chegada; sem nada, null',
    [m.inicioDaConcretagem({ horaInicio: '07:00', caminhoes: [{ chegada: '08:00' }] }), m.inicioDaConcretagem({ caminhoes: [{ chegada: '09:10' }, { chegada: '08:05' }] }), m.inicioDaConcretagem({ caminhoes: [] })], ['07:00', '08:05', null])
  const agora = { dia: '2026-12-17', hora: '14:53' }
  const retro = { data: '2026-11-28', horaInicio: '07:00', caminhoes: [] }
  conferir('finalizar retroativa: sugere o dia dela com a hora em branco; de hoje, agora; já finalizada, o gravado',
    [m.terminoSugerido(retro, agora), m.terminoSugerido({ ...retro, data: agora.dia }, agora), m.terminoSugerido({ ...retro, finalizada: '2026-11-29', horaFim: '01:10' }, agora)],
    [{ dia: '2026-11-28', hora: '' }, agora, { dia: '2026-11-29', hora: '01:10' }])
  const prob = (dia, hora, c = retro) => m.problemaDoTermino(c, { dia, hora }, agora)
  conferir('término: vale no dia e virando a noite; recusa sem hora, antes do início, no futuro e sem início',
    [prob('2026-11-28', '12:30'), prob('2026-11-29', '01:10'), prob('2026-11-28', ''), prob('2026-11-28', '06:00'), prob('2026-12-17', '14:54'), prob('2026-11-28', '12:30', { ...retro, horaInicio: null })],
    [null, null, 'Informe a hora do término.', 'O término não pode ser antes do início da concretagem.', 'O término não pode ser no futuro.', 'Falta a hora de início da concretagem.'])
  conferir('dia do concreto completo: o da última concretagem da peça; incompleta fica de fora',
    m.diaDoConcretoCompleto([{ id: '1', data: '2026-11-28', pecas: ['A', 'B'], caminhoes: [] }, { id: '2', data: '2026-11-30', pecas: ['A'], caminhoes: [] }], new Set(['A'])), { A: '2026-11-30' })
  conferir('tempos: usina 10:00 → obra 10:30 → fim 11:20', m.temposDoCaminhao({ usina: '10:00', chegada: '10:30', saida: '11:20' }), { usina: '10:00', chegada: '10:30', inicio: null, fim: '11:20', trajeto: 30, espera: null, descarga: 50, total: 80 })
  const comInicio = m.temposDoCaminhao({ usina: '10:00', chegada: '10:30', inicioDescarga: '10:45', saida: '11:20' })
  conferir('com o início da descarga: 15 min de espera e 35 descarregando', [comInicio.inicio, comInicio.espera, comInicio.descarga], ['10:45', 15, 35])
  conferir('início da descarga fora da ordem é recusado', ['10:20', '11:30', '25:00', '10:45', null].map((h) => m.problemaDoInicioDescarga({ chegada: '10:30', saida: '11:20' }, h)),
    ['O início da descarga não pode ser antes da chegada na obra.', 'O início da descarga não pode ser depois do fim.', 'Hora de início da descarga inválida.', null, null])
  conferir('lançar de novo no mesmo bloco soma; bloco novo começa do zero', [m.somarNoBloco(cam, conc2, 'A', 1.5), m.somarNoBloco(cam, conc2, 'B', 2)], [4.5, 2])
}

{
  const m = await import('../src/lib/concretagem.js')
  const hoje = '2026-12-18'
  const c = { id: 'x', numero: '5', data: '2026-12-15', pecas: ['A'], caminhoes: [] }
  const reg = (data) => ({ data, motivo: 'Chuva ou mau tempo', justificativa: 'Choveu o dia todo', em: hoje, por: 'Eng.' })
  const falhou = { ...c, naoRealizadas: [reg('2026-12-15')] }
  const certo = { motivo: 'Chuva ou mau tempo', justificativa: 'Choveu o dia todo' }
  conferir('programada: vencida sem nada, registrada, remarcada, hoje ainda não venceu, com caminhão e finalizada',
    [c, falhou, { ...falhou, data: '2026-12-20' }, { ...c, data: hoje }, { ...c, caminhoes: [{}] }, { ...c, finalizada: '2026-12-15' }].map((x) => m.situacaoProgramada(x, hoje)),
    ['sem_justificativa', 'nao_realizada', 'programada', 'programada', 'realizada', 'realizada'])
  conferir('não realizada: motivo e justificativa obrigatórios; nova data depois; recusa adiantada, com caminhão e repetida',
    [m.validarNaoRealizada(c, certo, hoje), m.validarNaoRealizada(c, { ...certo, motivo: '' }, hoje), m.validarNaoRealizada(c, { ...certo, justificativa: '   ' }, hoje), m.validarNaoRealizada(c, { ...certo, novaData: '2026-12-15' }, hoje), m.validarNaoRealizada({ ...c, data: '2026-12-19' }, certo, hoje), m.validarNaoRealizada({ ...c, caminhoes: [{}] }, certo, hoje), m.validarNaoRealizada(falhou, certo, hoje)].map((x) => x && x.slice(0, 24)),
    [null, 'Escolha o motivo.', 'Escreva a justificativa:', 'A nova data precisa ser ', 'A data programada ainda ', 'Esta concretagem já tem ', 'Esta concretagem já está'])
  const duas = { ...c, data: '2026-12-22', naoRealizadas: [reg('2026-12-15'), reg('2026-12-17')] }
  conferir('histórico: cada falha com a data para onde foi remarcada', m.historicoNaoRealizada(duas).map((x) => x.novaData), ['2026-12-17', '2026-12-22'])
  const res = m.resumoDasConcretagens([falhou, { ...duas, id: 'y', numero: '6' }], () => 10, { hoje })
  conferir('resumo: conta a não realizada, tira o projeto dela do total e lista todas as falhas', [res.totais.naoRealizadas, res.totais.projeto, res.naoRealizadas.length], [1, 10, 3])
  const html = m.htmlResumoDasConcretagens({ obra: 'Obra', resumo: res, geradoEm: 'x' })
  conferir('relatório de todas mostra a situação e a justificativa', [html.includes('>NÃO REALIZADA<'), html.includes('Choveu o dia todo')], [true, true])

  // gravação: recusa sem justificativa, registra, trava caminhão e término, remarca, desfaz
  const ult = (r) => r.data.filter((x) => x.pecas && !x.plano).at(-1)
  const n = ult(await dados.salvarConcretagemDoDia({ data: '2020-01-10', classe: 'C30', pecas: [guids[2]] }))
  const busca = async () => (await dados.listarConcretagens()).data.find((x) => x.id === n.id)
  conferir('vencida não troca de data sem justificar', (await dados.salvarConcretagemDoDia({ ...n, data: '2020-01-20' })).erro?.includes('registre "Não foi realizada"'), true)
  conferir('sem justificativa recusa', (await dados.registrarNaoRealizada(n.id, { motivo: 'Outro', justificativa: '' })).erro?.startsWith('Escreva a justificativa'), true)
  await dados.marcarExecucaoPeca([guids[2]], { inicio: '2020-01-10' })
  conferir('registra', (await dados.registrarNaoRealizada(n.id, certo)).erro, null)
  conferir('tira o início marcado na peça', (await dados.listarExecucaoObra()).data.some((x) => x.guid === guids[2]), false)
  conferir('não realizada não recebe término', (await dados.salvarConcretagemDoDia({ ...n, horaInicio: '07:00', finalizada: '2020-01-10', horaFim: '10:00' })).erro?.startsWith('Esta concretagem está registrada'), true)
  conferir('remarca e guarda o histórico', [(await dados.salvarConcretagemDoDia({ ...n, data: '2020-01-20' })).erro, (await busca()).data, (await busca()).naoRealizadas.length], [null, '2020-01-20', 1])
  conferir('desfaz: volta a data e some o registro', [(await dados.desfazerNaoRealizada(n.id)).erro, (await busca()).data, (await busca()).naoRealizadas.length], [null, '2020-01-10', 0])
}

{ // Vários concretos na mesma concretagem (pedido do dono, 22/12)
  const L = await import('../src/lib/concretagem.js')
  conferir('concretagem antiga: um pedido pelo fck e volume solicitado', L.pedidosDaConcretagem({ fckSolicitado: 30, pedidoM3: 12 }), [{ fck: 30, m3: 12 }])
  conferir('sem pedido nenhum', L.pedidosDaConcretagem({}), [])
  conferir('fck repetido é recusado', L.validarPedidos([{ fck: 30, m3: 8 }, { fck: 30, m3: 4 }]), 'Há dois pedidos com o mesmo fck: junte os volumes numa linha só.')
  conferir('2º concreto sem fck é recusado', L.validarPedidos([{ fck: 30, m3: 8 }, { fck: null, m3: 4 }]), 'Concreto 2: informe o fck solicitado.')
  const pilar = guids[0]
  const rc = await dados.salvarConcretagemDoDia({ data: '2026-12-11', classe: 'C30', pecas: [pilar], pedidos: [{ fck: 30, m3: 16 }, { fck: 40, m3: 8 }] })
  const conc = rc.data.filter((c) => c.pecas && !c.plano).at(-1)
  conferir('grava os dois pedidos; o 1º é o fck solicitado e o volume é a soma', [conc.fckSolicitado, conc.pedidoM3, conc.pedidos.length], [30, 24, 2])
  const base = { m3: 8, chegada: '08:00', slump: 10, abatimentos: [10] }
  conferir('caminhão com fck que não foi pedido é recusado', (await dados.salvarCaminhaoDoDia(conc.id, { ...base, nf: 'P1', fckPedido: 35 })).erro, 'Esse fck não está entre os concretos pedidos nesta concretagem.')
  await dados.salvarCaminhaoDoDia(conc.id, { ...base, nf: 'P1', fckPedido: 40, fckNota: 35 })
  const r2 = await dados.salvarCaminhaoDoDia(conc.id, { ...base, nf: 'P2' })
  const c2 = r2.data.find((c) => c.id === conc.id)
  conferir('sem escolher, o caminhão é do 1º pedido', c2.caminhoes.map((k) => k.fckPedido), [40, 30])
  conferir('fck da nota comparado com o do pedido do caminhão', L.alertasDoCaminhao(c2.caminhoes[0], c2.classe, L.fckDoCaminhao(c2.caminhoes[0], c2)).some((a) => a.includes('abaixo do solicitado (40 MPa)')), true)
  conferir('volume por fck: o entregue vai pelo fck da nota; o pedido sem entrega aparece com zero', L.volumePorFck(c2).map((l) => [l.fck, l.solicitado, l.entregue, l.notas, l.semFckNaNota]), [[30, 16, 8, ['P2'], ['P2']], [35, null, 8, ['P1'], []], [40, 8, 0, [], []]])
  {
    const cam = (nf, m3, outros) => ({ nf, m3, chegada: '08:00', ...outros })
    const cf = { data: '2026-12-11', classe: 'C35', fckSolicitado: 40, pedidoM3: 26, pedidos: [{ fck: 40, m3: 8 }, { fck: 50, m3: 18 }], pecas: ['A', 'B'], caminhoes: [
      cam('1', 8, { fckPedido: 40, fckNota: 40, distribuicao: [{ guid: 'A', m3: 7.5 }] }), cam('2', 9, { fckPedido: 40, classeNota: 'C50', distribuicao: [{ guid: 'A', m3: 5 }, { guid: 'B', m3: 4 }] }), cam('3', 8.5, { fckPedido: 50, fckNota: 50 })] }
    conferir('nota de um fck marcada no pedido de outro: conta no da nota e avisa', L.volumePorFck(cf).map((l) => [l.fck, l.solicitado, l.entregue, l.lancado, l.outroPedido]), [[40, 8, 8, 7.5, []], [50, 18, 17.5, 9, [{ nf: '2', marcado: 40 }]]])
    const html = L.htmlRelatorioConcretagem({ obra: 'Obra (fictícia)', conc: cf, pecas: [], resumo: L.resumoDaConcretagem(cf, () => null), hoje: '2026-12-11', geradoEm: '' })
    conferir('o relatório mostra o entregue de cada fck, no quadro e na tabela, e o aviso', ['25,500 m³</b><small>fck 40: 8,000 m³<br>fck 50: 17,500 m³', 'Volume entregue na obra por fck', '-0,500 m³', 'NF 2: a nota é fck 50, mas o caminhão está marcado no pedido de fck 40'].map((x) => html.includes(x)), [true, true, true, true])
    conferir('um concreto só, sem fck em lugar nenhum: vale a classe da concretagem', L.volumePorFck({ classe: 'C30', pedidoM3: 10, pecas: ['A'], caminhoes: [cam('9', 8)] }).map((l) => [l.fck, l.solicitado, l.entregue, l.lancado, l.outroPedido.length]), [[30, 10, 8, 8, 0]])
  }
  const r3 = await dados.salvarConcretagemDoDia({ ...c2, pedidoM3: 5, fckSolicitado: 25, pedidos: undefined })
  const c3 = r3.data.find((c) => c.id === conc.id)
  conferir('quem não manda os pedidos não desfaz os vários concretos', [c3.pedidos.length, c3.pedidoM3, c3.fckSolicitado], [2, 24, 30])
  const r4 = await dados.salvarConcretagemDoDia({ ...c3, pedidos: [{ fck: 30, m3: 20 }] })
  conferir('volta a um concreto só', [r4.data.find((c) => c.id === conc.id).pedidos, r4.data.find((c) => c.id === conc.id).pedidoM3], [null, 20])
  const c4 = r4.data.find((c) => c.id === conc.id)
  const r5 = await dados.salvarConcretagemDoDia({ ...c4, finalizada: undefined })
  conferir('regravar copiando a concretagem de um concreto só não apaga o fck nem o volume', [r5.data.find((c) => c.id === conc.id).fckSolicitado, r5.data.find((c) => c.id === conc.id).pedidoM3], [30, 20])
  const q = L.quadroDaConcretagem(c2, [], L.resumoDaConcretagem(c2, () => null))
  conferir('relatório: classes solicitadas e volume por fck', [q.classesSolicitadas, q.porFck.length], [['C30', 'C40'], 3])
}

console.log(`${ok}/${tot} — concretagem do dia`)
process.exit(ok === tot ? 0 : 1)
