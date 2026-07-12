import { RefreshCw, X } from 'lucide-react'
import { useState } from 'react'
import { useVersaoApp } from '@/hooks/useVersaoApp'

export function AvisoNovaVersao() {
  const { novaVersaoDisponivel, atualizarAgora } = useVersaoApp()
  const [dispensado, setDispensado] = useState(false)

  if (!novaVersaoDisponivel || dispensado) return null

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4 pt-4">
      <div className="pointer-events-auto flex items-center gap-3 rounded-full border border-gold/30 bg-graphite-500/95 px-4 py-2.5 shadow-2xl backdrop-blur">
        <RefreshCw className="h-4 w-4 flex-shrink-0 text-gold" />
        <p className="text-xs font-medium text-white/80">Uma nova versão está disponível.</p>
        <button
          onClick={atualizarAgora}
          className="flex-shrink-0 rounded-full bg-gold px-3 py-1 text-xs font-bold text-graphite-500"
        >
          Atualizar
        </button>
        <button
          onClick={() => setDispensado(true)}
          className="flex-shrink-0 text-white/30 hover:text-white"
          aria-label="Dispensar"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}
