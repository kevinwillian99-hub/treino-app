const LABELS = ['Normal', 'Dorso Plano', 'Sway Back', 'Cifótico-Lordótico', 'Hiperlordótico']

interface PadraoPosturalPanelProps {
  /** Nome do padrão identificado, ex: "Sway Back". null/undefined = Normal. */
  padraoIdentificado: string | null | undefined
}

export function PadraoPosturalPanel({ padraoIdentificado }: PadraoPosturalPanelProps) {
  const nome = padraoIdentificado && LABELS.includes(padraoIdentificado) ? padraoIdentificado : 'Normal'

  return (
    <div className="rounded-2xl border border-gold/20 bg-gradient-to-br from-gold/[0.07] via-graphite-400 to-graphite-400 p-5">
      <span className="text-[10px] font-bold uppercase tracking-wide text-white/40">
        Padrão Postural Identificado
      </span>
      <p className="mt-2 text-2xl font-bold leading-tight text-gold">{nome}</p>
    </div>
  )
}
