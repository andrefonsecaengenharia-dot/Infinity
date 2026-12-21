// Tempo real (pedido do dono, 21/12): quem acompanha vê o caminhão na hora em que é lançado, sem ficar consultando o banco.
// Quem grava manda um sinal vazio, "mudou"; quem está com a tela aberta lê do servidor, com a permissão dela.
// O sinal não leva dado nenhum da obra: por isso pode ir num canal comum.
const canais = {} // obra → { canal, ouvintes }
const nome = (obra) => `obra:${obra}`

// Falha no sinal não é falha de gravação: a outra tela ainda lê ao voltar para ela ou em "Atualizar".
export async function sinalizar(cliente, obra) {
  try {
    const canal = canais[obra]?.canal ?? cliente.channel(nome(obra))
    await canal.httpSend('mudou', {})
    if (!canais[obra]) cliente.removeChannel(canal)
  } catch { /* segue sem o sinal */ }
}

// aoMudar() roda a cada sinal e ao (re)conectar, para pegar o que passou sem internet. aoLigar(true|false): conexão.
// Devolve a função que para de ouvir; o canal fecha 2 s depois do último ouvinte (a tela remonta ao atualizar).
export function ouvir(cliente, obra, aoMudar, aoLigar = () => {}) {
  const c = (canais[obra] ??= { canal: null, ligado: false, ouvintes: new Set() })
  const ouvinte = { aoMudar, aoLigar }
  c.ouvintes.add(ouvinte)
  if (!c.canal) {
    c.canal = cliente.channel(nome(obra))
    c.canal.on('broadcast', { event: 'mudou' }, () => c.ouvintes.forEach((o) => o.aoMudar())).subscribe((situacao) => {
      c.ligado = situacao === 'SUBSCRIBED'
      c.ouvintes.forEach((o) => { o.aoLigar(c.ligado); if (c.ligado) o.aoMudar() })
    })
  } else aoLigar(c.ligado)
  return () => {
    c.ouvintes.delete(ouvinte)
    setTimeout(() => {
      if (c.ouvintes.size || canais[obra] !== c) return
      delete canais[obra]
      cliente.removeChannel(c.canal)
    }, 2000)
  }
}

// Vários sinais juntos: uma leitura por vez e, no fim, mais uma só se chegou sinal no meio.
export function umaPorVez(fn) {
  let rodando = false
  let denovo = false
  return async function chamar() {
    if (rodando) { denovo = true; return }
    rodando = true
    try { do { denovo = false; await fn() } while (denovo) } finally { rodando = false }
  }
}
