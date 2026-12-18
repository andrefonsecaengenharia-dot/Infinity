// Custo do concreto (pedido do dono, 18/12): o formulário do item "concreto" na aba Orçamento e o quadro
// programado × lançado do Plano de concretagem e do Acompanhamento. As contas são de src/lib/custoConcreto.js.
import { useState } from 'react'
import { SEM_CLASSE } from '../lib/classeConcreto.js'
import { CLASSES_SLUMP, concretoEmDobro, custoDoConcreto, custoPorClasse, custoPorEtapa, incluirConcreto, precosDoConcreto, totalDoConcreto, itemDoConcreto, temPrecoDaClasse, validarPrecoConcreto } from '../lib/custoConcreto.js'
import { lerPreco } from '../lib/orcamentoModelo.js'
import { TIPOS } from '../lib/orcamento4d.js'
import { formatarData } from '../lib/datas.js'
import { formatarPreco } from '../lib/formato.js'

const m3t = (v) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³`
const GERAL = ''

const nomeDoSlump = (c) => `${c.id} · ${c.ate === Infinity ? `${c.de} cm ou mais` : `${c.de} a menos de ${c.ate} cm`}`

// pecas: [{ guid, tipo, classe, volume }] das peças de concreto do modelo; porClasse: o resultado de volumePorClasse.
// concs: as concretagens da obra, com os caminhões. etapas: [{ uid, nome, inicio, fim, guids }] das tarefas do cronograma com peças ligadas.
export function ItemConcreto({ orcamento, pecas, porClasse, etapas, concs, carga }) {
  const classes = porClasse.classes.filter((c) => c.classe !== SEM_CLASSE)
  const [classe, setClasse] = useState(classes.length === 1 && porClasse.classes.length === 1 ? classes[0].classe : GERAL)
  const [slump, setSlump] = useState('')
  const [marcados, setMarcados] = useState(null) // tipos de peça escolhidos; null = o padrão
  const [preco, setPreco] = useState('')
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  if (!pecas.length) return null
  const daClasse = classe === GERAL ? pecas : pecas.filter((p) => p.classe === classe)
  const tipos = [...new Set(daClasse.map((p) => p.tipo))]
  // O primeiro preço da classe vale para todas as peças; o segundo só tira as que forem marcadas.
  const existente = itemDoConcreto(orcamento?.itens, classe || null, slump || null)
  const escolhidos = marcados ?? (temPrecoDaClasse(orcamento?.itens, classe || null) ? [] : tipos)
  const proprias = daClasse.filter((p) => escolhidos.includes(p.tipo))
  const volume = proprias.reduce((s, p) => s + (p.volume ?? 0), 0)
  const semVolume = proprias.filter((p) => p.volume == null).length
  const dobro = orcamento ? concretoEmDobro(orcamento, proprias.map((p) => p.guid)) : 0
  const p = lerPreco(preco)
  const temProprio = orcamento?.itens.some((it) => it.concreto?.classe)
  const digitado = { classe: classe || null, slump: slump || null, preco, guids: proprias.map((x) => x.guid) }
  const previa = preco.trim() !== '' && !validarPrecoConcreto(preco)
  const precos = precosDoConcreto(previa ? incluirConcreto(orcamento, digitado, 'previa') : orcamento)
  async function incluir() {
    const e = validarPrecoConcreto(preco)
    setErro(e)
    if (e) return
    setSalvando(true)
    const r = await carga.salvarConcreto(digitado)
    setSalvando(false)
    if (r?.erro) return setErro(r.erro)
    setPreco(''); setMarcados(null)
  }
  return (
    <div className="o3d-caminhao" style={{ marginTop: 14 }}>
      <b>Incluir o item concreto</b>
      <div className="o3d-datas" style={{ marginTop: 6, alignItems: 'flex-end' }}>
        <label className="gv-campo">Concreto
          <select value={classe} onChange={(e) => { setClasse(e.target.value); setMarcados(null) }}>
            <option value={GERAL}>{temProprio ? 'As peças sem preço próprio' : 'Todo o concreto da obra'}</option>
            {classes.map((c) => <option key={c.classe} value={c.classe}>{c.classe} · {m3t(c.volume)}</option>)}
          </select>
        </label>
        <label className="gv-campo">Slump
          <select value={slump} onChange={(e) => { setSlump(e.target.value); setMarcados(null) }}>
            <option value="">Qualquer slump</option>
            {CLASSES_SLUMP.map((c) => <option key={c.id} value={c.id}>{nomeDoSlump(c)}</option>)}
          </select>
        </label>
        <label className="gv-campo">Preço por m³ (R$)<input inputMode="decimal" value={preco} onChange={(e) => { setPreco(e.target.value); setErro(null) }} placeholder="480,00" /></label>
        <button className="btn" disabled={salvando} onClick={incluir}>{salvando ? 'Salvando…' : existente ? 'Salvar o preço' : 'Incluir no orçamento'}</button>
      </div>
      <div role="group" aria-label="Onde o projeto usa este concreto" style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 14px', marginTop: 6 }}>
        <small className="sub" style={{ margin: 0, alignSelf: 'center' }}>Onde o projeto usa:</small>
        {tipos.map((x) => <label key={x} className="marcar-linha"><input type="checkbox" checked={escolhidos.includes(x)} onChange={() => setMarcados(escolhidos.includes(x) ? escolhidos.filter((y) => y !== x) : [...escolhidos, x])} />{TIPOS[x]?.nome ?? x}</label>)}
      </div>
      {existente && <small className="sub" style={{ margin: 0 }}>Este concreto já está no orçamento a {formatarPreco(existente.material)}: digite o preço novo. Marque as peças só se quiser pôr mais nele.</small>}
      {!existente && !escolhidos.length && slump && <small className="sub" style={{ margin: 0 }}>Sem marcar, vale só como preço dos caminhões {slump}; o programado não muda. Marque onde o projeto usa {slump}.</small>}
      {proprias.length > 0 && <p className="sub" role="status" style={{ margin: '4px 0 0' }}>
        {proprias.length} {proprias.length === 1 ? 'peça' : 'peças'} · {m3t(volume)} do IFC{!erro && p > 0 && !(classe === GERAL && temProprio) ? <> × {formatarPreco(p)} = <b>{formatarPreco(volume * p)}</b></> : ''}{semVolume ? ` · ${semVolume} sem volume no IFC` : ''}
      </p>}
      {classe === GERAL && temProprio && <small className="sub" style={{ margin: 0 }}>As classes que já têm preço continuam com o delas.</small>}
      {dobro > 0 && <p className="erro-campo" style={{ margin: '4px 0 0' }}>⚠ {dobro} {dobro === 1 ? 'destas peças já está' : 'destas peças já estão'} em outro item em m³. Se aquele preço já inclui o concreto, ele conta duas vezes no total do orçamento.</p>}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      {precos && <TabelasDoConcreto pecas={pecas} precos={precos} etapas={etapas} concs={concs} previa={previa} />}
    </div>
  )
}

// Custo por classe e por etapa do cronograma; com o preço sendo digitado já mostram a prévia (pedido do dono, 18/12).
function TabelasDoConcreto({ pecas, precos, etapas, concs, previa }) {
  const volumes = Object.fromEntries(pecas.map((x) => [x.guid, x.volume]))
  const custoDe = (guids, quais) => custoDoConcreto(guids, quais, { precos, volumeDe: (g) => volumes[g] ?? null })
  const executado = custoDe(pecas.map((x) => x.guid), concs)
  const porConcretagem = concs.map((c) => ({ c, custo: custoDe(c.pecas, [c]) })).filter((x) => x.custo.m3Lancado > 0)
  const classes = custoPorClasse(pecas, precos)
  const porEtapa = etapas.length ? custoPorEtapa(pecas, precos, etapas) : []
  const total = totalDoConcreto(pecas, precos)
  return (
    <>
      {previa && <p className="sub" role="status" style={{ margin: '10px 0 0' }}>Prévia com o preço digitado: ainda não está salva.</p>}
      <p className="rotulo" style={{ margin: '12px 0 0' }}>Custo programado por classe (projeto)</p>
      <div className="o3d-tabela-rola">
        <table className="o3d-tabela">
          <thead><tr><th>Classe</th><th>Slump</th><th>Volume</th><th>R$ por m³</th><th>Custo</th></tr></thead>
          <tbody>{classes.map((l) => (
            <tr key={`${l.classe}-${l.slump}-${l.preco}`}><td>{l.classe ?? SEM_CLASSE}</td><td>{l.slump ?? '—'}</td><td>{m3t(l.m3)}</td><td>{l.preco == null ? 'sem preço' : formatarPreco(l.preco)}</td><td><b>{formatarPreco(l.custo)}</b></td></tr>
          ))}</tbody>
          <tfoot><tr><td colSpan={2}><b>Total</b></td><td><b>{m3t(total.m3)}</b></td><td /><td><b>{formatarPreco(total.custo)}</b></td></tr></tfoot>
        </table>
      </div>
      <p className="rotulo" style={{ margin: '14px 0 0' }}>Custo programado por etapa do cronograma</p>
      {!porEtapa.length
        ? <p className="sub" style={{ margin: '4px 0 0' }}>Nenhuma etapa integrada ainda: ligue as peças às tarefas na aba Integração.</p>
        : <div className="o3d-tabela-rola">
          <table className="o3d-tabela">
            <thead><tr><th>Etapa</th><th>Período</th><th>Volume</th><th>Custo</th></tr></thead>
            <tbody>{porEtapa.map((l) => (
              <tr key={l.uid ?? 'sem'}><td>{l.uid == null ? 'Sem etapa no cronograma' : l.nome}{l.semPreco ? <small> · {l.semPreco} sem preço</small> : ''}</td><td>{l.inicio ? `${formatarData(l.inicio)} a ${formatarData(l.fim)}` : '—'}</td><td>{m3t(l.m3)}</td><td><b>{formatarPreco(l.custo)}</b></td></tr>
            ))}</tbody>
            <tfoot><tr><td colSpan={2}><b>Total</b></td><td><b>{m3t(total.m3)}</b></td><td><b>{formatarPreco(total.custo)}</b></td></tr></tfoot>
          </table>
        </div>}
      <p className="rotulo" style={{ margin: '14px 0 0' }}>Custo executado até agora por classe</p>
      {!porConcretagem.length
        ? <p className="sub" style={{ margin: '4px 0 0' }}>Nenhum caminhão lançado ainda. O custo aparece aqui conforme os caminhões são lançados nas peças.</p>
        : <>
          <small className="sub" style={{ margin: 0 }}>Pela classe e pelo slump da nota de cada caminhão.</small>
          <TabelaExecutado custo={executado} />
          <p className="rotulo" style={{ margin: '14px 0 0' }}>Custo executado por concretagem</p>
          <div className="o3d-tabela-rola">
            <table className="o3d-tabela">
              <thead><tr><th>Concretagem</th><th>Data</th><th>Lançado</th><th>Custo</th></tr></thead>
              <tbody>{porConcretagem.map(({ c, custo }) => (
                <tr key={c.id}><td>{c.numero ? `nº ${c.numero}` : c.titulo || 'sem número'}</td><td>{formatarData(c.data)}</td><td>{m3t(custo.m3Lancado)}</td><td><b>{formatarPreco(custo.lancado)}</b>{custo.m3SemPreco > 0 && <small> · {m3t(custo.m3SemPreco)} sem preço</small>}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </>}
    </>
  )
}

// custo: o resultado de custoDoConcreto (null = sem preço de concreto no orçamento, não mostra nada).
// O lançado por classe e slump da nota: m³, preço e custo.
function TabelaExecutado({ custo }) {
  const faltam = [...new Set(custo.porClasse.filter((l) => l.preco == null).map((l) => l.classe ?? 'sem classe'))]
  return (
    <>
      <div className="o3d-tabela-rola">
        <table className="o3d-tabela">
          <thead><tr><th>Classe</th><th>Slump</th><th>Lançado</th><th>R$ por m³</th><th>Custo</th></tr></thead>
          <tbody>{custo.porClasse.map((l) => (
            <tr key={`${l.classe}-${l.slump}-${l.preco}`}><td>{l.classe ?? 'Sem classe'}</td><td>{l.slump ?? '—'}</td><td>{m3t(l.m3)}</td><td>{l.preco == null ? 'sem preço' : formatarPreco(l.preco)}</td><td><b>{formatarPreco(l.custo)}</b></td></tr>
          ))}</tbody>
          <tfoot><tr><td colSpan={2}><b>Total</b></td><td><b>{m3t(custo.m3Lancado)}</b></td><td /><td><b>{formatarPreco(custo.lancado)}</b></td></tr></tfoot>
        </table>
      </div>
      {faltam.length > 0 && <p className="erro-campo" style={{ margin: '4px 0 0' }}>⚠ {m3t(custo.m3SemPreco)} lançados sem preço ({faltam.join(', ')}), fora do custo: inclua o preço no Orçamento.</p>}
    </>
  )
}

export function CustoDoConcreto({ custo, titulo = null }) {
  if (!custo) return null
  const dif = custo.lancado - custo.programado
  return (
    <>
      {titulo && <b>{titulo}</b>}
      <ul className="o3d-contagem">
        <li>Custo programado (projeto) · {m3t(custo.m3Programado)}<b>{formatarPreco(custo.programado)}</b></li>
        <li>Custo do concreto lançado · {m3t(custo.m3Lancado)}<b>{formatarPreco(custo.lancado)}</b></li>
        {custo.m3Lancado > 0 && dif !== 0 && !custo.semPreco && !custo.m3SemPreco && <li>{dif > 0 ? 'Acima do programado' : 'Falta lançar'}<b style={dif > 0 ? { color: 'var(--critico)' } : undefined}>{formatarPreco(Math.abs(dif))}</b></li>}
      </ul>
      {custo.porClasse.length > 0 && <TabelaExecutado custo={custo} />}
      {custo.semPreco > 0 && <small className="sub" style={{ margin: 0 }}>{custo.semPreco} {custo.semPreco === 1 ? 'peça' : 'peças'} sem preço no projeto, fora do programado: inclua no Orçamento o preço da classe do IFC.</small>}
      {custo.semVolume > 0 && <small className="sub" style={{ margin: 0 }}>{custo.semVolume} {custo.semVolume === 1 ? 'peça' : 'peças'} sem volume no IFC.</small>}
    </>
  )
}
