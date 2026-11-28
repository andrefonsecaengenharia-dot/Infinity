// Dados de mentira para ver e clicar sem banco (Etapa 4). TUDO FICTÍCIO: obras, pessoas,
// empresas e valores inventados. Os nomes de campo são os que as tabelas vão ter.
// As datas nascem relativas a "hoje", para a demo não envelhecer.
// Duas obras, de propósito diferentes: a segunda está no começo, sem estoque nem medição.
import { somarDias } from './datas.js'

export function criarMock(hoje) {
  const d = (n) => somarDias(hoje, n)

  const obras = [
    { id: 'o1', nome: 'Infinity', endereco: 'Av. das Palmeiras, 1200 — Campinas/SP', etapa_atual: 'Estrutura no 23º · alvenaria no 14º', inicio: d(-540), ativa: true },
    { id: 'o2', nome: 'Edifício Aurora', endereco: 'Rua dos Ipês, 85 — Valinhos/SP', etapa_atual: 'Estrutura do térreo', inicio: d(-45), ativa: true },
  ]

  const usuarios = [
    { id: 'u-eng', nome: 'André', perfil: 'engenheiro', cargo: 'Engenheiro responsável' },
    { id: 'u-ricardo', nome: 'Ricardo Alves', perfil: 'campo', cargo: 'Mestre de obras' },
    { id: 'u-marcos', nome: 'Marcos Dias', perfil: 'campo', cargo: 'Encarregado de estrutura' },
    { id: 'u-juliana', nome: 'Juliana Prado', perfil: 'campo', cargo: 'Estagiária de engenharia' },
    { id: 'u-cliente', nome: 'Carla Nogueira', perfil: 'cliente', cargo: 'Incorporadora Horizonte (fictícia)' },
  ]

  // Quem tem acesso a qual obra.
  const membros = [
    { obra_id: 'o1', user_id: 'u-eng' }, { obra_id: 'o2', user_id: 'u-eng' },
    { obra_id: 'o1', user_id: 'u-ricardo' },
    { obra_id: 'o1', user_id: 'u-marcos' },
    { obra_id: 'o1', user_id: 'u-juliana' }, { obra_id: 'o2', user_id: 'u-juliana' },
    { obra_id: 'o1', user_id: 'u-cliente' },
  ]

  // ── Pavimentos (ordem 0 = térreo; cresce para cima) ──
  const pavimentos = []
  const pav = (obra_id, nome, ordem, tipo) => pavimentos.push({ id: `${obra_id}-p${ordem}`, obra_id, nome, ordem, tipo })
  pav('o1', 'Térreo', 0, 'especial')
  for (let n = 1; n <= 10; n++) pav('o1', `${n}º`, n, 'baixo')
  for (let n = 11; n <= 36; n++) pav('o1', `${n}º`, n, 'tipo')
  pav('o1', 'Ático', 37, 'especial')
  pav('o1', 'Casa de máquinas', 38, 'especial')
  pav('o1', 'Reservatório', 39, 'especial')
  pav('o2', 'Térreo', 0, 'especial')
  for (let n = 1; n <= 6; n++) pav('o2', `${n}º`, n, 'baixo')
  pav('o2', 'Cobertura', 7, 'especial')

  // ── Frentes de serviço ──
  const frentes = []
  let seq = 0
  const frente = (obra_id, ordem, servico, status, extra = {}) => frentes.push({
    id: `f${++seq}`, obra_id, pavimento_id: `${obra_id}-p${ordem}`, servico, status,
    percentual: status === 'concluida' ? 100 : status === 'nao_iniciada' ? 0 : 50,
    inicio_previsto: null, fim_previsto: null, parada_desde: null, motivo_parada: null,
    responsavel: 'Equipe própria', valor_orcado: 180000, ...extra,
  })

  // Obra 1
  frente('o1', 0, 'Estrutura e vedação', 'concluida', { valor_orcado: 420000, fim_previsto: d(-400) })
  frente('o1', 0, 'Revestimento da fachada', 'parada', { percentual: 35, valor_orcado: 160000, parada_desde: d(-2), fim_previsto: d(20), motivo_parada: 'Aguardando o cliente aprovar a cor da pastilha', responsavel: 'Fachadas Norte (fictícia)' })
  for (let n = 1; n <= 8; n++) frente('o1', n, 'Estrutura, vedação e instalações', 'concluida', { valor_orcado: 340000, fim_previsto: d(-300 + n * 20) })
  for (let n = 9; n <= 10; n++) {
    frente('o1', n, 'Estrutura e vedação', 'concluida', { valor_orcado: 230000, fim_previsto: d(-90) })
    frente('o1', n, 'Reboco interno', 'em_andamento', { percentual: n === 9 ? 80 : 55, valor_orcado: 70000, fim_previsto: d(n === 9 ? 2 : 12), responsavel: 'Pedra Firme (fictícia)' })
  }
  for (let n = 11; n <= 13; n++) {
    frente('o1', n, 'Estrutura', 'concluida', { valor_orcado: 160000, fim_previsto: d(-80 + n) })
    frente('o1', n, 'Alvenaria de vedação', 'em_andamento', { percentual: 95 - (n - 11) * 15, valor_orcado: 85000, fim_previsto: d(4 + (n - 11) * 3), responsavel: 'Pedra Firme (fictícia)' })
  }
  frente('o1', 14, 'Estrutura', 'concluida', { valor_orcado: 160000, fim_previsto: d(-60) })
  frente('o1', 14, 'Alvenaria de vedação', 'parada', { percentual: 38, valor_orcado: 85000, parada_desde: d(-6), fim_previsto: d(9), motivo_parada: 'Falta bloco cerâmico 14×19×39', responsavel: 'Pedra Firme (fictícia)' })
  frente('o1', 14, 'Elétrica — tubulação', 'em_andamento', { percentual: 55, valor_orcado: 42000, fim_previsto: d(-2), responsavel: 'Eletro Silva (fictícia)' })
  frente('o1', 14, 'Hidráulica — prumadas', 'em_andamento', { percentual: 70, valor_orcado: 38000, fim_previsto: d(7), responsavel: 'Hidrotec (fictícia)' })
  for (let n = 15; n <= 22; n++) {
    frente('o1', n, 'Estrutura', 'concluida', { valor_orcado: 160000, fim_previsto: d(-60 + (n - 14) * 8) })
    frente('o1', n, 'Alvenaria de vedação', 'nao_iniciada', { valor_orcado: 85000, fim_previsto: d(15 + (n - 15) * 6), responsavel: 'Pedra Firme (fictícia)' })
  }
  frente('o1', 23, 'Fôrmas', 'concluida', { valor_orcado: 45000, fim_previsto: d(-3) })
  frente('o1', 23, 'Armação da laje', 'em_andamento', { percentual: 95, valor_orcado: 60000, fim_previsto: d(0), responsavel: 'Marcos Dias' })
  frente('o1', 23, 'Concretagem da laje', 'nao_iniciada', { valor_orcado: 55000, fim_previsto: d(1), responsavel: 'Concremix (fictícia)' })
  for (let n = 24; n <= 36; n++) frente('o1', n, 'Estrutura', 'nao_iniciada', { valor_orcado: 160000, fim_previsto: d((n - 23) * 8) })
  frente('o1', 37, 'Estrutura do ático', 'nao_iniciada', { valor_orcado: 140000, fim_previsto: d(120) })
  frente('o1', 38, 'Estrutura da casa de máquinas', 'nao_iniciada', { valor_orcado: 90000, fim_previsto: d(128) })
  frente('o1', 39, 'Estrutura do reservatório', 'nao_iniciada', { valor_orcado: 110000, fim_previsto: d(136) })

  // Obra 2 (no começo)
  frente('o2', 0, 'Fundação', 'concluida', { valor_orcado: 260000, fim_previsto: d(-10) })
  frente('o2', 0, 'Estrutura do térreo', 'em_andamento', { percentual: 40, valor_orcado: 120000, fim_previsto: d(12) })
  for (let n = 1; n <= 6; n++) frente('o2', n, 'Estrutura', 'nao_iniciada', { valor_orcado: 110000, fim_previsto: d(12 + n * 10) })
  frente('o2', 7, 'Cobertura e telhado', 'nao_iniciada', { valor_orcado: 95000, fim_previsto: d(90) })

  // ── Tarefas ──
  const tarefas = [
    { id: 't1', obra_id: 'o1', titulo: 'Liberar a concretagem da laje do 23º', quadrante: 'fazer_agora', responsavel_id: 'u-marcos', responsavel: 'Marcos Dias', prazo: d(0), concluida: false },
    { id: 't2', obra_id: 'o1', titulo: 'Fechar a medição nº 7 da Pedra Firme', quadrante: 'agendar', responsavel_id: 'u-eng', responsavel: 'André', prazo: d(2), concluida: false },
    { id: 't3', obra_id: 'o1', titulo: 'Revisar o cronograma do 24º ao 30º', quadrante: 'agendar', responsavel_id: 'u-eng', responsavel: 'André', prazo: d(7), concluida: false },
    { id: 't4', obra_id: 'o1', titulo: 'Lançar o diário de hoje', quadrante: 'delegar', responsavel_id: 'u-ricardo', responsavel: 'Ricardo Alves', prazo: d(0), concluida: false },
    { id: 't5', obra_id: 'o1', titulo: 'Conferir o recebimento de areia média (8 m³)', quadrante: 'delegar', responsavel_id: 'u-ricardo', responsavel: 'Ricardo Alves', prazo: d(1), concluida: false },
    { id: 't6', obra_id: 'o1', titulo: 'Cobrar o projeto de fachada revisado', quadrante: 'delegar', responsavel_id: 'u-juliana', responsavel: 'Juliana Prado', prazo: d(-1), concluida: false },
    { id: 't7', obra_id: 'o1', titulo: 'Arquivar a cotação antiga de pintura', quadrante: 'eliminar', responsavel_id: 'u-eng', responsavel: 'André', prazo: null, concluida: false },
    { id: 't8', obra_id: 'o1', titulo: 'Limpar o pavimento 12º para a alvenaria', quadrante: 'fazer_agora', responsavel_id: 'u-ricardo', responsavel: 'Ricardo Alves', prazo: d(-1), concluida: true },
    { id: 't9', obra_id: 'o2', titulo: 'Aprovar o traço do concreto do térreo', quadrante: 'fazer_agora', responsavel_id: 'u-eng', responsavel: 'André', prazo: d(1), concluida: false },
    { id: 't10', obra_id: 'o2', titulo: 'Montar o canteiro de armação', quadrante: 'delegar', responsavel_id: 'u-juliana', responsavel: 'Juliana Prado', prazo: d(5), concluida: false },
  ]

  // ── Diário de obra (hoje ainda não foi lançado na obra 1) ──
  const diario = (obra_id, dias, extra) => ({ id: `${obra_id}-d${-dias}`, obra_id, data: d(dias), ...extra })
  const diarios = [
    diario('o1', -1, { lancado_por: 'Ricardo Alves', clima_manha: 'Ensolarado', clima_tarde: 'Ensolarado', choveu: false, temperatura: 29,
      efetivo: [{ equipe: 'Pedreiros', qtd: 14 }, { equipe: 'Armadores', qtd: 9 }, { equipe: 'Carpinteiros', qtd: 7 }, { equipe: 'Serventes', qtd: 8 }],
      servicos: [{ titulo: 'Armação da laje do 23º', detalhe: 'Vigas e negativos concluídos' }, { titulo: 'Alvenaria do 12º e 13º', detalhe: 'Fachada norte' }, { titulo: 'Prumadas hidráulicas do 14º', detalhe: 'Shafts 1 e 2' }],
      ocorrencias: [{ tipo: 'critico', titulo: 'Alvenaria do 14º parada por falta de bloco', detalhe: 'Pedido urgente enviado para compras' }],
      fotos: ['Laje 23º — armação', 'Alvenaria 13º', 'Shaft 14º'] }),
    diario('o1', -2, { lancado_por: 'Ricardo Alves', clima_manha: 'Nublado', clima_tarde: 'Chuva', choveu: true, temperatura: 23,
      efetivo: [{ equipe: 'Pedreiros', qtd: 13 }, { equipe: 'Armadores', qtd: 9 }, { equipe: 'Carpinteiros', qtd: 7 }, { equipe: 'Serventes', qtd: 7 }],
      servicos: [{ titulo: 'Fôrmas do 23º', detalhe: 'Concluídas pela manhã' }],
      ocorrencias: [{ tipo: 'atencao', titulo: 'Chuva parou a fachada às 14h', detalhe: 'Equipe remanejada para o 12º' }],
      fotos: ['Fôrmas 23º'] }),
    diario('o1', -3, { lancado_por: 'Juliana Prado', clima_manha: 'Ensolarado', clima_tarde: 'Nublado', choveu: false, temperatura: 27,
      efetivo: [{ equipe: 'Pedreiros', qtd: 12 }, { equipe: 'Armadores', qtd: 8 }, { equipe: 'Carpinteiros', qtd: 7 }, { equipe: 'Serventes', qtd: 8 }],
      servicos: [{ titulo: 'Reboco interno do 9º', detalhe: 'Apartamentos 91 a 94' }],
      ocorrencias: [], fotos: [] }),
    diario('o2', -1, { lancado_por: 'Juliana Prado', clima_manha: 'Ensolarado', clima_tarde: 'Ensolarado', choveu: false, temperatura: 30,
      efetivo: [{ equipe: 'Armadores', qtd: 4 }, { equipe: 'Carpinteiros', qtd: 3 }, { equipe: 'Serventes', qtd: 2 }],
      servicos: [{ titulo: 'Fôrmas dos pilares do térreo', detalhe: 'Eixos A a C' }], ocorrencias: [], fotos: ['Pilares eixo A'] }),
  ]

  // Mais diários da obra 1, para os relatórios terem história: dias úteis e sábados (domingo não tem
  // obra), do 4º dia para trás. Clima só com as opções do formulário: Ensolarado, Nublado, Chuva.
  const diaDaSemana = (n) => { const [a, m, dia] = d(n).split('-').map(Number); return new Date(a, m - 1, dia).getDay() }
  const diasDeObra = []
  for (let n = -4; diasDeObra.length < 9; n--) if (diaDaSemana(n) !== 0) diasDeObra.push(n)
  const HISTORICO_DIARIO = [
    ['Ensolarado', 'Ensolarado', 30, [15, 9, 6, 8], 'Armação dos pilares do 23º', 'Alvenaria do 13º, fachada sul', null],
    ['Ensolarado', 'Nublado', 27, [14, 8, 7, 8], 'Fôrmas da laje do 23º', 'Reboco interno do 10º', null],
    ['Chuva', 'Chuva', 21, [10, 6, 5, 6], 'Serviços internos: reboco do 9º', 'Limpeza dos pavimentos 11º e 12º', ['atencao', 'Chuva o dia todo: fachada e laje paradas', 'Equipe remanejada para serviços internos']],
    ['Nublado', 'Ensolarado', 26, [14, 9, 7, 7], 'Concretagem dos pilares do 22º', 'Prumadas hidráulicas do 13º', null],
    ['Ensolarado', 'Ensolarado', 31, [13, 9, 6, 8], 'Alvenaria do 12º', 'Tubulação elétrica do 12º', ['critico', 'Bomba de concreto quebrou às 10h', 'Concretagem remarcada para o dia seguinte']],
    ['Nublado', 'Chuva', 24, [12, 8, 6, 7], 'Fôrmas dos pilares do 22º', 'Reboco interno do 9º', ['atencao', 'Chuva às 15h parou a fachada', 'Retomada no dia seguinte']],
    ['Ensolarado', 'Ensolarado', 29, [6, 4, 3, 3], 'Sábado: limpeza e organização do canteiro', 'Descarga de aço CA-50', null],
    ['Chuva', 'Nublado', 22, [11, 7, 6, 6], 'Reboco interno do 9º', 'Montagem de andaime na fachada leste', null],
    ['Ensolarado', 'Nublado', 28, [14, 9, 7, 8], 'Laje do 22º concretada (46 m³)', 'Alvenaria do 11º', ['atencao', 'Concreto chegou 1 h atrasado', 'Concremix avisada']],
  ]
  diasDeObra.forEach((n, i) => {
    const [manha, tarde, temp, [ped, arm, car, ser], s1, s2, oc] = HISTORICO_DIARIO[i]
    diarios.push(diario('o1', n, {
      lancado_por: i % 3 === 2 ? 'Juliana Prado' : 'Ricardo Alves', clima_manha: manha, clima_tarde: tarde, choveu: manha === 'Chuva' || tarde === 'Chuva', temperatura: temp,
      efetivo: [{ equipe: 'Pedreiros', qtd: ped }, { equipe: 'Armadores', qtd: arm }, { equipe: 'Carpinteiros', qtd: car }, { equipe: 'Serventes', qtd: ser }],
      servicos: [{ titulo: s1, detalhe: '' }, { titulo: s2, detalhe: '' }],
      ocorrencias: oc ? [{ tipo: oc[0], titulo: oc[1], detalhe: oc[2] }] : [],
      fotos: i % 2 === 0 ? [s1] : [],
    }))
  })

  // ── Planejamento semanal (previsto x real) ──
  // Uma linha por semana (segunda-feira de início), das 8 semanas anteriores até a atual.
  // avanco_*_pct: avanço físico acumulado da obra. tarefas: o compromisso da semana; realizada null =
  // semana em curso, ainda sem resposta. causa_nao_realizacao só quando realizada = false.
  // Causas usadas: Falta de material · Chuva · Falta de mão de obra · Projeto incompleto ·
  // Equipamento quebrado · Tarefa anterior atrasada · Retrabalho
  const segundaAtual = -((diaDaSemana(0) + 6) % 7)
  const SEMANAS = [ // da mais antiga (8 semanas atrás) até a atual
    [38.0, 37.6, [['Concretar laje do 19º', 'Estrutura', 'Marcos Dias', true], ['Alvenaria do 9º', 'Alvenaria', 'Ricardo Alves', true], ['Prumadas do 10º', 'Instalações', 'Juliana Prado', true], ['Reboco do 7º', 'Revestimento', 'Ricardo Alves', false, 'Falta de mão de obra'], ['Fôrmas do 20º', 'Estrutura', 'Marcos Dias', true]]],
    [39.8, 39.1, [['Concretar laje do 20º', 'Estrutura', 'Marcos Dias', true], ['Alvenaria do 10º', 'Alvenaria', 'Ricardo Alves', false, 'Falta de material'], ['Elétrica do 9º', 'Instalações', 'Juliana Prado', true], ['Reboco do 7º', 'Revestimento', 'Ricardo Alves', true], ['Fôrmas do 21º', 'Estrutura', 'Marcos Dias', true]]],
    [41.6, 40.5, [['Armação do 21º', 'Estrutura', 'Marcos Dias', true], ['Alvenaria do 10º', 'Alvenaria', 'Ricardo Alves', true], ['Prumadas do 11º', 'Instalações', 'Juliana Prado', false, 'Projeto incompleto'], ['Reboco do 8º', 'Revestimento', 'Ricardo Alves', false, 'Chuva'], ['Impermeabilizar banheiros do 9º', 'Impermeabilização', 'Juliana Prado', true]]],
    [43.4, 42.0, [['Concretar laje do 21º', 'Estrutura', 'Marcos Dias', false, 'Equipamento quebrado'], ['Alvenaria do 11º', 'Alvenaria', 'Ricardo Alves', true], ['Prumadas do 11º', 'Instalações', 'Juliana Prado', true], ['Reboco do 8º', 'Revestimento', 'Ricardo Alves', true], ['Contrapiso do 9º', 'Revestimento', 'Ricardo Alves', false, 'Tarefa anterior atrasada'], ['Fôrmas do 22º', 'Estrutura', 'Marcos Dias', true]]],
    [45.2, 43.7, [['Concretar laje do 21º', 'Estrutura', 'Marcos Dias', true], ['Alvenaria do 11º', 'Alvenaria', 'Ricardo Alves', true], ['Elétrica do 10º', 'Instalações', 'Juliana Prado', true], ['Contrapiso do 9º', 'Revestimento', 'Ricardo Alves', true], ['Refazer caimento do box do apto 92', 'Revestimento', 'Ricardo Alves', false, 'Retrabalho']]],
    [47.0, 45.1, [['Armação do 22º', 'Estrutura', 'Marcos Dias', true], ['Alvenaria do 12º', 'Alvenaria', 'Ricardo Alves', false, 'Falta de mão de obra'], ['Prumadas do 12º', 'Instalações', 'Juliana Prado', true], ['Reboco do 9º', 'Revestimento', 'Ricardo Alves', false, 'Chuva'], ['Fôrmas do 22º', 'Estrutura', 'Marcos Dias', true]]],
    [48.8, 46.6, [['Concretar laje do 22º', 'Estrutura', 'Marcos Dias', true], ['Alvenaria do 12º', 'Alvenaria', 'Ricardo Alves', true], ['Elétrica do 12º', 'Instalações', 'Juliana Prado', false, 'Projeto incompleto'], ['Reboco do 9º', 'Revestimento', 'Ricardo Alves', true], ['Fôrmas do 23º', 'Estrutura', 'Marcos Dias', true], ['Alvenaria do 13º', 'Alvenaria', 'Ricardo Alves', true]]],
    [50.6, 48.0, [['Armação da laje do 23º', 'Estrutura', 'Marcos Dias', true], ['Alvenaria do 14º', 'Alvenaria', 'Ricardo Alves', false, 'Falta de material'], ['Prumadas do 14º', 'Instalações', 'Juliana Prado', true], ['Reboco do 10º', 'Revestimento', 'Ricardo Alves', true], ['Elétrica do 14º', 'Instalações', 'Juliana Prado', false, 'Tarefa anterior atrasada']]],
    [52.4, 49.2, [['Concretar laje do 23º', 'Estrutura', 'Marcos Dias', null], ['Alvenaria do 14º', 'Alvenaria', 'Ricardo Alves', false, 'Falta de material'], ['Prumadas do 13º', 'Instalações', 'Juliana Prado', true], ['Reboco do 10º', 'Revestimento', 'Ricardo Alves', null], ['Fôrmas do 24º', 'Estrutura', 'Marcos Dias', null]]],
  ]
  const planejamentoSemanal = SEMANAS.map(([prev, real, lista], i) => {
    const inicio = d(segundaAtual - 7 * (SEMANAS.length - 1 - i))
    return {
      id: `ps${i + 1}`, obra_id: 'o1', semana_inicio: inicio, semana_fim: somarDias(inicio, 5), avanco_previsto_pct: prev, avanco_real_pct: real,
      tarefas: lista.map(([descricao, frente, responsavel, realizada, causa], j) => ({
        id: `ps${i + 1}-t${j + 1}`, descricao, frente, responsavel, realizada, causa_nao_realizacao: realizada === false ? causa : null,
      })),
    }
  })
  planejamentoSemanal.push({ id: 'ps-o2', obra_id: 'o2', semana_inicio: d(segundaAtual), semana_fim: somarDias(d(segundaAtual), 5), avanco_previsto_pct: 6.0, avanco_real_pct: 5.5,
    tarefas: [{ id: 'ps-o2-t1', descricao: 'Fôrmas dos pilares do térreo', frente: 'Estrutura', responsavel: 'Juliana Prado', realizada: true, causa_nao_realizacao: null },
      { id: 'ps-o2-t2', descricao: 'Armação dos pilares do térreo', frente: 'Estrutura', responsavel: 'Juliana Prado', realizada: null, causa_nao_realizacao: null }] })

  // ── Estoque (a obra 2 ainda não tem nada cadastrado) ──
  const materiais = [
    { id: 'm1', obra_id: 'o1', nome: 'Bloco cerâmico 14×19×39', unidade: 'un', saldo: 320, minimo: 2000, ultima_movimentacao: d(-2) },
    { id: 'm2', obra_id: 'o1', nome: 'Aço CA-50 10 mm', unidade: 'kg', saldo: 2400, minimo: 3000, ultima_movimentacao: d(-1) },
    { id: 'm3', obra_id: 'o1', nome: 'Cimento CP-II 50 kg', unidade: 'saco', saldo: 180, minimo: 100, ultima_movimentacao: d(-1) },
    { id: 'm4', obra_id: 'o1', nome: 'Areia média', unidade: 'm³', saldo: 9, minimo: 8, ultima_movimentacao: d(-3) },
    { id: 'm5', obra_id: 'o1', nome: 'Argamassa AC-II', unidade: 'saco', saldo: 95, minimo: 60, ultima_movimentacao: d(-4) },
    { id: 'm6', obra_id: 'o1', nome: 'Eletroduto corrugado 25 mm', unidade: 'rolo', saldo: 42, minimo: 20, ultima_movimentacao: d(-6) },
  ]

  // ── Pedidos de compra ──
  // prioridade: normal | critica (trava frente de serviço). status: solicitado → aprovado → em_transito → entregue.
  // Atrasado = previsao_entrega já passou e ainda não foi entregue.
  const pedidos = [
    { id: 'pd1', obra_id: 'o1', numero: 41, material: 'Bloco cerâmico 14×19×39', quantidade: 8000, unidade: 'un', fornecedor: 'Cerâmica Vale (fictícia)',
      data_pedido: d(-9), previsao_entrega: d(-2), entregue_em: null, status: 'em_transito', prioridade: 'critica', motivo: 'Alvenaria do 14º parada' }, // ATRASADO e crítico
    { id: 'pd2', obra_id: 'o1', numero: 42, material: 'Aço CA-50 10 mm', quantidade: 3500, unidade: 'kg', fornecedor: 'Aço Forte (fictícia)',
      data_pedido: d(-3), previsao_entrega: d(2), entregue_em: null, status: 'aprovado', prioridade: 'critica', motivo: 'Saldo abaixo do mínimo; armação do 24º' }, // crítico, no prazo
    { id: 'pd3', obra_id: 'o1', numero: 39, material: 'Cimento CP-II 50 kg', quantidade: 200, unidade: 'saco', fornecedor: 'Depósito Central (fictícia)',
      data_pedido: d(-12), previsao_entrega: d(-8), entregue_em: d(-8), status: 'entregue', prioridade: 'normal', motivo: null },
    { id: 'pd4', obra_id: 'o1', numero: 40, material: 'Areia média', quantidade: 16, unidade: 'm³', fornecedor: 'Areal São Jorge (fictícia)',
      data_pedido: d(-10), previsao_entrega: d(-6), entregue_em: d(-5), status: 'entregue', prioridade: 'normal', motivo: null },
    { id: 'pd5', obra_id: 'o1', numero: 43, material: 'Abraçadeiras para tubo de 100 mm', quantidade: 60, unidade: 'un', fornecedor: 'Hidrotec (fictícia)',
      data_pedido: d(-1), previsao_entrega: d(3), entregue_em: null, status: 'solicitado', prioridade: 'normal', motivo: 'Shaft 2 do 14º' },
    { id: 'pd6', obra_id: 'o1', numero: 44, material: 'Manta asfáltica 4 mm', quantidade: 34, unidade: 'rolo', fornecedor: 'Impermeabiliza Já (fictícia)',
      data_pedido: d(0), previsao_entrega: d(10), entregue_em: null, status: 'solicitado', prioridade: 'normal', motivo: null },
    { id: 'pd7', obra_id: 'o2', numero: 1, material: 'Aço CA-50 12,5 mm', quantidade: 1200, unidade: 'kg', fornecedor: 'Aço Forte (fictícia)',
      data_pedido: d(-4), previsao_entrega: d(1), entregue_em: null, status: 'aprovado', prioridade: 'normal', motivo: null },
  ]

  // ── Contratos ──
  // situacao = coluna do Kanban de Medições de Empreiteiros:
  //   em_elaboracao (Em Elaboração) · enviado (Enviado p/ Aprovação) · aprovado (Aprovado/Ativo) · concluido (Concluído)
  // tipo: global (um valor fechado, medido em %) ou escopo (itens com quantidade × preço, em itensContrato).
  const contratos = [
    { id: 'c1', obra_id: 'o1', fornecedor: 'Concremix (fictícia)', objeto: 'Fornecimento de concreto usinado', tipo: 'global', situacao: 'aprovado', valor: 1840000, inicio: d(-500), vencimento: d(3), encerrado: false },
    { id: 'c2', obra_id: 'o1', fornecedor: 'Aço Forte (fictícia)', objeto: 'Armação e fornecimento de aço', tipo: 'global', situacao: 'aprovado', valor: 1460000, inicio: d(-480), vencimento: d(18), encerrado: false },
    { id: 'c3', obra_id: 'o1', fornecedor: 'Eletro Silva (fictícia)', objeto: 'Instalações elétricas', tipo: 'global', situacao: 'aprovado', valor: 1120000, inicio: d(-200), vencimento: d(25), encerrado: false },
    { id: 'c4', obra_id: 'o1', fornecedor: 'Pedra Firme (fictícia)', objeto: 'Alvenaria de vedação e reboco', tipo: 'global', situacao: 'aprovado', valor: 2350000, inicio: d(-260), vencimento: d(130), encerrado: false },
    { id: 'c5', obra_id: 'o1', fornecedor: 'Hidrotec (fictícia)', objeto: 'Instalações hidrossanitárias', tipo: 'global', situacao: 'aprovado', valor: 980000, inicio: d(-190), vencimento: d(210), encerrado: false },
    { id: 'c6', obra_id: 'o1', fornecedor: 'Escavações Rocha (fictícia)', objeto: 'Contenção e escavação', tipo: 'global', situacao: 'concluido', valor: 420000, inicio: d(-560), vencimento: d(-420), encerrado: true },
    { id: 'c7', obra_id: 'o2', fornecedor: 'Fundações Alicerce (fictícia)', objeto: 'Estacas e blocos', tipo: 'global', situacao: 'aprovado', valor: 380000, inicio: d(-45), vencimento: d(60), encerrado: false },
    // Medições de Empreiteiros: um GLOBAL e um POR ESCOPO ativos, com boletins; mais um em cada coluna do Kanban.
    { id: 'c8', obra_id: 'o1', fornecedor: 'Gesso Bom Acabamento (fictícia)', objeto: 'Forro e sancas de gesso do 9º e 10º', tipo: 'global', situacao: 'aprovado', valor: 30000, inicio: d(-40), vencimento: d(80), encerrado: false },
    { id: 'c9', obra_id: 'o1', fornecedor: 'Drywall Prime (fictícia)', objeto: 'Paredes de drywall do 9º e 10º', tipo: 'escopo', situacao: 'aprovado', valor: 30000, inicio: d(-35), vencimento: d(95), encerrado: false },
    { id: 'c10', obra_id: 'o1', fornecedor: 'Cores Vivas Pinturas (fictícia)', objeto: 'Pintura interna das áreas comuns', tipo: 'global', situacao: 'em_elaboracao', valor: 48000, inicio: d(20), vencimento: d(150), encerrado: false },
    { id: 'c11', obra_id: 'o1', fornecedor: 'Impermeabiliza Já (fictícia)', objeto: 'Impermeabilização do ático e do reservatório', tipo: 'escopo', situacao: 'enviado', valor: 44600, inicio: d(10), vencimento: d(130), encerrado: false },
  ]

  // ── Itens dos contratos POR ESCOPO (a soma de quantidade × preço = valor do contrato) ──
  const itensContrato = [
    { id: 'ic1', obra_id: 'o1', contrato_id: 'c9', descricao: 'Placas de drywall (fornecimento e montagem)', unidade: 'm²', quantidade: 200, preco_unitario: 80 }, // 16.000
    { id: 'ic2', obra_id: 'o1', contrato_id: 'c9', descricao: 'Tratamento de juntas', unidade: 'm²', quantidade: 200, preco_unitario: 40 }, // 8.000
    { id: 'ic3', obra_id: 'o1', contrato_id: 'c9', descricao: 'Tabica', unidade: 'm', quantidade: 50, preco_unitario: 120 }, // 6.000 → 30.000
    { id: 'ic4', obra_id: 'o1', contrato_id: 'c11', descricao: 'Manta asfáltica 4 mm', unidade: 'm²', quantidade: 320, preco_unitario: 95 }, // 30.400
    { id: 'ic5', obra_id: 'o1', contrato_id: 'c11', descricao: 'Proteção mecânica', unidade: 'm²', quantidade: 320, preco_unitario: 38 }, // 12.160
    { id: 'ic6', obra_id: 'o1', contrato_id: 'c11', descricao: 'Ralos e arremates', unidade: 'un', quantidade: 24, preco_unitario: 85 }, // 2.040 → 44.600
  ]

  // ── Medições (a obra 2 ainda não tem) ──
  const medicoes = [
    { id: 'me1', obra_id: 'o1', contrato_id: 'c4', numero: 7, periodo_inicio: d(-27), periodo_fim: d(0), valor: 148500, acumulado_pct: 41, status: 'rascunho' },
    { id: 'me2', obra_id: 'o1', contrato_id: 'c4', numero: 6, periodo_inicio: d(-58), periodo_fim: d(-28), valor: 162300, acumulado_pct: 35, status: 'aprovada' },
    { id: 'me3', obra_id: 'o1', contrato_id: 'c2', numero: 9, periodo_inicio: d(-27), periodo_fim: d(0), valor: 118900, acumulado_pct: 66, status: 'enviada' },
    { id: 'me4', obra_id: 'o1', contrato_id: 'c1', numero: 12, periodo_inicio: d(-58), periodo_fim: d(-28), valor: 96400, acumulado_pct: 61, status: 'aprovada' },
    { id: 'me5', obra_id: 'o1', contrato_id: 'c3', numero: 3, periodo_inicio: d(-58), periodo_fim: d(-28), valor: 74200, acumulado_pct: 22, status: 'aprovada' },
    // Gesso (GLOBAL, R$ 30.000): boletim 1 = 30% → acumulado R$ 9.000, saldo R$ 21.000
    { id: 'me6', obra_id: 'o1', contrato_id: 'c8', numero: 1, periodo_inicio: d(-40), periodo_fim: d(-11), valor: 9000, acumulado_pct: 30, acumulado_valor: 9000, saldo: 21000, status: 'aprovada', itens: [] },
    // Drywall (POR ESCOPO, R$ 30.000): boletim 1 = placas 80 m² + juntas 40 m² = R$ 8.000
    { id: 'me7', obra_id: 'o1', contrato_id: 'c9', numero: 1, periodo_inicio: d(-35), periodo_fim: d(-15), valor: 8000, acumulado_pct: 27, acumulado_valor: 8000, saldo: 22000, status: 'aprovada',
      itens: [{ item_id: 'ic1', quantidade: 80, valor: 6400 }, { item_id: 'ic2', quantidade: 40, valor: 1600 }, { item_id: 'ic3', quantidade: 0, valor: 0 }] },
    // boletim 2 = placas 60 m² + juntas 80 m² + tabica 20 m = R$ 10.400 → acumulado R$ 18.400 (61%), saldo R$ 11.600
    { id: 'me8', obra_id: 'o1', contrato_id: 'c9', numero: 2, periodo_inicio: d(-14), periodo_fim: d(0), valor: 10400, acumulado_pct: 61, acumulado_valor: 18400, saldo: 11600, status: 'enviada',
      itens: [{ item_id: 'ic1', quantidade: 60, valor: 4800 }, { item_id: 'ic2', quantidade: 80, valor: 3200 }, { item_id: 'ic3', quantidade: 20, valor: 2400 }] },
  ]

  // ── Relatórios: o engenheiro escolhe quem vê ──
  const relatorios = [
    { id: 'r1', obra_id: 'o1', titulo: 'Avanço físico — mês passado', tipo: 'Avanço', gerado_em: d(-26), visivel_campo: true, visivel_cliente: true },
    { id: 'r2', obra_id: 'o1', titulo: 'Relatório fotográfico — última semana', tipo: 'Fotográfico', gerado_em: d(-3), visivel_campo: true, visivel_cliente: true },
    { id: 'r3', obra_id: 'o1', titulo: 'Medições — mês passado', tipo: 'Medição', gerado_em: d(-25), visivel_campo: false, visivel_cliente: false },
    { id: 'r4', obra_id: 'o1', titulo: 'Diário consolidado — este mês', tipo: 'Diário', gerado_em: d(-1), visivel_campo: true, visivel_cliente: false },
    { id: 'r5', obra_id: 'o2', titulo: 'Relatório de início de obra', tipo: 'Avanço', gerado_em: d(-30), visivel_campo: true, visivel_cliente: false },
  ]

  // ── Orçamento por grupo de serviço ──
  const orcamento = [
    { id: 'g1', obra_id: 'o1', grupo: 'Fundação e contenção', orcado: 3200000, medido: 3200000 },
    { id: 'g2', obra_id: 'o1', grupo: 'Estrutura', orcado: 14800000, medido: 9100000 },
    { id: 'g3', obra_id: 'o1', grupo: 'Alvenaria e vedação', orcado: 4100000, medido: 1650000 },
    { id: 'g4', obra_id: 'o1', grupo: 'Instalações', orcado: 6900000, medido: 2050000 },
    { id: 'g5', obra_id: 'o1', grupo: 'Revestimentos', orcado: 7500000, medido: 880000 },
    { id: 'g6', obra_id: 'o1', grupo: 'Esquadrias', orcado: 3400000, medido: 0 },
    { id: 'g7', obra_id: 'o1', grupo: 'Acabamentos', orcado: 8200000, medido: 0 },
    { id: 'g8', obra_id: 'o2', grupo: 'Fundação', orcado: 380000, medido: 260000 },
    { id: 'g9', obra_id: 'o2', grupo: 'Estrutura', orcado: 1150000, medido: 48000 },
    { id: 'g10', obra_id: 'o2', grupo: 'Alvenaria e acabamentos', orcado: 1900000, medido: 0 },
  ]

  // ══ QUALIDADE (o módulo ainda não tem tela; os campos seguem o modelo, em snake_case como o resto) ══
  // Carimbo de data e hora no fuso local, no formato do log: [DD/MM/AAAA HH:MM]
  const carimbo = (n, hora) => { const [a, m, dia] = d(n).split('-'); return `[${dia}/${m}/${a} ${hora}]` }
  const quando = (n, hora) => `${d(n)} ${hora}` // AAAA-MM-DD HH:MM, local (sem UTC)

  // Pendências (vistoria rápida). observacoes: a nota mais nova em cima.
  const pendencias = [
    { id: 'pe1', obra_id: 'o1', numero_registro: 1, descricao: 'Fissura na alvenaria junto ao pilar P3, parede da sala', local: 'Apto 91 · sala', pavimento: '9º',
      empresa: 'Pedra Firme (fictícia)', prazo: d(-3), responsavel: 'Ricardo Alves', data_vistoria: d(-10), vistoriado_por: 'André',
      status: 'pendente', foto: 'Fissura junto ao P3', foto_evidencia: null, data_resolucao: null,
      observacoes: `${carimbo(-2, '16:40')} Empreiteiro pediu mais 2 dias por falta de tela de reforço.\n${carimbo(-10, '09:15')} Registrada na vistoria do 9º.` },
    { id: 'pe2', obra_id: 'o1', numero_registro: 2, descricao: 'Eletroduto amassado dentro da parede do quarto, antes do reboco', local: 'Apto 104 · quarto 2', pavimento: '10º',
      empresa: 'Eletro Silva (fictícia)', prazo: d(4), responsavel: 'Juliana Prado', data_vistoria: d(-6), vistoriado_por: 'André',
      status: 'em_andamento', foto: 'Eletroduto amassado', foto_evidencia: null, data_resolucao: null,
      observacoes: `${carimbo(-1, '11:05')} Trecho aberto; troca do eletroduto começou hoje.\n${carimbo(-6, '14:30')} Registrada antes do reboco do 10º.` },
    { id: 'pe3', obra_id: 'o1', numero_registro: 3, descricao: 'Ralo do box sem caimento: água empoça no canto', local: 'Apto 92 · banheiro social', pavimento: '9º',
      empresa: 'Hidrotec (fictícia)', prazo: d(-12), responsavel: 'Ricardo Alves', data_vistoria: d(-20), vistoriado_por: 'André',
      status: 'resolvido', foto: 'Água empoçada no box', foto_evidencia: 'Teste de água sem empoçar', data_resolucao: d(-13),
      observacoes: `${carimbo(-13, '17:20')} Contrapiso refeito com caimento de 1%. Teste de estanqueidade aprovado.\n${carimbo(-20, '10:00')} Registrada na vistoria do 9º.` },
    { id: 'pe4', obra_id: 'o1', numero_registro: 4, descricao: 'Requadro de janela fora de esquadro (diferença de 2 cm na diagonal)', local: 'Apto 101 · sala', pavimento: '10º',
      empresa: 'Pedra Firme (fictícia)', prazo: d(6), responsavel: 'Marcos Dias', data_vistoria: d(-2), vistoriado_por: 'Juliana Prado',
      status: 'pendente', foto: 'Diagonal do requadro', foto_evidencia: null, data_resolucao: null,
      observacoes: `${carimbo(-2, '15:10')} Registrada; esquadria chega em 10 dias.` },
    { id: 'pe5', obra_id: 'o1', numero_registro: 5, descricao: 'Tubulação de esgoto sem suporte no shaft 2', local: 'Shaft 2', pavimento: '14º',
      empresa: 'Hidrotec (fictícia)', prazo: d(0), responsavel: 'Juliana Prado', data_vistoria: d(-4), vistoriado_por: 'André',
      status: 'em_andamento', foto: 'Tubo sem abraçadeira', foto_evidencia: null, data_resolucao: null,
      observacoes: `${carimbo(-1, '08:45')} Abraçadeiras compradas; instalação hoje.\n${carimbo(-4, '13:00')} Registrada no 14º.` },
    { id: 'pe6', obra_id: 'o1', numero_registro: 6, descricao: 'Respingos de argamassa no caixilho de alumínio', local: 'Apto 93 · varanda', pavimento: '9º',
      empresa: 'Pedra Firme (fictícia)', prazo: d(10), responsavel: 'Ricardo Alves', data_vistoria: d(-1), vistoriado_por: 'Juliana Prado',
      status: 'pendente', foto: null, foto_evidencia: null, data_resolucao: null,
      observacoes: `${carimbo(-1, '16:00')} Registrada; limpar antes da entrega do pavimento.` },
    // Obra 2: poucos registros, para conferir a troca de obra
    { id: 'pe7', obra_id: 'o2', numero_registro: 1, descricao: 'Armadura do pilar P4 com cobrimento menor que 2,5 cm', local: 'Térreo · eixo B', pavimento: 'Térreo',
      empresa: 'Fundações Alicerce (fictícia)', prazo: d(2), responsavel: 'Juliana Prado', data_vistoria: d(-1), vistoriado_por: 'André',
      status: 'pendente', foto: 'Cobrimento do P4', foto_evidencia: null, data_resolucao: null,
      observacoes: `${carimbo(-1, '10:20')} Registrada antes da concretagem.` },
  ]

  // Modelos de FVS (checklists por serviço)
  const modelosFvs = [
    { id: 'fvs1', obra_id: 'o1', codigo: 'FVS-01', nome: 'Impermeabilização — Áreas Molhadas', categoria: 'Impermeabilização', versao: 2,
      grupos: [
        { nome: 'Pré-execução', itens: [
          { id: 'f1-1', titulo: 'Contrapiso com caimento mínimo de 1% para o ralo' },
          { id: 'f1-2', titulo: 'Superfície limpa, seca e sem partes soltas' },
          { id: 'f1-3', titulo: 'Cantos arredondados (meia-cana) e ralos chumbados' },
        ] },
        { nome: 'Execução', itens: [
          { id: 'f1-4', titulo: 'Primer aplicado em toda a área e nas paredes' },
          { id: 'f1-5', titulo: 'Manta subindo 30 cm nas paredes e 1 m no box' },
          { id: 'f1-6', titulo: 'Sobreposição das emendas de no mínimo 10 cm' },
          { id: 'f1-7', titulo: 'Reforço nos ralos e passagens de tubos' },
        ] },
        { nome: 'Proteção e acabamento', itens: [
          { id: 'f1-8', titulo: 'Teste de estanqueidade por 72 h sem vazamento' },
          { id: 'f1-9', titulo: 'Proteção mecânica executada logo após o teste' },
          { id: 'f1-10', titulo: 'Área isolada e sinalizada até o revestimento' },
        ] },
      ] },
    { id: 'fvs2', obra_id: 'o1', codigo: 'FVS-02', nome: 'Revestimento Cerâmico', categoria: 'Acabamento', versao: 1,
      grupos: [
        { nome: 'Pré-execução', itens: [
          { id: 'f2-1', titulo: 'Base no prumo e no esquadro (desvio até 3 mm em 2 m)' },
          { id: 'f2-2', titulo: 'Paginação aprovada e peças conferidas (lote e tonalidade)' },
          { id: 'f2-3', titulo: 'Argamassa colante do tipo especificado (AC-II/AC-III)' },
        ] },
        { nome: 'Execução', itens: [
          { id: 'f2-4', titulo: 'Dupla colagem em peças maiores que 30 × 30 cm' },
          { id: 'f2-5', titulo: 'Juntas uniformes com espaçador' },
          { id: 'f2-6', titulo: 'Sem peças ocas (teste de percussão)' },
          { id: 'f2-7', titulo: 'Rejunte aplicado após 72 h e limpo' },
        ] },
      ] },
  ]

  // Vistorias de FVS. respostas: item_id → 'ok' | 'nc' | 'na' (sem chave = ainda não verificado)
  const vistoriasFvs = [
    { id: 'vf1', obra_id: 'o1', modelo_id: 'fvs1', ambiente: 'Banheiro social · Apto 91 · 9º', iniciada_em: quando(-15, '08:30'), vistoriado_por: 'André',
      status: 'concluida', concluida_em: quando(-15, '11:10'),
      respostas: { 'f1-1': 'ok', 'f1-2': 'ok', 'f1-3': 'nc', 'f1-4': 'ok', 'f1-5': 'ok', 'f1-6': 'nc', 'f1-7': 'ok', 'f1-8': 'ok', 'f1-9': 'ok', 'f1-10': 'ok' } }, // 8 OK, 2 NC → 80%
    { id: 'vf2', obra_id: 'o1', modelo_id: 'fvs2', ambiente: 'Cozinha · Apto 92 · 9º', iniciada_em: quando(-1, '14:00'), vistoriado_por: 'Juliana Prado',
      status: 'em_andamento', concluida_em: null,
      respostas: { 'f2-1': 'ok', 'f2-2': 'ok', 'f2-3': 'na', 'f2-4': 'nc', 'f2-6': 'nc' } }, // 2 OK, 2 NC, 1 N.A., 2 pendentes → 50%
  ]

  // Não conformidades: aberta → encaminhada → corrigida → fechada (ou reprovada: volta a encaminhada)
  const naoConformidades = [
    { id: 'nc1', obra_id: 'o1', codigo: 'NC-001', vistoria_id: 'vf1', item_id: 'f1-3', titulo: 'Sem meia-cana nos cantos do box',
      descricao: 'Cantos em ângulo reto: a manta dobra e pode romper.', solucao: 'Executar meia-cana com argamassa antes da manta.',
      severidade: 'alta', responsavel: 'Hidrotec (fictícia)', status: 'fechada', aberta_em: quando(-15, '10:05'), fechada_em: quando(-9, '15:30'), fotos: ['Canto sem meia-cana'],
      timeline: [
        { em: quando(-15, '10:05'), texto: 'Aberta por André' },
        { em: quando(-15, '10:20'), texto: 'Encaminhada à Hidrotec (fictícia)' },
        { em: quando(-12, '17:00'), texto: 'Marcada como corrigida por Ricardo Alves' },
        { em: quando(-11, '09:40'), texto: 'Reprovada por André: meia-cana com falha no canto 2; volta para correção' },
        { em: quando(-10, '16:10'), texto: 'Marcada como corrigida por Ricardo Alves' },
        { em: quando(-9, '15:30'), texto: 'Aprovada e fechada por André' },
      ] },
    { id: 'nc2', obra_id: 'o1', codigo: 'NC-002', vistoria_id: 'vf1', item_id: 'f1-6', titulo: 'Emenda da manta com 5 cm de sobreposição',
      descricao: 'Sobreposição abaixo dos 10 cm especificados na entrada do box.', solucao: 'Aplicar faixa de reforço de 20 cm sobre a emenda.',
      severidade: 'media', responsavel: 'Hidrotec (fictícia)', status: 'corrigida', aberta_em: quando(-15, '10:40'), fechada_em: null, fotos: [],
      timeline: [
        { em: quando(-15, '10:40'), texto: 'Aberta por André' },
        { em: quando(-14, '08:15'), texto: 'Encaminhada à Hidrotec (fictícia)' },
        { em: quando(-2, '17:45'), texto: 'Marcada como corrigida por Ricardo Alves' },
      ] },
    { id: 'nc3', obra_id: 'o1', codigo: 'NC-003', vistoria_id: 'vf2', item_id: 'f2-4', titulo: 'Porcelanato 60 × 60 colado sem dupla colagem',
      descricao: 'Três peças assentadas só com argamassa na base.', solucao: 'Remover as três peças e reassentar com dupla colagem.',
      severidade: 'alta', responsavel: 'Pedra Firme (fictícia)', status: 'encaminhada', aberta_em: quando(-1, '14:35'), fechada_em: null, fotos: ['Verso da peça sem argamassa'],
      timeline: [
        { em: quando(-1, '14:35'), texto: 'Aberta por Juliana Prado' },
        { em: quando(-1, '15:00'), texto: 'Encaminhada à Pedra Firme (fictícia)' },
      ] },
    { id: 'nc4', obra_id: 'o1', codigo: 'NC-004', vistoria_id: 'vf2', item_id: 'f2-6', titulo: 'Peça oca próxima à bancada',
      descricao: 'Som cavo em uma peça no teste de percussão.', solucao: 'Trocar a peça.',
      severidade: 'baixa', responsavel: 'Pedra Firme (fictícia)', status: 'aberta', aberta_em: quando(-1, '15:20'), fechada_em: null, fotos: [],
      timeline: [{ em: quando(-1, '15:20'), texto: 'Aberta por Juliana Prado' }] },
  ]

  // Gemba Walk: os 7 tipos de desperdício, com os nomes exatos
  const observacoesGemba = [
    { id: 'gb1', obra_id: 'o1', local: 'Térreo · baia de blocos', descricao: 'Blocos descarregados longe do elevador de carga; serventes levam no carrinho por 60 m.',
      causa_raiz: 'Área de descarga definida sem olhar o caminho até o elevador.', acao: 'Mudar a baia de blocos para junto do elevador.',
      desperdicios: ['Transporte', 'Movimentação'], prazo: d(3), responsavel: 'Ricardo Alves', status: 'em_andamento', foto: 'Carrinho no trajeto' },
    { id: 'gb2', obra_id: 'o1', local: '14º pavimento', descricao: 'Equipe de alvenaria parada esperando bloco há 6 dias.',
      causa_raiz: 'Pedido de compra feito só quando o estoque zerou.', acao: 'Estoque mínimo de bloco com pedido automático ao chegar em 2.000 un.',
      desperdicios: ['Espera'], prazo: d(-1), responsavel: 'Juliana Prado', status: 'pendente', foto: null },
    { id: 'gb3', obra_id: 'o1', local: '9º · apto 92', descricao: 'Contrapiso do box refeito por falta de caimento.',
      causa_raiz: 'Sem gabarito de caimento na execução.', acao: 'Usar régua de caimento e conferir com nível antes da manta.',
      desperdicios: ['Retrabalho'], prazo: null, responsavel: 'Ricardo Alves', status: 'resolvido', foto: 'Contrapiso refeito' },
    { id: 'gb4', obra_id: 'o1', local: 'Almoxarifado', descricao: '300 sacos de argamassa AC-III comprados para pavimentos que só começam em 4 meses.',
      causa_raiz: 'Compra em lote grande para ganhar desconto, sem olhar o cronograma.', acao: 'Comprar por etapa, com entregas programadas.',
      desperdicios: ['Estoque', 'Superprodução'], prazo: d(15), responsavel: 'André', status: 'pendente', foto: 'Pilha de sacos' },
    { id: 'gb5', obra_id: 'o1', local: 'Escritório da obra', descricao: 'Cada medição é digitada duas vezes: na planilha e no sistema do cliente.',
      causa_raiz: 'Planilha própria mantida "por segurança".', acao: 'Usar só o sistema e exportar quando o cliente pedir.',
      desperdicios: ['Processo desnecessário'], prazo: d(7), responsavel: 'André', status: 'em_andamento', foto: null },
    { id: 'gb6', obra_id: 'o1', local: '23º · laje', descricao: 'Armadores sobem e descem 3 vezes por dia para buscar arame e espaçador.',
      causa_raiz: 'Material miúdo fica só no almoxarifado do térreo.', acao: 'Caixa de material miúdo em cada laje em execução.',
      desperdicios: ['Movimentação', 'Espera'], prazo: d(-4), responsavel: 'Marcos Dias', status: 'pendente', foto: 'Fila no elevador' },
    { id: 'gb7', obra_id: 'o1', local: '10º · apartamentos', descricao: 'Massa corrida aplicada antes da passagem dos cabos; paredes abertas de novo.',
      causa_raiz: 'Sequência de serviços sem checagem da elétrica.', acao: 'Liberar massa corrida só com a FVS de elétrica aprovada.',
      desperdicios: ['Retrabalho', 'Processo desnecessário'], prazo: null, responsavel: 'Juliana Prado', status: 'resolvido', foto: null },
    // Obra 2
    { id: 'gb8', obra_id: 'o2', local: 'Canteiro · central de armação', descricao: 'Vergalhões cortados sem plano de corte; sobra grande de pontas.',
      causa_raiz: 'Corte feito peça a peça.', acao: 'Fazer plano de corte por pavimento.',
      desperdicios: ['Superprodução'], prazo: d(5), responsavel: 'Juliana Prado', status: 'pendente', foto: null },
  ]

  // Gestão à Vista: planta de fundação fictícia (public/planta-exemplo.svg) com o avanço pintado.
  // A segunda obra começa sem planta, de propósito.
  const sapata = (n) => { const c = (n - 1) % 6, r = Math.floor((n - 1) / 6); return { x: 250 + c * 300, y: 250 + r * 300 } }
  const plantasVisuais = [{
    id: 'pl1', obra_id: 'o1', nome: 'Fundação — sapatas e baldrames', pavimento: 'Fundação', imagem_url: '/planta-exemplo.svg',
    largura: 2000, altura: 1400, created_by: 'u-eng', created_at: `${d(-30)}T08:00:00`,
    textos: Array.from({ length: 24 }, (_, i) => ({ s: `P${i + 1}`, x: sapata(i + 1).x, y: sapata(i + 1).y + 10 })),
  }]
  const plantaEtapas = [
    { id: 'pe-o1-1', obra_id: 'o1', nome: 'Escavado', cor: '#B07A3C', ordem: 1, ativa: true, meta: 24, unidade: 'un' },
    { id: 'pe-o1-2', obra_id: 'o1', nome: 'Forma', cor: '#E0A030', ordem: 2, ativa: true, meta: 24, unidade: 'un' },
    { id: 'pe-o1-3', obra_id: 'o1', nome: 'Armado', cor: '#3F7FB5', ordem: 3, ativa: true, meta: 24, unidade: 'un' },
    { id: 'pe-o1-4', obra_id: 'o1', nome: 'Concretado', cor: '#5B6770', ordem: 4, ativa: true, meta: 33, unidade: 'm³' },
    { id: 'pe-o2-1', obra_id: 'o2', nome: 'Escavado', cor: '#B07A3C', ordem: 1, ativa: true, meta: null, unidade: 'un' },
    { id: 'pe-o2-2', obra_id: 'o2', nome: 'Concretado', cor: '#5B6770', ordem: 2, ativa: true, meta: null, unidade: 'm³' },
  ]
  const ETAPA = Object.fromEntries(plantaEtapas.filter((e) => e.obra_id === 'o1').map((e) => [e.nome, e]))
  const plantaMarcacoes = []
  let seqPm = 0
  const marcar = (n, etapa, dias, extra = {}) => {
    const s = sapata(n)
    const anterior = [...plantaMarcacoes].reverse().find((m) => m.rotulo === `P${n}`)
    const m = {
      id: `pm${++seqPm}`, obra_id: 'o1', planta_id: 'pl1', etapa, cor: ETAPA[etapa].cor, tipo: 'ret', pontos: { x: s.x - 70, y: s.y - 70, w: 140, h: 140 },
      data: d(dias), rotulo: `P${n}`, quantidade: ETAPA[etapa].unidade === 'un' ? null : 1.4, rotacao: 0, espessura: 1,
      lote: null, nota: null, lote_cor: null, substitui: anterior?.id ?? null,
      created_by: 'u-marcos', criado_por_nome: 'Marcos Dias', created_at: `${d(dias)}T17:${String(seqPm).padStart(2, '0')}:00`, ...extra,
    }
    plantaMarcacoes.push(m)
  }
  for (let n = 1; n <= 12; n++) marcar(n, 'Escavado', n <= 6 ? -12 : n <= 10 ? -9 : 0)
  for (let n = 1; n <= 8; n++) marcar(n, 'Forma', n <= 4 ? -8 : -5)
  for (let n = 1; n <= 6; n++) marcar(n, 'Armado', n <= 3 ? -4 : -1)
  marcar(1, 'Concretado', -2, { lote: 'BT-1111', nota: 'NF 4410' })
  marcar(2, 'Concretado', -2, { lote: 'bt 2222', nota: 'NF 4411' })
  marcar(3, 'Concretado', -2, { lote: 'BT-1111', nota: 'NF 4415' })

  // MDO: funcionários de obra (FICTÍCIOS), por obra. Não são usuários do app: não fazem login.
  const funcionarios = [
    ['Antônio Ferreira', 'Pedreiro', 'Pedra Firme (fictícia)'], ['Benedito Souza', 'Pedreiro', 'Pedra Firme (fictícia)'],
    ['Cícero Ramos', 'Pedreiro', 'Pedra Firme (fictícia)'], ['Damião Costa', 'Armador', 'Equipe própria'],
    ['Edvaldo Nunes', 'Armador', 'Equipe própria'], ['Francisco Lopes', 'Carpinteiro', 'Equipe própria'],
    ['Gilmar Rocha', 'Carpinteiro', 'Equipe própria'], ['Hélio Martins', 'Servente', 'Equipe própria'],
    ['Ivan Teixeira', 'Servente', 'Equipe própria'], ['Josué Almeida', 'Encarregado', 'Equipe própria'],
  ].map(([nome, funcao, empresa], i) => ({ id: `fu${i + 1}`, obra_id: 'o1', nome, funcao, empresa, ativo: true }))
    .concat([
      ['Kleber Dantas', 'Pedreiro', 'Equipe própria'], ['Luiz Moreira', 'Armador', 'Equipe própria'], ['Mário Vieira', 'Servente', 'Equipe própria'],
    ].map(([nome, funcao, empresa], i) => ({ id: `fu2-${i + 1}`, obra_id: 'o2', nome, funcao, empresa, ativo: true })))

  return { obras, usuarios, membros, pavimentos, frentes, tarefas, diarios, planejamentoSemanal, materiais, pedidos, contratos, itensContrato, medicoes, relatorios, orcamento,
    pendencias, modelosFvs, vistoriasFvs, naoConformidades, observacoesGemba, plantasVisuais, plantaEtapas, plantaMarcacoes, funcionarios }
}
