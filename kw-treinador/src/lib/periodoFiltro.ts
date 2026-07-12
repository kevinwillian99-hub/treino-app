export type PeriodoTipo = 'hoje' | '7dias' | '30dias' | 'mes' | 'ano' | 'personalizado'

export interface Periodo {
  tipo: PeriodoTipo
  inicio: string // ISO date (yyyy-mm-dd)
  fim: string // ISO date (yyyy-mm-dd)
  label: string
}

export const OPCOES_PERIODO: { tipo: PeriodoTipo; label: string }[] = [
  { tipo: 'hoje', label: 'Hoje' },
  { tipo: '7dias', label: 'Últimos 7 dias' },
  { tipo: '30dias', label: 'Últimos 30 dias' },
  { tipo: 'mes', label: 'Este mês' },
  { tipo: 'ano', label: 'Este ano' },
  { tipo: 'personalizado', label: 'Período personalizado' },
]

function fmt(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function calcularPeriodo(tipo: PeriodoTipo, personalizado?: { inicio: string; fim: string }): Periodo {
  const hoje = new Date()
  const fimPadrao = fmt(hoje)

  switch (tipo) {
    case 'hoje':
      return { tipo, inicio: fimPadrao, fim: fimPadrao, label: 'Hoje' }
    case '7dias': {
      const inicio = new Date(hoje)
      inicio.setDate(inicio.getDate() - 6)
      return { tipo, inicio: fmt(inicio), fim: fimPadrao, label: 'Últimos 7 dias' }
    }
    case '30dias': {
      const inicio = new Date(hoje)
      inicio.setDate(inicio.getDate() - 29)
      return { tipo, inicio: fmt(inicio), fim: fimPadrao, label: 'Últimos 30 dias' }
    }
    case 'mes': {
      const inicio = new Date(hoje.getFullYear(), hoje.getMonth(), 1)
      return { tipo, inicio: fmt(inicio), fim: fimPadrao, label: 'Este mês' }
    }
    case 'ano': {
      const inicio = new Date(hoje.getFullYear(), 0, 1)
      return { tipo, inicio: fmt(inicio), fim: fimPadrao, label: 'Este ano' }
    }
    case 'personalizado':
      return {
        tipo,
        inicio: personalizado?.inicio ?? fimPadrao,
        fim: personalizado?.fim ?? fimPadrao,
        label: 'Período personalizado',
      }
  }
}
