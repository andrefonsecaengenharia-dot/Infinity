import { useEffect, useRef, useState } from 'react'
import { Cabecalho, Estados, useCarregar, useAviso, Vazio } from '../components/index.jsx'
import { buscarVarios, carregarIfcExemplo, obterArquivoIfc, obterModeloIfc, obterPrecos } from '../lib/dados.js'
import { formatarReais } from '../lib/formato.js'
import { CORES_TIPO, COR_SELECAO, COR_SEM_TIPO, estaVisivel, fichaDoElemento, parametrosDoElemento } from '../lib/modelo3d.js'
import { pode } from '../lib/permissoes.js'

// Modelo 3D do IFC: girar, aproximar, clicar num elemento para ver os dados, esconder e isolar.
// A edição da forma continua no Revit: aqui o modelo é só lido.
export function Modelo3D({ goto, usuario }) {
  const avisar = useAviso()
  const { carregando, erro, data, recarregar } = useCarregar(() => buscarVarios({ modelo: obterModeloIfc, texto: obterArquivoIfc, precos: obterPrecos }))
  const [buscando, setBuscando] = useState(false)

  async function usarExemplo() {
    setBuscando(true)
    const r = await carregarIfcExemplo()
    setBuscando(false)
    if (r.erro) return avisar(r.erro)
    recarregar()
  }

  return (
    <>
      <Cabecalho rotulo="Modelo 3D" titulo="Modelo 3D" sub="Arraste para girar, role ou faça pinça para aproximar, e toque num elemento para ver os dados dele." />
      <Estados carregando={carregando} erro={erro}>
        {data && !data.modelo && (
          <Vazio icone="cubo" titulo="Nenhum IFC nesta obra ainda"
            texto="Importe o arquivo .ifc na tela Orçamento, ou abra o exemplo fictício para ver como funciona."
            botao={buscando ? 'Abrindo o exemplo…' : 'Usar o IFC de exemplo'} aoClicar={buscando ? undefined : usarExemplo} />
        )}
        {data?.modelo && data.texto && <Visor data={data} usuario={usuario} goto={goto} />}
      </Estados>
    </>
  )
}

// Todos os parâmetros que o IFC traz para a peça. Quantidades abertas; o resto recolhido.
function Parametros({ params }) {
  const grupos = [
    ...params.conjuntos,
    { nome: 'Identificação no IFC', origem: 'atributos', itens: params.atributos.map((a) => ({ nome: a.nome, valor: a.valor })) },
  ].filter((c) => c.itens.length)
  return (
    <div className="parametros">
      <p className="rotulo" style={{ marginTop: 18 }}>Parâmetros do IFC</p>
      {params.tipo && <p className="sub" style={{ margin: '2px 0 8px' }}>Tipo: <b>{params.tipo}</b></p>}
      {grupos.length === 0 && <p className="sub">O IFC não traz quantidades nem propriedades para esta peça.</p>}
      {grupos.map((c) => (
        <details key={c.nome} open={c.origem === 'quantidades'}>
          <summary>{c.nome}<span>{c.itens.length}</span></summary>
          <dl>
            {c.itens.map((it, i) => (
              <div key={i}>
                <dt>{it.nome}{it.original && <small>{it.original}</small>}</dt>
                <dd>{it.valor}</dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
    </div>
  )
}

function Visor({ data, usuario, goto }) {
  const area = useRef(null)
  const viz = useRef(null)
  const [estado, setEstado] = useState('montando') // montando | pronto | erro
  const [sel, setSel] = useState(null) // { id, info } — info: classe e nome vindos do IFC
  const selId = sel?.id ?? null
  const setSelId = (id) => setSel(id ? { id, info: sel?.id === id ? sel.info : null } : null)
  const [pavimentoId, setPavimentoId] = useState('')
  const [escondidos, setEscondidos] = useState(new Set())
  const [isolados, setIsolados] = useState(null)

  const porId = Object.fromEntries(data.modelo.elementos.map((e) => [e.id, e]))
  const nomePav = Object.fromEntries(data.modelo.pavimentos.map((p) => [p.id, p.nome]))
  const pavimentoDe = Object.fromEntries(data.modelo.elementos.map((e) => [e.id, e.pavimentoId]))

  useEffect(() => {
    let vivo = true
    import('../components/visualizador3d.js')
      .then(({ criarVisualizador }) => criarVisualizador(area.current, {
        texto: data.texto,
        corDe: (id) => (porId[id] ? CORES_TIPO[porId[id].tipo] ?? COR_SEM_TIPO : null),
        transparente: (id) => porId[id]?.tipo === 'janela',
        corSelecao: COR_SELECAO,
        aoSelecionar: (id, info) => setSel(id ? { id, info } : null),
      }))
      .then((v) => { if (!vivo) return v.destruir(); viz.current = v; setEstado('pronto') })
      .catch(() => { if (vivo) setEstado('erro') })
    return () => { vivo = false; viz.current?.destruir(); viz.current = null }
  }, [])

  useEffect(() => {
    viz.current?.definirVisiveis((id) => estaVisivel(id, { pavimentoDe, pavimentoId: pavimentoId || null, escondidos, isolados }))
  }, [estado, pavimentoId, escondidos, isolados])

  useEffect(() => { viz.current?.selecionar(selId) }, [selId, estado])
  useEffect(() => { viz.current?.enquadrar() }, [pavimentoId]) // depois do filtro (os efeitos rodam em ordem)

  const elemento = porId[selId] ?? null
  const ficha = fichaDoElemento(elemento, { precos: data.precos, nomePavimento: nomePav[elemento?.pavimentoId], verValores: pode(usuario.perfil, 'ver_valores') })
  const info = !elemento ? sel?.info : null
  const params = parametrosDoElemento(data.modelo.parametros?.[selId])
  const filtrando = pavimentoId || escondidos.size > 0 || isolados

  return (
    <>
      <div className="barra-3d" role="group" aria-label="Controles do modelo">
        <label className="seletor-obra" style={{ padding: 0 }}>
          <span className="rotulo">Pavimento</span>
          <select className="campo-select" value={pavimentoId} onChange={(e) => setPavimentoId(e.target.value)}>
            <option value="">Todos os pavimentos</option>
            {data.modelo.pavimentos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
        <button className="btn leve" disabled={!filtrando} onClick={() => { setPavimentoId(''); setEscondidos(new Set()); setIsolados(null) }}>Mostrar tudo</button>
        <button className="btn leve" disabled={estado !== 'pronto'} onClick={() => viz.current?.enquadrar()}>Enquadrar</button>
      </div>

      <div className="visor-3d" ref={area}>
        {estado === 'montando' && <p className="visor-msg" role="status">Montando o modelo 3D…</p>}
        {estado === 'erro' && <p className="visor-msg erro-tela" role="alert">Não deu para desenhar este IFC em 3D. O orçamento continua funcionando na tela Orçamento.</p>}
      </div>

      <section className="cartao" aria-live="polite">
        {!selId && <p className="sub" style={{ margin: 0 }}>Nenhum elemento selecionado. Toque num pilar, numa parede ou numa laje.</p>}
        {selId && (
          <>
            <p className="rotulo">{ficha?.tipo ?? info?.classe ?? 'Elemento'}</p>
            <h3 style={{ fontFamily: 'var(--serif)', fontWeight: 400, fontSize: 30, color: 'var(--escuro)', margin: '4px 0 8px' }}>{ficha?.nome ?? (info?.nome || 'Sem nome no IFC')}</h3>
            {ficha ? (
              <ul className="lista-texto">
                <li>{ficha.pavimento}<small>pavimento</small></li>
                <li>{ficha.quantidade}<small>quantidade</small></li>
                {ficha.valor != null && <li>{formatarReais(ficha.valor)}<small>custo pelo preço unitário da tela Orçamento</small></li>}
              </ul>
            ) : <p className="sub">Esta peça está no IFC ({info?.classe}), mas não entra no orçamento.</p>}
            {params && <Parametros params={params} />}
            <div className="barra-3d" style={{ marginTop: 12 }}>
              <button className="btn leve" onClick={() => { setEscondidos((s) => new Set(s).add(selId)); setSelId(null) }}>Esconder</button>
              <button className="btn leve" onClick={() => setIsolados((s) => new Set(s ?? []).add(selId))}>Isolar</button>
              <button className="btn leve" onClick={() => setSelId(null)}>Limpar seleção</button>
            </div>
          </>
        )}
      </section>
      {isolados && <p className="sub">Isolados: {isolados.size}. Toque em <b>Mostrar tudo</b> para ver o prédio inteiro.</p>}
      <button className="link" style={{ marginTop: 12 }} onClick={() => goto('orcamento')}>Ver o orçamento deste IFC</button>
    </>
  )
}
