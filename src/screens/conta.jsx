import { Cabecalho } from '../components/index.jsx'
import { PERFIS } from '../lib/permissoes.js'
import { useObra } from '../lib/ObraContext.jsx'

export function Conta({ usuario, aoSair }) {
  const { obras } = useObra()
  return (
    <>
      <Cabecalho rotulo="Minha conta" titulo={usuario.nome} sub={`${usuario.cargo} · ${PERFIS[usuario.perfil].nome}`} />
      <div className="traco" />
      <section className="cartao">
        <p className="rotulo">O que você pode fazer</p>
        <p style={{ marginTop: 8 }}>{PERFIS[usuario.perfil].descricao}.</p>
      </section>
      <section className="cartao">
        <p className="rotulo">Suas obras · {obras?.length ?? 0}</p>
        <ul className="lista-texto">{obras?.map((o) => <li key={o.id}>{o.nome}<small>{o.endereco}</small></li>)}</ul>
      </section>
      <button className="btn leve largo" style={{ marginTop: 24 }} onClick={aoSair}>Sair e trocar de perfil</button>
    </>
  )
}
