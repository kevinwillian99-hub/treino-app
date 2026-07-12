import { useState } from 'react'
import { Calendar } from 'lucide-react'
import { OPCOES_PERIODO, calcularPeriodo, type Periodo, type PeriodoTipo } from '@/lib/periodoFiltro'

export function PeriodoFiltroBar({ periodo, onChange }: { periodo: Periodo; onChange: (p: Periodo) => void }) {
  const [personalizadoAberto, setPersonalizadoAberto] = useState(false)
  const [inicioTmp, setInicioTmp] = useState(periodo.inicio)
  const [fimTmp, setFimTmp] = useState(periodo.fim)

  function selecionar(tipo: PeriodoTipo) {
    if (tipo === 'personalizado') {
      setPersonalizadoAberto(true)
      return
    }
    setPersonalizadoAberto(false)
    onChange(calcularPeriodo(tipo))
  }

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {OPCOES_PERIODO.map((op) => (
          <button
            key={op.tipo}
            onClick={() => selecionar(op.tipo)}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
              periodo.tipo === op.tipo
                ? 'border-gold bg-gold/10 text-gold'
                : 'border-graphite-100 text-white/50 hover:text-white'
            }`}
          >
            {op.label}
          </button>
        ))}
      </div>
      {personalizadoAberto && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-graphite-100 bg-graphite-400 p-3">
          <div>
            <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-white/40">De</label>
            <input
              type="date"
              value={inicioTmp}
              onChange={(e) => setInicioTmp(e.target.value)}
              className="rounded-lg border border-graphite-100 bg-graphite-300 px-2.5 py-1.5 text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-white/40">Até</label>
            <input
              type="date"
              value={fimTmp}
              onChange={(e) => setFimTmp(e.target.value)}
              className="rounded-lg border border-graphite-100 bg-graphite-300 px-2.5 py-1.5 text-xs text-white"
            />
          </div>
          <button
            onClick={() => onChange(calcularPeriodo('personalizado', { inicio: inicioTmp, fim: fimTmp }))}
            className="flex items-center gap-1.5 rounded-lg bg-gold px-3 py-1.5 text-xs font-bold text-graphite-500"
          >
            <Calendar className="h-3.5 w-3.5" />
            Aplicar
          </button>
        </div>
      )}
    </div>
  )
}
