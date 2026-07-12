export interface TecnicaAvancada {
  id: string
  nome: string
  descricao: string
}

/**
 * Técnicas avançadas de musculação disponíveis na prescrição. Cada uma tem
 * uma explicação clara, usada tanto na seleção do treinador quanto no botão
 * "..." que o aluno vê durante a execução do treino.
 */
export const tecnicasAvancadas: TecnicaAvancada[] = [
  {
    id: 'pico_contracao',
    nome: 'Pico de Contração',
    descricao:
      'Ao chegar no ponto de maior contração do movimento, segure por 1 a 2 segundos antes de voltar. Isso aumenta o recrutamento muscular exatamente na parte mais forte do exercício.',
  },
  {
    id: 'rest_pause',
    nome: 'Rest-Pause',
    descricao:
      'Ao chegar perto da falha, pause por 10 a 20 segundos ainda segurando o peso (ou apoiando-o) e faça mais algumas repetições com a mesma carga. Repita esse ciclo 2 a 3 vezes na mesma série.',
  },
  {
    id: 'drop_set',
    nome: 'Drop Set',
    descricao:
      'Ao chegar na falha, reduza a carga em cerca de 20 a 30% imediatamente (sem descansar) e continue fazendo repetições até uma nova falha. Pode repetir esse "drop" mais de uma vez.',
  },
  {
    id: 'bi_set',
    nome: 'Bi-Set',
    descricao:
      'Dois exercícios feitos em sequência direta, sem descanso entre eles, geralmente para o mesmo grupo muscular ou para grupos opostos (ex.: bíceps e tríceps).',
  },
  {
    id: 'tri_set',
    nome: 'Tri-Set',
    descricao:
      'Três exercícios feitos em sequência direta, sem descanso entre eles, geralmente para o mesmo grupo muscular. Só descansa depois de completar os três.',
  },
  {
    id: 'fst7',
    nome: 'FST-7',
    descricao:
      'Últimas 7 séries de um exercício pro grupo muscular do dia, com descanso bem curto (30 a 45 segundos) entre elas. O objetivo é maximizar o "estufamento" (congestão sanguínea) no músculo.',
  },
  {
    id: 'cluster_set',
    nome: 'Cluster Set',
    descricao:
      'A série é dividida em blocos pequenos (ex.: 2 a 3 repetições), com pausas curtas de 10 a 20 segundos entre os blocos. Permite manter uma carga mais alta por mais repetições no total.',
  },
  {
    id: 'repeticoes_parciais',
    nome: 'Repetições Parciais',
    descricao:
      'Movimento feito numa amplitude reduzida (não completa), geralmente logo depois de chegar na falha com a amplitude completa, pra continuar estimulando o músculo por mais alguns segundos.',
  },
  {
    id: 'isometria',
    nome: 'Isometria',
    descricao:
      'Segure o peso parado, sem se mover, no ponto de maior dificuldade do exercício, pelo tempo indicado pelo seu treinador. Não sobe nem desce — só sustenta a posição.',
  },
  {
    id: 'negativas',
    nome: 'Negativas (Excêntricas)',
    descricao:
      'Foco na fase de descida/alongamento do movimento, feita bem mais devagar que o normal (geralmente de 3 a 5 segundos). A subida pode ser normal ou com ajuda.',
  },
  {
    id: 'pre_exaustao',
    nome: 'Pré-Exaustão',
    descricao:
      'Um exercício mais isolado é feito ANTES do exercício principal, pra cansar o músculo-alvo antes. Assim, no exercício principal, esse músculo é o primeiro a "pedir arrego".',
  },
  {
    id: 'pos_exaustao',
    nome: 'Pós-Exaustão',
    descricao:
      'O exercício principal é feito primeiro, e logo em seguida (sem descanso) vem um exercício mais isolado pro mesmo músculo, levando ele até a exaustão total no final.',
  },
  {
    id: 'vinte_e_uns',
    nome: "21's",
    descricao:
      'A série é dividida em 3 blocos de 7 repetições: 7 na metade de baixo do movimento, 7 na metade de cima, e 7 na amplitude completa — sem descansar entre os blocos.',
  },
  {
    id: 'superlento',
    nome: 'Superlento (Tempo Controlado)',
    descricao:
      'Todo o movimento (subida e descida) é feito de forma bem mais lenta e controlada que o normal, aumentando o tempo que o músculo passa sob tensão.',
  },
]

export function buscarTecnica(id: string): TecnicaAvancada | undefined {
  return tecnicasAvancadas.find((t) => t.id === id)
}
