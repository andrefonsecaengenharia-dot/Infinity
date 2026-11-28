import { PERFIS } from '../lib/permissoes.js'

// Login de DEMONSTRAÇÃO: entra direto num perfil, sem senha. O login de verdade
// (e-mail e senha no Supabase, conta liberada pelo engenheiro) entra na Etapa 7.
export default function Login({ aoEntrar, erro }) {
  return (
    <main className="entrar">
      <p className="rotulo">Infinity · gestão de obra</p>
      <h1 style={{ marginTop: 10 }}>Entrar</h1>
      <p className="sub">Escolha um perfil para ver o app do jeito que cada pessoa vai ver.</p>
      <div className="perfis">
        {Object.entries(PERFIS).map(([id, p]) => (
          <button key={id} onClick={() => aoEntrar(id)}>
            <b>{p.nome}</b><span>{p.descricao}</span>
          </button>
        ))}
      </div>
      {erro && <p className="erro-tela" role="alert">{erro}</p>}
      <p className="aviso-demo">
        Versão de demonstração com dados fictícios. Nada aqui é da sua empresa, e nada vai para a internet.
      </p>
    </main>
  )
}
