import { useEffect, useState } from 'react'
import { Droplet } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Card } from '@/components/ui/Card'

const DIAS_ABREV = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

export function AguaResumoTreinador({ alunoId }: { alunoId: string }) {
  const [dias, setDias] = useState<{ data: string; ml: number }[]>([])
  const [metaMl, setMetaMl] = useState(2000)
  const [carregado, setCarregado] = useState(false)

  useEffect(() => {
    async function carregar() {
      const seteDiasAtras = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      const [{ data: avaliacao }, { data: registros }] = await Promise.all([
        supabase
          .from('avaliacoes')
          .select('peso')
          .eq('aluno_id', alunoId)
          .order('data', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('agua_registros')
          .select('data, ml_consumidos')
          .eq('aluno_id', alunoId)
          .gte('data', seteDiasAtras)
          .order('data', { ascending: true }),
      ])
      if (avaliacao?.peso) setMetaMl(Math.round(avaliacao.peso * 35))

      const mapa = new Map((registros ?? []).map((r) => [r.data, r.ml_consumidos]))
      const ultimos7: { data: string; ml: number }[] = []
      for (let i = 6; i >= 0; i--) {
        const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
        ultimos7.push({ data: d, ml: mapa.get(d) ?? 0 })
      }
      setDias(ultimos7)
      setCarregado(true)
    }
    carregar()
  }, [alunoId])

  if (!carregado) return null

  const mediaMl = Math.round(dias.reduce((soma, d) => soma + d.ml, 0) / dias.length)
  const semRegistro = dias.every((d) => d.ml === 0)

  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <Droplet className="h-4 w-4 text-sky-400" /> Hidratação (últimos 7 dias)
        </p>
        {semRegistro ? (
          <p className="text-xs text-amber-400">Sem registros</p>
        ) : (
          <p className="text-xs text-white/40">
            Média: <span className="font-semibold text-white">{(mediaMl / 1000).toFixed(1)}L</span>
          </p>
        )}
      </div>
      <div className="flex items-end justify-between gap-1.5">
        {dias.map((d, i) => {
          const pct = Math.min(100, Math.round((d.ml / metaMl) * 100))
          const diaSemana = DIAS_ABREV[new Date(d.data + 'T00:00:00').getDay()]
          return (
            <div key={d.data} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex h-16 w-full items-end overflow-hidden rounded-md bg-graphite-300">
                <div
                  className="w-full rounded-md bg-sky-400/70"
                  style={{ height: `${pct}%` }}
                  title={`${d.ml}ml`}
                />
              </div>
              <span className="text-[9px] text-white/30">{diaSemana}</span>
            </div>
          )
        })}
      </div>
    </Card>
  )
}
