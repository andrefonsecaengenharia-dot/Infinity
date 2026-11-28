// Regras do formulário do Diário de obra: o que é obrigatório, o que é válido e como o
// que foi digitado vira o registro guardado. Puras: a tela só pergunta.
import { formatarData } from './datas.js'

export const CLIMAS = ['Ensolarado', 'Nublado', 'Chuva']
export const EQUIPES_PADRAO = ['Pedreiros', 'Armadores', 'Carpinteiros', 'Serventes']

export function diarioEmBranco(hoje) {
  return {
    data: hoje,
    clima_manha: 'Ensolarado',
    clima_tarde: 'Ensolarado',
    temperatura: '',
    efetivo: EQUIPES_PADRAO.map((equipe) => ({ equipe, qtd: '', padrao: true })),
    servicos: '',
    ocorrencias: '',
    parou: false,
    fotos: [],
  }
}

const linhas = (texto) => texto.split('\n').map((l) => l.trim()).filter(Boolean)
const soDigitos = (v) => /^\d+$/.test(String(v).trim())

// Erros por campo, prontos para aparecer ao lado de cada um. Objeto vazio = pode salvar.
export function validarDiario(form, { diariosDaObra = [] } = {}) {
  const erros = {}
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.data ?? '')) erros.data = 'Escolha a data do diário.'
  else if (diariosDaObra.some((d) => d.data === form.data)) erros.data = `Já existe um diário de ${formatarData(form.data)} nesta obra.`

  const t = String(form.temperatura ?? '').trim().replace(',', '.')
  if (t !== '' && (!/^-?\d+(\.\d+)?$/.test(t) || Number(t) < -10 || Number(t) > 50)) erros.temperatura = 'Use só números, entre -10 e 50 °C.'

  form.efetivo.forEach((e, i) => {
    const qtd = String(e.qtd ?? '').trim()
    if (qtd !== '' && !soDigitos(qtd)) erros[`efetivo_${i}`] = 'Só números inteiros.'
    else if (qtd !== '' && Number(qtd) > 0 && !e.equipe.trim()) erros[`efetivo_${i}`] = 'Escreva o nome da equipe.'
  })
  if (!form.efetivo.some((e) => soDigitos(e.qtd ?? '') && Number(e.qtd) > 0)) erros.efetivo = 'Informe quantas pessoas trabalharam em pelo menos uma equipe.'

  if (linhas(form.servicos ?? '').length === 0) erros.servicos = 'Escreva pelo menos um serviço executado.'
  return erros
}

// O que foi digitado vira o registro no mesmo formato dos diários que já existem.
export function montarDiario(form, lancadoPor) {
  const t = String(form.temperatura ?? '').trim().replace(',', '.')
  return {
    data: form.data,
    lancado_por: lancadoPor,
    clima_manha: form.clima_manha,
    clima_tarde: form.clima_tarde,
    choveu: form.clima_manha === 'Chuva' || form.clima_tarde === 'Chuva',
    temperatura: t === '' ? null : Number(t),
    efetivo: form.efetivo.filter((e) => soDigitos(e.qtd ?? '') && Number(e.qtd) > 0).map((e) => ({ equipe: e.equipe.trim(), qtd: Number(e.qtd) })),
    servicos: linhas(form.servicos).map((titulo) => ({ titulo, detalhe: '' })),
    ocorrencias: linhas(form.ocorrencias ?? '').map((titulo) => ({ tipo: form.parou ? 'critico' : 'atencao', titulo, detalhe: '' })),
    fotos: form.fotos.map((f) => ({ nome: f.nome, url: f.url })),
  }
}

// Fechar o painel perde o que foi digitado? Então pede confirmação.
export function temAlgoPreenchido(form, hoje) {
  const vazio = diarioEmBranco(hoje)
  return form.data !== vazio.data || form.clima_manha !== vazio.clima_manha || form.clima_tarde !== vazio.clima_tarde
    || String(form.temperatura).trim() !== '' || form.efetivo.length !== vazio.efetivo.length
    || form.efetivo.some((e) => String(e.qtd).trim() !== '' || (!e.padrao && e.equipe.trim() !== ''))
    || form.servicos.trim() !== '' || form.ocorrencias.trim() !== '' || form.parou || form.fotos.length > 0
}
