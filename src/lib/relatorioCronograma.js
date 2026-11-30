// O cronograma do app para fora: o arquivo XML que o MS Project abre (Arquivo → Abrir) e o
// relatório para imprimir no estilo do Project (tabela + barras do Gantt).
// Puras: sem React, sem banco, sem window.
import { esc } from './html.js'
import { diasEntre, somarDias } from './datas.js'

const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')

// Dias úteis (segunda a sexta) de início a término, contando os dois. É a duração do Project.
export function diasUteis(inicio, fim) {
  if (!inicio || !fim || fim < inicio) return 0
  let n = 0
  for (let d = inicio; d <= fim; d = somarDias(d, 1)) {
    const [a, m, dia] = d.split('-').map(Number)
    const semana = new Date(a, m - 1, dia).getDay()
    if (semana !== 0 && semana !== 6) n++
  }
  return n
}

// XML no formato do MS Project (MSPDI). As tarefas vão com as datas como estão no app
// (agendamento manual, para o Project não recalcular), o % concluído, a hierarquia (EAP),
// as predecessoras e a linha de base, quando houver.
export function cronogramaParaXml(projeto, { titulo = projeto.nome } = {}) {
  const numero = {}
  projeto.tarefas.forEach((t, i) => { numero[t.uid] = /^\d+$/.test(String(t.uid)) ? Number(t.uid) : 100000 + i })
  const hora = (d, h) => (d ? `${d}T${h}` : null)
  const linhas = projeto.tarefas.map((t, i) => {
    const inicio = t.inicio ?? projeto.inicio
    const fim = t.fim ?? t.inicio ?? projeto.inicio
    const horas = Math.max(diasUteis(inicio, fim), t.marco ? 0 : 1) * 8
    const preds = (t.predecessoras ?? []).filter((p) => numero[p] != null)
      .map((p) => `<PredecessorLink><PredecessorUID>${numero[p]}</PredecessorUID><Type>1</Type></PredecessorLink>`).join('')
    const base = t.baseInicio && t.baseFim ? `<Baseline><Number>0</Number><Start>${hora(t.baseInicio, '08:00:00')}</Start><Finish>${hora(t.baseFim, '17:00:00')}</Finish></Baseline>` : ''
    return `<Task><UID>${numero[t.uid]}</UID><ID>${i + 1}</ID><Name>${esc(t.nome)}</Name><WBS>${esc(t.estrutura)}</WBS><OutlineNumber>${esc(t.estrutura)}</OutlineNumber><OutlineLevel>${t.nivel ?? 1}</OutlineLevel>`
      + (inicio ? `<Start>${hora(inicio, '08:00:00')}</Start><Finish>${hora(fim, '17:00:00')}</Finish>` : '')
      + `<Duration>PT${horas}H0M0S</Duration><DurationFormat>7</DurationFormat><Manual>1</Manual>`
      + `<PercentComplete>${Math.round(t.pct ?? 0)}</PercentComplete><Summary>${t.resumo ? 1 : 0}</Summary><Milestone>${t.marco ? 1 : 0}</Milestone>${preds}${base}</Task>`
  })
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project">
<Name>${esc(titulo)}.xml</Name><Title>${esc(titulo)}</Title><ScheduleFromStart>1</ScheduleFromStart>${projeto.inicio ? `<StartDate>${hora(projeto.inicio, '08:00:00')}</StartDate>` : ''}${projeto.fim ? `<FinishDate>${hora(projeto.fim, '17:00:00')}</FinishDate>` : ''}<MinutesPerDay>480</MinutesPerDay><MinutesPerWeek>2400</MinutesPerWeek><DaysPerMonth>20</DaysPerMonth>
<Tasks>
<Task><UID>0</UID><ID>0</ID><Name>${esc(titulo)}</Name><OutlineNumber>0</OutlineNumber><OutlineLevel>0</OutlineLevel><Summary>1</Summary></Task>
${linhas.join('\n')}
</Tasks>
</Project>
`
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

// Relatório do cronograma no estilo do Project: Id, Nome (recuado pela EAP), Duração (dias úteis),
// Início, Término, % concluído e, se vier, % executado no 3D; ao lado, as barras do Gantt com
// os meses e a linha de hoje. executado: { uid: % } (opcional). Papel A4 deitado.
export function htmlCronogramaGantt({ obra, projeto, hoje, geradoEm, executado = null }) {
  const ini = projeto.inicio
  const fim = projeto.fim
  const total = ini && fim ? Math.max(diasEntre(ini, fim) + 1, 1) : 1
  const pos = (d) => (ini ? Math.max(0, Math.min(100, (diasEntre(ini, d) / total) * 100)) : 0)
  const meses = []
  if (ini && fim) {
    let [a, m] = ini.split('-').map(Number)
    for (let i = 0; i < 60; i++) {
      const d = `${a}-${String(m).padStart(2, '0')}-01`
      if (d > fim) break
      meses.push({ esquerda: pos(d < ini ? ini : d), nome: `${MESES[m - 1]}/${String(a).slice(2)}` })
      m++
      if (m > 12) { m = 1; a++ }
    }
  }
  const linhaHoje = hoje && ini && hoje >= ini && hoje <= fim ? `<i class="hoje" style="left:${pos(hoje).toFixed(2)}%"></i>` : ''
  const linhas = projeto.tarefas.map((t, i) => {
    const temData = t.inicio && t.fim
    const esquerda = temData ? pos(t.inicio) : 0
    const largura = temData ? Math.max(((diasEntre(t.inicio, t.fim) + 1) / total) * 100, 0.6) : 0
    const barra = !temData ? '' : t.marco
      ? `<i class="marco" style="left:${esquerda.toFixed(2)}%"></i>`
      : `<i class="barra${t.resumo ? ' resumo' : ''}" style="left:${esquerda.toFixed(2)}%;width:${largura.toFixed(2)}%"><b style="width:${Math.round(t.pct ?? 0)}%"></b></i>`
    const exe = executado && executado[t.uid] != null ? `${String(executado[t.uid]).replace('.', ',')}%` : '—'
    return `<tr class="${t.resumo ? 'res' : ''}"><td class="n">${i + 1}</td><td style="padding-left:${6 + ((t.nivel ?? 1) - 1) * 14}px">${esc(t.nome)}</td>
<td class="n">${temData ? `${diasUteis(t.inicio, t.fim)} d` : '—'}</td><td class="n">${dataBr(t.inicio)}</td><td class="n">${dataBr(t.fim)}</td><td class="n">${Math.round(t.pct ?? 0)}%</td>${executado ? `<td class="n">${exe}</td>` : ''}
<td class="gantt">${barra}${linhaHoje}</td></tr>`
  }).join('\n')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Cronograma - ${esc(obra)}</title>
<style>
@page { size: A4 landscape; margin: 10mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 10px/1.3 Arial, Helvetica, sans-serif; color: #111; margin: 0; }
header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #0B3D1E; padding-bottom: 6px; margin-bottom: 8px; }
h1 { font-size: 16px; margin: 0; }
.marca { font-size: 12px; letter-spacing: .3em; font-weight: bold; color: #0B3D1E; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
th { background: #0B3D1E; color: #fff; text-align: left; padding: 4px 5px; font-size: 9px; text-transform: uppercase; }
td { border-bottom: 1px solid #ddd; padding: 3px 5px; vertical-align: middle; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
tr.res td { font-weight: bold; background: #F2F5F3; }
tr { break-inside: avoid; }
.n { text-align: right; }
.gantt { position: relative; height: 18px; padding: 0; }
.meses { position: relative; height: 14px; }
.meses span { position: absolute; top: 0; font-size: 8px; color: #fff; border-left: 1px solid rgba(255,255,255,.5); padding-left: 2px; }
.barra { position: absolute; top: 4px; height: 10px; background: #8FB9A0; border-radius: 2px; overflow: hidden; }
.barra.resumo { background: #0B3D1E; height: 6px; top: 6px; }
.barra b { display: block; height: 100%; background: #1F7A44; }
.barra.resumo b { background: #0B3D1E; }
.marco { position: absolute; top: 4px; width: 9px; height: 9px; background: #111; transform: rotate(45deg); }
.hoje { position: absolute; top: 0; bottom: 0; width: 0; border-left: 1px dashed #D33; }
footer { margin-top: 10px; font-size: 8px; color: #555; }
</style></head><body>
<header><div><div class="marca">∞ INFINITY</div><h1>${/^cronograma/i.test(projeto.nome) ? esc(projeto.nome) : `Cronograma · ${esc(projeto.nome)}`}</h1></div>
<div style="text-align:right">${esc(obra)}<br>${dataBr(ini)} a ${dataBr(fim)} · ${projeto.tarefas.length} tarefas</div></header>
<table><thead><tr><th style="width:4%">Id</th><th style="width:24%">Nome da tarefa</th><th style="width:6%">Duração</th><th style="width:7%">Início</th><th style="width:7%">Término</th><th style="width:5%">% concl.</th>${executado ? '<th style="width:6%">% exec. 3D</th>' : ''}
<th><div class="meses">${meses.map((x) => `<span style="left:${x.esquerda.toFixed(2)}%">${x.nome}</span>`).join('')}</div></th></tr></thead>
<tbody>${linhas}</tbody></table>
<footer>Gerado pelo Infinity em ${esc(geradoEm)}. Duração em dias úteis. Barra escura = parte concluída; linha vermelha = hoje (${dataBr(hoje)}).${executado ? ' % exec. 3D = peças da tarefa com término marcado no 3D, pelo custo.' : ''}</footer>
</body></html>`
}
