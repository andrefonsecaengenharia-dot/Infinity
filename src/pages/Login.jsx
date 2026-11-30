// Login de DEMONSTRAÇÃO: um usuário só, "Infinity", que entra como engenheiro, sem senha.
// Os perfis de equipe de campo e cliente continuam no app (permissoes.js), só não aparecem aqui.
// O login de verdade (e-mail e senha no Supabase) entra na Etapa 7.
export default function Login({ aoEntrar, erro }) {
  return (
    <main className="entrar">
      <div className="marca" style={{ padding: 0 }}><span className="infinito" aria-hidden="true">∞</span>Infinity</div>
      <h1 style={{ marginTop: 28 }}>Entrar</h1>
      <p className="sub">Toque em Infinity para abrir.</p>
      <div className="perfis">
        <button onClick={() => aoEntrar('engenheiro')}>
          <b>Infinity</b><span>Infinity 4D - 5D: modelo, cronograma, orçamento e acompanhamento</span>
        </button>
      </div>
      {erro && <p className="erro-tela" role="alert">{erro}</p>}
    </main>
  )
}
