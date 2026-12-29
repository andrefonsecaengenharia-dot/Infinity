// Tamanho das fotos antes de enviar.
import { fotosPorNome, medidaEncolhida, quadradoDoRosto, resumoFotos, FOTO_LADO_MAX, MINIATURA_LADO_MAX } from '../src/lib/fotos.js'

let ok = 0
let tot = 0
function conferir(descricao, real, esperado) {
  tot++
  if (JSON.stringify(real) === JSON.stringify(esperado)) ok++
  else console.log(`  ✗ ${descricao}\n     esperado: ${JSON.stringify(esperado)}\n     veio:     ${JSON.stringify(real)}`)
}

conferir('foto deitada de 12 MP vira 1600 de largura', medidaEncolhida(4000, 3000, FOTO_LADO_MAX), { largura: 1600, altura: 1200 })
conferir('foto em pé limita a altura', medidaEncolhida(3000, 4000, FOTO_LADO_MAX), { largura: 1200, altura: 1600 })
conferir('miniatura fica com 320 no lado maior', medidaEncolhida(4000, 3000, MINIATURA_LADO_MAX), { largura: 320, altura: 240 })
conferir('foto pequena não é esticada', medidaEncolhida(800, 600, FOTO_LADO_MAX), { largura: 800, altura: 600 })
conferir('panorâmica muito estreita não zera a altura', medidaEncolhida(20000, 10, MINIATURA_LADO_MAX), { largura: 320, altura: 1 })

const MB = 1024 * 1024
conferir('sem fotos, sem texto', resumoFotos([]), '')
conferir('mostra quanto era antes', resumoFotos([{ tamanho: 0.3 * MB, tamanhoOriginal: 3.5 * MB }, { tamanho: 0.6 * MB, tamanhoOriginal: 6.9 * MB }]), '2 fotos · 0,9 MB (eram 10,4 MB)')
conferir('foto que não encolheu não diz "eram"', resumoFotos([{ tamanho: 0.2 * MB, tamanhoOriginal: 0.2 * MB }]), '1 foto · 0,2 MB')

const gente = [{ id: 'a', nome: 'Antônio Ferreira' }, { id: 'b', nome: 'José da Silva' }, { id: 'c', nome: 'José Souza' }]
conferir('foto vai para quem tem o nome do arquivo (acento, ordem e "3x4" não atrapalham)', fotosPorNome(['ANTONIO_FERREIRA 3x4.JPG', 'souza josé (1).png', 'foto-silva.jpg'], gente), ['a', 'c', 'b'])
conferir('na dúvida não adivinha: dois Josés, nome de fora, arquivo da câmera', fotosPorNome(['jose.jpg', 'Maria.jpg', 'IMG_2024.jpg'], gente), [null, null, null])
conferir('duas fotos da mesma pessoa: a segunda fica para escolher', fotosPorNome(['Antônio Ferreira.jpg', 'antonio.jpg'], gente), ['a', null])
conferir('nome igual ganha; entre dois parecidos, pergunta', fotosPorNome(['João Lima.jpg', 'João Lima Neto.jpg'], [{ id: 'x', nome: 'João Lima' }, { id: 'y', nome: 'João Lima Neto Alves' }]), ['x', null])
conferir('3x4 em pé: o quadrado fica no rosto; deitada: no meio', [quadradoDoRosto(300, 400), quadradoDoRosto(400, 300)], [{ x: 0, y: 30, lado: 300 }, { x: 50, y: 0, lado: 300 }])

console.log(`${ok}/${tot} conferências de fotos passaram.`)
process.exit(ok === tot ? 0 : 1)
