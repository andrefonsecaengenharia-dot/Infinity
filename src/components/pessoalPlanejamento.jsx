import { useState } from 'react'
import { registrarExecucao, salvarFuncionario } from '../lib/dados.js'
import { formatarPreco } from '../lib/formato.js'
import { equipeAlocada, planejamentoDaEquipe, porFuncao, servicoDoRegistro, servicosDasPecas } from '../lib/mdo.js'
import { NovoFuncionario } from './medicaoPeca.jsx'

const m3 = (n) => (n == null ? '—' : `${n.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³`)
const reais = (n) => (n == null ? "—" : formatarPreco(n))

// Aba Pessoal (pedido do dono, 08/12): nome, função e valor pago por m³ de cada funcionário da obra.
// Tirar da obra só desativa (as medições antigas continuam com o nome dele).
export function AbaPessoal({ funcionarios, aoSalvar }) {
  const [editando, setEditando] = useState(null)
  async function tirar(f) {
    if (!window.confirm(`Tirar ${f.nome} da obra? As medições dele continuam guardadas.`)) return
    const r = await salvarFuncionario({ ...f, ativo: false })
    aoSalvar(r.erro ?? `${f.nome} saiu da obra`)
  }
  return (
    <div>
      <p className="rotulo" style={{ margin: '0 0 4px' }}>Funcionários da obra · {funcionarios.length}</p>
      {!funcionarios.length && <p className="sub">Nenhum funcionário ainda. Cadastre o nome, a função e quanto ele recebe por m³.</p>}
      {funcionarios.length > 0 && (
        <table className="o3d-tabela">
          <thead><tr><th>Nome</th><th>Função</th><th>R$ por m³</th><th /></tr></thead>
          <tbody>{funcionarios.map((f) => (
            <tr key={f.id}>
              <td>{f.nome}{f.empresa ? <small className="sub" style={{ display: 'block', margin: 0 }}>{f.empresa}</small> : null}</td>
              <td>{f.funcao}</td><td>{f.precoM3 != null ? reais(f.precoM3) : 'sem valor'}</td>
              <td style={{ whiteSpace: 'nowrap' }}><button className="link" onClick={() => setEditando(f.id)}>Editar</button> <button className="link" onClick={() => tirar(f)}>Tirar da obra</button></td>
            </tr>
          ))}</tbody>
        </table>
      )}
      {editando && <NovoFuncionario key={editando} funcionario={funcionarios.find((f) => f.id === editando)} aoSalvar={aoSalvar} aoFechar={() => setEditando(null)} />}
      {!editando && <NovoFuncionario aoSalvar={aoSalvar} />}
    </div>
  )
}

// Aba Planejamento (pedido do dono, 08/12): peças tocadas (ou selecionadas) no 3D recebem a equipe de um serviço;
// o a pagar sai do volume de projeto × o R$/m³ de cada um e fica guardado como medição em aberto.
// pecas: elementos do app; volumeDe(elemento) → m³ de projeto; registrosDe(guid) → registros de MDO da peça.
export function AbaPlanejamento({ inicioFixo = null, pecas, funcionarios, volumeDe, registrosDe, hoje, aoSalvar, irPessoal, nomeDe }) {
  const servicos = servicosDasPecas(pecas)
  const [servico, setServico] = useState(servicos[0])
  const doServico = servicos.includes(servico) ? servico : servicos[0]
  const atual = pecas.length === 1 ? registrosDe(pecas[0].guid).find((r) => servicoDoRegistro(r, pecas[0]) === doServico) : null
  const alocada = equipeAlocada(pecas, registrosDe) // quem já está nas peças, por serviço (pedido do dono, 10/12)
  const [marcados, setMarcados] = useState(() => new Set(alocada[doServico] ?? []))
  const [inicioLivre, setInicio] = useState(atual?.inicio ?? hoje)
  const inicio = inicioFixo ?? inicioLivre // no Plano, o início do serviço é o da concretagem
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  if (!pecas.length) return <p className="sub">Toque numa peça no 3D (ou use <b>Selecionar vários</b>) para alocar a equipe que vai trabalhar nela.</p>
  if (!funcionarios.length) return <p className="sub">Cadastre os funcionários primeiro. <button className="link" onClick={irPessoal}>Ir para a aba Pessoal</button></p>
  const lista = pecas.map((e) => ({ guid: e.guid, volume: volumeDe(e) ?? null }))
  const equipe = funcionarios.filter((f) => marcados.has(f.id))
  const plano = planejamentoDaEquipe(lista, equipe)
  const troca = (id) => { const n = new Set(marcados); if (n.has(id)) n.delete(id); else n.add(id); setMarcados(n) }
  async function salvar() {
    if (salvando) return
    if (!equipe.length) return setErro('Marque pelo menos um funcionário.')
    setSalvando(true)
    const r = await registrarExecucao(lista.map((p) => p.guid), [...marcados], { servico: doServico, inicio, quantidades: Object.fromEntries(lista.map((p) => [p.guid, p.volume == null ? '' : String(p.volume).replace('.', ',')])) })
    setSalvando(false)
    if (r.erro) return setErro(r.erro)
    setErro(null)
    aoSalvar(`✓ Equipe alocada em ${lista.length} ${lista.length === 1 ? 'peça' : 'peças'} · ${doServico} · a pagar ${reais(plano.total)}`)
  }
  return (
    <div>
      <b>{pecas.length === 1 ? nomeDe(pecas[0]) : `${pecas.length} peças selecionadas`}</b>
      <p className="sub" style={{ margin: '2px 0 8px' }}>Volume de projeto {m3(plano.volume)}{plano.semVolume ? ` · ${plano.semVolume} sem volume (entram com 0)` : ''}{atual ? ` · já planejada (${atual.concluida ? 'concluída' : 'em aberto'})` : ''}</p>
      {Object.keys(alocada).length > 0 && (
        <div className="o3d-lancar" style={{ margin: '0 0 8px' }}>
          <b>Equipe alocada</b>
          {Object.entries(alocada).map(([s, ids]) => (
            <p key={s} style={{ margin: '4px 0 0' }}><span className="sub">{s}:</span> {ids.map((id) => funcionarios.find((f) => f.id === id)?.nome ?? 'funcionário removido').join(', ') || '—'}</p>
          ))}
        </div>
      )}
      {servicos.length > 1 && (
        <div className="segmentado" role="tablist" aria-label="Serviço">
          {servicos.map((s) => <button key={s} role="tab" aria-selected={doServico === s} onClick={() => {
            // cada serviço traz a equipe e o início que já tinha planejados
            const r = pecas.length === 1 ? registrosDe(pecas[0].guid).find((x) => servicoDoRegistro(x, pecas[0]) === s) : null
            setServico(s); setMarcados(new Set(alocada[s] ?? [])); setInicio(r?.inicio ?? hoje); setErro(null)
          }}>{s}</button>)}
        </div>
      )}
      {inicioFixo
        ? <p className="sub" style={{ margin: '6px 0 0' }}>Início do serviço: <b>{inicioFixo.split('-').reverse().join('/')}</b> (o da concretagem)</p>
        : <label className="gv-campo" style={{ maxWidth: 200, marginTop: 6 }}>Início previsto<input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>}
      {/* marcar todos os colaboradores de uma vez (pedido do dono, 10/12) */}
      <label className="marcar-linha" style={{ marginTop: 8 }}><input type="checkbox" checked={funcionarios.length > 0 && funcionarios.every((f) => marcados.has(f.id))}
        onChange={(e) => setMarcados(new Set(e.target.checked ? funcionarios.map((f) => f.id) : []))} /><b>Todos os colaboradores ({funcionarios.length})</b></label>
      {porFuncao(funcionarios).map((g) => (
        <fieldset key={g.funcao} className="mdo-funcao">
          <legend>{g.funcao}</legend>
          {g.funcionarios.map((f) => (
            <div key={f.id} className="mdo-pessoa">
              <label className="marcar-linha"><input type="checkbox" checked={marcados.has(f.id)} onChange={() => troca(f.id)} />{f.nome}<small>{f.precoM3 != null ? `${reais(f.precoM3)}/m³` : 'sem valor por m³'}</small></label>
            </div>
          ))}
        </fieldset>
      ))}
      {equipe.length > 0 && (
        <table className="o3d-tabela" style={{ marginTop: 8 }}>
          <thead><tr><th>Funcionário</th><th>R$/m³</th><th>m³ de projeto</th><th>A pagar</th></tr></thead>
          <tbody>
            {plano.linhas.map((l) => <tr key={l.id}><td>{l.nome} <small>({l.funcao})</small></td><td>{reais(l.preco)}</td><td>{m3(plano.volume)}</td><td><b>{reais(l.valor)}</b></td></tr>)}
            <tr><td colSpan={3}><b>Total a pagar</b></td><td><b>{reais(plano.total)}</b></td></tr>
          </tbody>
        </table>
      )}
      {plano.semPreco.length > 0 && <small className="sub" style={{ margin: 0 }}>Sem valor por m³ (fora da conta): {plano.semPreco.map((f) => f.nome).join(', ')}. Ponha o valor na aba Pessoal.</small>}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <button className="btn" style={{ marginTop: 10 }} onClick={salvar} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar o planejamento'}</button>
    </div>
  )
}

