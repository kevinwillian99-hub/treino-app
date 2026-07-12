export interface TreinoParaBloqueio {
  id: string
  nome: string
}

export interface SessaoConcluida {
  treino_id: string
}

/**
 * Sequência da periodização: ordem alfabética (Treino A, B, C, D...) — cada
 * treino só libera quando TODOS os anteriores na sequência já tiverem pelo
 * menos uma sessão concluída. Usado tanto no Dashboard quanto na lista de
 * Treinos, pra nunca haver dois comportamentos diferentes de bloqueio.
 */
export function calcularTreinosDesbloqueados(
  treinos: TreinoParaBloqueio[],
  sessoesConcluidas: SessaoConcluida[]
): Set<string> {
  const treinosComSessao = new Set(sessoesConcluidas.map((s) => s.treino_id))
  const ordemAlfabetica = [...treinos].sort((a, b) => a.nome.localeCompare(b.nome))
  let primeiroBloqueadoIdx = ordemAlfabetica.findIndex((t) => !treinosComSessao.has(t.id))
  if (primeiroBloqueadoIdx === -1) primeiroBloqueadoIdx = ordemAlfabetica.length
  return new Set(ordemAlfabetica.slice(0, primeiroBloqueadoIdx + 1).map((t) => t.id))
}
