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
      select() { return q },
      then(res, rej) { return Promise.resolve().then(executar).then(res, rej) },
    }
    function executar() {
      if (s.falhar) return { data: null, error: { message: 'sem internet' } }
      const casa = (l) => filtros.every(([c, v]) => l[c] === v)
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
      upload: async (c, blob) => { arquivos.set(c, await blob.text()); return { error: null } },
      download: async (c) => ({ data: new Blob([arquivos.get(c)]), error: null }),
      remove: async (cs) => { cs.forEach((c) => arquivos.delete(c)); return { error: null } },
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
conferir('IFC: guardado na pasta da obra', [r4.erro, servidor.arquivos.size, [...servidor.arquivos.keys()][0].startsWith('o1/m1-')], [null, 1, true])
servidor.falhar = true
const r5 = await dados.importarIfc(ifc, 'outro.ifc', { acrescentar: true })
servidor.falhar = false
conferir('IFC que não salvou: avisa, apaga o arquivo e a obra continua com um', [Boolean(r5.erro), servidor.arquivos.size, (await dados.obterArquivoIfc()).data.length], [true, 1, 1])
await dados.carregarDadosDaObra()
conferir('IFC volta ao abrir a obra', (await dados.obterModeloIfc()).data.elementos.length > 0, true)

// As telas que ainda não gravam no servidor recusam em vez de perder no F5.
conferir('diário recusa com aviso', (await dados.lancarDiario({ data: '2026-11-30' })).erro, 'Esta parte ainda não grava no servidor. Por enquanto, use o Infinity 4D-5D.')

// Cada obra só a sua.
dados.definirObraAtual('o2')
await dados.carregarDadosDaObra()
conferir('outra obra não traz nada da primeira', [(await dados.listarExecucaoObra()).data.length, (await dados.obterArquivoIfc()).data], [0, null])

dados.usarServidorDeTeste(null)
console.log(`${ok}/${tot} — gravar no servidor`)
process.exit(ok === tot ? 0 : 1)
