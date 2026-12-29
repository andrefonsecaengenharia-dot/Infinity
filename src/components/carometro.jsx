import { useState } from 'react'
import { formatarData } from '../lib/datas.js'
import { SITUACOES_COLABORADOR, textoDoTempo } from '../lib/atividadesEquipe.js'
import { DistribuicaoDaEquipe, HistoricoDaEquipe, Rosto } from './atividadeEquipe.jsx'

// Aba Carômetro do 4D-5D (pedido do dono, 22/12): os funcionários da obra e onde cada um está trabalhando.
// Marca um ou vários, escolhe a região (peças selecionadas no 3D) e/ou o ponto (toque no 3D) e aloca.
// As regras moram em lib/carometro.js; a gravação em dados.js (salvarAlocacao, tirarAlocacao).
// validas: alocacoesValidas(); resumo: resumoDoCarometro(); guidsSel: peças selecionadas no 3D agora;
// ponto: o ponto marcado (ainda não gravado); pegandoPonto: esperando o toque no 3D.
// situacaoDe: funcionarioId → situacaoDoColaborador(); colocados: para a distribuição; abrir(id, atividade?): a aba lateral.
export function AbaCarometro({ funcionarios, validas, resumo, guidsSel, ponto, pegandoPonto, pegarPonto, tirarPonto, selecionarNo3D, limparSelecao, andarDe, alocar, tirar, irPessoal, situacaoDe, colocados, atividades, agora, abrir }) {
  const [marcados, setMarcados] = useState(() => new Set())
  const [atividade, setAtividade] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [secao, setSecao] = useState('equipe')
  const lugarDe = Object.fromEntries(validas.map((a) => [a.funcionarioId, a]))
  const marcar = (id) => setMarcados((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  async function salvar() {
    if (salvando) return
    setSalvando(true)
    const ok = await alocar({ funcionarioIds: [...marcados], guids: guidsSel, ponto, atividade })
    setSalvando(false)
    if (ok) { setMarcados(new Set()); setAtividade('') }
  }
  if (!funcionarios.length) {
    return (
      <div>
        <p className="sub">Nenhum funcionário cadastrado ainda. Cadastre a equipe (com foto, se quiser) e volte aqui para mostrar onde cada um está.</p>
        <button className="btn" onClick={irPessoal}>Cadastrar funcionários</button>
      </div>
    )
  }
  const n = marcados.size
  return (
    <div className="caro">
      <div className="gat-modo caro-secoes" role="group" aria-label="O que ver do carômetro">
        {[['equipe', 'Equipe'], ['distribuicao', 'Distribuição'], ['historico', 'Histórico']].map(([k, nome]) => <button key={k} aria-pressed={secao === k} onClick={() => setSecao(k)}>{nome}</button>)}
      </div>
      {secao === 'distribuicao' && <DistribuicaoDaEquipe colocados={colocados} />}
      {secao === 'historico' && <HistoricoDaEquipe atividades={atividades} agora={agora} abrir={(a) => abrir(a.funcionarioId, a.id)} />}
      {secao === 'equipe' && <>
      <ul className="caro-resumo">
        <li><b>{resumo.trabalhando}</b><span>trabalhando no 3D</span></li>
        <li><b>{resumo.semLugar.length}</b><span>sem lugar marcado</span></li>
        {resumo.porAndar.map((x) => <li key={x.andar}><b>{x.nomes.length}</b><span>{x.andar}</span></li>)}
      </ul>
      <p className="sub" style={{ margin: '6px 0 0' }}>Quem está na equipe de uma concretagem de hoje aparece sozinho nas peças dela, até a concretagem ser finalizada. Alocar à mão ganha da concretagem; tirar do lugar esconde só daqui (a equipe da concretagem não muda).</p>

      {n > 0 && (
        <fieldset className="caro-alocar">
          <legend>Alocar {n} {n === 1 ? 'funcionário' : 'funcionários'} no 3D</legend>
          <p><b>1 · Região</b> (as peças onde {n === 1 ? 'ele está' : 'eles estão'})</p>
          <p className="sub">{guidsSel.length ? `✓ ${guidsSel.length} ${guidsSel.length === 1 ? 'peça selecionada' : 'peças selecionadas'} no 3D` : 'Nenhuma peça selecionada: toque nas peças ou use a seleção do 3D.'}</p>
          <div className="caro-botoes">
            <button className="btn leve" onClick={selecionarNo3D}>Selecionar peças no 3D</button>
            {guidsSel.length > 0 && <button className="link" onClick={limparSelecao}>Limpar a seleção</button>}
          </div>
          <p><b>2 · Ponto</b> (o alfinete com a foto)</p>
          <p className="sub">{pegandoPonto ? 'Toque no 3D onde ele está trabalhando…' : ponto ? '✓ Ponto marcado no 3D' : 'Sem ponto: o alfinete fica em cima da região.'}</p>
          <div className="caro-botoes">
            <button className="btn leve" onClick={pegarPonto} disabled={pegandoPonto}>{ponto ? 'Marcar outro ponto' : 'Marcar o ponto no 3D'}</button>
            {(ponto || pegandoPonto) && <button className="link" onClick={tirarPonto}>{pegandoPonto ? 'Cancelar' : 'Tirar o ponto'}</button>}
          </div>
          <label className="gv-campo">3 · O que vai fazer (opcional: já começa a atividade agora)<input value={atividade} onChange={(e) => setAtividade(e.target.value)} placeholder="Ex.: armação da laje" /></label>
          <button className="btn largo" onClick={salvar} disabled={salvando || (!guidsSel.length && !ponto)}>{salvando ? 'Salvando…' : `Alocar ${n === 1 ? 'aqui' : `os ${n} aqui`}`}</button>
          {!guidsSel.length && !ponto && <p className="sub">Escolha a região ou o ponto para alocar.</p>}
        </fieldset>
      )}

      <p className="rotulo" style={{ margin: '10px 0 4px' }}>Funcionários · marque para alocar vários de uma vez</p>
      <ul className="caro-lista">
        {funcionarios.map((f) => {
          const a = lugarDe[f.id]
          const andares = a ? [...new Set(a.guids.map(andarDe).filter(Boolean))] : []
          return (
            <li key={f.id} className={marcados.has(f.id) ? 'marcado' : ''}>
              <label>
                <input type="checkbox" checked={marcados.has(f.id)} onChange={() => marcar(f.id)} />
                <Rosto f={f} situacao={situacaoDe[f.id]?.situacao ?? 'sem'} />
                <span className="caro-nome"><b>{f.nome}</b><small>{f.funcao}{(situacaoDe[f.id]?.atividade?.descricao ?? a?.atividade) ? ` · ${situacaoDe[f.id]?.atividade?.descricao ?? a.atividade}` : ''}</small>
                  <small>{SITUACOES_COLABORADOR[situacaoDe[f.id]?.situacao ?? 'sem'].nome}{situacaoDe[f.id]?.minutos != null && ` · ${textoDoTempo(situacaoDe[f.id].minutos)}`}</small>
                  <small className={a ? 'caro-onde' : 'caro-sem'}>{a ? `${a.bloco ? `bloco ${a.bloco.n} de ${a.bloco.de} · ` : ''}${andares.join(', ') || 'ponto marcado'}${a.guids.length ? ` · ${a.guids.length} ${a.guids.length === 1 ? 'peça' : 'peças'}` : ''} · desde ${formatarData(a.desde)}` : 'sem lugar'}</small>
                </span>
              </label>
              <button className="link" onClick={() => abrir(f.id)}>Atividade</button>
              {a && <button className="link" onClick={() => tirar([f.id], f.nome)}>Tirar do lugar</button>}
            </li>
          )
        })}
      </ul>
      </>}
    </div>
  )
}
