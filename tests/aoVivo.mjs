// Tempo real: o sinal que avisa quem acompanha, com um servidor de mentira.
import { ouvir, sinalizar, umaPorVez } from '../src/lib/aoVivo.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}
const fechados = []
let abertos = 0
let enviado = null
const cliente = {
  channel: (nome) => { abertos++; const c = { nome, on: (_t, _f, fn) => { c.receber = fn; return c }, subscribe: (fn) => { c.situacao = fn; return c }, httpSend: async (e, p) => { enviado = [nome, e, p]; c.receber?.() } }; cliente.ultimo = c; return c },
  removeChannel: (c) => fechados.push(c.nome),
}
let mudou = 0
let ligado = null
const parar = ouvir(cliente, 'o1', () => mudou++, (x) => { ligado = x })
cliente.ultimo.situacao('SUBSCRIBED')
conferir('ao conectar lê o que passou', [mudou, ligado], [1, true])
await sinalizar(cliente, 'o1')
conferir('o sinal vai sem dado nenhum da obra e chega', [enviado, mudou], [['obra:o1', 'mudou', {}], 2])
cliente.ultimo.situacao('CHANNEL_ERROR')
conferir('sem conexão a tela sabe', [mudou, ligado], [2, false])
parar()
const parar2 = ouvir(cliente, 'o1', () => {})
conferir('a tela remontou: o mesmo canal', [abertos, fechados], [1, []])
parar2()
await sinalizar(cliente, 'o2')
conferir('quem só grava abre e fecha o canal', fechados, ['obra:o2'])
conferir('sinal que falha não vira erro', await sinalizar({ channel: () => { throw new Error('sem rede') } }, 'o3'), undefined)
await new Promise((r) => setTimeout(r, 2100))
conferir('sem ninguém ouvindo o canal fecha', fechados, ['obra:o2', 'obra:o1'])
let leituras = 0
const puxar = umaPorVez(async () => { leituras++; await new Promise((r) => setTimeout(r, 5)) })
await Promise.all([puxar(), puxar(), puxar()])
conferir('vários sinais juntos: uma leitura e mais uma no fim', leituras, 2)

console.log(`${ok}/${tot} — tempo real`)
process.exit(ok === tot ? 0 : 1)
