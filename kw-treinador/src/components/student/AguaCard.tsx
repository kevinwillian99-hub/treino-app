import { useEffect, useState } from 'react'
import { Droplet, Minus, Plus } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Card } from '@/components/ui/Card'

const ML_POR_TOQUE = 250
const META_PADRAO_ML = 2000

export function AguaCard({ alunoId }: { alunoId: string }) {
  const [metaMl, setMetaMl] = useState(META_PADRAO_ML)
  const [consumidoMl, setConsumidoMl] = useState(0)
  const [carregado, setCarregado] = useState(false)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    async function carregar() {
      const hoje = new Date().toISOString().slice(0, 10)
      const [{ data: avaliacao }, { data: registro }] = await Promise.all([
        supabase
          .from('avaliacoes')
          .select('peso')
          .eq('aluno_id', alunoId)
          .order('data', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase.from('agua_registros').select('ml_consumidos').eq('aluno_id', alunoId).eq('data', hoje).maybeSingle(),
      ])
      if (avaliacao?.peso) setMetaMl(Math.round(avaliacao.peso * 35))
      setConsumidoMl(registro?.ml_consumidos ?? 0)
      setCarregado(true)
    }
    carregar()
  }, [alunoId])

  async function ajustar(delta: number) {
    const novoValor = Math.max(0, consumidoMl + delta)
    setConsumidoMl(novoValor)
    setSalvando(true)
    const hoje = new Date().toISOString().slice(0, 10)
    await supabase
      .from('agua_registros')
      .upsert({ aluno_id: alunoId, data: hoje, ml_consumidos: novoValor }, { onConflict: 'aluno_id,data' })
    setSalvando(false)
  }

  if (!carregado) return null

  const pct = Math.min(100, Math.round((consumidoMl / metaMl) * 100))
  const litros = (consumidoMl / 1000).toFixed(1).replace('.', ',')
  const metaLitros = (metaMl / 1000).toFixed(1).replace('.', ',')

  return (
    <Card className="flex items-center gap-4">
      <div className="relative flex h-14 w-14 flex-shrink-0 items-center justify-center">
        <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56">
          <circle cx="28" cy="28" r="24" fill="none" stroke="currentColor" strokeWidth="4" className="text-graphite-300" />
          <circle
            cx="28"
            cy="28"
            r="24"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${2 * Math.PI * 24}`}
            strokeDashoffset={`${2 * Math.PI * 24 * (1 - pct / 100)}`}
          />
        </svg>
        <Droplet className="absolute h-5 w-5 text-sky-400" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium uppercase tracking-wide text-white/40">Água hoje</p>
        <p className="text-lg font-bold">
          {litros}L <span className="text-xs font-normal text-white/40">/ {metaLitros}L</span>
        </p>
      </div>
      <div className="flex flex-shrink-0 items-center gap-1.5">
        <button
          onClick={() => ajustar(-ML_POR_TOQUE)}
          disabled={salvando || consumidoMl === 0}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-graphite-100 text-white/40 hover:text-white disabled:opacity-30"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => ajustar(ML_POR_TOQUE)}
          disabled={salvando}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-400/15 text-sky-400 hover:bg-sky-400/25"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </Card>
  )
}
