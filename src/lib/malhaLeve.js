// Versão leve do 3D (pedido do dono, 22/12: o celular não abria o 3D de um IFC de ~120 MB). O computador lê o IFC
// uma vez e guarda só o que o desenho precisa: as formas (uma vez cada) e, por peça, onde cada pedaço fica, a cor e se
// é vidro. O celular desenha disto sem ler o IFC. Puro: sem three, sem banco.
//
// Formato (tudo little-endian, como os typed arrays dos aparelhos): 'INFLEVE1', u32 tamanho do cabeçalho, cabeçalho em
// JSON (UTF-8), e então, alinhados a 4 bytes, para cada forma as posições em Int16 (quantizadas na caixa da própria
// forma) e os índices (Uint16 ou Uint32); por fim as matrizes de todos os pedaços, 16 Float32 cada, na ordem das peças.
// As normais não vão: o 3D recalcula (o web-ifc entrega um vértice por face, então a normal sai igual).
const MAGICO = 'INFLEVE1'
const alinhar = (n) => (n + 3) & ~3

// formas: [{ pos: Float32Array (x, y, z), idx: índices }]; pecas: [{ id, classe, nome, partes: [{ forma, matriz: 16 números, cor: [r, g, b] de 0 a 1, vidro }] }]
export function codificarMalha({ formas, pecas }) {
  const infoFormas = formas.map(({ pos, idx }) => {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < pos.length; i++) { const e = i % 3; if (pos[i] < min[e]) min[e] = pos[i]; if (pos[i] > max[e]) max[e] = pos[i] }
    const n = pos.length / 3
    if (!n) return { n: 0, ni: idx.length, min: [0, 0, 0], esc: [0, 0, 0], i32: false }
    return { n, ni: idx.length, min, esc: min.map((m, e) => (max[e] - m) / 65535), i32: n > 65535 }
  })
  const cabecalho = new TextEncoder().encode(JSON.stringify({
    versao: 1, formas: infoFormas,
    pecas: pecas.map((p) => ({ id: p.id, classe: p.classe ?? '', nome: p.nome ?? '', partes: p.partes.map((x) => [x.forma, x.cor.map((c) => Math.round(c * 255)), x.vidro ? 1 : 0]) })),
  }))
  const nPartes = pecas.reduce((s, p) => s + p.partes.length, 0)
  let tam = alinhar(MAGICO.length + 4 + cabecalho.length)
  for (const f of infoFormas) tam += alinhar(f.n * 3 * 2) + alinhar(f.ni * (f.i32 ? 4 : 2))
  tam += nPartes * 16 * 4
  const buf = new ArrayBuffer(tam)
  const bytes = new Uint8Array(buf)
  bytes.set(new TextEncoder().encode(MAGICO), 0)
  new DataView(buf).setUint32(MAGICO.length, cabecalho.length, true)
  bytes.set(cabecalho, MAGICO.length + 4)
  let p = alinhar(MAGICO.length + 4 + cabecalho.length)
  formas.forEach(({ pos, idx }, k) => {
    const f = infoFormas[k]
    const q = new Int16Array(buf, p, f.n * 3)
    for (let i = 0; i < q.length; i++) { const e = i % 3; q[i] = f.esc[e] ? Math.round((pos[i] - f.min[e]) / f.esc[e]) - 32768 : -32768 }
    p += alinhar(f.n * 3 * 2)
    new (f.i32 ? Uint32Array : Uint16Array)(buf, p, f.ni).set(idx)
    p += alinhar(f.ni * (f.i32 ? 4 : 2))
  })
  const matrizes = new Float32Array(buf, p, nPartes * 16)
  let m = 0
  for (const peca of pecas) for (const x of peca.partes) { matrizes.set(x.matriz, m); m += 16 }
  return bytes
}

// Confere só o começo (sem ler tudo): é deste formato?
export const ehMalhaLeve = (bytes) => bytes instanceof Uint8Array && bytes.length > MAGICO.length + 4 && new TextDecoder().decode(bytes.subarray(0, MAGICO.length)) === MAGICO

// bytes (Uint8Array ou ArrayBuffer) → { formas: [{ pos: Float32Array, idx }], pecas: [...] } como foi codificado.
// Arquivo que não é deste formato: null (o 3D volta a ler o IFC).
export function decodificarMalha(dados) {
  const bytes = dados instanceof Uint8Array ? dados : new Uint8Array(dados)
  if (bytes.length < MAGICO.length + 4 || new TextDecoder().decode(bytes.subarray(0, MAGICO.length)) !== MAGICO) return null
  // copia para um buffer alinhado: o que vem do aparelho pode começar em qualquer posição
  const buf = bytes.byteOffset % 4 === 0 ? bytes.buffer : bytes.slice().buffer
  const base = bytes.byteOffset % 4 === 0 ? bytes.byteOffset : 0
  const tamCab = new DataView(buf, base).getUint32(MAGICO.length, true)
  const cab = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, base + MAGICO.length + 4, tamCab)))
  if (cab.versao !== 1) return null
  let p = base + alinhar(MAGICO.length + 4 + tamCab)
  const formas = cab.formas.map((f) => {
    const q = new Int16Array(buf, p, f.n * 3)
    const pos = new Float32Array(f.n * 3)
    for (let i = 0; i < pos.length; i++) { const e = i % 3; pos[i] = (q[i] + 32768) * f.esc[e] + f.min[e] }
    p += alinhar(f.n * 3 * 2)
    const idx = new (f.i32 ? Uint32Array : Uint16Array)(buf, p, f.ni).slice() // cópia: o arquivo inteiro pode ser solto
    p += alinhar(f.ni * (f.i32 ? 4 : 2))
    return { pos, idx }
  })
  const nPartes = cab.pecas.reduce((s, x) => s + x.partes.length, 0)
  const matrizes = new Float32Array(buf, p, nPartes * 16)
  let m = 0
  const pecas = cab.pecas.map((x) => ({
    id: x.id, classe: x.classe, nome: x.nome,
    partes: x.partes.map(([forma, cor, vidro]) => { const r = { forma, matriz: Array.from(matrizes.subarray(m, m + 16)), cor: cor.map((c) => c / 255), vidro: vidro === 1 }; m += 16; return r }),
  }))
  return { formas, pecas }
}
