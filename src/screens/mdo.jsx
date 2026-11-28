import { useEffect, useRef, useState } from 'react'
import { Estados, Folha, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { buscarVarios, listarExecucoes, listarFuncionarios, obterArquivoIfc, obterModeloIfc, registrarExecucao } from '../lib/dados.js'
import { formatarData, hojeISO } from '../lib/datas.js'
import { useObra } from '../lib/ObraContext.jsx'
import { CORES_TIPO, COR_SELECAO, COR_SEM_TIPO, estaVisivel, fichaDoElemento } from '../lib/modelo3d.js'
import {
  htmlRelatorioMedicao, linhasDoRelatorio, pecasIguais, porFuncao, resumoPorFuncionario, textoQuantidades, totaisDoRelatorio, validarExecucao,
} from '../lib/mdo.js'
import { SITUACOES } from '../lib/obra3d.js'

const COR_EXECUCAO = SITUACOES.andamento.cor // azul: em execução
const COR_CONCLUIDA = SITUACOES.concluido.cor // verde: concretada/concluída

// MDO: o modelo 3D andar por andar; tocar numa peça abre a ficha para dizer quem fez,
// de quando a quando, e se ela foi concretada. Daqui sai o relatório de medição em PDF.
export function AbaMdo({ goto, usuario }) {
  const { carregando, erro, data, recarregar } = useCarregar(() => buscarVarios({
    modelo: obterModeloIfc, texto: obterArquivoIfc, funcionarios: listarFuncionarios, execucoes: listarExecucoes,
  }))
  return (
    <Estados carregando={carregando} erro={erro} tentar={recarregar}>
      {data && !data.modelo && (
        <Vazio icone="cubo" titulo="Nenhum modelo 3D nesta obra" texto="Carregue o IFC na Obra 3D para registrar a mão de obra peça por peça."
          botao="Ir para a Obra 3D" aoClicar={() => goto('obra3d')} />
      )}
      {data?.modelo && data.texto && <Mdo3D data={data} recarregar={recarregar} usuario={usuario} />}
    </Estados>
  )
}

function Mdo3D({ data, recarregar, usuario }) {
  const avisar = useAviso()
  const area = useRef(null)
  const viz = useRef(null)
  const aoTocar = useRef(null)
  const [estado, setEstado] = useState('montando')
  const [pavimentoId, setPavimentoId] = useState('')
  const [sel, setSel] = useState(null)
  const [relatorio, setRelatorio] = useState(false)

  const porId = Object.fromEntries(data.modelo.elementos.map((e) => [e.id, e]))
  const pavimentoDe = Object.fromEntries(data.modelo.elementos.map((e) => [e.id, e.pavimentoId]))
  const nomePav = Object.fromEntries(data.modelo.pavimentos.map((p) => [p.id, p.nome]))
  const registroDe = Object.fromEntries(data.execucoes.map((x) => [x.guid, x]))
  const resumo = resumoPorFuncionario(data.execucoes, data.modelo.elementos, data.funcionarios)
  const doAndar = data.modelo.elementos.filter((e) => registroDe[e.guid] && (!pavimentoId || e.pavimentoId === pavimentoId))
  const concluidas = doAndar.filter((e) => registroDe[e.guid].concluida).length

  useEffect(() => {
    let vivo = true
    import('../components/visualizador3d.js')
      .then(({ criarVisualizador }) => criarVisualizador(area.current, {
        texto: data.texto,
        corDe: (id) => (porId[id] ? CORES_TIPO[porId[id].tipo] ?? COR_SEM_TIPO : null),
        transparente: (id) => porId[id]?.tipo === 'janela',
        corSelecao: COR_SELECAO,
        aoSelecionar: (id) => aoTocar.current?.(id),
      }))
      .then((v) => { if (!vivo) return v.destruir(); viz.current = v; setEstado('pronto') })
      .catch(() => { if (vivo) setEstado('erro') })
    return () => { vivo = false; viz.current?.destruir(); viz.current = null }
  }, [])

  useEffect(() => {
    aoTocar.current = (id) => {
      if (!id) return setSel(null)
      if (!porId[id]?.guid) return avisar('Esta peça não entra na MDO: o orçamento ainda não reconhece o tipo dela.')
      setSel(id)
    }
  })
  // Andar escolhido: só ele aparece, e a câmera enquadra.
  useEffect(() => {
    viz.current?.definirVisiveis((id) => estaVisivel(id, { pavimentoDe, pavimentoId: pavimentoId || null }))
    viz.current?.enquadrar()
  }, [estado, pavimentoId])
  // Concluída em verde, em execução em azul.
  useEffect(() => {
    viz.current?.pintar((id) => {
      const r = registroDe[porId[id]?.guid]
      if (!r) return null
      return { cor: r.concluida ? COR_CONCLUIDA : COR_EXECUCAO, opacidade: 1 }
    })
  }, [estado, data])
  useEffect(() => { viz.current?.selecionar(sel) }, [sel, estado])

  return (
    <>
      <div className="barra-3d" role="group" aria-label="Andar e relatório">
        <label className="seletor-obra" style={{ padding: 0 }}>
          <span className="rotulo">Andar</span>
          <select className="campo-select" value={pavimentoId} onChange={(e) => setPavimentoId(e.target.value)}>
            <option value="">Prédio inteiro</option>
            {data.modelo.pavimentos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
        <button className="btn" onClick={() => setRelatorio(true)}>Relatório de medição (PDF)</button>
      </div>
      <ul className="legenda" style={{ margin: '10px 0 0' }}>
        <li><i style={{ background: COR_CONCLUIDA }} />Concretada / concluída ({concluidas})</li>
        <li><i style={{ background: COR_EXECUCAO }} />Em execução ({doAndar.length - concluidas})</li>
        <li><i style={{ background: '#C3C9CC' }} />Sem registro</li>
      </ul>
      <div className="visor-3d" ref={area}>
        {estado === 'montando' && <p className="visor-msg" role="status">Montando o modelo 3D…</p>}
        {estado === 'erro' && <p className="visor-msg erro-tela" role="alert">Não deu para desenhar este IFC em 3D.</p>}
      </div>
      <p className="sub">Toque numa peça para registrar quem fez, o início, o término e se foi concretada.</p>

      <h2>Quem está em quê</h2>
      {resumo.length === 0
        ? <p className="sub">Nenhum registro ainda. Toque numa peça do 3D para começar.</p>
        : (
          <div className="o3d-lista">
            {resumo.map((f) => (
              <div key={f.id} className="o3d-linha">
                <span>{f.nome}<small>{f.funcao} · {f.empresa}</small></span>
                <b>{f.pecas} {f.pecas === 1 ? 'peça' : 'peças'} · {textoQuantidades(f.quantidades)}</b>
              </div>
            ))}
          </div>
        )}

      {sel && porId[sel] && (
        <FichaMdo elemento={porId[sel]} nomePav={nomePav} modelo={data.modelo} funcionarios={data.funcionarios} registro={registroDe[porId[sel].guid]}
          aoFechar={() => setSel(null)} aoSalvar={(msg) => { avisar(msg); setSel(null); recarregar() }} />
      )}
      {relatorio && <GerarRelatorio data={data} nomePav={nomePav} usuario={usuario} avisar={avisar} aoFechar={() => setRelatorio(false)} />}
    </>
  )
}

function FichaMdo({ elemento, nomePav, modelo, funcionarios, registro, aoFechar, aoSalvar }) {
  const ficha = fichaDoElemento(elemento, { precos: {}, nomePavimento: nomePav[elemento.pavimentoId], verValores: false })
  const iguais = pecasIguais(modelo.elementos, elemento)
  const [marcados, setMarcados] = useState(new Set(registro?.equipe ?? []))
  const [inicio, setInicio] = useState(registro?.inicio ?? hojeISO())
  const [fim, setFim] = useState(registro?.fim ?? '')
  const [concluida, setConcluida] = useState(registro?.concluida ?? false)
  const [todas, setTodas] = useState(false)
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const alternar = (id) => setMarcados((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  async function salvar() {
    const invalido = validarExecucao({ inicio, fim, concluida })
    if (invalido) return setErro(invalido)
    if (salvando) return
    setSalvando(true)
    const guids = todas ? iguais.map((e) => e.guid) : [elemento.guid]
    const r = await registrarExecucao(guids, [...marcados], { inicio, fim: fim || null, concluida })
    setSalvando(false)
    if (r.erro) return setErro(r.erro)
    aoSalvar(`Registro salvo em ${guids.length} ${guids.length === 1 ? 'peça' : 'peças'}`)
  }

  return (
    <Folha titulo={`${ficha.tipo} · ${ficha.nome}`} aoFechar={aoFechar}>
      <ul className="o3d-contagem">
        <li>Andar<b>{ficha.pavimento}</b></li>
        <li>Quantidade<b>{ficha.quantidade}</b></li>
        {registro && <li>Registrado por<b>{registro.por}</b></li>}
      </ul>
      <div className="o3d-datas" style={{ marginTop: 14 }}>
        <label className="gv-campo">Início<input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
        <label className="gv-campo">Término<input type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} /></label>
      </div>
      <label className="marcar-linha" style={{ marginTop: 8 }}><input type="checkbox" checked={concluida} onChange={(e) => setConcluida(e.target.checked)} />
        Peça {['pilar', 'viga', 'laje', 'fundacao', 'escada'].includes(elemento.tipo) ? 'concretada' : 'concluída'}</label>

      <p className="rotulo" style={{ margin: '18px 0 6px' }}>Equipe que fez esta peça</p>
      {funcionarios.length === 0 && <p className="sub">Nenhum funcionário cadastrado nesta obra.</p>}
      {porFuncao(funcionarios).map((g) => (
        <fieldset key={g.funcao} className="mdo-funcao">
          <legend>{g.funcao}</legend>
          {g.funcionarios.map((f) => (
            <label key={f.id} className="marcar-linha"><input type="checkbox" checked={marcados.has(f.id)} onChange={() => alternar(f.id)} />{f.nome}<small>{f.empresa}</small></label>
          ))}
        </fieldset>
      ))}
      {iguais.length > 1 && (
        <label className="marcar-linha" style={{ marginTop: 10 }}><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} />
          Usar o mesmo registro nas {iguais.length} peças iguais ({ficha.tipo.toLowerCase()}) do {ficha.pavimento}</label>
      )}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <p className="sub">{marcados.size} {marcados.size === 1 ? 'pessoa marcada' : 'pessoas marcadas'}. Salvar troca o registro anterior da peça.</p>
      <button className="btn largo" onClick={salvar} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
    </Folha>
  )
}

// Escolhe o período e abre o relatório pronto para imprimir: no navegador, "Salvar como PDF".
function GerarRelatorio({ data, nomePav, usuario, avisar, aoFechar }) {
  const { obra } = useObra()
  const hoje = hojeISO()
  const [de, setDe] = useState(`${hoje.slice(0, 7)}-01`)
  const [ate, setAte] = useState(hoje)
  const [comExecucao, setComExecucao] = useState(false)
  const linhas = linhasDoRelatorio(data.execucoes, data.modelo.elementos, data.funcionarios, nomePav, { de, ate, soConcluidas: !comExecucao })
  const t = totaisDoRelatorio(linhas)

  function gerar() {
    if (!de || !ate || ate < de) return avisar('Escolha um período válido.')
    const agora = new Date()
    const html = htmlRelatorioMedicao({
      obra: obra?.nome ?? 'Obra', de, ate, linhas, responsavel: usuario?.nome,
      geradoEm: `${formatarData(hojeISO(agora))}/${agora.getFullYear()} às ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`,
    })
    const w = window.open('', '_blank')
    if (!w) return avisar('O navegador bloqueou a janela do relatório. Libere as janelas deste site e tente de novo.')
    w.document.write(html)
    w.document.close()
    setTimeout(() => { w.focus(); w.print() }, 400)
  }

  return (
    <Folha titulo="Relatório de medição" aoFechar={aoFechar}>
      <p className="sub" style={{ marginTop: 0 }}>Mostra cada peça concretada ou concluída no período, a equipe que fez, o início, o término e os dias. Na janela que abrir, escolha <b>Salvar como PDF</b>.</p>
      <div className="o3d-datas" style={{ marginTop: 10 }}>
        <label className="gv-campo">De<input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></label>
        <label className="gv-campo">Até<input type="date" value={ate} min={de} onChange={(e) => setAte(e.target.value)} /></label>
      </div>
      <label className="marcar-linha" style={{ marginTop: 8 }}><input type="checkbox" checked={comExecucao} onChange={(e) => setComExecucao(e.target.checked)} />Incluir também as peças ainda em execução</label>
      <ul className="o3d-contagem" style={{ marginTop: 12 }}>
        <li>Peças no relatório<b>{t.pecas}</b></li>
        <li>Quantidade<b>{textoQuantidades(t.quantidades)}</b></li>
        <li>Pessoas envolvidas<b>{t.pessoas}</b></li>
      </ul>
      {linhas.length === 0 && <p className="sub">Nenhuma peça concluída neste período. Registre o término e marque "concretada" na ficha da peça.</p>}
      <button className="btn largo" style={{ marginTop: 14 }} onClick={gerar}>Gerar o PDF</button>
    </Folha>
  )
}
