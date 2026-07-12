import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckCircle2, ChevronRight, Clock, Info, Lock, Play, Star, Timer, X } from 'lucide-react'
import { paraEmbedUrl } from '@/lib/video'
import { buscarTecnica } from '@/lib/tecnicasAvancadas'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { tipoDaCategoria } from '@/lib/categorias'
import { calcularTreinosDesbloqueados } from '@/lib/periodizacao'
import type { TreinoExercicio } from '@/types/treino'

interface TreinoAtual {
  id: string
  nome: string
  trainer_id: string
  observacoes: string | null
}

type EstadoExec = {
  cargas: Record<string, string[]>
  feitas: Record<string, boolean[]>
  inicioSessao?: number
}

/** Formata segundos como "01h12min34s" (sem horas quando a sessão dura menos de 1h). */
function formatarDuracao(totalSegundos: number): string {
  const h = Math.floor(totalSegundos / 3600)
  const m = Math.floor((totalSegundos % 3600) / 60)
  const s = totalSegundos % 60
  if (h > 0) return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}min${String(s).padStart(2, '0')}s`
  return `${m}min${String(s).padStart(2, '0')}s`
}

function primeiroDiaAbrev(diasSemana: string | null): string {
  if (!diasSemana) return ''
  const primeiro = diasSemana.split(',')[0]?.trim() ?? ''
  return primeiro.slice(0, 3).toUpperCase()
}

export function StudentTreinos() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const [alunoId, setAlunoId] = useState<string | null>(null)
  const [planoAtual, setPlanoAtual] = useState<{ id: string; nome: string } | null>(null)
  const [todosTreinos, setTodosTreinos] = useState<{ id: string; nome: string; totalExercicios: number; dias_semana: string | null }[]>([])
  const [treinosDesbloqueados, setTreinosDesbloqueados] = useState<Set<string>>(new Set())
  const [treinoSelecionadoId, setTreinoSelecionadoId] = useState<string | null>(searchParams.get('treino'))
  const [treino, setTreino] = useState<TreinoAtual | null>(null)
  const [exercicios, setExercicios] = useState<TreinoExercicio[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingTreino, setLoadingTreino] = useState(false)
  const [explicacaoTecnica, setExplicacaoTecnica] = useState(false)

  // Execução
  const [execIdx, setExecIdx] = useState<number | null>(null)
  const [cargas, setCargas] = useState<Record<string, string[]>>({})
  const [feitas, setFeitas] = useState<Record<string, boolean[]>>({})
  const [salvando, setSalvando] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [mostrarAvaliacao, setMostrarAvaliacao] = useState(false)
  const [notaEstrelas, setNotaEstrelas] = useState(0)
  const [comentarioTreino, setComentarioTreino] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [inicioSessao, setInicioSessao] = useState<number | null>(null)
  const [duracaoFinal, setDuracaoFinal] = useState<number | null>(null)
  const [, setTickSessao] = useState(0)


  // Cronômetro (execução ou descanso, por série)
  const [timerSerie, setTimerSerie] = useState<number | null>(null)
  const [timerDuracao, setTimerDuracao] = useState(0)
  const [timerRestante, setTimerRestante] = useState(0)
  const [timerRodando, setTimerRodando] = useState(false)

  function parseTempo(str: string | null | undefined): number {
    if (!str) return 0
    const partes = str.split(':').map((p) => parseInt(p) || 0)
    if (partes.length === 2) return partes[0] * 60 + partes[1]
    if (partes.length === 1) return partes[0]
    return 0
  }

  // Qual tempo o relógio dessa série deve usar: exercícios por tempo (alongamento, liberação,
  // manobras) cronometram a EXECUÇÃO; exercícios por repetição cronometram o DESCANSO.
  function tempoDoTimer(item: TreinoExercicio): number {
    if (!item.exercicio) return parseTempo(item.descanso)
    const tipo = tipoDaCategoria(item.exercicio.categoria)
    const usaExecucao = tipo === 'Alongamento' || tipo === 'Liberação Miofascial' || (tipo === 'Respiratório/Core' && item.exercicio.categoria === 'Respiratório')
    return usaExecucao ? parseTempo(item.tempo_execucao) : parseTempo(item.descanso)
  }

  function iniciarTimer(item: TreinoExercicio, serie: number) {
    const duracao = tempoDoTimer(item)
    if (duracao <= 0) return
    setTimerSerie(serie)
    setTimerDuracao(duracao)
    setTimerRestante(duracao)
    setTimerRodando(true)
  }

  useEffect(() => {
    if (!timerRodando) return
    if (timerRestante <= 0) {
      setTimerRodando(false)
      if (navigator.vibrate) navigator.vibrate([180, 80, 180])
      // Notificação local via service worker: além de vibrar, consegue disparar
      // mesmo com o app em segundo plano (ex: aluno checando o WhatsApp),
      // diferente do navigator.vibrate sozinho, que só funciona em primeiro plano.
      if ('serviceWorker' in navigator && 'Notification' in window && Notification.permission === 'granted') {
        navigator.serviceWorker.ready
          .then((reg) =>
            reg.showNotification('Descanso concluído', {
              body: 'Hora de iniciar a próxima série.',
              icon: '/logo-mark.png',
              badge: '/logo-mark.png',
              tag: 'kw-descanso',
              vibrate: [180, 80, 180],
              silent: false,
            } as NotificationOptions)
          )
          .catch(() => { /* segue só com a vibração direta, se a notificação falhar */ })
      }
      try {
        const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.frequency.value = 880
        osc.connect(gain)
        gain.connect(ctx.destination)
        gain.gain.setValueAtTime(0.15, ctx.currentTime)
        osc.start()
        osc.stop(ctx.currentTime + 0.35)
      } catch { /* áudio indisponível: segue só com vibração */ }
      // O descanso terminou: a série correspondente é dada como concluída
      // automaticamente, e a tela do cronômetro fecha sozinha logo em seguida.
      const itemDoTimer = execIdx !== null ? exercicios[execIdx] : null
      if (itemDoTimer && timerSerie !== null) {
        const arr = seriesFeitas(itemDoTimer)
        if (!arr[timerSerie]) {
          arr[timerSerie] = true
          setFeitas((prev) => ({ ...prev, [itemDoTimer.id]: arr }))
        }
      }
      setTimeout(() => {
        setTimerSerie(null)
      }, 1500)
      return
    }
    const id = setTimeout(() => setTimerRestante((s) => s - 1), 1000)
    return () => clearTimeout(id)
  }, [timerRodando, timerRestante])

  function formatarMMSS(segundos: number) {
    const m = Math.floor(segundos / 60)
    const s = segundos % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  const storageKey = treino ? `kw_exec_${treino.id}` : null

  function numSeries(item: TreinoExercicio): number {
    const n = parseInt(item.series ?? '')
    if (n > 0) return n
    const tipo = item.exercicio ? tipoDaCategoria(item.exercicio.categoria) : ''
    return tipo === 'Aeróbico' ? 1 : 3
  }

  useEffect(() => {
    async function load() {
      if (!user) return
      const { data: aluno } = await supabase
        .from('alunos')
        .select('id')
        .eq('profile_id', user.id)
        .single()
      if (!aluno) {
        setLoading(false)
        return
      }
      setAlunoId(aluno.id)

      const { data: plano } = await supabase
        .from('planos')
        .select('id, nome')
        .eq('aluno_id', aluno.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (plano) {
        setPlanoAtual(plano)
        const { data: treinosData } = await supabase
          .from('treinos')
          .select('id, nome, dias_semana')
          .eq('plano_id', plano.id)
          .order('created_at', { ascending: true })
        const lista = (treinosData as { id: string; nome: string; dias_semana: string | null }[]) ?? []

        if (lista.length > 0) {
          const { data: todosItens } = await supabase
            .from('treino_exercicios')
            .select('treino_id')
            .in('treino_id', lista.map((t) => t.id))
          const contagens = new Map<string, number>()
          for (const item of todosItens ?? []) {
            contagens.set(item.treino_id, (contagens.get(item.treino_id) ?? 0) + 1)
          }
          setTodosTreinos(lista.map((t) => ({ ...t, totalExercicios: contagens.get(t.id) ?? 0 })))

          const { data: sessoesConcluidas } = await supabase
            .from('sessoes_treino')
            .select('treino_id')
            .eq('aluno_id', aluno.id)
          setTreinosDesbloqueados(calcularTreinosDesbloqueados(lista, sessoesConcluidas ?? []))
        } else {
          setTodosTreinos([])
        }
      }
      setLoading(false)
    }
    load()
  }, [user])

  useEffect(() => {
    async function carregarTreino() {
      if (!treinoSelecionadoId) return
      setLoadingTreino(true)
      const { data: treinoData } = await supabase
        .from('treinos')
        .select('id, nome, trainer_id, observacoes')
        .eq('id', treinoSelecionadoId)
        .single()

      if (treinoData) {
        setTreino(treinoData as TreinoAtual)
        const { data: itens } = await supabase
          .from('treino_exercicios')
          .select('*, exercicio:exercicios(*)')
          .eq('treino_id', treinoData.id)
          .order('ordem')
        const lista = (itens as unknown as TreinoExercicio[]) ?? []
        setExercicios(lista)

        // Restaura execução em andamento (se o app foi fechado no meio do treino)
        setCargas({})
        setFeitas({})
        setInicioSessao(null)
        try {
          const salvoLocal = localStorage.getItem(`kw_exec_${treinoData.id}`)
          if (salvoLocal) {
            const estado = JSON.parse(salvoLocal) as EstadoExec
            setCargas(estado.cargas ?? {})
            setFeitas(estado.feitas ?? {})
            setInicioSessao(estado.inicioSessao ?? null)
          }
        } catch { /* estado corrompido: começa do zero */ }
      }
      setLoadingTreino(false)
    }
    carregarTreino()
  }, [treinoSelecionadoId])

  // Persiste a execução em andamento (inclui o horário de início da sessão, pra o
  // cronômetro continuar contando certo mesmo se o aluno fechar e reabrir o app)
  useEffect(() => {
    if (!storageKey || exercicios.length === 0) return
    const concluidos = exercicios.filter((ex) => exercicioCompleto(ex)).length
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        cargas, feitas, inicioSessao: inicioSessao ?? undefined,
        resumo: { concluidos, total: exercicios.length },
      }))
    } catch { /* sem espaço: segue sem persistir */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cargas, feitas, inicioSessao])

  // Atualiza o cronômetro da sessão a cada segundo, enquanto ela estiver rodando
  useEffect(() => {
    if (!inicioSessao || salvo) return
    const id = setInterval(() => setTickSessao((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [inicioSessao, salvo])

  function iniciarSessao() {
    if (inicioSessao) return
    setInicioSessao(Date.now())
    if (alunoId) {
      supabase.from('alunos').update({ sessao_iniciada_em: new Date().toISOString() }).eq('id', alunoId)
    }
    if (treino) {
      supabase.from('notificacoes').insert({
        user_id: treino.trainer_id,
        titulo: 'Treino Iniciado',
        mensagem: `${user?.name ?? 'Seu aluno'} começou a treinar agora: ${treino.nome}.`,
        tipo: 'treino_iniciado',
        dados: { aluno_id: alunoId, aluno_nome: user?.name ?? 'Aluno' },
      })
    }
  }

  function seriesFeitas(item: TreinoExercicio): boolean[] {
    const atual = feitas[item.id] ?? []
    return Array.from({ length: numSeries(item) }, (_, i) => atual[i] ?? false)
  }

  function cargasDoItem(item: TreinoExercicio): string[] {
    const atual = cargas[item.id] ?? []
    return Array.from({ length: numSeries(item) }, (_, i) => atual[i] ?? '')
  }

  function exercicioCompleto(item: TreinoExercicio): boolean {
    return seriesFeitas(item).every(Boolean)
  }

  const totalConcluidos = exercicios.filter((ex) => exercicioCompleto(ex)).length
  const treinoCompleto = exercicios.length > 0 && totalConcluidos === exercicios.length

  function setCarga(item: TreinoExercicio, serie: number, valor: string) {
    const arr = cargasDoItem(item)
    arr[serie] = valor
    setCargas({ ...cargas, [item.id]: arr })
  }

  async function salvarTreino() {
    if (!treino || !alunoId || !user) return
    setErro(null)
    setSalvando(true)

    const duracaoSegundos = inicioSessao ? Math.floor((Date.now() - inicioSessao) / 1000) : null

    const { data: sessao, error: sessaoError } = await supabase
      .from('sessoes_treino')
      .insert({
        treino_id: treino.id,
        aluno_id: alunoId,
        trainer_id: treino.trainer_id,
        avaliacao_estrelas: notaEstrelas || null,
        duracao_segundos: duracaoSegundos,
      })
      .select()
      .single()

    if (sessaoError || !sessao) {
      setErro(sessaoError?.message ?? 'Erro ao salvar a sessão.')
      setSalvando(false)
      return
    }

    const linhas = exercicios.flatMap((ex) =>
      cargasDoItem(ex).map((carga, i) => ({
        sessao_id: sessao.id,
        treino_exercicio_id: ex.id,
        numero_serie: i + 1,
        carga: carga || null,
      }))
    )
    const { error: seriesError } = await supabase.from('sessao_series').insert(linhas)
    if (seriesError) {
      setErro(seriesError.message)
      setSalvando(false)
      return
    }

    // Notifica o treinador — já leva a nota em estrelas, o comentário opcional e o
    // tempo total da sessão juntos
    await supabase.from('notificacoes').insert({
      user_id: treino.trainer_id,
      titulo: 'Treino Finalizado',
      mensagem: `${user.name ?? 'Seu aluno'} finalizou o Treino ${treino.nome}.`,
      tipo: 'treino_finalizado',
      dados: {
        estrelas: notaEstrelas || null,
        comentario: comentarioTreino.trim() || null,
        duracao_segundos: duracaoSegundos,
        aluno_id: alunoId,
        aluno_nome: user.name ?? 'Aluno',
      },
    })

    // Se o aluno deixou um comentário, isso também conta como feedback —
    // gera uma notificação própria, que já vem com opção de resposta rápida
    if (comentarioTreino.trim()) {
      await supabase.from('notificacoes').insert({
        user_id: treino.trainer_id,
        titulo: 'Feedback Recebido',
        mensagem: `${user.name ?? 'Seu aluno'} deixou um comentário no Treino ${treino.nome}.`,
        tipo: 'feedback_recebido',
        dados: {
          texto: comentarioTreino.trim(),
          aluno_id: alunoId,
          aluno_nome: user.name ?? 'Aluno',
        },
      })
    }

    if (storageKey) {
      try { localStorage.removeItem(storageKey) } catch { /* ok */ }
    }
    if (alunoId) {
      supabase.from('alunos').update({ sessao_iniciada_em: null }).eq('id', alunoId)
    }
    setDuracaoFinal(duracaoSegundos)
    setInicioSessao(null)
    setSalvando(false)
    setSalvo(true)
  }

  const itemAtivo = execIdx !== null ? exercicios[execIdx] : null
  const detalhesPrescritos = useMemo(() => {
    if (!itemAtivo) return ''
    return [
      itemAtivo.repeticoes && `${itemAtivo.repeticoes} reps`,
      itemAtivo.rir && `RIR ${itemAtivo.rir}`,
      itemAtivo.tempo_execucao && `exec. ${itemAtivo.tempo_execucao}`,
      itemAtivo.descanso && `descanso ${itemAtivo.descanso}`,
      itemAtivo.metodo && itemAtivo.metodo,
      itemAtivo.tempo_total && `tempo ${itemAtivo.tempo_total}`,
      itemAtivo.frequencia_cardiaca && `${itemAtivo.frequencia_cardiaca} bpm`,
    ].filter(Boolean).join(' · ')
  }, [itemAtivo])

  if (loading) return <p className="text-sm text-white/40">Carregando treinos...</p>

  if (!planoAtual || todosTreinos.length === 0) {
    return (
      <div className="space-y-2 text-center">
        <h1 className="text-lg font-bold">Nenhum treino disponível</h1>
        <p className="text-sm text-white/40">Seu treinador ainda não cadastrou um treino para você.</p>
      </div>
    )
  }

  // ---------- LISTA DE TREINOS (Treino A, B, C...) ----------
  if (!treinoSelecionadoId) {
    return (
      <div className="space-y-4 pb-16">
        <Link to="/aluno" className="flex items-center gap-2 text-sm text-white/40 hover:text-white">
          <ArrowLeft className="h-4 w-4" />
          Voltar ao início
        </Link>

        <div>
          <h1 className="text-lg font-bold">Treinos</h1>
          <p className="text-sm text-white/40">{planoAtual.nome}</p>
        </div>

        <div className="space-y-3">
          {todosTreinos.map((t) => {
            const dia = primeiroDiaAbrev(t.dias_semana)
            const liberado = treinosDesbloqueados.has(t.id)
            return (
              <button
                key={t.id}
                onClick={() => liberado && setTreinoSelecionadoId(t.id)}
                disabled={!liberado}
                className={`w-full rounded-2xl border px-4 py-4 text-left transition-colors ${
                  liberado
                    ? 'border-graphite-200 bg-graphite-400'
                    : 'border-graphite-200 bg-graphite-400 opacity-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    {dia && (
                      <span className="text-[10px] font-bold uppercase tracking-widest text-gold">{dia}</span>
                    )}
                    <p className={`${dia ? 'mt-1' : ''} truncate text-base font-bold`}>{t.nome}</p>
                    <p className="mt-2 text-xs text-white/40">
                      {liberado ? `${t.totalExercicios} exercícios` : 'Bloqueado — conclua o anterior primeiro'}
                    </p>
                  </div>
                  {!liberado && <Lock className="h-4 w-4 flex-shrink-0 text-white/30" />}
                </div>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // Segurança extra: se alguém navegar direto pra um treino ainda bloqueado
  // (ex: link salvo antigo), barra a execução mesmo sem passar pela lista.
  if (treinoSelecionadoId && todosTreinos.length > 0 && !treinosDesbloqueados.has(treinoSelecionadoId) && !loadingTreino) {
    return (
      <div className="space-y-4 pb-16 text-center">
        <Lock className="mx-auto h-8 w-8 text-white/20" />
        <h1 className="text-lg font-bold">Treino ainda bloqueado</h1>
        <p className="mx-auto max-w-xs text-sm text-white/40">
          Conclua o treino anterior da sua periodização para liberar este.
        </p>
        <button
          onClick={() => setTreinoSelecionadoId(null)}
          className="text-sm font-semibold text-gold"
        >
          Ver todos os treinos
        </button>
      </div>
    )
  }

  if (loadingTreino || !treino) {
    return <p className="text-sm text-white/40">Carregando treino...</p>
  }

  // ---------- TREINO SALVO ----------
  if (salvo) {
    return (
      <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-400/10">
          <CheckCircle2 className="h-9 w-9 text-emerald-400" />
        </div>
        <h1 className="text-xl font-bold">Treino concluído!</h1>
        <p className="mt-2 max-w-[260px] text-sm text-white/40">
          Suas cargas, avaliação e comentário foram registrados. Seu treinador já foi avisado. Bom descanso!
        </p>

        {duracaoFinal !== null && (
          <div className="mt-4 flex items-center gap-1.5 rounded-full bg-graphite-300 px-4 py-2 text-sm font-bold tabular-nums text-gold">
            <Clock className="h-4 w-4" />
            Tempo total do treino: {formatarDuracao(duracaoFinal)}
          </div>
        )}

        <Button
          variant="secondary"
          className="mt-6"
          onClick={() => {
            setSalvo(false); setFeitas({}); setCargas({}); setExecIdx(null)
            setTreinoSelecionadoId(null); setMostrarAvaliacao(false); setNotaEstrelas(0); setComentarioTreino(''); setDuracaoFinal(null)
          }}
        >
          Voltar aos treinos
        </Button>
      </div>
    )
  }

  // ---------- AVALIAÇÃO DA SESSÃO (estrelas) ----------
  if (mostrarAvaliacao) {
    return (
      <div className="flex min-h-[55vh] flex-col items-center justify-center px-4 text-center">
        <h1 className="text-xl font-bold">Como foi o treino?</h1>
        <p className="mt-2 max-w-[260px] text-sm text-white/40">
          Dê uma nota pra essa sessão antes de salvar.
        </p>

        <div className="mt-6 flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} onClick={() => setNotaEstrelas(n)} className="p-1">
              <Star
                className={`h-9 w-9 transition-colors ${
                  n <= notaEstrelas ? 'fill-gold text-gold' : 'text-white/15'
                }`}
              />
            </button>
          ))}
        </div>

        <div className="mt-6 w-full max-w-sm text-left">
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-white/40">
            Deixe um comentário (opcional)
          </p>
          <textarea
            value={comentarioTreino}
            onChange={(e) => setComentarioTreino(e.target.value)}
            placeholder="Como foi a sua sessão de treinamento hoje?"
            rows={3}
            className="w-full rounded-xl border border-graphite-100 bg-graphite-300 px-3 py-2.5 text-sm text-white placeholder:text-white/30 focus:border-gold focus:outline-none"
          />
        </div>

        {notaEstrelas > 0 && (
          <Button className="mt-8 w-full max-w-xs" disabled={salvando} onClick={salvarTreino}>
            {salvando ? 'Salvando...' : 'Salvar Treino'}
          </Button>
        )}

        <button
          onClick={() => setMostrarAvaliacao(false)}
          className="mt-4 text-xs font-medium text-white/30 hover:text-white/50"
        >
          Voltar
        </button>

        {erro && <p className="mt-3 text-sm text-red-400">{erro}</p>}
      </div>
    )
  }

  // ---------- TELA DE EXECUÇÃO DO EXERCÍCIO ----------
  if (itemAtivo) {
    const feitasItem = seriesFeitas(itemAtivo)
    const cargasItem = cargasDoItem(itemAtivo)
    const completo = feitasItem.every(Boolean)
    const ultimo = execIdx === exercicios.length - 1

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => setExecIdx(null)}
            className="flex items-center gap-2 text-sm text-white/40 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar à lista
          </button>
          {inicioSessao && (
            <span className="flex flex-shrink-0 items-center gap-2 rounded-full bg-black/30 px-3 py-1.5 ring-1 ring-white/10 backdrop-blur-sm">
              <span className="relative flex h-2 w-2 flex-shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-gold" />
              </span>
              <span className="text-sm font-bold tabular-nums tracking-wide text-white">
                {formatarDuracao(Math.floor((Date.now() - inicioSessao) / 1000))}
              </span>
            </span>
          )}
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gold">
            Exercício {execIdx! + 1} de {exercicios.length}
          </p>
          <div className="mt-1 flex items-start justify-between gap-3">
            <h1 className="text-lg font-bold uppercase leading-tight">{itemAtivo.exercicio?.nome}</h1>
            {(itemAtivo.rir || itemAtivo.tecnicas_avancadas) && (
              <button
                onClick={() => setExplicacaoTecnica(true)}
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gold/10 text-gold"
                aria-label="Entenda a prescrição"
              >
                <Info className="h-4 w-4" />
              </button>
            )}
          </div>
          {detalhesPrescritos && <p className="mt-1 text-xs text-white/40">{detalhesPrescritos}</p>}
          {itemAtivo.grupo_id && (() => {
            const doGrupo = exercicios.filter((e) => e.grupo_id === itemAtivo.grupo_id)
            const posicao = doGrupo.findIndex((e) => e.id === itemAtivo.id) + 1
            const tipo = itemAtivo.tecnicas_avancadas?.includes('tri_set') ? 'Tri-Set' : 'Bi-Set'
            const proximo = doGrupo[posicao]
            return (
              <div className="mt-2 rounded-lg border border-gold/20 bg-gold/[0.04] px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wide text-gold">
                  {tipo} · {posicao}/{doGrupo.length} · sem descanso entre os exercícios
                </p>
                {proximo && (
                  <p className="mt-0.5 text-xs text-white/50">
                    Em seguida: <span className="font-semibold text-white/70">{proximo.exercicio?.nome}</span>
                  </p>
                )}
              </div>
            )
          })()}
        </div>

        {itemAtivo.exercicio?.video_url && (
          <div className="overflow-hidden rounded-2xl bg-black">
            <div className="aspect-video">
              <iframe
                src={paraEmbedUrl(itemAtivo.exercicio.video_url)}
                className="h-full w-full"
                allow="autoplay; encrypted-media"
                allowFullScreen
              />
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          {(() => {
            const primeiraIncompleta = feitasItem.findIndex((f) => !f)
            return feitasItem.map((feita, i) => {
              const duracaoTimer = tempoDoTimer(itemAtivo)
              const bloqueada = primeiraIncompleta !== -1 && i > primeiraIncompleta
              return (
                <div
                  key={i}
                  className={`flex items-center gap-2 rounded-2xl border px-4 py-3 transition-opacity ${
                    feita
                      ? 'border-emerald-400/25 bg-emerald-400/[0.05]'
                      : bloqueada
                      ? 'border-graphite-200 bg-graphite-400 opacity-40'
                      : 'border-graphite-200 bg-graphite-400'
                  }`}
                >
                  <span className={`w-14 flex-shrink-0 text-sm font-semibold ${feita ? 'text-emerald-400' : ''}`}>
                    Série {i + 1}
                  </span>
                  <div className="relative min-w-0 flex-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={cargasItem[i]}
                      disabled={bloqueada}
                      onChange={(e) => setCarga(itemAtivo, i, e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))}
                      placeholder="Carga"
                      className="h-10 w-full rounded-xl border border-graphite-100 bg-graphite-300 px-3 pr-9 text-sm text-white placeholder:text-white/30 focus:border-gold focus:outline-none disabled:opacity-50"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-white/30">kg</span>
                  </div>
                  {feita ? (
                    <span className="flex h-10 flex-shrink-0 items-center justify-center gap-1 rounded-xl bg-emerald-400/15 px-3 text-xs font-bold text-emerald-400">
                      <Check className="h-3.5 w-3.5" /> Concluída
                    </span>
                  ) : bloqueada ? (
                    <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-white/20">
                      <Lock className="h-4 w-4" />
                    </span>
                  ) : duracaoTimer > 0 ? (
                    <div className="flex flex-shrink-0 items-center gap-1.5">
                      <span className="flex h-10 items-center rounded-xl border border-graphite-100 bg-graphite-300 px-2.5 text-xs font-bold tabular-nums text-white/70">
                        {formatarMMSS(timerSerie === i ? timerRestante : duracaoTimer)}
                      </span>
                      <button
                        onClick={() => iniciarTimer(itemAtivo, i)}
                        className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border border-graphite-100 bg-graphite-300"
                        aria-label="Iniciar descanso"
                      >
                        <Timer className={`h-4 w-4 ${timerSerie === i && timerRodando ? 'text-gold' : 'text-white/40'}`} />
                      </button>
                    </div>
                  ) : null}
                </div>
              )
            })
          })()}
        </div>

        {!completo && (
          <p className="text-center text-xs text-white/30">
            Finalize o descanso de todas as séries para liberar o próximo exercício.
          </p>
        )}

        <div className="flex gap-3">
          <button
            onClick={() => setTimerRodando((r) => !r)}
            disabled={timerSerie === null}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-graphite-100 py-3 text-sm font-bold text-white/60 disabled:opacity-30"
          >
            {timerSerie === null ? 'Pausar exercício' : timerRodando ? 'Pausar exercício' : 'Retomar exercício'}
          </button>
          <Button
            className="flex-1"
            disabled={!completo}
            onClick={() => (ultimo ? setExecIdx(null) : setExecIdx(execIdx! + 1))}
          >
            Finalizar exercício
          </Button>
        </div>

        {explicacaoTecnica && (() => {
          const tecnicas = (itemAtivo.tecnicas_avancadas ?? '')
            .split(',')
            .filter(Boolean)
            .map((tid) => buscarTecnica(tid))
            .filter((t): t is NonNullable<typeof t> => Boolean(t))
          if (!itemAtivo.rir && tecnicas.length === 0) return null
          return (
            <div
              className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
              onClick={() => setExplicacaoTecnica(false)}
            >
              <div
                className="w-full max-w-sm rounded-t-3xl border-t border-graphite-100 bg-graphite-400 p-5 sm:rounded-2xl sm:border"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="mb-3 flex items-center justify-between">
                  <p className="font-bold text-gold">Entenda a prescrição</p>
                  <button onClick={() => setExplicacaoTecnica(false)} className="text-white/40 hover:text-white">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="space-y-4">
                  {itemAtivo.rir && (
                    <div>
                      <p className="text-sm font-bold text-white">RIR {itemAtivo.rir} (Repetições em Reserva)</p>
                      <p className="mt-1 text-sm leading-relaxed text-white/70">
                        É a quantidade de repetições que você ainda conseguiria fazer antes de chegar à falha
                        muscular. RIR {itemAtivo.rir} significa parar a série quando sentir que só conseguiria
                        fazer mais {itemAtivo.rir} repetição{itemAtivo.rir === '1' ? '' : 'ões'} com boa técnica.
                        Não é pra chegar até não aguentar mais — é pra parar um pouco antes disso.
                      </p>
                    </div>
                  )}
                  {tecnicas.map((t) => (
                    <div key={t.nome}>
                      <p className="text-sm font-bold text-white">{t.nome}</p>
                      <p className="mt-1 text-sm leading-relaxed text-white/70">{t.descricao}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )
        })()}

      </div>
    )
  }

  // ---------- LISTA DO TREINO ----------
  return (
    <div className="space-y-5 pb-16">
      <button
        onClick={() => setTreinoSelecionadoId(null)}
        className="flex items-center gap-2 text-sm text-white/40 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar aos treinos
      </button>

      <div>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-lg font-bold">{treino.nome}</h1>
          {inicioSessao && (
            <span className="flex flex-shrink-0 items-center gap-2 rounded-full bg-black/30 px-3 py-1.5 ring-1 ring-white/10 backdrop-blur-sm">
              <span className="relative flex h-2 w-2 flex-shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-gold" />
              </span>
              <span className="text-sm font-bold tabular-nums tracking-wide text-white">
                {formatarDuracao(Math.floor((Date.now() - inicioSessao) / 1000))}
              </span>
            </span>
          )}
        </div>
        <p className="text-sm text-white/40">{totalConcluidos}/{exercicios.length} exercícios concluídos</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-graphite-300">
          <div
            className="h-full rounded-full bg-gold transition-all"
            style={{ width: `${exercicios.length ? (totalConcluidos / exercicios.length) * 100 : 0}%` }}
          />
        </div>
      </div>

      <Card className="p-0">
        {(() => {
          const primeiroIncompleto = exercicios.findIndex((ex) => !exercicioCompleto(ex))
          return exercicios.map((item, i) => {
            const completo = exercicioCompleto(item)
            const feitasCount = seriesFeitas(item).filter(Boolean).length
            const bloqueado = primeiroIncompleto !== -1 && i > primeiroIncompleto

            const conteudo = (
              <>
                {!inicioSessao ? (
                  <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center text-xs font-bold text-white/25">
                    {i + 1}
                  </span>
                ) : completo ? (
                  <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-emerald-400" />
                ) : bloqueado ? (
                  <Lock className="h-4 w-4 flex-shrink-0 text-white/30" />
                ) : (
                  <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border border-graphite-100 text-[9px] font-bold text-white/40">
                    {feitasCount > 0 ? feitasCount : ''}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${completo ? 'text-white/40 line-through' : ''}`}>
                    <span className="uppercase">{item.exercicio?.nome}</span>
                  </p>
                  <p className="text-xs text-white/40">
                    {numSeries(item)} séries{feitasCount > 0 && !completo ? ` · ${feitasCount} feita(s)` : ''}
                  </p>
                  {item.grupo_id && (() => {
                    const doGrupo = exercicios.filter((e) => e.grupo_id === item.grupo_id)
                    const posicao = doGrupo.findIndex((e) => e.id === item.id) + 1
                    const tipo = item.tecnicas_avancadas?.includes('tri_set') ? 'TRI-SET' : 'BI-SET'
                    return (
                      <span className="mt-1 inline-block rounded-md bg-gold/10 px-1.5 py-0.5 text-[9px] font-bold text-gold">
                        {tipo} · {posicao}/{doGrupo.length} da sequência
                      </span>
                    )
                  })()}
                </div>
                {inicioSessao && <ChevronRight className="h-4 w-4 flex-shrink-0 text-white/20" />}
              </>
            )

            // Antes de iniciar a sessão, a lista é só pra visualizar — sem toque, sem
            // indicador de progresso por exercício.
            if (!inicioSessao) {
              return (
                <div
                  key={item.id}
                  className="flex w-full items-center gap-3 border-b border-graphite-200/60 px-4 py-3 text-left last:border-0"
                >
                  {conteudo}
                </div>
              )
            }

            return (
              <button
                key={item.id}
                onClick={() => !bloqueado && setExecIdx(i)}
                disabled={bloqueado}
                className={`flex w-full items-center gap-3 border-b border-graphite-200/60 px-4 py-3 text-left last:border-0 ${bloqueado ? 'opacity-40' : ''}`}
              >
                {conteudo}
              </button>
            )
          })
        })()}
      </Card>

      {treino.observacoes && (
        <Card>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-white/40">Observações</p>
          <p className="text-sm text-white/60">{treino.observacoes}</p>
        </Card>
      )}

      {!inicioSessao ? (
        <div className="flex justify-center pb-24 pt-2">
          <button
            onClick={iniciarSessao}
            className="flex items-center gap-1.5 rounded-full border border-gold/40 bg-graphite-300/60 px-5 py-2.5 text-sm font-bold text-gold"
          >
            <Play className="h-4 w-4" />
            Iniciar Treino
          </button>
        </div>
      ) : treinoCompleto ? (
        <div className="flex justify-center pb-24 pt-2">
          <button
            onClick={() => setMostrarAvaliacao(true)}
            className="flex items-center gap-1.5 rounded-full border border-gold/40 bg-graphite-300/60 px-5 py-2.5 text-sm font-bold text-gold"
          >
            Finalizar Treino
          </button>
        </div>
      ) : (
        <div className="pb-24" />
      )}
      {erro && <p className="text-sm text-red-400">{erro}</p>}
    </div>
  )
}
