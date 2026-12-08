import { useState } from 'react'
import { registrarExecucao, salvarFuncionario } from '../lib/dados.js'
import { hojeISO } from '../lib/datas.js'
import { diasDeTrabalho } from '../lib/acompanhamentoObra.js'
import { FUNCOES, htmlMedicaoDaPeca, pagamentosDaEquipe, pecasIguais, porFuncao, ROTULO_CONCLUIDO, servicoDoRegistro, servicosDaPeca, validarExecucao, validarProducao, valorDaMedicao } from '../lib/mdo.js'
import { formatarPreco } from '../lib/formato.js'
import { lerPreco } from '../lib/orcamentoModelo.js'
import { TIPOS } from '../lib/orcamento4d.js'

// A medição de mão de obra de uma peça: escolhe o serviço (armação, concretagem ou execução),
// marca a equipe, o início, o término e se o serviço terminou. Usada na ficha da Obra 3D e na MDO.
// producao (opcional): { volumeDe(peça) → m³, precoMO → R$/m³ de mão de obra do orçamento } para já
// preencher a medição de produção.
// obra e fotoDaPeca (opcionais): para o relatório desta medição, com a foto da peça no 3D.
// tarefas (opcional): [{ uid, nome, guids }] as tarefas do cronograma desta peça, para alocar a
// mesma equipe em todas as peças da tarefa de uma vez.
export function MedicaoDaPeca({ elemento, modelo, nomePavimento, funcionarios, registros, aoSalvar, producao = null, obra = '', fotoDaPeca = null, tarefas = [] }) {
  const servicos = servicosDaPeca(elemento)
  const [servico, setServico] = useState(servicos[0])
  const registro = registros.find((x) => servicoDoRegistro(x, elemento) === servico)
  return (
    <>
      <div className="segmentado" role="tablist" aria-label="Serviço" style={{ marginTop: 4 }}>
        {servicos.map((s) => {
          const r = registros.find((x) => servicoDoRegistro(x, elemento) === s)
          return <button key={s} role="tab" aria-selected={servico === s} onClick={() => setServico(s)}>{s}{r ? (r.concluida ? ' ✓' : ' ·') : ''}</button>
        })}
      </div>
      <FormServico key={`${servico}-${registro?.inicio ?? ''}-${registro?.fim ?? ''}-${registro?.equipe.join(',') ?? ''}-${registro?.concluida ?? ''}-${registro?.valor ?? ''}`}
        servico={servico} elemento={elemento} modelo={modelo} nomePavimento={nomePavimento} funcionarios={funcionarios} registro={registro} aoSalvar={aoSalvar} producao={producao} obra={obra} fotoDaPeca={fotoDaPeca} tarefas={tarefas} />
    </>
  )
}

const paraCampo = (v) => (v == null ? '' : String(v).replace('.', ','))

function FormServico({ servico, elemento, modelo, nomePavimento, funcionarios, registro, aoSalvar, producao, obra, fotoDaPeca, tarefas }) {
  const iguais = pecasIguais(modelo.elementos, elemento)
  const [marcados, setMarcados] = useState(new Set(registro?.equipe ?? []))
  const [inicio, setInicio] = useState(registro?.inicio ?? hojeISO())
  const [fim, setFim] = useState(registro?.fim ?? '')
  const [concluida, setConcluida] = useState(registro?.concluida ?? false)
  const [alcance, setAlcance] = useState('peca') // 'peca' | 'iguais' | 'tarefa:<uid>'
  const volumeDe = producao?.volumeDe ?? ((e) => e.volume ?? null)
  const [quantidade, setQuantidade] = useState(paraCampo(registro?.quantidade ?? volumeDe(elemento)))
  const [preco, setPreco] = useState(paraCampo(registro?.precoMO ?? producao?.precoMO ?? null))
  // Quem tem R$ por m³ cadastrado recebe m³ × o preço dele; aí a equipe vale a soma.
  const pag = pagamentosDaEquipe(quantidade, funcionarios.filter((f) => marcados.has(f.id)))
  const valor = pag.linhas.length ? pag.total : valorDaMedicao(quantidade, preco)
  const [editando, setEditando] = useState(null)
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const alternar = (id) => setMarcados((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  // Relatório desta medição (peça + serviço), com a foto da peça no 3D. A janela abre no clique
  // (senão o navegador bloqueia) e o conteúdo entra em seguida.
  function relatorio() {
    const janela = window.open('', '_blank')
    if (!janela) return setErro('O navegador bloqueou a janela do relatório. Libere as janelas deste site e tente de novo.')
    const porId = Object.fromEntries(funcionarios.map((f) => [f.id, f]))
    const html = htmlMedicaoDaPeca({
      obra,
      peca: { tipo: TIPOS[elemento.tipo]?.nome ?? elemento.tipo, nome: elemento.nome || 'Sem nome no IFC', andar: nomePavimento ?? 'Sem pavimento' },
      registro,
      equipe: registro.equipe.map((id) => porId[id]).filter(Boolean),
      foto: fotoDaPeca?.() ?? null,
      geradoEm: new Date().toLocaleString('pt-BR'),
    })
    janela.document.write(html)
    janela.document.close()
    setTimeout(() => { janela.focus(); janela.print() }, 400)
  }

  async function salvar() {
    const invalido = validarExecucao({ inicio, fim, concluida }) ?? validarProducao({ quantidade, preco })
    if (invalido) return setErro(invalido)
    if (salvando) return
    setSalvando(true)
    const daTarefa = alcance.startsWith('tarefa:') ? tarefas.find((x) => `tarefa:${x.uid}` === alcance) : null
    const guids = daTarefa ? daTarefa.guids : alcance === 'iguais' ? iguais.map((e) => e.guid) : [elemento.guid]
    const porGuid = Object.fromEntries(modelo.elementos.filter((e) => e.guid).map((e) => [e.guid, e]))
    // A peça tocada leva o m³ digitado; as iguais do andar, o volume de cada uma.
    const quantidades = Object.fromEntries(guids.map((g) => [g, g === elemento.guid ? quantidade : paraCampo(porGuid[g] ? volumeDe(porGuid[g]) : null)]))
    const r = await registrarExecucao(guids, [...marcados], { servico, inicio, fim: fim || null, concluida, quantidades, precoMO: preco })
    setSalvando(false)
    if (r.erro) return setErro(r.erro)
    setErro(null)
    aoSalvar(`${servico} salva em ${guids.length} ${guids.length === 1 ? 'peça' : 'peças'}`)
  }

  return (
    <>
      {registro && <p className="sub" style={{ margin: '8px 0 0' }}>Registrado por {registro.por}.</p>}
      <div className="o3d-datas" style={{ marginTop: 10 }}>
        <label className="gv-campo">Início<input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
        <label className="gv-campo">Término<input type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} /></label>
      </div>
      <p className="sub" style={{ margin: '6px 0 0' }}>Tempo: <b>{diasDeTrabalho(inicio, fim) ? `${diasDeTrabalho(inicio, fim)} ${diasDeTrabalho(inicio, fim) === 1 ? 'dia' : 'dias'}` : 'informe o término'}</b></p>
      <label className="marcar-linha" style={{ marginTop: 8 }}><input type="checkbox" checked={concluida} onChange={(e) => setConcluida(e.target.checked)} />{ROTULO_CONCLUIDO[servico]}</label>

      <p className="rotulo" style={{ margin: '18px 0 6px' }}>Produção e pagamento</p>
      <div className="o3d-datas">
        <label className="gv-campo">m³ produzido<input type="text" inputMode="decimal" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} placeholder="0,000" /></label>
        <label className="gv-campo">Mão de obra (R$ por m³)<input type="text" inputMode="decimal" value={pag.linhas.length ? paraCampo(pag.preco) : preco} disabled={pag.linhas.length > 0} onChange={(e) => setPreco(e.target.value)} placeholder="0,00" /></label>
      </div>
      <p className="mdo-valor">Valor a pagar: <b>{valor == null ? '—' : formatarPreco(valor)}</b>{valor != null && !pag.linhas.length && <small> = {quantidade} m³ × {formatarPreco(lerPreco(preco))}</small>}</p>
      {pag.linhas.length > 0 && (
        <ul className="mdo-pagamentos" aria-label="A pagar por funcionário">
          {pag.linhas.map((l) => <li key={l.id}>{l.nome}<small>{l.funcao} · {quantidade || '0'} m³ × {formatarPreco(l.preco)}</small><b>{l.valor == null ? '—' : formatarPreco(l.valor)}</b></li>)}
        </ul>
      )}
      {pag.linhas.length > 0 && marcados.size > pag.linhas.length && <p className="sub" style={{ margin: '0 0 6px' }}>Quem está marcado sem R$ por m³ cadastrado não entra no valor: toque em <b>editar</b> ao lado do nome para pôr o valor.</p>}
      {!pag.linhas.length && !producao?.precoMO && !registro?.precoMO && <p className="sub" style={{ margin: '0 0 6px' }}>Sem mão de obra por m³ no orçamento desta peça: digite o valor combinado ou cadastre o R$ por m³ de cada funcionário.</p>}

      <p className="rotulo" style={{ margin: '18px 0 6px' }}>Equipe da {servico.toLowerCase()}</p>
      {funcionarios.length === 0 && <p className="sub">Nenhum funcionário cadastrado nesta obra.</p>}
      <NovoFuncionario aoSalvar={aoSalvar} />
      {editando && <NovoFuncionario key={editando.id} funcionario={editando} aoSalvar={aoSalvar} aoFechar={() => setEditando(null)} />}
      {porFuncao(funcionarios).map((g) => (
        <fieldset key={g.funcao} className="mdo-funcao">
          <legend>{g.funcao}</legend>
          {g.funcionarios.map((f) => (
            <div key={f.id} className="mdo-pessoa">
              <label className="marcar-linha"><input type="checkbox" checked={marcados.has(f.id)} onChange={() => alternar(f.id)} />{f.nome}<small>{[f.empresa, f.precoM3 != null ? `${formatarPreco(f.precoM3)}/m³` : 'sem R$/m³'].filter(Boolean).join(' · ')}</small></label>
              <button className="link" onClick={() => setEditando(f)} aria-label={`Editar ${f.nome}`}>editar</button>
            </div>
          ))}
        </fieldset>
      ))}
      {(iguais.length > 1 || tarefas.length > 0) && (
        <label className="gv-campo" style={{ marginTop: 10 }}>Salvar este registro em
          <select value={alcance} onChange={(e) => setAlcance(e.target.value)}>
            <option value="peca">Só nesta peça</option>
            {iguais.length > 1 && <option value="iguais">Nas {iguais.length} peças iguais do {nomePavimento}</option>}
            {tarefas.map((x) => <option key={x.uid} value={`tarefa:${x.uid}`}>Em todas as {x.guids.length} peças da tarefa {x.nome}</option>)}
          </select>
        </label>
      )}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <p className="sub">{marcados.size} {marcados.size === 1 ? 'pessoa marcada' : 'pessoas marcadas'}. Salvar troca o registro anterior da {servico.toLowerCase()} desta peça.</p>
      <button className="btn largo" onClick={salvar} disabled={salvando}>{salvando ? 'Salvando…' : `Salvar ${servico.toLowerCase()}`}</button>
      {registro && <button className="btn leve largo" style={{ marginTop: 8 }} onClick={relatorio}>Relatório desta medição (PDF, com foto 3D)</button>}
    </>
  )
}

// Cadastro rápido de funcionário da obra, direto na medição (com funcionario: edita o que existe).
// Depois de salvar, a lista recarrega.
function NovoFuncionario({ aoSalvar, funcionario = null, aoFechar = null }) {
  const [aberto, setAberto] = useState(Boolean(funcionario))
  const [nome, setNome] = useState(funcionario?.nome ?? '')
  const [funcao, setFuncao] = useState(funcionario?.funcao ?? FUNCOES[0])
  const [empresa, setEmpresa] = useState(funcionario?.empresa ?? '')
  const [precoM3, setPrecoM3] = useState(paraCampo(funcionario?.precoM3 ?? null))
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  if (!aberto) return <button className="link" style={{ margin: '4px 0 8px' }} onClick={() => setAberto(true)}>+ Cadastrar funcionário</button>
  async function salvar() {
    if (salvando) return
    setSalvando(true)
    const r = await salvarFuncionario({ id: funcionario?.id, nome, funcao, empresa, precoM3 })
    setSalvando(false)
    if (r.erro) return setErro(r.erro)
    setNome(''); setEmpresa(''); setPrecoM3(''); setErro(null); setAberto(false)
    aoFechar?.()
    aoSalvar(funcionario ? `${nome.trim()} atualizado` : `${nome.trim()} cadastrado na obra`)
  }
  const funcoes = FUNCOES.includes(funcao) ? FUNCOES : [...FUNCOES, funcao]
  return (
    <fieldset className="mdo-funcao">
      <legend>{funcionario ? `Editar ${funcionario.nome}` : 'Novo funcionário'}</legend>
      <label className="gv-campo">Nome<input value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      <label className="gv-campo">Função<select value={funcao} onChange={(e) => setFuncao(e.target.value)}>{funcoes.map((x) => <option key={x}>{x}</option>)}</select></label>
      <label className="gv-campo">Valor pago por m³ (R$)<input type="text" inputMode="decimal" value={precoM3} onChange={(e) => setPrecoM3(e.target.value)} placeholder="0,00" /></label>
      <label className="gv-campo">Empresa (opcional)<input value={empresa} onChange={(e) => setEmpresa(e.target.value)} /></label>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <button className="btn largo" onClick={salvar} disabled={salvando}>{salvando ? 'Salvando…' : funcionario ? 'Salvar' : 'Cadastrar'}</button>
      <button className="link" onClick={() => { setAberto(false); aoFechar?.() }}>Cancelar</button>
    </fieldset>
  )
}
