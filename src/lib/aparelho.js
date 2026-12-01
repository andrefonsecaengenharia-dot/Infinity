// Guarda texto grande (o IFC) no próprio aparelho (IndexedDB), para não baixar de novo a cada
// abertura da obra. A chave é o caminho do arquivo no servidor, que muda quando o arquivo muda.
// Sem IndexedDB (testes no Node, janela anônima, armazenamento bloqueado) não guarda nada e
// o app só baixa de novo.
const BANCO = 'infinity-aparelho'
const LOJA = 'arquivos'

function abrir() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const pedido = indexedDB.open(BANCO, 1)
      pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA)
      pedido.onsuccess = () => resolve(pedido.result)
      pedido.onerror = () => resolve(null)
      pedido.onblocked = () => resolve(null) // outra aba segurando uma versão antiga: segue sem guardar
    } catch {
      resolve(null)
    }
  })
}

function pedir(modo, fazer) {
  return abrir().then((db) => new Promise((resolve) => {
    if (!db) return resolve(null)
    try {
      const tx = db.transaction(LOJA, modo)
      const r = fazer(tx.objectStore(LOJA))
      tx.oncomplete = () => { db.close(); resolve(r.result ?? null) } // só vale depois de gravado de fato
      tx.onerror = () => { db.close(); resolve(null) }
      tx.onabort = () => { db.close(); resolve(null) }
    } catch {
      db.close()
      resolve(null)
    }
  }))
}

export const lerDoAparelho = (chave) => pedir('readonly', (loja) => loja.get(chave))
export const guardarNoAparelho = (chave, texto) => pedir('readwrite', (loja) => loja.put(texto, chave))
export const apagarDoAparelho = (chave) => pedir('readwrite', (loja) => loja.delete(chave))
