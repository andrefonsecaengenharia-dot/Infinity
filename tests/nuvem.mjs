// Gravar o 4D-5D no servidor: com um servidor de mentira (sem internet), confere que o que
// a tela vê é o que está no servidor, que outro aparelho não é apagado e que falha não finge salvar.
import { readFileSync } from 'node:fs'
import * as dados from '../src/lib/dados.js'
import { precosPadrao } from '../src/lib/orcamento4d.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

// Servidor de mentira: a tabela obra_estado (com versão por linha) e a pasta de arquivos.
function servidorDeMentira() {
  const linhas = new Map()
  const arquivos = new Map()
  let relogio = 0
  const s = { linhas, arquivos, falhar: false }
  function consulta(op, valores) {
    const filtros = []
    const q = {
      eq(c, v) { filtros.push([c, v]); return q },
      in(c, vs) { filtros.push([c, vs]); return q },
      select() { return q },
      then(res, rej) { return Promise.resolve().then(executar).then(res, rej) },
    }
    function executar() {
      if (s.falhar) return { data: null, error: { message: 'sem internet' } }
      const casa = (l) => filtros.every(([c, v]) => (Array.isArray(v) ? v.includes(l[c]) : l[c] === v))
      const copia = (l) => JSON.parse(JSON.stringify(l))
      if (op === 'select') return { data: [...linhas.values()].filter(casa).map(copia), error: null }
      if (op === 'insert') {
        const k = `${valores.obra_id}|${valores.chave}`
        if (linhas.has(k)) return { data: null, error: { code: '23505', message: 'duplicada' } }
        linhas.set(k, { ...valores, atualizado_em: `v${++relogio}` })
        return { data: [copia(linhas.get(k))], error: null }
      }
      const alvo = [...linhas.entries()].filter(([, l]) => casa(l))
      if (op === 'update') for (const [, l] of alvo) Object.assign(l, valores, { atualizado_em: `v${++relogio}` })
      if (op === 'delete') for (const [k] of alvo) linhas.delete(k)
      return { data: alvo.map(([, l]) => copia(l)), error: null }
    }
    return q
  }
  s.from = () => ({ select: () => consulta('select'), insert: (v) => consulta('insert', v), update: (v) => consulta('update', v), delete: () => consulta('delete') })
  s.storage = {
    from: () => ({
      upload: async (c, blob) => { arquivos.set(c, blob); return { error: null } }, // guarda o arquivo como veio (o IFC vai comprimido)
      download: async (c) => ({ data: arquivos.get(c), error: null }),
      remove: async (cs) => { cs.forEach((c) => arquivos.delete(c)); return { error: null } },
      createSignedUrls: async (cs) => { s.pedidosDeLink = (s.pedidosDeLink ?? 0) + 1; return { data: cs.map((c) => (s.negarFotos ? { path: c, signedUrl: null, error: 'Object not found' } : { path: c, signedUrl: 'https://link.invalid/' + c })), error: null } },
    }),
  }
  s.outroAparelho = (k, mudar) => { const l = linhas.get(k); mudar(l.dados); l.atualizado_em = `v${++relogio}` }
  return s
}

const G = '1abcdefghijklmnopqrstu'
const servidor = servidorDeMentira()
dados.definirUsuarioAtual((await dados.entrarComoDemo('engenheiro')).data)
dados.definirObraAtual('o1')
dados.usarServidorDeTeste(servidor)
await dados.carregarDadosDaObra()

// Gravou no servidor.
const r1 = await dados.marcarExecucaoPeca([G], { inicio: '2026-11-30' })
conferir('marcar a peça grava no servidor', [r1.erro, servidor.linhas.get('o1|execucao_obra')?.dados[G]?.inicio], [null, '2026-11-30'])

// Outro aparelho salvou depois: não se apaga o que ele fez; a tela volta ao do servidor.
servidor.outroAparelho('o1|execucao_obra', (d) => { d[G].fim = '2026-12-02' })
const r2 = await dados.marcarExecucaoPeca([G], { inicio: '2026-11-29' })
conferir('outro aparelho salvou antes: recusa com aviso', r2.erro?.startsWith('Outro aparelho salvou'), true)
conferir('o do outro aparelho continua no servidor', servidor.linhas.get('o1|execucao_obra').dados[G], { guid: G, inicio: '2026-11-30', horaInicio: null, fim: '2026-12-02', horaFim: null, m3: null, m3Solicitado: null, aco: null, por: 'André' })
await dados.carregarDadosDaObra()
conferir('ao abrir de novo, vê o do outro aparelho', (await dados.listarExecucaoObra()).data[0].fim, '2026-12-02')
conferir('depois de abrir de novo, grava normal', (await dados.marcarExecucaoPeca([G], { inicio: '2026-11-28' })).erro, null)

// Sem internet: avisa e a tela não mostra como salvo.
const tipo = Object.keys(precosPadrao())[0]
const antes = (await dados.obterPrecos()).data[tipo]
servidor.falhar = true
const r3 = await dados.salvarPreco(tipo, 999)
servidor.falhar = false
conferir('sem internet: avisa que não salvou', r3.erro?.startsWith('Não salvou no servidor'), true)
conferir('sem internet: o preço volta ao que estava', (await dados.obterPrecos()).data[tipo], antes)

// Duas gravações seguidas chegam na ordem: a última ganha.
const [a, b] = await Promise.all([dados.salvarPreco(tipo, 10), dados.salvarPreco(tipo, 20)])
conferir('duas gravações seguidas: as duas salvam, na ordem', [a.erro, b.erro, servidor.linhas.get('o1|precos').dados[tipo]], [null, null, 20])

// Caminhão do concreto: falha não deixa caminhão fantasma (clicar de novo não duplica).
servidor.falhar = true
await dados.salvarCaminhao(G, { data: '2026-11-30', chegada: '08:00', saida: '', slump: 10 })
servidor.falhar = false
conferir('caminhão que não salvou some da tela', (await dados.listarConcretagens()).data.length, 0)
await dados.salvarCaminhao(G, { data: '2026-11-30', chegada: '08:00', saida: '', slump: 10 })
conferir('salvar de novo cria um só', servidor.linhas.get('o1|concretagens').dados.length, 1)

// IFC: o arquivo vai para a pasta da obra e volta ao abrir a obra.
const ifc = readFileSync(new URL('../public/exemplo.ifc', import.meta.url), 'utf8')
const r4 = await dados.importarIfc(ifc, 'exemplo.ifc')
const subido = [...servidor.arquivos.entries()][0]
conferir('IFC: guardado comprimido na pasta da obra', [r4.erro, servidor.arquivos.size, subido[0].startsWith('o1/m1-') && subido[0].endsWith('.ifc.gz'), subido[1].size < ifc.length / 2], [null, 1, true, true])
servidor.falhar = true
const r5 = await dados.importarIfc(ifc, 'outro.ifc', { acrescentar: true })
servidor.falhar = false
conferir('IFC que não salvou: avisa, apaga o arquivo e a obra continua com um', [Boolean(r5.erro), servidor.arquivos.size, (await dados.obterArquivoIfc()).data.length], [true, 1, 1])
// Versão leve do 3D (22/12): o computador grava ao lado do IFC e o celular recebe ao abrir a obra
const leveBytes = new Uint8Array([73, 78, 70, 76, 69, 86, 69, 49, 1, 2, 3, 4, 5])
const idIfc = (await dados.obterArquivoIfc()).data[0].id
const rl = await dados.salvarVersaoLeve(idIfc, leveBytes)
conferir('versão leve: guardada ao lado do IFC, na pasta da obra', [rl.erro, rl.data, [...servidor.arquivos.keys()].some((c) => c.startsWith('o1/m1-') && c.endsWith('.leve.gz'))], [null, true, true])
conferir('versão leve: gravar de novo não sobe outra vez', (await dados.salvarVersaoLeve(idIfc, leveBytes)).data, false)
await dados.carregarDadosDaObra()
conferir('versão leve: volta ao abrir a obra', Array.from((await dados.obterArquivoIfc()).data[0].leve ?? []), Array.from(leveBytes))
// Abrir rápido: com a versão leve e o modelo já lido, o IFC nem é baixado
const abertoRapido = (await dados.obterArquivoIfc()).data[0]
const elementosAntes = (await dados.obterModeloIfc()).data.elementos.length
conferir('modelo lido: guardado ao lado do IFC e a obra abre sem o IFC', [[...servidor.arquivos.keys()].some((c) => c.startsWith('o1/m1-') && c.endsWith('.modelo.gz')), abertoRapido.texto, abertoRapido.modeloGuardado, elementosAntes > 0], [true, null, true, true])
// modelo guardado por um leitor antigo: não vale, o aparelho volta a ler o IFC
const chaveModelo = [...servidor.arquivos.keys()].find((c) => c.endsWith('.modelo.gz'))
const guardadoBom = servidor.arquivos.get(chaveModelo)
servidor.arquivos.set(chaveModelo, await new Response(new Blob([JSON.stringify({ versao: 0, modelo: { elementos: [] } })]).stream().pipeThrough(new CompressionStream('gzip'))).blob())
await dados.carregarDadosDaObra()
const lidoDeNovo = (await dados.obterArquivoIfc()).data[0]
conferir('modelo lido de versão antiga: lê o IFC de novo, com os mesmos elementos', [typeof lidoDeNovo.texto, lidoDeNovo.modeloGuardado, (await dados.obterModeloIfc()).data.elementos.length], ['string', false, elementosAntes])
servidor.arquivos.set(chaveModelo, guardadoBom)
await dados.carregarDadosDaObra()
await dados.carregarDadosDaObra()
conferir('IFC volta ao abrir a obra', (await dados.obterModeloIfc()).data.elementos.length > 0, true)
// Outra disciplina só para ver (29/12): volta ao abrir a obra ainda fora das contas, e tirá-la apaga só o arquivo dela
const contam = (await dados.obterModeloIfc()).data.elementos.length
const arquivosAntes = servidor.arquivos.size
const rDisc = await dados.importarIfc(ifc, 'hidraulica.ifc', { soVer: true, disciplina: 'hidraulica' })
await dados.carregarDadosDaObra()
const comDisc = (await dados.obterModeloIfc()).data
conferir('disciplina só para ver: guardada e, ao abrir, fora das contas', [rDisc.erro, comDisc.elementos.length, comDisc.modelos.map((m) => [m.id, m.disciplina, Boolean(m.soVer)]).at(-1), (await dados.obterArquivosComDisciplinas()).data.length], [null, contam, ['m2', 'hidraulica', true], 2])
const rTira = await dados.removerIfc('m2')
conferir('tirar a disciplina apaga só o arquivo dela', [rTira.erro, servidor.arquivos.size, servidor.linhas.get('o1|ifcs').dados.length], [null, arquivosAntes, 1])

// Diário com foto: a foto vai para a pasta, a linha guarda só o caminho; ao abrir vira link.
// O formato que a tela manda (lerFotosLocais): { nome, url: link blob: }.
const FOTO = { nome: 'frente.jpg', url: URL.createObjectURL(new Blob(['jpg'], { type: 'image/jpeg' })) }
const jpgs = () => [...servidor.arquivos.keys()].filter((c) => c.endsWith('.jpg')).length
const r6 = await dados.lancarDiario({ data: '2026-11-30', fotos: [FOTO] })
const linhaDiario = servidor.linhas.get('o1|diarios').dados.diarios[0]
conferir('diário grava, com a foto na pasta da obra', [r6.erro, linhaDiario.fotos[0].url.startsWith('foto:o1/'), jpgs()], [null, true, 1])
await dados.carregarDadosDaObra()
conferir('ao abrir a obra, a foto vem como link', (await dados.listarDiarios()).data[0].fotos[0].url.startsWith('https://link.invalid/o1/'), true)
await dados.lancarDiario({ data: '2026-12-01' })
conferir('gravar de novo não sobe a mesma foto outra vez', [jpgs(), servidor.linhas.get('o1|diarios').dados.diarios.find((d) => d.data === '2026-11-30').fotos[0].url.startsWith('foto:o1/')], [1, true])
const gif = { nome: 'x.gif', url: URL.createObjectURL(new Blob(['gif'], { type: 'image/gif' })) }
const r8 = await dados.lancarDiario({ data: '2026-12-02', fotos: [gif] })
conferir('imagem GIF: avisa e o diário não fica como salvo', [r8.erro?.includes('JPG, PNG ou WebP'), (await dados.listarDiarios()).data.some((d) => d.data === '2026-12-02')], [true, false])

// Funcionários da obra: cadastro grava e volta; sem nome é recusado; repetido também.
conferir('funcionário sem nome recusado', (await dados.salvarFuncionario({ nome: '', funcao: 'Pedreiro' })).erro, 'Escreva o nome do funcionário.')
const r7 = await dados.salvarFuncionario({ nome: 'Fulano de Teste', funcao: 'Armador', empresa: '' })
conferir('funcionário cadastrado e no servidor', [r7.erro, servidor.linhas.get('o1|funcionarios').dados.funcionarios.some((x) => x.nome === 'Fulano de Teste')], [null, true])
conferir('o mesmo nome de novo é recusado', (await dados.salvarFuncionario({ nome: 'fulano de teste', funcao: 'Armador' })).erro, 'Fulano de Teste já está cadastrado nesta obra.')
await dados.carregarDadosDaObra()
conferir('funcionário volta ao abrir a obra', (await dados.listarFuncionarios()).data.some((x) => x.nome === 'Fulano de Teste'), true)

// Medição de contrato ainda não grava no servidor: recusa em vez de perder no F5.
conferir('medição recusa com aviso', (await dados.registrarMedicao({})).erro, 'Esta parte ainda não grava no servidor. Por enquanto, use o Infinity 4D-5D.')

// O aviso de salvamento: salvo, erro e "Salvar agora".
dados.dispensarErroDeSalvamento() // os testes de cima deixaram erros de propósito
let visto = null
const parar = dados.ouvirSalvamento((s) => { visto = s })
await dados.marcarExecucaoPeca([G], { inicio: '2026-11-27' })
conferir('aviso: salvo, com a hora', [visto.pendentes, visto.erro, /^\d\d:\d\d$/.test(visto.salvoEm)], [0, null, true])
servidor.falhar = true
await dados.marcarExecucaoPeca([G], { inicio: '2026-11-26' })
conferir('aviso: mostra que não salvou', visto.erro?.startsWith('Não salvou no servidor'), true)
servidor.falhar = false
const versaoAntes = servidor.linhas.get('o1|execucao_obra').atualizado_em
conferir('Salvar agora não esconde o erro (a mudança voltou atrás) e não regrava o que não mudou', [(await dados.salvarTudo()).erro, visto.erro?.includes('refaça'), servidor.linhas.get('o1|execucao_obra').atualizado_em], [null, true, versaoAntes])
dados.dispensarErroDeSalvamento()
conferir('Ok tira o aviso de erro', visto.erro, null)
servidor.falhar = true
await dados.marcarExecucaoPeca([G], { inicio: '2026-11-25' })
servidor.falhar = false
await dados.salvarPreco(tipo, 30)
conferir('erro de um assunto não some porque outro salvou', visto.erro?.includes('refaça'), true)
dados.dispensarErroDeSalvamento()
parar()

// Outro aparelho salvou: o app percebe ao voltar para a tela, e depois de trazer não percebe mais.
conferir('sem mudança de fora: nada novo', await dados.temNovidadeNoServidor(), false)
servidor.outroAparelho('o1|execucao_obra', (d) => { d[G].fim = '2026-12-05' })
conferir('outro aparelho salvou: tem novidade', await dados.temNovidadeNoServidor(), true)
await dados.carregarDadosDaObra()
conferir('depois de trazer: nada novo', await dados.temNovidadeNoServidor(), false)

// Canteiro da simulação: portão e material ficam no servidor; material inválido é recusado.
conferir('material sem entrega com data é recusado', (await dados.salvarCanteiro({ materiais: [{ nome: 'Aço', unidade: 'kg', entregas: [{ data: '', quantidade: 1 }] }] })).erro, 'Aço: Cada entrega precisa de uma data.')
const r9 = await dados.salvarCanteiro({ portao: { x: 1.5, y: 0, z: -2 }, materiais: [{ nome: 'Aço', unidade: 'kg', posicao: { x: 3, z: 4 }, entregas: [{ data: '2026-12-01', quantidade: 500 }], consumo: { uid: 1, quantidade: 400 } }] })
const linhaCanteiro = servidor.linhas.get('o1|canteiro')?.dados
conferir('canteiro no servidor (portão só x e z, material com id)', [r9.erro, linhaCanteiro.portao, linhaCanteiro.materiais[0].id.startsWith('mt-'), linhaCanteiro.materiais[0].consumo], [null, { x: 1.5, z: -2 }, true, { uid: 1, quantidade: 400 }])
await dados.carregarDadosDaObra()
conferir('canteiro volta ao abrir a obra', (await dados.obterCanteiro()).data.materiais[0].nome, 'Aço')

// Carômetro (22/12): quem está onde fica no servidor e volta ao abrir a obra; peça fora do modelo é recusada.
const fulano = (await dados.listarFuncionarios()).data.find((x) => x.nome === 'Fulano de Teste')
conferir('foto do funcionário de endereço de fora é recusada', (await dados.salvarFuncionario({ ...fulano, foto: 'https://exemplo.invalid/x.jpg' })).erro, 'Foto inválida.')
const jpgsAntes = jpgs()
const rfe = await dados.salvarFotosDaEquipe({ [fulano.id]: FOTO.url ?? FOTO })
const fotoGravada = () => servidor.linhas.get('o1|funcionarios').dados.funcionarios.find((f) => f.id === fulano.id).foto
conferir('foto 3x4 da equipe: na linha vai só o caminho da pasta', [rfe.erro, String(fotoGravada()).startsWith('foto:o1/'), jpgs() - jpgsAntes <= 1], [null, true, true])
conferir('foto da equipe: endereço de fora e pessoa de fora são recusados', [(await dados.salvarFotosDaEquipe({ [fulano.id]: 'https://exemplo.invalid/x.jpg' })).erro, (await dados.salvarFotosDaEquipe({ outro: null })).erro], ['Foto inválida.', 'Esse funcionário não está mais na obra.'])
await dados.carregarDadosDaObra()
conferir('foto da equipe volta como link ao abrir a obra', (await dados.listarFuncionarios()).data.find((f) => f.id === fulano.id).foto.startsWith('https://link.invalid/o1/'), true)
await dados.salvarFotosDaEquipe({ [fulano.id]: null })
conferir('tirar a foto', fotoGravada(), null)
const GM = (await dados.obterModeloIfc()).data.elementos.find((e) => e.guid).guid // uma peça do modelo
conferir('carômetro: peça que não está no modelo é recusada', (await dados.salvarAlocacao({ funcionarioIds: [fulano.id], guids: ['naoexiste'] })).erro, 'Alguma peça escolhida não está no modelo da obra.')
const rc = await dados.salvarAlocacao({ funcionarioIds: [fulano.id], guids: [GM], ponto: { x: 1, y: 2, z: 3 }, atividade: 'Armação' })
conferir('carômetro no servidor', [rc.erro, servidor.linhas.get('o1|carometro')?.dados.alocacoes.map((a) => [a.funcionarioId, a.guids, a.ponto, a.atividade])], [null, [[fulano.id, [GM], { x: 1, y: 2, z: 3 }, 'Armação']]])
await dados.carregarDadosDaObra()
conferir('carômetro volta ao abrir a obra', (await dados.obterCarometro()).data.alocacoes[0]?.funcionarioId, fulano.id)

// Quem só acompanha: preço, mão de obra e marcas nem chegam ao aparelho; e só é avisado do que lhe interessa.
const engenheiro = (await dados.entrarComoDemo('engenheiro')).data
const jpgsJa = jpgs()
await dados.salvarFotosDaEquipe({ [fulano.id]: 'data:image/jpeg;base64,/9j/4AAQ' })
await new Promise((r) => setTimeout(r, 50))
const fotoNoCaro = () => servidor.linhas.get('o1|carometro').dados.publico.pessoas.find((x) => x.id === fulano.id).foto
conferir('foto nova vai às duas linhas com uma subida só', [jpgs() - jpgsJa, String(fotoNoCaro()).startsWith('foto:o1/'), fotoNoCaro() === fotoGravada()], [1, true, true])
dados.definirUsuarioAtual((await dados.entrarComoDemo('cliente')).data)
await dados.carregarDadosDaObra()
const visita = await dados.obterAcompanhamento()
conferir('quem acompanha recebe o modelo e o plano do servidor', [visita.erro, visita.data.modelo?.elementos.length > 0, visita.data.concretagens.length > 0], [null, true, true])
conferir('quem acompanha recebe a versão leve do 3D e não a grava', [visita.data.texto[0].leve?.length, (await dados.salvarVersaoLeve(visita.data.texto[0].id, leveBytes)).erro !== null], [leveBytes.length, true])
// as marcas da obra (início e término das peças) chegam desde 22/12, para a Interação 4D; os funcionários não
conferir('quem acompanha baixa as marcas da obra e não os funcionários', [visita.data.execucaoObra.length > 0, (await dados.listarFuncionarios()).data?.some((x) => x.nome === 'Fulano de Teste') ?? false], [true, false])
conferir('quem acompanha não mexe no carômetro do engenheiro', [(await dados.obterCarometro()).erro !== null, (await dados.salvarAlocacao({ funcionarioIds: [fulano.id], guids: [GM] })).erro !== null], [true, true])
const carVisto = visita.data.carometro
conferir('quem acompanha vê a equipe no 3D: nome, função e foto, sem preço, valor nem quem registrou', [carVisto.publico.pessoas.find((x) => x.id === fulano.id), /precoM3|valor|pagamentos|"por"/.test(JSON.stringify(carVisto)), carVisto.alocacoes[0].guids], [{ id: fulano.id, nome: 'Fulano de Teste', funcao: 'Armador', foto: `https://link.invalid/${fotoNoCaro().slice(5)}` }, false, [GM]])
servidor.outroAparelho('o1|carometro', () => {})
const links = servidor.pedidosDeLink
conferir('a equipe mudou: quem acompanha lê só o carômetro', (await dados.lerNovidades()).data, 'leve')
const fotoVista = async () => (await dados.obterAcompanhamento()).data.carometro.publico.pessoas.find((x) => x.id === fulano.id).foto ?? null
conferir('ao vivo: a foto continua, sem pedir outro link', [(await fotoVista())?.startsWith('https://link.invalid/o1/'), servidor.pedidosDeLink - links], [true, 0])
servidor.negarFotos = true
await dados.carregarDadosDaObra()
conferir('servidor não abriu a foto: a obra abre e a pessoa fica com as iniciais', await fotoVista(), null)
servidor.negarFotos = false
await dados.carregarDadosDaObra()
servidor.outroAparelho('o1|precos', () => {})
conferir('mudança fora do plano não avisa quem acompanha', await dados.temNovidadeNoServidor(), false)
servidor.outroAparelho('o1|concretagens', () => {})
conferir('mudança no plano avisa quem acompanha', await dados.temNovidadeNoServidor(), true)
servidor.outroAparelho('o1|concretagens', (d) => { d.push({ id: 'ao-vivo', pecas: [], caminhoes: [], aCaminho: [{ id: 'k', usina: '07:10', nf: '9' }], data: '2026-12-21' }) })
const vivo = (await dados.lerNovidades()).data
const dela = (await dados.obterAcompanhamento()).data.concretagens.find((c) => c.id === 'ao-vivo')
conferir('ao vivo: lê só as concretagens, sem a nota do caminhão', [vivo, dela.aCaminho, (await dados.lerNovidades()).data], ['leve', [{ id: 'k', usina: '07:10' }], 'nada'])
servidor.outroAparelho('o1|ifcs', () => {})
conferir('mudou o modelo: precisa abrir a obra de novo', (await dados.lerNovidades()).data, 'completa')
servidor.falhar = true
conferir('sem internet: avisa', (await dados.lerNovidades()).erro, 'sem internet')
servidor.falhar = false
dados.definirUsuarioAtual(engenheiro)
await dados.carregarDadosDaObra()

// Atividades da equipe (29/12): na linha dos funcionários, que quem só acompanha não lê; nada delas no carômetro.
{
  const f = (await dados.listarFuncionarios()).data[0]
  for (const a of (await dados.listarAtividades()).data) await dados.excluirAtividade(a.id) // a que o carômetro começou lá em cima
  const nova = { id: 'at-1', funcionarioId: f.id, data: '2026-01-05', inicio: '08:00', fim: '10:00', descricao: 'Armação', observacoes: 'observação reservada', local: 'Laje', localSugerido: 'Laje' }
  const ra = await dados.salvarAtividade(nova)
  await dados.salvarAtividade(nova) // salvar sozinho duas vezes não duplica
  const linha = () => servidor.linhas.get('o1|funcionarios').dados
  conferir('atividade no servidor, uma só, junto dos funcionários', [ra.erro, linha().atividades.length, linha().atividades[0].nome, linha().funcionarios.length > 0], [null, 1, f.nome, true])
  const lugar = { pavimento: '1º', local: 'Pilar P1', frente: 'Pilares', uid: null }
  const rl = await dados.salvarAlocacao({ funcionarioIds: [f.id], ponto: { x: 1, y: 2, z: 3 }, atividade: 'Concretagem', lugar })
  conferir('alocar com atividade: começa agora, no lugar', [rl.erro, linha().atividades.length, linha().atividades[1].descricao, linha().atividades[1].local, linha().atividades[1].ponto], [null, 2, 'Concretagem', 'Pilar P1', { x: 1, y: 2, z: 3 }])
  await dados.salvarAlocacao({ funcionarioIds: [f.id], ponto: { x: 9, y: 2, z: 3 }, atividade: 'Concretagem', lugar: { ...lugar, local: 'Pilar P2' }, soLugar: true })
  conferir('arrastar de novo: a atividade aberta vai junto, sem abrir outra', [linha().atividades.length, linha().atividades[1].local, linha().atividades[1].ponto.x], [2, 'Pilar P2', 9])
  conferir('segunda atividade aberta é recusada', (await dados.salvarAtividade({ ...nova, id: 'at-2', data: linha().atividades[1].data, inicio: linha().atividades[1].inicio, fim: null })).erro?.startsWith('Já tem uma atividade aberta'), true)
  const idAberta = linha().atividades[1].id
  await dados.mudarAtividade(idAberta, 'pausar')
  const pausada = linha().atividades[1].pausas
  await dados.mudarAtividade(idAberta, 'concluir')
  conferir('pausar e concluir: no servidor, com a pausa fechada', [pausada.length, pausada[0].ate, linha().atividades[1].pausas.every((p) => p.ate), Boolean(linha().atividades[1].fim)], [1, null, true, true])
  conferir('observação não chega na linha que quem acompanha lê', JSON.stringify(servidor.linhas.get('o1|carometro').dados).includes('reservada'), false)
  dados.definirUsuarioAtual({ ...engenheiro, perfil: 'cliente' })
  await dados.carregarDadosDaObra()
  conferir('quem só acompanha não lê nem grava atividade', [(await dados.listarAtividades()).data, Boolean((await dados.salvarAtividade(nova)).erro), Boolean((await dados.excluirAtividade('at-1')).erro)], [null, true, true])
  dados.definirUsuarioAtual(engenheiro)
  await dados.carregarDadosDaObra()
  servidor.falhar = true
  const rf = await dados.excluirAtividade('at-1')
  servidor.falhar = false
  conferir('sem internet: avisa e a atividade volta', [Boolean(rf.erro), (await dados.listarAtividades()).data.length], [true, 2])
  await dados.excluirAtividade(idAberta)
  conferir('excluir: só a escolhida sai', (await dados.listarAtividades()).data.map((a) => a.id), ['at-1'])
}

// Começar a obra do zero: o 4D-5D sai do servidor (e o IFC da pasta); diário e funcionários ficam.
const rz = await dados.zerarObra4D()
const chavesFicam = [...servidor.linhas.keys()].filter((k) => k.startsWith('o1|')).sort()
conferir('zerar: IFC, cronograma, marcas, concreto, preços e canteiro saem; diário e funcionários ficam', [rz.erro, chavesFicam, [...servidor.arquivos.keys()].filter((c) => c.includes('.ifc') || c.includes('.leve') || c.includes('.modelo')).length], [null, ['o1|diarios', 'o1|funcionarios'], 0])
await dados.carregarDadosDaObra()
conferir('zerar: ao abrir de novo, a obra está vazia no 4D-5D', [(await dados.obterArquivoIfc()).data, (await dados.listarExecucaoObra()).data.length, (await dados.listarDiarios()).data.length > 0], [null, 0, true])

// Cada obra só a sua.
dados.definirObraAtual('o2')
await dados.carregarDadosDaObra()
conferir('outra obra não traz nada da primeira', [(await dados.listarExecucaoObra()).data.length, (await dados.obterArquivoIfc()).data, (await dados.listarDiarios()).data.length, (await dados.listarFuncionarios()).data.length, (await dados.obterCanteiro()).data.materiais.length], [0, null, 0, 0, 0])

dados.usarServidorDeTeste(null)
console.log(`${ok}/${tot} — gravar no servidor`)
process.exit(ok === tot ? 0 : 1)
