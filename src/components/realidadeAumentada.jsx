// Botão e controles da realidade aumentada (pedido do dono, 30/12), na tela do engenheiro e na de quem acompanha.
// obter(): o visualizador do 3D. Aparece na câmera o que estiver à vista no 3D naquela hora (andar, camadas, cores).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { formatarNumero } from '../lib/formato.js'
import { ESCALAS, LIMITE_TRIANGULOS_IPHONE, escalaDeMesa, problemaDosPontos } from '../lib/realidadeAumentada.js'
import { Folha } from './index.jsx'

// 'android' (abre no app) | 'iphone' (visualizador da Apple) | 'nenhum'
async function descobrirAparelho() {
  if (document.createElement('a').relList?.supports?.('ar')) return 'iphone'
  try { if (await navigator.xr?.isSessionSupported('immersive-ar')) return 'android' } catch { /* bloqueado pelo navegador */ }
  return 'nenhum'
}
const medida = (m) => (Math.abs(m) < 1 ? `${Math.round(Math.abs(m) * 100)} cm` : `${formatarNumero(Math.abs(m))} m`)

export function RealidadeAumentada({ obter }) {
  const [aberta, setAberta] = useState(false)
  const [aparelho, setAparelho] = useState(null)
  const [escala, setEscala] = useState(null)
  const [doProjeto, setDoProjeto] = useState(true)
  const [pontos, setPontos] = useState([]) // pontos do modelo para alinhar em 1:1
  const [marcando, setMarcando] = useState(false)
  const [erro, setErro] = useState(null)
  const [arquivo, setArquivo] = useState(null) // iPhone: 'gerando' | { url }
  const [ra, setRa] = useState(null) // sessão aberta: o que o motor avisa
  const [transparente, setTransparente] = useState(false)
  const raiz = useRef(null)
  const controle = useRef(null)
  const dedo = useRef(null)

  useEffect(() => { let vivo = true; descobrirAparelho().then((a) => { if (vivo) setAparelho(a) }); return () => { vivo = false } }, [])
  useEffect(() => () => { if (arquivo?.url) URL.revokeObjectURL(arquivo.url) }, [arquivo])
  useEffect(() => () => { controle.current?.sair(); obter()?.marcarPontos([]) }, []) // saiu da tela com a câmera aberta

  function abrir() {
    const v = obter()
    if (!v) return
    setErro(null); setArquivo(null)
    if (escala === null) setEscala(escalaDeMesa(v.tamanhoAVista()))
    setAberta(true)
  }
  function fechar() { setAberta(false); setArquivo(null); obter()?.marcarPontos([]) }
  function marcarPontos() {
    const v = obter()
    const novos = []
    setErro(null); setPontos([]); setAberta(false); setMarcando(true); v.marcarPontos([])
    v.escolherNoChao((p, id) => {
      const ponto = v.cantoPerto(p, id)
      if (novos.length && problemaDosPontos(novos[0], ponto)) return setErro(problemaDosPontos(novos[0], ponto))
      novos.push(ponto)
      setErro(null); setPontos([...novos]); v.marcarPontos(novos)
      if (novos.length === 2) { v.escolherNoChao(null); setMarcando(false); setAberta(true) }
    }, { noModelo: true })
  }
  function desistirDosPontos() { obter()?.escolherNoChao(null); obter()?.marcarPontos([]); setMarcando(false); setPontos([]); setErro(null); setAberta(true) }

  async function entrar() {
    setErro(null); setTransparente(false)
    try {
      controle.current = await obter().realidadeAumentada({ raiz: raiz.current, escala, doProjeto, pontos: escala === 1 && pontos.length === 2 ? pontos : null, aoMudar: setRa, aoSair: () => { controle.current = null; setRa(null) } })
      setAberta(false)
    } catch (e) {
      setRa(null)
      setErro(e?.name === 'NotAllowedError' ? 'O navegador não liberou a câmera. Permita o acesso à câmera para este site e tente de novo.' : 'Não deu para abrir a realidade aumentada neste aparelho. Confira se o app "Google Play Services para RA" está instalado e atualizado.')
    }
  }
  async function preparar() {
    setErro(null); setArquivo('gerando')
    await new Promise((r) => { setTimeout(r, 50) }) // deixa o aviso aparecer antes da conta
    try {
      const v = obter(), n = v.triangulosAVista()
      if (n > LIMITE_TRIANGULOS_IPHONE) { setArquivo(null); return setErro('O que está no 3D é grande demais para o iPhone abrir de uma vez. Escolha um andar ou esconda camadas no 3D e tente de novo.') }
      setArquivo({ url: URL.createObjectURL(await v.usdz(escala, doProjeto)) })
    } catch { setArquivo(null); setErro('Não deu para preparar o modelo. Escolha só um andar no 3D e tente de novo.') }
  }

  const c = controle.current
  const alinhado = ra?.escala === 1 && pontos.length === 2
  const parar = (e) => e.stopPropagation() // os botões não contam como arrasto
  return (
    <>
      <button className="o3d-ferr" onClick={abrir} title="Ver o modelo na câmera do celular, no lugar de verdade">Realidade aumentada</button>
      {createPortal(
        <>
          {marcando && (
            <div className="ra-faixa" role="status">
              <span>{erro ?? (pontos.length ? <>Agora toque no <b>ponto 2</b>, longe do primeiro.</> : <>Toque no <b>ponto 1</b> no 3D: um canto no piso que você ache fácil na obra, como o pé de um pilar.</>)}</span>
              <button className="btn leve" onClick={desistirDosPontos}>Cancelar</button>
            </div>
          )}
          {aberta && !ra && (
            <Folha titulo="Realidade aumentada" aoFechar={fechar}>
              {aparelho === 'nenhum' ? (
                <>
                  <p>Abra o Infinity no <b>celular ou tablet</b> para ver o modelo na câmera.</p>
                  <ul className="o3d-dicas">
                    <li><b>Android:</b> no Chrome, em aparelho compatível com o Google ARCore.</li>
                    <li><b>iPhone ou iPad:</b> no Safari.</li>
                  </ul>
                  <p className="sub">Endereço: {window.location.origin}</p>
                </>
              ) : (
                <>
                  <p className="sub">Aparece na câmera o que está no 3D agora. Para levar só um andar, escolha o andar antes.</p>
                  <label className="gv-campo">Tamanho
                    <select value={escala ?? 1} onChange={(e) => { setEscala(Number(e.target.value)); setArquivo(null) }} disabled={arquivo === 'gerando'} style={{ width: 240 }}>
                      {ESCALAS.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
                    </select>
                  </label>
                  <label className="gv-campo" style={{ marginTop: 12 }}>Cores
                    <select value={doProjeto ? 'projeto' : 'tela'} onChange={(e) => { setDoProjeto(e.target.value === 'projeto'); setArquivo(null) }} disabled={arquivo === 'gerando'} style={{ width: 240 }}>
                      <option value="projeto">Do projeto</option>
                      <option value="tela">As que estão no 3D agora</option>
                    </select>
                  </label>
                  {aparelho === 'android' && escala === 1 && (
                    <div style={{ marginTop: 12 }}>
                      <p>{pontos.length === 2 ? <><b>✓ Dois pontos marcados.</b> Na câmera, marque os mesmos dois na obra e o modelo se encaixa.</> : 'Para o modelo cair no lugar certo da obra, marque dois pontos no 3D. Depois você marca os mesmos dois na câmera.'}</p>
                      <button className="btn leve" onClick={marcarPontos}>{pontos.length === 2 ? 'Marcar outros pontos' : 'Marcar dois pontos no 3D'}</button>
                      {pontos.length === 2 && <button className="link" style={{ marginLeft: 12 }} onClick={() => { setPontos([]); obter()?.marcarPontos([]) }}>Não usar os pontos</button>}
                    </div>
                  )}
                  {aparelho === 'iphone' && <p className="sub" style={{ marginTop: 12 }}>No iPhone o modelo abre no visualizador da Apple: arraste para mudar de lugar e gire com dois dedos. O encaixe por dois pontos só existe no Android.</p>}
                  {erro && <p className="erro-tela" role="alert" style={{ marginTop: 12 }}>{erro}</p>}
                  <div style={{ marginTop: 16 }}>
                    {aparelho === 'android' && <button className="btn" onClick={entrar}>Abrir a câmera</button>}
                    {aparelho === 'iphone' && !arquivo?.url && <button className="btn" onClick={preparar} disabled={arquivo === 'gerando'}>{arquivo === 'gerando' ? 'Preparando o modelo…' : 'Preparar o modelo'}</button>}
                    {/* o Safari só abre a câmera por um link com uma imagem dentro, tocado pela pessoa */}
                    {arquivo?.url && <a className="ra-link" rel="ar" download="obra.usdz" href={`${arquivo.url}${escala === 1 ? '#allowsContentScaling=0' : ''}`}><img alt="Abrir na câmera" src={BOTAO_IPHONE} /></a>}
                  </div>
                  <p className="sub" style={{ marginTop: 14 }}>Na obra, olhe em volta antes de andar: a câmera distrai. Serve para conferir a olho, não para locar nem medir.</p>
                </>
              )}
            </Folha>
          )}
          {/* tela por cima da câmera: só existe para o navegador enquanto a sessão está aberta */}
          <div ref={raiz} className="ra-tela" hidden={!ra}
            onPointerDown={(e) => { dedo.current = { x: e.clientX, id: e.pointerId } }}
            onPointerMove={(e) => { const d = dedo.current; if (!d || d.id !== e.pointerId || ra?.fase !== 'colocado' || alinhado) return; c?.girar((e.clientX - d.x) * 0.3); d.x = e.clientX }}
            onPointerUp={() => { dedo.current = null }} onPointerCancel={() => { dedo.current = null }}>
            {ra && (
              <>
                <div className="ra-topo" onPointerDown={parar}>
                  <select value={ra.escala} onChange={(e) => c?.mudarEscala(Number(e.target.value))} aria-label="Tamanho do modelo">{ESCALAS.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}</select>
                  <button onClick={() => c?.sair()}>Sair</button>
                </div>
                <div className="ra-baixo" onPointerDown={parar}>
                  <p role="status">{ra.erro ?? (ra.fase === 'colocar'
                    ? !ra.chao ? 'Aponte para o chão e mova o celular devagar.'
                      : ra.passo === 0 ? 'Aponte o círculo verde para onde o modelo vai ficar.'
                        : `Aponte o miolo do círculo para o ponto ${ra.passo} na obra${ra.passo === 1 ? ', o mesmo que você marcou no 3D' : ''}.`
                    : ra.diferenca != null ? (Math.abs(ra.diferenca) <= 0.05 ? `Encaixado. A distância entre os pontos bate com o projeto (diferença de ${medida(ra.diferenca)}).` : `A distância entre os pontos deu ${medida(ra.diferenca)} a ${ra.diferenca > 0 ? 'mais' : 'menos'} que no projeto. Confira se marcou os pontos certos.`)
                      : alinhado ? 'Use os botões para o ajuste fino.' : 'Arraste o dedo para girar o modelo.')}</p>
                  {ra.fase === 'colocar' ? <button className="btn" disabled={!ra.chao} onClick={() => c?.colocar()}>{ra.passo ? `Marcar o ponto ${ra.passo}` : 'Colocar aqui'}</button> : (
                    <div className="ra-botoes">
                      <button onClick={() => c?.girar(1)} aria-label="Girar para a esquerda">↺</button>
                      <button onClick={() => c?.girar(-1)} aria-label="Girar para a direita">↻</button>
                      <button onClick={() => c?.subir(0.01)} aria-label="Subir 1 cm">▲</button>
                      <button onClick={() => c?.subir(-0.01)} aria-label="Descer 1 cm">▼</button>
                      <button aria-pressed={transparente} onClick={() => { obter()?.transparencia(!transparente); setTransparente(!transparente) }}>Transparente</button>
                      <button onClick={() => c?.mudarDeLugar()}>{alinhado ? 'Marcar de novo' : 'Mudar de lugar'}</button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </>, document.body)}
    </>
  )
}

const BOTAO_IPHONE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="220" height="52"><rect width="220" height="52" rx="10" fill="#22C55E"/><text x="110" y="33" font-family="sans-serif" font-size="18" font-weight="700" fill="#04140A" text-anchor="middle">Abrir na câmera</text></svg>')}`
