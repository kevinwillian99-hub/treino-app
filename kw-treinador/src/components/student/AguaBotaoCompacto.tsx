import { useEffect, useState } from 'react'
import { Droplet, Minus, Plus, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'

const ML_POR_TOQUE = 250
const META_PADRAO_ML = 2000

export function AguaBotaoCompacto({ alunoId }: { alunoId: string }) {
  const [metaMl, setMetaMl] = useState(META_PADRAO_ML)
  const [consumidoMl, setConsumidoMl] = useState(0)
  const [carregado, setCarregado] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [modalAberto, setModalAberto] = useState(false)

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

  const [erro, setErro] = useState<string | null>(null)

  async function ajustar(delta: number) {
    const valorAnterior = consumidoMl
    const novoValor = Math.max(0, consumidoMl + delta)
    setConsumidoMl(novoValor)
    setSalvando(true)
    setErro(null)
    const hoje = new Date().toISOString().slice(0, 10)
    const { error } = await supabase
      .from('agua_registros')
      .upsert({ aluno_id: alunoId, data: hoje, ml_consumidos: novoValor }, { onConflict: 'aluno_id,data' })
    setSalvando(false)
    if (error) {
      setConsumidoMl(valorAnterior)
      setErro(error.message)
    }
  }

  if (!carregado) return null

  const pct = Math.min(100, Math.round((consumidoMl / metaMl) * 100))
  const litros = (consumidoMl / 1000).toFixed(1).replace('.', ',')
  const metaLitros = (metaMl / 1000).toFixed(1).replace('.', ',')

  return (
    <>
      <button
        onClick={() => setModalAberto(true)}
        className="relative flex h-11 w-11 flex-shrink-0 items-center justify-center"
        aria-label="Controle de água"
      >
        <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44">
          <circle cx="22" cy="22" r="18.5" fill="none" stroke="currentColor" strokeWidth="3.5" className="text-graphite-300" />
          <circle
            cx="22"
            cy="22"
            r="18.5"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${2 * Math.PI * 18.5}`}
            strokeDashoffset={`${2 * Math.PI * 18.5 * (1 - pct / 100)}`}
          />
        </svg>
        <Droplet className="absolute h-4 w-4 text-sky-400" />
      </button>

      {modalAberto && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
          onClick={() => setModalAberto(false)}
        >
          <div
            className="w-full max-w-sm rounded-t-3xl border-t border-graphite-100 bg-graphite-400 p-6 text-center sm:rounded-2xl sm:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex justify-end">
              <button onClick={() => setModalAberto(false)} className="text-white/40 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112">
                <circle cx="56" cy="56" r="48" fill="none" stroke="currentColor" strokeWidth="7" className="text-graphite-300" />
                <circle
                  cx="56"
                  cy="56"
                  r="48"
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 48}`}
                  strokeDashoffset={`${2 * Math.PI * 48 * (1 - pct / 100)}`}
                />
              </svg>
              <Droplet className="absolute h-9 w-9 text-sky-400" />
            </div>

            <p className="mt-4 text-xs font-medium uppercase tracking-wide text-white/40">Água hoje</p>
            <p className="text-2xl font-bold">
              {litros}L <span className="text-sm font-normal text-white/40">/ {metaLitros}L</span>
            </p>

            <div className="mt-5 flex items-center justify-center gap-4">
              <button
                onClick={() => ajustar(-ML_POR_TOQUE)}
                disabled={salvando || consumidoMl === 0}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-graphite-100 text-white/40 hover:text-white disabled:opacity-30"
              >
                <Minus className="h-5 w-5" />
              </button>
              <button
                onClick={() => ajustar(ML_POR_TOQUE)}
                disabled={salvando}
                className="flex h-14 w-14 items-center justify-center rounded-full bg-sky-400/15 text-sky-400 hover:bg-sky-400/25"
              >
                <Plus className="h-6 w-6" />
              </button>
            </div>
            <p className="mt-3 text-[11px] text-white/30">Cada toque adiciona 250ml</p>
            {erro && (
              <p className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-[11px] text-red-400">
                Não foi possível salvar: {erro}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  )
}
