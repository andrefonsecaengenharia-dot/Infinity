import { useState } from 'react'
import { registrarExecucao } from '../lib/dados.js'
import { hojeISO } from '../lib/datas.js'
import { pecasIguais, porFuncao, servicoDoRegistro, servicosDaPeca, validarExecucao } from '../lib/mdo.js'

// A medição de mão de obra de uma peça: escolhe o serviço (armação, concretagem ou execução),
// marca a equipe, o início, o término e se o serviço terminou. Usada na ficha da Obra 3D e na MDO.
export function MedicaoDaPeca({ elemento, modelo, nomePavimento, funcionarios, registros, aoSalvar }) {
  const servicos = servicosDaPeca(elemento)
  const [servico, setServico] = useState(servicos[0])
  const registro = registros.find((x) => servicoDoRegistro(x, elemento) === servico)
  return (
    <>
      <div className="segmentado" role="tablist" aria-label="Serviço" style={{ marginTop: 4 }}>
        {servicos.map((s) => {
          const r = registros.find((x) => servicoDoRegistro(x, elemento) === s)
          return <button key={s} role="tab" aria-selected={servico === s} onClick={() => setServico(s)}>{s}{r ? (r.concluida ? ' ✓' : ' ·') : ''}</button>
        })}
      </div>
      <FormServico key={`${servico}-${registro?.inicio ?? ''}-${registro?.fim ?? ''}-${registro?.equipe.join(',') ?? ''}-${registro?.concluida ?? ''}`}
        servico={servico} elemento={elemento} modelo={modelo} nomePavimento={nomePavimento} funcionarios={funcionarios} registro={registro} aoSalvar={aoSalvar} />
    </>
  )
}

const FEITO = { 'Armação': 'Armação concluída', 'Concretagem': 'Peça concretada', 'Execução': 'Peça concluída' }

function FormServico({ servico, elemento, modelo, nomePavimento, funcionarios, registro, aoSalvar }) {
  const iguais = pecasIguais(modelo.elementos, elemento)
  const [marcados, setMarcados] = useState(new Set(registro?.equipe ?? []))
  const [inicio, setInicio] = useState(registro?.inicio ?? hojeISO())
  const [fim, setFim] = useState(registro?.fim ?? '')
  const [concluida, setConcluida] = useState(registro?.concluida ?? false)
  const [todas, setTodas] = useState(false)
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const alternar = (id) => setMarcados((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  async function salvar() {
    const invalido = validarExecucao({ inicio, fim, concluida })
    if (invalido) return setErro(invalido)
    if (salvando) return
    setSalvando(true)
    const guids = todas ? iguais.map((e) => e.guid) : [elemento.guid]
    const r = await registrarExecucao(guids, [...marcados], { servico, inicio, fim: fim || null, concluida })
    setSalvando(false)
    if (r.erro) return setErro(r.erro)
    setErro(null)
    aoSalvar(`${servico} salva em ${guids.length} ${guids.length === 1 ? 'peça' : 'peças'}`)
  }

  return (
    <>
      {registro && <p className="sub" style={{ margin: '8px 0 0' }}>Registrado por {registro.por}.</p>}
      <div className="o3d-datas" style={{ marginTop: 10 }}>
        <label className="gv-campo">Início<input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>
        <label className="gv-campo">Término<input type="date" value={fim} min={inicio} onChange={(e) => setFim(e.target.value)} /></label>
      </div>
      <label className="marcar-linha" style={{ marginTop: 8 }}><input type="checkbox" checked={concluida} onChange={(e) => setConcluida(e.target.checked)} />{FEITO[servico]}</label>

      <p className="rotulo" style={{ margin: '18px 0 6px' }}>Equipe da {servico.toLowerCase()}</p>
      {funcionarios.length === 0 && <p className="sub">Nenhum funcionário cadastrado nesta obra.</p>}
      {porFuncao(funcionarios).map((g) => (
        <fieldset key={g.funcao} className="mdo-funcao">
          <legend>{g.funcao}</legend>
          {g.funcionarios.map((f) => (
            <label key={f.id} className="marcar-linha"><input type="checkbox" checked={marcados.has(f.id)} onChange={() => alternar(f.id)} />{f.nome}<small>{f.empresa}</small></label>
          ))}
        </fieldset>
      ))}
      {iguais.length > 1 && (
        <label className="marcar-linha" style={{ marginTop: 10 }}><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} />
          Usar o mesmo registro nas {iguais.length} peças iguais do {nomePavimento}</label>
      )}
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <p className="sub">{marcados.size} {marcados.size === 1 ? 'pessoa marcada' : 'pessoas marcadas'}. Salvar troca o registro anterior da {servico.toLowerCase()} desta peça.</p>
      <button className="btn largo" onClick={salvar} disabled={salvando}>{salvando ? 'Salvando…' : `Salvar ${servico.toLowerCase()}`}</button>
    </>
  )
}
