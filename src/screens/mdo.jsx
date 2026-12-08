import { useEffect, useRef, useState } from 'react'
import { Estados, Folha, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { MedicaoDaPeca } from '../components/medicaoPeca.jsx'
import { cortesDoModelo, envolverDesenho, parteDoToque } from '../lib/divisaoPecas.js'
import { buscarVarios, listarExecucoes, listarFuncionarios, obterArquivoIfc, obterModeloIfc } from '../lib/dados.js'
import { formatarData, hojeISO } from '../lib/datas.js'
import { useObra } from '../lib/ObraContext.jsx'
import { CORES_TIPO, COR_SELECAO, COR_SEM_TIPO, estaVisivel, fichaDoElemento } from '../lib/modelo3d.js'
import {
  htmlRelatorioMedicao, linhasDoRelatorio, registrosPorPeca, resumoPorFuncionario, situacaoMdo, textoQuantidades, totaisDoRelatorio,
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
        <Vazio icone="cubo" titulo="Nenhum modelo 3D nesta obra" texto="Carregue o IFC no Infinity 4D - 5D para registrar a mão de obra peça por peça."
          botao="Ir para o Infinity 4D - 5D" aoClicar={() => goto('obra3d')} />
      )}
      {data?.modelo && data.texto && <Mdo3D data={data} recarregar={recarregar} usuario={usuario} />}
    </Estados>
  )
}

function Mdo3D({ data, recarregar, usuario }) {
  const avisar = useAviso()
  const { obra } = useObra()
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
  const registrosDe = registrosPorPeca(data.execucoes)
  const situacaoDe = (e) => situacaoMdo(registrosDe[e?.guid], e)
  const resumo = resumoPorFuncionario(data.execucoes, data.modelo.elementos, data.funcionarios)
  const doAndar = data.modelo.elementos.filter((e) => situacaoDe(e) && (!pavimentoId || e.pavimentoId === pavimentoId))
  const concluidas = doAndar.filter((e) => situacaoDe(e) === 'concluida').length

  useEffect(() => {
    let vivo = true
    import('../components/visualizador3d.js')
      .then(({ criarVisualizador }) => criarVisualizador(area.current, {
        arquivos: data.texto,
        corDe: (id) => (porId[id] ? CORES_TIPO[porId[id].tipo] ?? COR_SEM_TIPO : null),
        transparente: (id) => porId[id]?.tipo === 'janela',
        corSelecao: COR_SELECAO,
        aoSelecionar: (id) => aoTocar.current?.(id),
      }))
      .then((v) => { if (!vivo) return v.destruir(); v.cortes(cortesDoModelo(data.modelo.elementos)); viz.current = envolverDesenho(v, data.modelo.elementos); setEstado('pronto') })
      .catch(() => { if (vivo) setEstado('erro') })
    return () => { vivo = false; viz.current?.destruir(); viz.current = null }
  }, [])

  useEffect(() => {
    aoTocar.current = (id3d) => {
      if (!id3d) return setSel(null)
      const id = parteDoToque(id3d, sel, viz.current?.partes ?? {}) // peça dividida: tocar de novo passa para a outra parte
      if (!porId[id]?.guid) return avisar('Esta peça não entra na MDO: o orçamento ainda não reconhece o tipo dela.')
      setSel(id)
    }
  })
  // Andar escolhido: só ele aparece, e a câmera enquadra.
  useEffect(() => {
    viz.current?.definirVisiveis((id) => estaVisivel(id, { pavimentoDe, pavimentoId: pavimentoId || null, escondidos: new Set(data.modelo.soDesenho ?? []) }))
    viz.current?.enquadrar()
  }, [estado, pavimentoId])
  // Concluída em verde, em execução em azul.
  useEffect(() => {
    viz.current?.pintar((id) => {
      const s = situacaoDe(porId[id])
      if (!s) return null
      return { cor: s === 'concluida' ? COR_CONCLUIDA : COR_EXECUCAO, opacidade: 1 }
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
      <p className="sub">Toque numa peça para registrar, por serviço (armação, concretagem), quem fez, o início, o término e se terminou. A peça fica verde quando é concretada.</p>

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
        <FichaMdo obra={obra?.nome ?? ''} fotoDaPeca={() => viz.current?.foto(sel) ?? null} elemento={porId[sel]} nomePav={nomePav} modelo={data.modelo} funcionarios={data.funcionarios} registros={registrosDe[porId[sel].guid] ?? []}
          aoFechar={() => setSel(null)} aoSalvar={(msg) => { avisar(msg); setSel(null); recarregar() }} />
      )}
      {relatorio && <GerarRelatorio data={data} nomePav={nomePav} usuario={usuario} avisar={avisar} aoFechar={() => setRelatorio(false)} />}
    </>
  )
}

function FichaMdo({ elemento, nomePav, modelo, funcionarios, registros, aoFechar, aoSalvar, obra, fotoDaPeca }) {
  const ficha = fichaDoElemento(elemento, { precos: {}, nomePavimento: nomePav[elemento.pavimentoId], verValores: false })
  return (
    <Folha titulo={`${ficha.tipo} · ${ficha.nome}`} aoFechar={aoFechar}>
      <ul className="o3d-contagem">
        <li>Andar<b>{ficha.pavimento}</b></li>
        <li>Quantidade<b>{ficha.quantidade}</b></li>
      </ul>
      <MedicaoDaPeca elemento={elemento} modelo={modelo} nomePavimento={ficha.pavimento} funcionarios={funcionarios} registros={registros} aoSalvar={aoSalvar} obra={obra} fotoDaPeca={fotoDaPeca} />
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
