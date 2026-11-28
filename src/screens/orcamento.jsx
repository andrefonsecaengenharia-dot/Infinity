import { useState } from 'react'
import { Cabecalho, Estados, Icone, Selo, useCarregar, useAviso } from '../components/index.jsx'
import {
  buscarVarios, carregarIfcExemplo, importarIfc, listarFrentes, listarOrcamento, listarPavimentos,
  obterModeloIfc, obterPrecos, salvarPreco,
} from '../lib/dados.js'
import { formatarMes } from '../lib/datas.js'
import { formatarNumero, formatarReais, formatarReaisCurto } from '../lib/formato.js'
import { TIPOS, montarOrcamento4D } from '../lib/orcamento4d.js'
import { percentual } from '../lib/regras.js'

// Orçamento 4D: lê o IFC, conta os elementos por pavimento, multiplica pelo preço
// unitário e coloca o custo no mês em que o pavimento termina no cronograma.
export function Orcamento({ goto }) {
  const avisar = useAviso()
  const { carregando, erro, data, recarregar } = useCarregar(() => buscarVarios({
    grupos: listarOrcamento, modelo: obterModeloIfc, precos: obterPrecos, pavimentos: listarPavimentos, frentes: listarFrentes,
  }))
  const [lendo, setLendo] = useState(false)

  async function importar(promessa) {
    setLendo(true)
    const r = await promessa
    setLendo(false)
    if (r.erro) return avisar(r.erro)
    avisar(`IFC lido: ${r.data.elementos.length} elementos em ${r.data.pavimentos.length} pavimentos`)
    recarregar()
  }
  async function escolherArquivo(e) {
    const arquivo = e.target.files?.[0]
    e.target.value = '' // deixa escolher o mesmo arquivo de novo
    if (!arquivo) return
    if (!/\.ifc$/i.test(arquivo.name)) return avisar('Escolha um arquivo .ifc')
    importar(arquivo.text().then((texto) => importarIfc(texto, arquivo.name)))
  }

  return (
    <>
      <Cabecalho rotulo="Orçamento" titulo="Orçamento 4D"
        sub="Quantidades do IFC × preço unitário, no mês em que cada pavimento termina."
        acao={<button className="link" onClick={() => goto('frentes')}>Ver o prédio</button>} />
      <Estados carregando={carregando} erro={erro}>
        {data && (
          <>
            <Importar modelo={data.modelo} lendo={lendo} escolherArquivo={escolherArquivo} usarExemplo={() => importar(carregarIfcExemplo())} />
            {data.modelo && <Resultado data={data} avisar={avisar} />}
            <Grupos grupos={data.grupos} />
          </>
        )}
      </Estados>
    </>
  )
}

function BotaoArquivo({ texto, lendo, escolherArquivo, leve }) {
  return (
    <label className={`btn arquivo ${leve ? 'leve' : ''}`} aria-disabled={lendo}>
      <input type="file" accept=".ifc" onChange={escolherArquivo} disabled={lendo} />
      <Icone nome="somar" />{lendo ? 'Lendo o arquivo…' : texto}
    </label>
  )
}

function Importar({ modelo, lendo, escolherArquivo, usarExemplo }) {
  if (!modelo) {
    return (
      <section className="vazio">
        <Icone nome="orcamento" />
        <h3>Nenhum IFC nesta obra ainda</h3>
        <p>Escolha o arquivo .ifc do projeto. O app lê o arquivo aqui no seu computador: nada vai para a internet.</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <BotaoArquivo texto="Importar IFC" lendo={lendo} escolherArquivo={escolherArquivo} />
          <button className="btn leve" onClick={usarExemplo} disabled={lendo}>Usar o IFC de exemplo</button>
        </div>
      </section>
    )
  }
  return (
    <section className="cartao acao-dia">
      <div>
        <p className="rotulo">Modelo IFC</p>
        <strong>{modelo.arquivo}</strong>
        <p className="sub" style={{ marginTop: 2 }}>{modelo.projeto ?? 'Projeto sem nome'} · {modelo.elementos.length} elementos · {modelo.pavimentos.length} pavimentos</p>
      </div>
      <BotaoArquivo texto="Trocar o arquivo" lendo={lendo} escolherArquivo={escolherArquivo} leve />
    </section>
  )
}

function Resultado({ data, avisar }) {
  const [precos, setPrecos] = useState(data.precos)
  const orc = montarOrcamento4D({ modelo: data.modelo, precos, pavimentosObra: data.pavimentos, frentesObra: data.frentes })
  const tiposNoModelo = [...new Set(data.modelo.elementos.map((e) => e.tipo))]
  const maiorMes = Math.max(...orc.porMes.map((m) => m.valor), 1)

  async function mudarPreco(tipo, texto) {
    const valor = texto.trim() === '' ? NaN : Number(texto.replace(',', '.'))
    setPrecos((p) => ({ ...p, [tipo]: valor }))
    if (Number.isNaN(valor)) return // campo apagado no meio da digitação: conta como zero até preencher
    const r = await salvarPreco(tipo, valor)
    if (r.erro) avisar(r.erro)
  }

  return (
    <>
      <ul className="numeros" style={{ marginTop: 18, display: 'block' }}>
        <li style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}><span className="n" style={{ fontSize: 'clamp(40px, 10vw, 64px)', whiteSpace: 'nowrap' }}>{formatarReaisCurto(orc.total)}</span>
          <span className="t">pelo IFC<small>{orc.elementos} elementos × preço unitário</small></span></li>
      </ul>
      {(orc.semQuantidade > 0 || orc.semPavimento > 0) && (
        <div className="meta" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          {orc.semQuantidade > 0 && <Selo selo={{ tipo: 'atencao', texto: `${orc.semQuantidade} sem quantidade (fora do valor)` }} />}
          {orc.semPavimento > 0 && <Selo selo={{ tipo: 'atencao', texto: `${orc.semPavimento} sem pavimento no IFC` }} />}
        </div>
      )}

      <h2>Custo por mês</h2>
      <p className="sub">O custo de cada pavimento cai no mês em que a última frente dele termina.</p>
      {orc.porMes.map((m) => (
        <div key={m.mes} className="tabela-linha">
          <div className="linha"><span className="nome">{m.mes === 'sem_data' ? 'Sem data no cronograma' : formatarMes(m.mes)}</span><span className="nums"><b>{formatarReais(m.valor)}</b></span></div>
          <div className="barra-prog" aria-hidden="true"><span style={{ width: `${percentual(m.valor, maiorMes)}%` }} /></div>
        </div>
      ))}

      <h2>Por pavimento</h2>
      <p className="sub">Do mais alto para o térreo, como no prédio.</p>
      {[...orc.pavimentos].reverse().map((p) => (
        <div key={p.id ?? 'sem'} className="tabela-linha">
          <div className="linha"><span className="nome">{p.nome}</span><span className="nums"><b>{formatarReais(p.total)}</b>{p.mes ? ` · ${formatarMes(p.mes)}` : ''}</span></div>
          <ul className="lista-texto" style={{ marginTop: 4 }}>
            {p.itens.map((it) => (
              <li key={it.tipo} style={{ fontSize: 16, padding: '6px 0', border: 0 }}>
                {TIPOS[it.tipo].nome}: {formatarNumero(it.quantidade)} {TIPOS[it.tipo].unidade}
                {TIPOS[it.tipo].unidade !== 'un' && ` (${it.elementos} ${it.elementos === 1 ? 'elemento' : 'elementos'})`} · {formatarReais(it.valor)}
                {it.semQuantidade > 0 && <small style={{ color: 'var(--atencao)' }}>{it.semQuantidade} sem quantidade no IFC</small>}
              </li>
            ))}
          </ul>
        </div>
      ))}

      <h2>Preço unitário</h2>
      <p className="sub">Valores fictícios de exemplo. Troque pelos seus: o total muda na hora.</p>
      <div className="precos">
        {tiposNoModelo.map((t) => (
          <label key={t}>
            <span>{TIPOS[t].nome} <small>(R$ por {TIPOS[t].unidade})</small></span>
            <input type="number" inputMode="decimal" min="0" step="0.01" value={Number.isFinite(precos[t]) ? precos[t] : ''}
              onChange={(e) => mudarPreco(t, e.target.value)} />
          </label>
        ))}
      </div>
    </>
  )
}

function Grupos({ grupos }) {
  if (grupos.length === 0) return null
  const orcado = grupos.reduce((s, g) => s + g.orcado, 0)
  const medido = grupos.reduce((s, g) => s + g.medido, 0)
  return (
    <>
      <h2>Orçado e medido por grupo</h2>
      <p className="sub">{percentual(medido, orcado)}% medido: {formatarReaisCurto(medido)} de {formatarReaisCurto(orcado)}.</p>
      {grupos.map((g) => (
        <div key={g.id} className="tabela-linha">
          <div className="linha"><span className="nome">{g.grupo}</span><span className="nums">{formatarReaisCurto(g.medido)} de {formatarReaisCurto(g.orcado)} · <b>{percentual(g.medido, g.orcado)}%</b></span></div>
          <div className="barra-prog" aria-hidden="true"><span style={{ width: `${percentual(g.medido, g.orcado)}%` }} /></div>
        </div>
      ))}
    </>
  )
}
