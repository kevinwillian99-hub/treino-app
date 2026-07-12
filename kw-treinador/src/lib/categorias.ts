export const categoriasExercicio = [
  'Abdômen',
  'Aeróbico',
  'Alongamento',
  'Bíceps',
  'Core',
  'Dorsal',
  'Funcional',
  'Glúteo',
  'Isquiotibiais',
  'Liberação Miofascial',
  'Mobilidade',
  'Deltoides',
  'Panturrilha',
  'Peito',
  'Quadríceps',
  'Respiratório',
  'Tríceps',
]

// Tipos de exercício para o filtro da Biblioteca (estilo lista suspensa).
// Cada categoria de grupo muscular pertence ao tipo "Resistidos".
export const tiposExercicio = [
  'Resistidos',
  'Alongamento',
  'Liberação Miofascial',
  'Mobilidade',
  'Respiratório/Core',
  'Funcional',
  'Aeróbico',
]

const categoriasResistidos = [
  'Abdômen',
  'Bíceps',
  'Dorsal',
  'Glúteo',
  'Isquiotibiais',
  'Deltoides',
  'Panturrilha',
  'Peito',
  'Quadríceps',
  'Tríceps',
]

export function tipoDaCategoria(categoria: string): string {
  if (categoriasResistidos.includes(categoria)) return 'Resistidos'
  if (categoria === 'Core' || categoria === 'Respiratório') return 'Respiratório/Core'
  return categoria
}
