export const opcoesPostural = {
  cabecaProtrusao: ['NDN', 'Protusa'],
  cabecaInclinacao: ['NDN', 'Inclinada para Direita', 'Inclinada para Esquerda'],
  cabecaRotacao: ['NDN', 'Rot. para Direita', 'Rot. para Esquerda'],

  ombroPosicao: ['NDN', 'Slide'],
  ombroRotacao: ['NDN', 'Rot. Interna', 'Rot. Externa'],
  ombroProtusao: ['NDN', 'Protuso'],

  cinturaTilt: ['NDN', 'Tilt'],
  cinturaAlada: ['NDN', 'Alada'],
  cinturaElevacao: ['NDN', 'Elevada', 'Deprimida'],
  cinturaRotacao: ['NDN', 'Rot. Superior', 'Rot. Inferior'],
  cinturaAbducao: ['NDN', 'Abduzida', 'Aduzida'],

  colunaCervical: ['NDN', 'Hiperlordose Cervical', 'Retificação Cervical'],
  colunaToracica: [
    'NDN',
    'Hipercifose Torácica Superior',
    'Hipercifose Torácica Inferior',
    'Hipercifose Torácica Longa',
    'Hipercifose Torácica',
    'Retificação Torácica',
  ],
  colunaLombar: ['NDN', 'Hiperlordose Lombar', 'Hiperlordose Compensatória', 'Retificação Lombar'],
  colunaDesvio: ['NDN', 'Escoliose em C Leve', 'Escoliose em C Severa', 'Escoliose em S', 'Escoliose em S Severa'],

  pelveVertical: ['NDN', 'Incl. Para Baixo', 'Incl. Para Cima'],
  pelveAnteroPosterior: ['NDN', 'Inclinação Anterior da Pelve', 'Inclinação Posterior da Pelve'],
  pelveRotacao: ['NDN', 'Rot. Horária', 'Rot. Antehorária'],

  quadrilFlexao: ['NDN', 'Em Flexão', 'Em Extensão'],
  quadrilRotacao: ['NDN', 'Rot. Interna', 'Rot. Externa'],
  quadrilAbducao: ['NDN', 'Em Abdução', 'Em Adução'],

  joelhoFlexao: ['NDN', 'Flexão', 'Hiperextensão'],
  joelhoAlinhamento: ['NDN', 'Valgo', 'Varo'],

  peApoio: ['NDN', 'Supinado', 'Pronado'],
}

export interface AvaliacaoPostural {
  cabeca: { protrusao: string; inclinacao: string; rotacao: string }
  ombros: {
    esquerdo: { posicao: string; rotacao: string; protusao: string }
    direito: { posicao: string; rotacao: string; protusao: string }
  }
  cinturaEscapular: {
    esquerda: { tilt: string; alada: string; elevacao: string; rotacao: string; abducao: string }
    direita: { tilt: string; alada: string; elevacao: string; rotacao: string; abducao: string }
  }
  coluna: { cervical: string; toracica: string; lombar: string; desvio: string }
  pelve: {
    esquerda: { vertical: string; anteroPosterior: string; rotacao: string }
    direita: { vertical: string; anteroPosterior: string; rotacao: string }
  }
  quadril: {
    esquerdo: { flexao: string; rotacao: string; abducao: string }
    direito: { flexao: string; rotacao: string; abducao: string }
  }
  joelhos: {
    esquerdo: { flexao: string; alinhamento: string }
    direito: { flexao: string; alinhamento: string }
  }
  pes: { esquerdo: string; direito: string }
}

export const avaliacaoPosturalVazia: AvaliacaoPostural = {
  cabeca: { protrusao: 'NDN', inclinacao: 'NDN', rotacao: 'NDN' },
  ombros: {
    esquerdo: { posicao: 'NDN', rotacao: 'NDN', protusao: 'NDN' },
    direito: { posicao: 'NDN', rotacao: 'NDN', protusao: 'NDN' },
  },
  cinturaEscapular: {
    esquerda: { tilt: 'NDN', alada: 'NDN', elevacao: 'NDN', rotacao: 'NDN', abducao: 'NDN' },
    direita: { tilt: 'NDN', alada: 'NDN', elevacao: 'NDN', rotacao: 'NDN', abducao: 'NDN' },
  },
  coluna: { cervical: 'NDN', toracica: 'NDN', lombar: 'NDN', desvio: 'NDN' },
  pelve: {
    esquerda: { vertical: 'NDN', anteroPosterior: 'NDN', rotacao: 'NDN' },
    direita: { vertical: 'NDN', anteroPosterior: 'NDN', rotacao: 'NDN' },
  },
  quadril: {
    esquerdo: { flexao: 'NDN', rotacao: 'NDN', abducao: 'NDN' },
    direito: { flexao: 'NDN', rotacao: 'NDN', abducao: 'NDN' },
  },
  joelhos: {
    esquerdo: { flexao: 'NDN', alinhamento: 'NDN' },
    direito: { flexao: 'NDN', alinhamento: 'NDN' },
  },
  pes: { esquerdo: 'NDN', direito: 'NDN' },
}

// Qualquer um destes valores de coluna torácica conta como "hipercifose torácica"
// para fins de identificação do padrão postural (não importa o subtipo).
const HIPERCIFOSE_TORACICA = [
  'Hipercifose Torácica Superior',
  'Hipercifose Torácica Inferior',
  'Hipercifose Torácica Longa',
  'Hipercifose Torácica',
]

/**
 * Identifica automaticamente o Padrão Postural com base APENAS na coluna torácica e lombar.
 * A coluna cervical não entra nessa análise.
 * Regras (nessa ordem de prioridade, para nunca dar conflito entre Sway Back e Cifótico-Lordótico):
 * 1. Hipercifose torácica (qualquer subtipo) + Retificação Lombar                        → Dorso Plano
 * 2. Hipercifose torácica (qualquer subtipo) + Hiperlordose Compensatória                → Sway Back
 * 3. Hipercifose torácica (qualquer subtipo) + Hiperlordose Lombar                       → Cifótico-Lordótico
 * 4. Retificação Torácica + Hiperlordose Lombar                                          → Hiperlordótico
 * Nenhuma combinação reconhecida → Normal (null)
 */
export function identificarPadraoPostural(coluna: { toracica: string; lombar: string }): string | null {
  const temHipercifoseToracica = HIPERCIFOSE_TORACICA.includes(coluna.toracica)

  if (temHipercifoseToracica && coluna.lombar === 'Retificação Lombar') {
    return 'Dorso Plano'
  }
  if (temHipercifoseToracica && coluna.lombar === 'Hiperlordose Compensatória') {
    return 'Sway Back'
  }
  if (temHipercifoseToracica && coluna.lombar === 'Hiperlordose Lombar') {
    return 'Cifótico-Lordótico'
  }
  if (coluna.toracica === 'Retificação Torácica' && coluna.lombar === 'Hiperlordose Lombar') {
    return 'Hiperlordótico'
  }
  return null
}

/**
 * Lista os achados posturais "fora do padrão" de uma avaliação (tudo que não
 * for 'NDN'), varrendo o objeto inteiro (cabeça, ombros, coluna, pelve,
 * quadril, joelhos, pés). Usado pra cruzar com "Desvios Posturais Trabalhados"
 * dos exercícios da Biblioteca na hora da prescrição.
 */
export function extrairAchadosPosturais(postura: unknown): string[] {
  const achados: string[] = []
  function percorrer(valor: unknown) {
    if (typeof valor === 'string') {
      if (valor && valor !== 'NDN') achados.push(valor)
    } else if (valor && typeof valor === 'object') {
      Object.values(valor as Record<string, unknown>).forEach(percorrer)
    }
  }
  percorrer(postura)
  return Array.from(new Set(achados))
}

/**
 * Confere se um exercício (pelo texto livre de "Desvios Posturais
 * Trabalhados") é relevante pra algum achado da avaliação do aluno —
 * comparação por palavras-chave (não precisa ser texto idêntico).
 */
export function exercicioRecomendadoPara(desviosExercicio: string | null | undefined, achados: string[]): boolean {
  if (!desviosExercicio || achados.length === 0) return false
  const textoExercicio = desviosExercicio.toLowerCase()
  return achados.some((achado) => {
    const palavras = achado.toLowerCase().split(/\s+/).filter((p) => p.length > 3)
    return palavras.some((p) => textoExercicio.includes(p))
  })
}

/**
 * Nome curto exibido apenas no card "Prescrição Inteligente" — não afeta a
 * nomenclatura usada na Avaliação Postural, que permanece intacta.
 */
export function nomeCurtoAchado(achado: string): string {
  const apelidos: Record<string, string> = {
    'Inclinação Anterior da Pelve': 'Incl. Anterior',
    'Inclinação Posterior da Pelve': 'Incl. Posterior',
  }
  return apelidos[achado] ?? achado
}
