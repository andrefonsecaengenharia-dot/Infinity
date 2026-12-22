import { useState } from 'react'
import { Moldura, SeletorObra } from '../components/index.jsx'
import { podeAbrir, telaInicial } from '../lib/permissoes.js'
import { useObra } from '../lib/ObraContext.jsx'
import { Inicio } from '../screens/inicio.jsx'
import { Obra3D } from '../screens/obra3d.jsx'
import { Frentes } from '../screens/frentes.jsx'
import { Tarefas } from '../screens/tarefas.jsx'
import { Diario } from '../screens/diario.jsx'
import { Estoque } from '../screens/estoque.jsx'
import { Contratos } from '../screens/contratos.jsx'
import { Medicoes } from '../screens/medicoes.jsx'
import { Orcamento } from '../screens/orcamento.jsx'
import { Modelo3D } from '../screens/modelo3d.jsx'
import { Qualidade } from '../screens/qualidade.jsx'
import { GestaoVisual } from '../screens/plantas.jsx'
import { Mais } from '../screens/mais.jsx'
import { Acompanhar } from '../screens/acompanhar.jsx'
import { Conta } from '../screens/conta.jsx'

const TELAS = {
  obra3d: Obra3D, inicio: Inicio, frentes: Frentes, tarefas: Tarefas, diario: Diario, estoque: Estoque,
  contratos: Contratos, medicoes: Medicoes, orcamento: Orcamento, modelo3d: Modelo3D, qualidade: Qualidade, plantas: GestaoVisual, acompanhar: Acompanhar, mais: Mais, conta: Conta,
}

// A shell dos três perfis: o menu e as telas permitidas saem de lib/permissoes.js.
// Roteamento por estado (sem URL). Trocar de obra remonta tudo (key), sem sobrar tela da anterior.
export default function AppObra({ usuario, aoSair }) {
  const { obras, obraId, erro, rodada } = useObra()
  const [rota, setRota] = useState({ tela: telaInicial(usuario.perfil), params: {} })
  if (erro) return <p className="erro-tela" role="alert" style={{ margin: 20 }}>{erro}</p>
  if (!obras) return <p className="carregando" style={{ padding: 20 }}>Carregando suas obras…</p>
  if (!obraId) return <p className="carregando" style={{ padding: 20 }}>{obras.length ? 'Abrindo a obra…' : 'Você ainda não foi incluído em nenhuma obra. Peça ao engenheiro para te incluir.'}</p>
  return <Navegacao key={`${obraId}:${rodada}`} usuario={usuario} aoSair={aoSair} rota={rota} setRota={setRota} />
}

function Navegacao({ usuario, aoSair, rota, setRota }) {

  function goto(tela, params = {}) {
    const permitida = tela === 'mais' || podeAbrir(usuario.perfil, tela)
    setRota(permitida ? { tela, params } : { tela: telaInicial(usuario.perfil), params: {} })
    window.scrollTo(0, 0)
    document.getElementById('conteudo')?.focus({ preventScroll: true })
  }

  const Tela = TELAS[rota.tela]
  return (
    <Moldura usuario={usuario} telaAtual={rota.tela} goto={goto} aoSair={aoSair}>
      <SeletorObra classe="obra-celular" />
      <Tela key={JSON.stringify(rota)} params={rota.params} goto={goto} usuario={usuario} aoSair={aoSair} />
    </Moldura>
  )
}
