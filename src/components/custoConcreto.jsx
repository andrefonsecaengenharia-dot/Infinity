// Custo do concreto (pedido do dono, 18/12): o formulário do item "concreto" na aba Orçamento e o quadro
// programado × lançado do Plano de concretagem e do Acompanhamento. As contas são de src/lib/custoConcreto.js.
import { useState } from 'react'
import { SEM_CLASSE } from '../lib/classeConcreto.js'
import { concretoEmDobro, validarPrecoConcreto } from '../lib/custoConcreto.js'
import { lerPreco } from '../lib/orcamentoModelo.js'
import { formatarPreco } from '../lib/formato.js'

const m3t = (v) => `${v.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³`
const GERAL = ''

// pecas: [{ guid, classe, volume }] das peças de concreto do modelo; porClasse: o resultado de volumePorClasse.
export function ItemConcreto({ orcamento, pecas, porClasse, carga }) {
  const classes = porClasse.classes.filter((c) => c.classe !== SEM_CLASSE)
  const [classe, setClasse] = useState(classes.length === 1 && porClasse.classes.length === 1 ? classes[0].classe : GERAL)
  const [preco, setPreco] = useState('')
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  if (!pecas.length) return null
  const proprias = classe === GERAL ? pecas : pecas.filter((p) => p.classe === classe)
  const volume = proprias.reduce((s, p) => s + (p.volume ?? 0), 0)
  const semVolume = proprias.filter((p) => p.volume == null).length
  const dobro = orcamento ? concretoEmDobro(orcamento, proprias.map((p) => p.guid)) : 0
  const p = lerPreco(preco)
  const temProprio = orcamento?.itens.some((it) => it.concreto?.classe)
  async function incluir() {
    const e = validarPrecoConcreto(preco)
    setErro(e)
    if (e) return
    setSalvando(true)
    const r = await carga.salvarConcreto({ classe: classe || null, preco, guids: proprias.map((x) => x.guid) })
    setSalvando(false)
    if (r?.erro) return setErro(r.erro)
    setPreco('')
  }
  return (
    <div className="o3d-caminhao" style={{ marginTop: 14 }}>
      <b>Incluir o item concreto</b>
      <div className="o3d-datas" style={{ marginTop: 6, alignItems: 'flex-end' }}>
        <label className="gv-campo">Concreto
          <select value={classe} onChange={(e) => setClasse(e.target.value)}>
            <option value={GERAL}>{temProprio ? 'As peças sem preço próprio' : 'Todo o concreto da obra'}</option>
            {classes.map((c) => <option key={c.classe} value={c.classe}>{c.classe} · {m3t(c.volume)}</option>)}
          </select>
        </label>
        <label className="gv-campo">Preço por m³ (R$)<input inputMode="decimal" value={preco} onChange={(e) => { setPreco(e.target.value); setErro(null) }} placeholder="480,00" /></label>
        <button className="btn" disabled={salvando} onClick={incluir}>{salvando ? 'Salvando…' : 'Incluir no orçamento'}</button>
      </div>
      <p className="sub" role="status" style={{ margin: '4px 0 0' }}>
        {proprias.length} {proprias.length === 1 ? 'peça' : 'peças'} · {m3t(volume)} do IFC{!erro && p > 0 && !(classe === GERAL && temProprio) ? <> × {formatarPreco(p)} = <b>{formatarPreco(volume * p)}</b></> : ''}{semVolume ? ` · ${semVolume} sem volume no IFC` : ''}
      </p>
      {classe === GERAL && temProprio && <small className="sub" style={{ margin: 0 }}>As classes que já têm preço continuam com o delas.</small>}
      {dobro > 0 && <p className="erro-campo" style={{ margin: '4px 0 0' }}>⚠ {dobro} {dobro === 1 ? 'destas peças já está' : 'destas peças já estão'} em outro item em m³. Se aquele preço já inclui o concreto, ele conta duas vezes no total do orçamento.</p>}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
    </div>
  )
}

// custo: o resultado de custoDoConcreto (null = sem preço de concreto no orçamento, não mostra nada).
export function CustoDoConcreto({ custo, titulo = null }) {
  if (!custo) return null
  const dif = custo.lancado - custo.programado
  return (
    <>
      {titulo && <b>{titulo}</b>}
      <ul className="o3d-contagem">
        <li>Custo programado (projeto) · {m3t(custo.m3Programado)}<b>{formatarPreco(custo.programado)}</b></li>
        <li>Custo do concreto lançado · {m3t(custo.m3Lancado)}<b>{formatarPreco(custo.lancado)}</b></li>
        {custo.m3Lancado > 0 && dif !== 0 && <li>{dif > 0 ? 'Acima do programado' : 'Falta lançar'}<b style={dif > 0 ? { color: 'var(--critico)' } : undefined}>{formatarPreco(Math.abs(dif))}</b></li>}
      </ul>
      {custo.semPreco > 0 && <small className="sub" style={{ margin: 0 }}>{custo.semPreco} {custo.semPreco === 1 ? 'peça' : 'peças'} sem preço de concreto, fora da conta: inclua no Orçamento.</small>}
      {custo.semVolume > 0 && <small className="sub" style={{ margin: 0 }}>{custo.semVolume} {custo.semVolume === 1 ? 'peça' : 'peças'} sem volume no IFC.</small>}
    </>
  )
}
