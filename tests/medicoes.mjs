// Medição de empreiteiro: nenhum boletim passa de 100% do item nem do contrato.
import { conferirBoletim, medidoNoContrato, saldosDosItens } from '../src/lib/medicoes.js'
import { criarMock } from '../src/lib/mockData.js'
import { definirUsuarioAtual, definirObraAtual, entrarComoDemo, registrarMedicao, listarMedicoes } from '../src/lib/dados.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

const mock = criarMock('2026-11-27')
const drywall = mock.contratos.find((c) => c.id === 'c9')
const gesso = mock.contratos.find((c) => c.id === 'c8')
const itensDrywall = mock.itensContrato.filter((i) => i.contrato_id === 'c9')
const medDrywall = mock.medicoes.filter((m) => m.contrato_id === 'c9')
const medGesso = mock.medicoes.filter((m) => m.contrato_id === 'c8')

// Os dados de exemplo respeitam a regra
for (const c of mock.contratos) {
  const ms = mock.medicoes.filter((m) => m.contrato_id === c.id)
  conferir(`exemplo: ${c.fornecedor} não passa de 100%`, medidoNoContrato(ms, c) <= c.valor, true)
}
for (const s of saldosDosItens(mock.itensContrato, mock.medicoes)) conferir(`exemplo: item ${s.item.descricao} não passa de 100%`, s.medido <= s.item.quantidade, true)

// Saldo dos itens do drywall: placas 140/200, juntas 120/200, tabica 20/50
conferir('saldo dos itens', saldosDosItens(itensDrywall, medDrywall).map((s) => s.saldo), [60, 80, 30])

// Por escopo
const escopo = (itens) => conferirBoletim({ contrato: drywall, itens: itensDrywall, medicoesAnteriores: medDrywall, boletim: { itens } })
const exato = escopo([{ item_id: 'ic1', quantidade: 60 }, { item_id: 'ic2', quantidade: 80 }, { item_id: 'ic3', quantidade: 30 }])
conferir('medir exatamente o que falta fecha em 100%', [exato.erros, exato.boletim.acumulado_pct, exato.boletim.saldo], [[], 100, 0])
conferir('o valor é recalculado pelo preço do item', exato.boletim.valor, 60 * 80 + 80 * 40 + 30 * 120)
const passou = escopo([{ item_id: 'ic1', quantidade: 61 }])
conferir('item que passa de 100% é bloqueado', passou.boletim, null)
conferir('o aviso diz quanto falta', passou.erros[0], 'Placas de drywall (fornecimento e montagem): passaria de 100%. Já foram medidos 140 m² de 200 m²; o máximo neste boletim é 60 m².')
conferir('quantidade negativa é recusada', escopo([{ item_id: 'ic1', quantidade: -5 }]).erros.length, 1)
conferir('item de outro contrato é recusado', escopo([{ item_id: 'ic4', quantidade: 1 }]).erros[0], 'Há um item que não pertence a este contrato.')
conferir('boletim zerado é recusado', escopo([{ item_id: 'ic1', quantidade: 0 }]).erros[0], 'Informe a quantidade medida de pelo menos um item.')
conferir('decimal no limite não é barrado por arredondamento', conferirBoletim({ contrato: { tipo: 'escopo', valor: 30 },
  itens: [{ id: 'x', descricao: 'X', unidade: 'm', quantidade: 0.3, preco_unitario: 100 }], medicoesAnteriores: [{ numero: 1, valor: 10, itens: [{ item_id: 'x', quantidade: 0.1 }] }],
  boletim: { itens: [{ item_id: 'x', quantidade: 0.2 }] } }).erros, [])

// Global: gesso já tem 30%
const global = (percentual) => conferirBoletim({ contrato: gesso, medicoesAnteriores: medGesso, boletim: { percentual } })
conferir('global: 70% fecha em 100%', [global(70).erros, global(70).boletim.acumulado_valor, global(70).boletim.saldo], [[], 30000, 0])
conferir('global: 71% é bloqueado e diz o máximo', global(71).erros[0].replace(/ /g, ' '),'O contrato passaria de 100%. Já foram medidos 30%; o máximo neste boletim é 70% (R$ 21.000).')
conferir('global: zero é recusado', global(0).erros.length, 1)

// Contrato antigo com só o último boletim guardado: vale o acumulado registrado (61%), não a soma (5%)
const concremix = mock.contratos.find((c) => c.id === 'c1')
const medConcremix = mock.medicoes.filter((m) => m.contrato_id === 'c1')
conferir('acumulado registrado vale mais que a soma incompleta', medidoNoContrato(medConcremix, concremix), 0.61 * 1840000)
conferir('contrato antigo: 40% é bloqueado (61% + 40%)', conferirBoletim({ contrato: concremix, medicoesAnteriores: medConcremix, boletim: { percentual: 40 } }).boletim, null)

// Camada de dados: a trava vale também ao gravar
const eng = (await entrarComoDemo('engenheiro')).data
definirUsuarioAtual(eng); definirObraAtual('o1')
conferir('camada recusa boletim acima de 100%', (await registrarMedicao({ contrato_id: 'c9', itens: [{ item_id: 'ic3', quantidade: 31 }] })).erro !== null, true)
const gravado = await registrarMedicao({ contrato_id: 'c9', periodo_inicio: '2026-11-28', periodo_fim: '2026-12-10', itens: [{ item_id: 'ic3', quantidade: 30 }] })
conferir('camada grava o boletim dentro do limite', [gravado.erro, gravado.data?.numero, gravado.data?.valor, gravado.data?.acumulado_valor], [null, 3, 3600, 22000])
conferir('depois dele, a tabica não aceita mais nada', (await registrarMedicao({ contrato_id: 'c9', itens: [{ item_id: 'ic3', quantidade: 1 }] })).erro.startsWith('Tabica: passaria de 100%'), true)
conferir('o boletim aparece na lista', (await listarMedicoes()).data.some((m) => m.id === gravado.data.id), true)
conferir('contrato em elaboração não pode ser medido', (await registrarMedicao({ contrato_id: 'c10', percentual: 10 })).erro, 'Só dá para medir contrato aprovado (ativo).')
const campo = (await entrarComoDemo('campo')).data
definirUsuarioAtual(campo)
conferir('equipe de campo não registra medição', (await registrarMedicao({ contrato_id: 'c8', percentual: 10 })).erro, 'Só o engenheiro vê o orçamento.')

// O mesmo item repetido no boletim soma: 8 de 10 já medidos + 2 + 2 passaria de 100%.
{
  const it = [{ id: 'i1', descricao: 'Alvenaria', unidade: 'm²', quantidade: 10, preco_unitario: 100 }]
  const ant = [{ numero: 1, valor: 800, itens: [{ item_id: 'i1', quantidade: 8 }] }]
  const c = { tipo: 'escopo', valor: 100000 }
  const repetido = conferirBoletim({ contrato: c, itens: it, medicoesAnteriores: ant, boletim: { itens: [{ item_id: 'i1', quantidade: 2 }, { item_id: 'i1', quantidade: 2 }] } })
  conferir('item repetido no boletim não passa de 100%', [repetido.boletim, repetido.erros.length], [null, 1])
  conferir('a recusa diz quanto já conta neste boletim', repetido.erros[0], 'Alvenaria: passaria de 100%. Já foram medidos 10 m² de 10 m²; o máximo neste boletim é 0 m².')
  const dividido = conferirBoletim({ contrato: c, itens: it, medicoesAnteriores: ant, boletim: { itens: [{ item_id: 'i1', quantidade: 1 }, { item_id: 'i1', quantidade: 1 }] } })
  conferir('item repetido que cabe passa, com o total certo', [dividido.erros, dividido.boletim.valor], [[], 200])
}

console.log(`${ok}/${tot} — medições: limite de 100%`)
process.exit(ok === tot ? 0 : 1)
