// Tira o texto (com a posição de cada pedaço) de um PDF, página por página.
// Única porta da pdfjs-dist no app: carregada com import() só quando a pessoa escolhe um PDF.
// O worker vem do próprio pacote (?url): não copiar para public/, senão fica velho.
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

// Devolve [[{ s, x, y, w, h }]] com y de cima para baixo, em pontos da página.
export async function textoDoPdf(arquivo, { maxPaginas = 60 } = {}) {
  const abertura = pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()) })
  const pdf = await abertura.promise
  try {
    const paginas = []
    for (let n = 1; n <= Math.min(pdf.numPages, maxPaginas); n++) {
      const pagina = await pdf.getPage(n)
      const { height } = pagina.getViewport({ scale: 1 })
      const { items } = await pagina.getTextContent()
      paginas.push(items.filter((i) => 'str' in i).map((i) => ({
        s: i.str, x: i.transform[4], y: height - i.transform[5], w: i.width, h: i.height || Math.abs(i.transform[3]),
      })))
    }
    return paginas
  } finally {
    abertura.destroy()
  }
}
