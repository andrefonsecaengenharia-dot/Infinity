// Realidade aumentada (pedido do dono, 30/12): onde e de que tamanho o modelo aparece no lugar de verdade. Pura.
// Pontos em metros [x, y, z], y para cima, no 3D do modelo e no espaço que o celular mede.
export const ESCALAS = [[1, 'Tamanho real (1:1)'], [20, '1:20'], [50, '1:50'], [100, '1:100'], [200, '1:200'], [500, '1:500']]
export const LIMITE_TRIANGULOS_IPHONE = 400000 // acima disso o arquivo gerado passa de uns 50 MB e o iPhone não abre
export const MENOR_BASE = 0.5 // m entre os dois pontos: mais perto que isso, um erro de 1 cm entorta o modelo

// A maior maquete que cabe numa mesa (até 1 m no lado maior).
export function escalaDeMesa(tamanho) {
  const maior = Math.max(...tamanho)
  return ESCALAS.find(([e]) => e > 1 && maior / e <= 1)?.[0] ?? ESCALAS.at(-1)[0]
}

// lugar: { base (ponto do modelo), em (onde ele fica de verdade), giro (rad em volta do Y), escala (100 = 1:100), sobe (m do modelo) }
export function posicaoDoModelo({ base, em, giro = 0, escala = 1, sobe = 0 }) {
  const c = Math.cos(giro) / escala, s = Math.sin(giro) / escala
  return [em[0] - (base[0] * c + base[2] * s), em[1] - (base[1] - sobe) / escala, em[2] - (base[2] * c - base[0] * s)]
}

// Vira a frente do modelo (o sul do IFC, +z) para quem está olhando.
export const giroParaQuemOlha = (em, olho) => Math.atan2(olho[0] - em[0], olho[2] - em[2])

const noPlano = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2])
export function problemaDosPontos(a, b) {
  return noPlano(a, b) < MENOR_BASE ? 'Os dois pontos estão perto demais. Escolha pontos a pelo menos meio metro um do outro; quanto mais longe, mais certo fica.' : null
}

// Alinha em tamanho real: m1 e m2 são dois pontos do modelo, r1 e r2 os mesmos dois na obra. O ponto 1 fica exato e o 2
// dá a direção; diferenca = distância medida na obra − distância no modelo (m), para a pessoa saber se marcou certo.
export function alinharPorDoisPontos(m1, m2, r1, r2) {
  const erro = problemaDosPontos(m1, m2) ?? problemaDosPontos(r1, r2)
  if (erro) return { erro }
  const angulo = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2])
  return { lugar: { base: m1, em: r1, giro: angulo(r1, r2) - angulo(m1, m2), escala: 1, sobe: 0 }, diferenca: noPlano(r1, r2) - noPlano(m1, m2) }
}
