// Relatório de controle tecnológico de um elemento: imagem 3D, dados da peça, tempo da
// concretagem, cada caminhão (chegada, saída, slump) e os corpos de prova por idade (CP1, CP2,
// resultado), com a equipe que concretou.
import { esc, FOTO_VALIDA } from './html.js'
import { horasDeExecucao } from './acompanhamentoObra.js'
import { dataDoRompimento, IDADES_CP, resultadoDaIdade, situacaoDoCP, tempoNaObra } from './qualidadeConcreto.js'

const num = (n, casas) => (n == null ? '—' : n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }))
const dataBr = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')
const NOME_SITUACAO = { rompido: 'Rompido', vencido: 'Vencido', hoje: 'Romper hoje', aguardando: 'Aguardando' }

// Janela da concretagem pelos caminhões: da primeira chegada à última saída (podem ser dias diferentes).
export function janelaDosCaminhoes(caminhoes) {
  const comHora = (caminhoes ?? []).filter((c) => c.data && c.chegada)
  if (comHora.length === 0) return null
  const inicio = comHora.map((c) => `${c.data} ${c.chegada}`).sort()[0]
  const fins = comHora.filter((c) => c.saida).map((c) => `${c.data} ${c.saida}`).sort()
  const fim = fins.at(-1) ?? null
  const horas = fim ? horasDeExecucao({ inicio: inicio.slice(0, 10), horaInicio: inicio.slice(11), fim: fim.slice(0, 10), horaFim: fim.slice(11) }) : null
  return { inicio, fim, horas: horas != null && horas >= 0 ? horas : null }
}

// peca: { tipo, nome, andar, volumeIfc (volume de projeto: digitado ou IFC) }; execucao: registro do Acompanhamento (ou null);
// equipe: [{ nome, funcao }]; foto: data URL JPEG/PNG da peça no 3D (outra coisa é ignorada).
export function htmlControleTecnologico({ obra, peca, foto = null, caminhoes, execucao = null, equipe = [], hoje, geradoEm }) {
  const lista = [...caminhoes].sort((a, b) => `${a.data} ${a.chegada}`.localeCompare(`${b.data} ${b.chegada}`))
  const janela = janelaDosCaminhoes(lista)
  const horasMarcadas = execucao ? horasDeExecucao(execucao) : null
  const quando = (s) => (s ? `${dataBr(s.slice(0, 10))} ${s.slice(11)}` : '—')
  const blocoCaminhao = (c, i) => {
    const porIdade = Object.fromEntries(c.rompimentos.map((r) => [r.idade, r]))
    const linhasCp = IDADES_CP.map((idade) => {
      const mpa = porIdade[idade]?.mpa ?? [null, null]
      const res = resultadoDaIdade(mpa)
      const sit = situacaoDoCP({ dataConcretagem: c.data, idade, mpa: res, hoje })
      return `<tr><td>${idade} dias</td><td class="n">${dataBr(dataDoRompimento(c.data, idade))}</td><td class="n">${num(mpa[0], 1)}</td><td class="n">${num(mpa[1], 1)}</td><td class="n"><b>${num(res, 1)}</b></td><td class="s-${sit}">${NOME_SITUACAO[sit]}</td></tr>`
    }).join('')
    return `<section class="caminhao"><h3>Caminhão ${i + 1} · ${dataBr(c.data)}</h3>
<p>Chegada <b>${esc(c.chegada)}</b> · Saída <b>${esc(c.saida ?? '—')}</b>${tempoNaObra(c.chegada, c.saida) ? ` · Tempo na obra <b>${tempoNaObra(c.chegada, c.saida)}</b>` : ''} · Slump <b>${num(c.slump, 1)} cm</b></p>
<table><thead><tr><th>Idade</th><th class="n">Rompimento</th><th class="n">CP1 (MPa)</th><th class="n">CP2 (MPa)</th><th class="n">Resultado (MPa)</th><th>Situação</th></tr></thead><tbody>${linhasCp}</tbody></table></section>`
  }
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Controle tecnológico - ${esc(peca.tipo)} ${esc(peca.nome)} - ${esc(obra)}</title>
<style>
@page { size: A4; margin: 14mm; }
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font: 12px/1.4 Arial, Helvetica, sans-serif; color: #111; margin: 0; }
header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 3px solid #0B3D1E; padding-bottom: 6px; }
h1 { font-size: 18px; margin: 0; }
h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .06em; color: #0B3D1E; margin: 16px 0 6px; }
h3 { font-size: 13px; margin: 0 0 4px; }
.marca { font-size: 13px; letter-spacing: .3em; font-weight: bold; color: #0B3D1E; }
.topo { display: flex; gap: 16px; margin-top: 12px; align-items: flex-start; }
.topo img { width: 46%; max-height: 260px; object-fit: contain; border: 1px solid #ccc; border-radius: 6px; background: #f4f6f5; }
.dados { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 8px 14px; }
.dados div b { display: block; font-size: 14px; }
table { width: 100%; border-collapse: collapse; }
th { background: #0B3D1E; color: #fff; text-align: left; padding: 4px 6px; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; }
td { border-bottom: 1px solid #ccc; padding: 4px 6px; }
.n { text-align: right; white-space: nowrap; }
.caminhao { margin-top: 10px; padding: 8px 10px; border: 1px solid #ccc; border-radius: 6px; break-inside: avoid; }
.caminhao p { margin: 0 0 6px; }
.s-rompido { color: #1F7A3E; font-weight: bold; } .s-vencido { color: #C0392B; font-weight: bold; } .s-hoje { color: #B26A00; font-weight: bold; } .s-aguardando { color: #555; }
.vazio { padding: 14px; text-align: center; color: #555; border: 1px dashed #aaa; }
.assinaturas { display: flex; gap: 60px; margin-top: 36px; }
.assinaturas div { flex: 1; border-top: 1px solid #111; padding-top: 4px; text-align: center; }
footer { margin-top: 16px; font-size: 9px; color: #555; }
</style></head><body>
<header><div><div class="marca">INFINITY</div><h1>Controle tecnológico do concreto</h1></div><div>${esc(obra)}</div></header>
<div class="topo">
${foto && FOTO_VALIDA.test(foto) ? `<img src="${foto}" alt="${esc(peca.tipo)} ${esc(peca.nome)} no modelo 3D">` : ''}
<div class="dados">
<div>Elemento<b>${esc(peca.tipo)} · ${esc(peca.nome)}</b></div><div>Andar<b>${esc(peca.andar)}</b></div>
<div>Volume de projeto<b>${num(peca.volumeIfc, 3)} m³</b></div><div>Concreto solicitado<b>${num(execucao?.m3Solicitado ?? null, 3)} m³</b></div>
<div>Concreto lançado<b>${num(execucao?.m3 ?? null, 3)} m³</b></div>
<div>Caminhões<b>${lista.length}</b></div><div>Aço<b>${execucao?.aco != null ? `${num(execucao.aco, 1)} kg` : '—'}</b></div>
<div>Concretagem (caminhões)<b>${janela ? `${quando(janela.inicio)} a ${quando(janela.fim)}` : '—'}</b>${janela?.horas != null ? `<small>${num(janela.horas, 1)} h</small>` : ''}</div>
<div>Execução (acompanhamento)<b>${execucao ? `${dataBr(execucao.inicio)}${execucao.horaInicio ? ` ${esc(execucao.horaInicio)}` : ''} a ${dataBr(execucao.fim)}${execucao.horaFim ? ` ${esc(execucao.horaFim)}` : ''}` : '—'}</b>${horasMarcadas != null ? `<small>${num(horasMarcadas, 1)} h</small>` : ''}</div>
</div></div>
<h2>Equipe que concretou</h2>
${equipe.length ? `<table><thead><tr><th>Nome</th><th>Função</th></tr></thead><tbody>${equipe.map((p) => `<tr><td>${esc(p.nome)}</td><td>${esc(p.funcao)}</td></tr>`).join('')}</tbody></table>` : '<p class="vazio">Sem equipe registrada na Medição (Concretagem) deste elemento.</p>'}
<h2>Caminhões e corpos de prova</h2>
${lista.length ? lista.map(blocoCaminhao).join('\n') : '<p class="vazio">Nenhum caminhão registrado neste elemento.</p>'}
<div class="assinaturas"><div>Engenheiro responsável</div><div>Laboratório / tecnologista</div></div>
<footer>Gerado em ${esc(geradoEm)} pelo Infinity 4D-5D. Resultado da idade = maior valor entre os dois corpos de prova. Situação na data de ${dataBr(hoje)}.</footer>
</body></html>`
}
