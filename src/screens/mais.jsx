import { Cabecalho, Icone, TELAS_INFO, itensDaBarra } from '../components/index.jsx'
import { TELAS_POR_PERFIL } from '../lib/permissoes.js'

// No celular, as telas que não cabem na barra de baixo (máximo de 5 itens).
export function Mais({ goto, usuario }) {
  const naBarra = itensDaBarra(usuario.perfil)
  const resto = (TELAS_POR_PERFIL[usuario.perfil] ?? []).filter((t) => !naBarra.includes(t))
  return (
    <>
      <Cabecalho rotulo="Mais" titulo="Outras telas" />
      <ul className="menu-mais">
        {resto.map((t) => (
          <li key={t}><button onClick={() => goto(t)}><Icone nome={TELAS_INFO[t].icone} />{TELAS_INFO[t].nome}</button></li>
        ))}
      </ul>
    </>
  )
}
