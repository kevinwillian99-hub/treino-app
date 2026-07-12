export interface Exercicio {
  id: string
  nome: string
  categoria: string
  video_url?: string | null
  observacoes?: string | null
  desvios_posturais?: string | null
}

export interface PlanoTreino {
  id: string
  aluno_id: string
  nome: string
  objetivo?: string | null
  fase?: string | null
  data_inicio?: string | null
  data_fim?: string | null
  created_at: string
}

export interface Treino {
  id: string
  aluno_id: string
  plano_id?: string | null
  nome: string
  observacoes?: string | null
  created_at: string
}

export interface TreinoExercicio {
  id: string
  treino_id: string
  exercicio_id: string | null
  ordem: number
  series?: string | null
  repeticoes?: string | null
  carga?: string | null
  rir?: string | null
  descanso?: string | null
  tempo_execucao?: string | null
  metodo?: string | null
  tempo_total?: string | null
  frequencia_cardiaca?: string | null
  observacoes?: string | null
  tecnicas_avancadas?: string | null
  grupo_id?: string | null
  concluido?: boolean
  exercicio?: Exercicio
}
