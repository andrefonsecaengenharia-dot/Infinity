// Vários IFCs da mesma obra num modelo só (arquitetura do Revit + estrutura do TQS, por
// exemplo). Cada arquivo guarda as peças dele; aqui elas viram uma lista única:
// - ids sem colisão: o primeiro arquivo (m1) fica com os ids do IFC ("#123"); os outros ganham
//   o prefixo do arquivo ("m2#123"). O mesmo prefixo vai para o desenho do 3D.
// - pavimentos iguais (mesmo nome ou mesma altura) viram um só;
// - a estrutura não conta duas vezes: havendo um arquivo de Estrutura, pilares, vigas, lajes,
//   fundações e escadas dos outros arquivos ficam só no desenho ("soDesenho").
// Puras: sem React, sem banco, sem window.

export const DISCIPLINAS = { arquitetura: 'Arquitetura', estrutura: 'Estrutura', outra: 'Outra' }
const ESTRUTURAIS = new Set(['pilar', 'viga', 'laje', 'fundacao', 'escada'])

export const prefixoDo = (modeloId) => (modeloId === 'm1' ? '' : modeloId)

// Palpite da disciplina pelo nome do arquivo e, se não disser, pelo que ele tem dentro.
export function adivinharDisciplina(arquivo, modelo) {
  const nome = String(arquivo ?? '').toLowerCase()
  if (/tqs|estrut|struct/.test(nome)) return 'estrutura'
  if (/arq|arch/.test(nome)) return 'arquitetura'
  const els = modelo.elementos
  const estruturais = els.filter((e) => ESTRUTURAIS.has(e.tipo)).length
  return els.length && estruturais / els.length >= 0.8 ? 'estrutura' : 'arquitetura'
}

const normalizar = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

// lista: [{ id: 'm1', arquivo, disciplina, modelo }] (modelo = resultado do lerIfc).
export function juntarModelos(lista) {
  if (!lista?.length) return null
  const temEstrutura = lista.some((m) => m.disciplina === 'estrutura')
  const pavimentos = []
  const mapaPav = {}
  for (const m of lista) {
    const pre = prefixoDo(m.id)
    for (const p of m.modelo.pavimentos) {
      const igual = pavimentos.find((q) => normalizar(q.nome) === normalizar(p.nome))
        ?? pavimentos.find((q) => Number.isFinite(q.elevacao) && Number.isFinite(p.elevacao) && Math.abs(q.elevacao - p.elevacao) < 0.3)
      if (igual) { mapaPav[pre + p.id] = igual.id; continue }
      const novo = { ...p, id: pre + p.id }
      pavimentos.push(novo)
      mapaPav[pre + p.id] = novo.id
    }
  }
  const elementos = []
  const soDesenho = []
  const parametros = {}
  const semTipo = {}
  const modelos = []
  for (const m of lista) {
    const pre = prefixoDo(m.id)
    let pecas = 0
    let desenho = 0
    for (const e of m.modelo.elementos) {
      const id = pre + e.id
      if (temEstrutura && m.disciplina !== 'estrutura' && ESTRUTURAIS.has(e.tipo)) { soDesenho.push(id); desenho++; continue }
      elementos.push({ ...e, id, pavimentoId: e.pavimentoId ? mapaPav[pre + e.pavimentoId] ?? null : null, modeloId: m.id })
      pecas++
    }
    for (const [ref, ficha] of Object.entries(m.modelo.parametros ?? {})) parametros[pre + ref] = ficha
    for (const [classe, n] of Object.entries(m.modelo.semTipo ?? {})) semTipo[classe] = (semTipo[classe] ?? 0) + n
    modelos.push({ id: m.id, arquivo: m.arquivo, disciplina: m.disciplina, prefixo: pre, pecas, desenho })
  }
  return {
    arquivo: lista.map((m) => m.arquivo).join(' + '),
    projeto: lista[0].modelo.projeto,
    pavimentos,
    elementos,
    parametros,
    semTipo,
    soDesenho,
    modelos,
  }
}

// De que arquivo é uma peça do 3D, pelo prefixo do id ("m2#123" → "m2"; "#123" → "m1").
export const modeloDaPeca = (id) => (String(id).startsWith('#') ? 'm1' : String(id).split('#')[0])
