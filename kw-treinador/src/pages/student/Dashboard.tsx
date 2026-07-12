import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Dumbbell, Footprints, RefreshCw, Flame, ChevronRight, ChevronDown, ArrowRight,
  ClipboardList, CheckSquare, CalendarDays, TrendingUp, X, PartyPopper, Lock,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { AguaBotaoCompacto } from '@/components/student/AguaBotaoCompacto'

const DIAS_ABREV = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const LETRAS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const CORES_CONFETE = ['#FEBC03', '#ffffff', '#fb923c', '#34d399', '#ffd75e']

interface TreinoResumo {
  id: string
  nome: string
  dias_semana: string | null
  visto_pelo_aluno?: boolean
}

interface Particula {
  x: number; y: number; vx: number; vy: number
  rot: number; vrot: number; cor: string
  largura: number; altura: number; vida: number; formato: 'rect' | 'circ'
}

export function StudentDashboard() {
  const { user } = useAuth()
  const [treinos, setTreinos] = useState<TreinoResumo[]>([])
  const [treinoHoje, setTreinoHoje] = useState<TreinoResumo | null>(null)
  const [treinoHojeLiberado, setTreinoHojeLiberado] = useState(true)
  const [treinosDesbloqueados, setTreinosDesbloqueados] = useState<Set<string>>(new Set())
  const [exFeitos, setExFeitos] = useState(0)
  const [exTotal, setExTotal] = useState(0)
  const [corridasSemana, setCorridasSemana] = useState(0)
  const [temPlanoCorrida, setTemPlanoCorrida] = useState(false)
  const [proximaAvaliacao, setProximaAvaliacao] = useState<Date | null>(null)
  const [sincronizando, setSincronizando] = useState(false)

  const [alunoId, setAlunoId] = useState<string | null>(null)
  const [treinoNovo, setTreinoNovo] = useState<TreinoResumo | null>(null)
  const [mostrarParabens, setMostrarParabens] = useState(false)
  const [listaExpandida, setListaExpandida] = useState(false)
  const [exerciciosPorTreino, setExerciciosPorTreino] = useState<Record<string, number>>({})
  const [diasCompletos, setDiasCompletos] = useState<Set<string>>(new Set())

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rafRef = useRef<number | null>(null)

  const carregar = useCallback(async () => {
    if (!user) return
    setSincronizando(true)
    const { data: aluno } = await supabase
      .from('alunos')
      .select('id, ultima_semana_parabenizada')
      .eq('profile_id', user.id)
      .single()
    if (!aluno) {
      setSincronizando(false)
      return
    }
    setAlunoId(aluno.id)

    // Treinos do aluno
    const { data: ts } = await supabase
      .from('treinos')
      .select('id, nome, dias_semana, visto_pelo_aluno')
      .eq('aluno_id', aluno.id)
      .order('created_at', { ascending: false })
    const lista = (ts ?? []) as TreinoResumo[]
    setTreinos(lista)

    // Quantidade de exercícios por treino (usado na lista expandida "Ver Todos os Treinos")
    if (lista.length > 0) {
      const { data: todosItens } = await supabase
        .from('treino_exercicios')
        .select('treino_id')
        .in('treino_id', lista.map((t) => t.id))
      const contagem: Record<string, number> = {}
      ;(todosItens ?? []).forEach((it) => {
        contagem[it.treino_id] = (contagem[it.treino_id] ?? 0) + 1
      })
      setExerciciosPorTreino(contagem)
    }

    // Dias com treino de fato concluído e salvo (usado no streak "Dias seguidos" e no calendário)
    const { data: sessoesConcluidas } = await supabase
      .from('sessoes_treino')
      .select('concluido_em, treino_id')
      .eq('aluno_id', aluno.id)
    setDiasCompletos(new Set((sessoesConcluidas ?? []).map((s) => s.concluido_em.slice(0, 10))))

    // Banner "Novo treino disponível": o mais recente que ainda não foi visto
    const novo = lista.find((t) => t.visto_pelo_aluno === false) ?? null
    setTreinoNovo(novo)

    // Sequência da periodização: ordem alfabética (Treino A, B, C, D...) — cada
    // treino só libera quando TODOS os anteriores na sequência já tiverem pelo
    // menos uma sessão concluída.
    const treinosComSessao = new Set((sessoesConcluidas ?? []).map((s) => s.treino_id))
    const ordemAlfabetica = [...lista].sort((a, b) => a.nome.localeCompare(b.nome))
    let primeiroBloqueadoIdx = ordemAlfabetica.findIndex((t) => !treinosComSessao.has(t.id))
    if (primeiroBloqueadoIdx === -1) primeiroBloqueadoIdx = ordemAlfabetica.length
    const treinosLiberados = new Set(ordemAlfabetica.slice(0, primeiroBloqueadoIdx + 1).map((t) => t.id))
    setTreinosDesbloqueados(treinosLiberados)

    // Treino de hoje: cujo dias_semana inclui o dia atual — sem cair pro primeiro
    // treino da lista quando não há nada programado pra hoje (ex: dia de descanso)
    const hojeAbrev = DIAS_ABREV[new Date().getDay()]
    const doDia = lista.find((t) => (t.dias_semana ?? '').includes(hojeAbrev)) ?? null
    setTreinoHoje(doDia)
    setTreinoHojeLiberado(doDia ? treinosLiberados.has(doDia.id) : false)

    if (doDia) {
      const { data: itens } = await supabase
        .from('treino_exercicios')
        .select('concluido')
        .eq('treino_id', doDia.id)
      setExTotal(itens?.length ?? 0)
      setExFeitos(itens?.filter((i) => i.concluido).length ?? 0)
    } else {
      setExTotal(0)
      setExFeitos(0)
    }

    // Plano de corrida + corridas da semana
    const { data: plano } = await supabase
      .from('planos_corrida')
      .select('id')
      .eq('aluno_id', aluno.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (plano) {
      setTemPlanoCorrida(true)
      const { data: dias } = await supabase
        .from('corrida_dias')
        .select('tipo')
        .eq('plano_id', plano.id)
      setCorridasSemana((dias ?? []).filter((d) => d.tipo !== 'OFF').length)
    } else {
      setTemPlanoCorrida(false)
      setCorridasSemana(0)
    }

    // Próxima avaliação: fim do mesociclo (plano) vigente mais próximo
    const hoje = new Date().toISOString().slice(0, 10)
    const { data: planosTreino } = await supabase
      .from('planos')
      .select('data_fim')
      .eq('aluno_id', aluno.id)
      .not('data_fim', 'is', null)
      .gte('data_fim', hoje)
      .order('data_fim', { ascending: true })
      .limit(1)
    setProximaAvaliacao(planosTreino?.[0]?.data_fim ? new Date(`${planosTreino[0].data_fim}T12:00:00`) : null)

    // Meta semanal batida? (dias distintos com treino prescrito vs. dias distintos com sessão concluída essa semana)
    const diasComTreinoSet = new Set(
      lista.flatMap((t) => (t.dias_semana ?? '').split(',').map((s) => s.trim()).filter(Boolean))
    )
    const metaSemanal = diasComTreinoSet.size
    const agoraCheck = new Date()
    const domingoCheck = new Date(agoraCheck)
    domingoCheck.setDate(agoraCheck.getDate() - agoraCheck.getDay())
    domingoCheck.setHours(0, 0, 0, 0)
    const domingoISO = domingoCheck.toISOString().slice(0, 10)

    if (metaSemanal > 0 && aluno.ultima_semana_parabenizada !== domingoISO) {
      const { data: sessoes } = await supabase
        .from('sessoes_treino')
        .select('concluido_em')
        .eq('aluno_id', aluno.id)
        .gte('concluido_em', domingoCheck.toISOString())
      const diasCumpridos = new Set((sessoes ?? []).map((s) => s.concluido_em.slice(0, 10))).size
      if (diasCumpridos >= metaSemanal) {
        setMostrarParabens(true)
        await supabase.from('alunos').update({ ultima_semana_parabenizada: domingoISO }).eq('id', aluno.id)
      }
    }

    setSincronizando(false)
  }, [user])

  useEffect(() => {
    carregar()
  }, [carregar])

  // Confete quando o banner de Parabéns aparece
  useEffect(() => {
    if (!mostrarParabens) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const rect = canvas.getBoundingClientRect()
    canvas.width = rect.width
    canvas.height = rect.height

    const originX = canvas.width / 2
    const originY = canvas.height * 0.28
    const particulas: Particula[] = []
    for (let i = 0; i < 90; i++) {
      const angulo = Math.random() * Math.PI * 2
      const velocidade = 3 + Math.random() * 7
      particulas.push({
        x: originX,
        y: originY,
        vx: Math.cos(angulo) * velocidade * (Math.random() > 0.5 ? 1 : 0.6),
        vy: Math.sin(angulo) * velocidade - 4,
        rot: Math.random() * 360,
        vrot: (Math.random() - 0.5) * 14,
        cor: CORES_CONFETE[Math.floor(Math.random() * CORES_CONFETE.length)],
        largura: 5 + Math.random() * 5,
        altura: 8 + Math.random() * 6,
        vida: 1,
        formato: Math.random() > 0.5 ? 'rect' : 'circ',
      })
    }

    let frame = 0
    function tick() {
      if (!ctx || !canvas) return
      frame++
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      let vivos = false
      particulas.forEach((p) => {
        p.vx *= 0.985
        p.vy += 0.18
        p.x += p.vx
        p.y += p.vy
        p.rot += p.vrot
        if (frame > 60) p.vida -= 0.02
        if (p.vida > 0 && p.y < canvas.height + 20) {
          vivos = true
          ctx.save()
          ctx.globalAlpha = Math.max(0, p.vida)
          ctx.translate(p.x, p.y)
          ctx.rotate((p.rot * Math.PI) / 180)
          ctx.fillStyle = p.cor
          if (p.formato === 'rect') {
            ctx.fillRect(-p.largura / 2, -p.altura / 2, p.largura, p.altura)
          } else {
            ctx.beginPath()
            ctx.arc(0, 0, p.largura / 2, 0, Math.PI * 2)
            ctx.fill()
          }
          ctx.restore()
        }
      })
      if (vivos && frame < 220) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height)
      }
    }
    tick()

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [mostrarParabens])

  async function marcarTreinoVisto() {
    if (!treinoNovo) return
    setTreinoNovo(null)
    await supabase.from('treinos').update({ visto_pelo_aluno: true }).eq('id', treinoNovo.id)
  }

  // ---- Semana atual (Dom → Sáb) ----
  const agora = new Date()
  const domingo = new Date(agora)
  domingo.setDate(agora.getDate() - agora.getDay())
  const diasSemanaAtual = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(domingo)
    d.setDate(domingo.getDate() + i)
    return d
  })
  const diasComTreino = new Set(
    treinos.flatMap((t) => (t.dias_semana ?? '').split(',').map((s) => s.trim()).filter(Boolean))
  )
  const hojeIdx = agora.getDay()

  // Sequência real de dias consecutivos com treino concluído e salvo (conta a partir de
  // hoje; se hoje ainda não tiver sessão salva, começa a contar de ontem, pra não zerar
  // a sequência só porque o aluno ainda não treinou hoje).
  function calcularStreak(): number {
    const hojeStr = agora.toISOString().slice(0, 10)
    const cursor = new Date(agora)
    if (!diasCompletos.has(hojeStr)) cursor.setDate(cursor.getDate() - 1)
    let streak = 0
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const str = cursor.toISOString().slice(0, 10)
      if (!diasCompletos.has(str)) break
      streak++
      cursor.setDate(cursor.getDate() - 1)
    }
    return streak
  }
  const diasSeguidos = calcularStreak()

  const iniciais = (user?.name ?? 'A').split(' ').slice(0, 2).map((p) => p[0]).join('').toUpperCase()

  const diasAteAvaliacao = proximaAvaliacao
    ? Math.max(0, Math.ceil((proximaAvaliacao.getTime() - agora.getTime()) / (1000 * 60 * 60 * 24)))
    : null

  void alunoId

  return (
    <div className="relative space-y-4">
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-20 h-full w-full" />

      {/* Saudação */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-base text-white/70">Olá,</p>
          <h1 className="text-3xl font-extrabold leading-tight">{user?.name ?? 'Atleta'}</h1>
          <p className="mt-0.5 text-sm text-white/40">Vamos evoluir hoje.</p>
        </div>
        <div className="flex flex-shrink-0 items-center gap-2">
          {alunoId && <AguaBotaoCompacto alunoId={alunoId} />}
          <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-gold text-lg font-extrabold text-white">
            {iniciais}
          </div>
        </div>
      </div>

      {/* Banner: Novo treino disponível */}
      {treinoNovo && (
        <div className="relative flex items-center gap-3 rounded-2xl border border-gold/30 bg-gradient-to-br from-gold/[0.16] to-gold/[0.03] p-3.5">
          <button onClick={marcarTreinoVisto} className="absolute right-2.5 top-2.5 text-white/40 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gold">
            <Dumbbell className="h-[17px] w-[17px] text-graphite-500" />
          </div>
          <div className="min-w-0 flex-1 pr-4">
            <p className="text-[13.5px] font-extrabold">Novo treino disponível!</p>
            <p className="mt-0.5 text-[11.5px] text-white/50">{treinoNovo.nome} foi adicionado pelo seu treinador.</p>
            <Link to="/aluno/treinos" onClick={marcarTreinoVisto} className="mt-2 inline-block rounded-lg bg-gold px-3 py-1.5 text-[11px] font-extrabold text-graphite-500">
              Ver treino
            </Link>
          </div>
        </div>
      )}

      {/* Banner: Parabéns (meta semanal) */}
      {mostrarParabens && (
        <div className="relative rounded-2xl border border-gold/35 bg-gradient-to-br from-gold/20 to-white/[0.02] p-4.5 text-center">
          <button onClick={() => setMostrarParabens(false)} className="absolute right-2.5 top-2.5 text-white/40 hover:text-white">
            <X className="h-3.5 w-3.5" />
          </button>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-gold">
            <PartyPopper className="h-[17px] w-[17px] text-graphite-500" />
          </div>
          <p className="text-base font-black">Parabéns, {user?.name?.split(' ')[0] ?? 'atleta'}!</p>
          <p className="mx-auto mt-1 max-w-[270px] text-xs leading-relaxed text-white/55">
            Você completou os <b className="text-gold">{diasComTreino.size} treinos</b> previstos essa semana. Consistência é o que traz resultado!
          </p>
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-graphite-300 px-3 py-1.5 text-[11.5px] font-extrabold">
            <Flame className="h-4 w-4 text-orange-400" fill="currentColor" />
            {diasComTreino.size}/{diasComTreino.size} esta semana
          </div>
        </div>
      )}

      {/* Dias seguidos + calendário semanal */}
      <div className="rounded-2xl border border-graphite-200 bg-graphite-400 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <p className="text-sm text-white/70">Dias seguidos</p>
            <span className="flex items-center gap-1 rounded-xl bg-graphite-300 px-2.5 py-1 text-sm font-bold">
              <Flame className="h-4 w-4 text-orange-400" fill="currentColor" />
              {diasSeguidos}
            </span>
          </div>
          <button
            onClick={carregar}
            className="flex items-center gap-1.5 rounded-full border border-gold/60 px-3.5 py-1.5 text-xs font-semibold text-gold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${sincronizando ? 'animate-spin' : ''}`} />
            Sincronizar
          </button>
        </div>

        <p className="mt-3 text-sm text-white/40">{MESES[agora.getMonth()]}, {agora.getFullYear()}</p>

        <div className="mt-2 flex items-center gap-2">
          <span className="h-10 w-1 flex-shrink-0 rounded-full bg-gold" />
          <div className="grid flex-1 grid-cols-7 gap-1">
            {diasSemanaAtual.map((d, i) => {
              const passado = i <= hojeIdx
              const dataStr = d.toISOString().slice(0, 10)
              const treinouNoDia = diasCompletos.has(dataStr)
              return (
                <div key={i} className="flex flex-col items-center gap-1.5">
                  <span className="text-xs font-bold text-white/70">{LETRAS[i]}</span>
                  <span className="relative flex h-5 w-5 items-center justify-center">
                    <span className={`text-sm ${i === hojeIdx ? 'font-bold text-white' : 'text-white/40'}`}>
                      {d.getDate()}
                    </span>
                    {treinouNoDia && (
                      <Flame
                        className="absolute -right-1.5 -top-1 h-3 w-3 text-orange-400"
                        fill="currentColor"
                      />
                    )}
                  </span>
                  <span
                    className={`h-1 w-6 rounded-full ${
                      treinouNoDia ? 'bg-gold' : passado ? 'bg-gold/20' : 'bg-graphite-100'
                    }`}
                  />
                </div>
              )
            })}
          </div>
          <ChevronRight className="h-4 w-4 flex-shrink-0 text-white/30" />
        </div>
      </div>

      {/* Treino de hoje */}
      <div className="relative overflow-hidden rounded-2xl border border-graphite-200 bg-graphite-400 p-4 shadow-lg shadow-black/10">
        <ClipboardList className="absolute -right-2 top-1/2 h-28 w-28 -translate-y-1/2 text-white/[0.04]" />
        <div className="relative flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Dumbbell className="h-5 w-5 flex-shrink-0 text-gold" />
              <p className="text-sm font-semibold">Treino de hoje</p>
            </div>
            {treinoHoje ? (
              <>
                <p className="mt-3 truncate text-lg font-bold">{treinoHoje.nome}</p>
                {treinoHojeLiberado ? (
                  <p className="mt-1 text-sm text-white/40">{exFeitos}/{exTotal} exercícios concluídos</p>
                ) : (
                  <p className="mt-1 max-w-[220px] text-sm text-amber-400">
                    Conclua o treino anterior da sua periodização para liberar este.
                  </p>
                )}
              </>
            ) : treinos.length === 0 ? (
              <>
                <p className="mt-3 text-lg font-bold">Nenhum treino disponível</p>
                <p className="mt-1 max-w-[220px] text-sm text-white/40">
                  Seu treinador ainda não prescreveu um treino para você.
                </p>
              </>
            ) : (
              <>
                <p className="mt-3 text-lg font-bold">Nenhum treino hoje</p>
                <p className="mt-1 max-w-[220px] text-sm text-white/40">
                  Não há treino programado para hoje. Aproveite para descansar.
                </p>
              </>
            )}
          </div>
          {treinoHoje && treinoHojeLiberado && (
            <Link
              to={`/aluno/treinos?treino=${treinoHoje.id}`}
              className="flex flex-shrink-0 items-center gap-1 rounded-full border border-gold/40 bg-graphite-300/60 px-3.5 py-2 text-xs font-bold text-gold shadow-md shadow-black/20"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              Ver Treino
            </Link>
          )}
        </div>
      </div>

      {treinos.length > 0 && (
        <button
          onClick={() => setListaExpandida((v) => !v)}
          className="-mt-2 flex w-full items-center justify-center gap-1 text-xs font-medium text-white/40 hover:text-white/65"
        >
          Ver Todos os Treinos
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${listaExpandida ? 'rotate-180' : ''}`} />
        </button>
      )}

      {listaExpandida && (
        <div className="-mt-2 space-y-4">
          {[...treinos].reverse().map((t) => {
            const liberado = treinosDesbloqueados.has(t.id)
            return (
              <div
                key={t.id}
                className={`relative overflow-hidden rounded-2xl border border-graphite-200 bg-graphite-400 p-4 shadow-lg shadow-black/10 ${liberado ? '' : 'opacity-60'}`}
              >
                <div className="relative flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    {t.dias_semana && (
                      <p className="text-[10px] font-bold uppercase tracking-wide text-white/35">
                        {t.dias_semana}
                      </p>
                    )}
                    <p className="mt-1 truncate text-base font-bold">{t.nome}</p>
                    <p className="mt-0.5 text-xs text-white/40">
                      {liberado ? `${exerciciosPorTreino[t.id] ?? 0} exercícios` : 'Bloqueado — conclua o anterior primeiro'}
                    </p>
                  </div>
                  {liberado ? (
                    <Link
                      to={`/aluno/treinos?treino=${t.id}`}
                      className="flex flex-shrink-0 items-center gap-1 rounded-full border border-gold/40 bg-graphite-300/60 px-3.5 py-2 text-xs font-bold text-gold shadow-md shadow-black/20"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                      Ver Treino
                    </Link>
                  ) : (
                    <span className="flex flex-shrink-0 items-center gap-1 rounded-full border border-white/10 px-3.5 py-2 text-xs font-bold text-white/30">
                      <Lock className="h-3.5 w-3.5" />
                      Bloqueado
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Resumo rápido */}
      <div className="rounded-2xl border border-graphite-200 bg-graphite-400 p-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold">Resumo rápido</p>
          <Link to="/aluno/evolucao" className="flex items-center gap-0.5 text-xs font-semibold text-gold">
            Ver tudo <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          <div className="flex flex-col items-center rounded-xl border border-graphite-200 bg-graphite-500/60 px-1 py-3 text-center">
            <CheckSquare className="h-5 w-5 text-emerald-400" />
            <p className="mt-2 text-sm font-extrabold leading-none">{exFeitos}/{exTotal}</p>
            <p className="mt-1 text-[9px] leading-tight text-white/50">Exercícios concluídos</p>
          </div>
          <div className="flex flex-col items-center rounded-xl border border-graphite-200 bg-graphite-500/60 px-1 py-3 text-center">
            <Footprints className="h-5 w-5 text-sky-400" />
            <p className="mt-2 text-sm font-extrabold leading-none">{corridasSemana}</p>
            <p className="mt-1 text-[9px] leading-tight text-white/50">Corridas na semana</p>
          </div>
          <div className="flex flex-col items-center rounded-xl border border-graphite-200 bg-graphite-500/60 px-1 py-3 text-center">
            <CalendarDays className="h-5 w-5 text-purple-400" />
            <p className="mt-1 text-[9px] leading-tight text-white/50">Próxima avaliação</p>
            <p className="mt-0.5 text-[11px] font-extrabold leading-none">
              {proximaAvaliacao ? proximaAvaliacao.toLocaleDateString('pt-BR') : 'A definir'}
            </p>
            {diasAteAvaliacao !== null && (
              <p className="mt-1 text-[9px] leading-tight text-white/50">Em {diasAteAvaliacao} dias</p>
            )}
          </div>
          <Link to="/aluno/evolucao" className="flex flex-col items-center rounded-xl border border-graphite-200 bg-graphite-500/60 px-1 py-3 text-center">
            <TrendingUp className="h-5 w-5 text-gold" />
            <p className="mt-2 text-[11px] font-extrabold leading-none">Evolução</p>
            <p className="mt-1 text-[9px] leading-tight text-white/50">Acompanhe seus resultados</p>
          </Link>
        </div>
      </div>

      {/* Plano de corrida */}
      <div className="flex items-center gap-3 rounded-2xl border border-graphite-200 bg-graphite-400 p-4">
        <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-gold/40 bg-gold/5">
          <Footprints className="h-5 w-5 text-gold" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">Plano de corrida</p>
          <p className="truncate text-xs text-white/40">
            {temPlanoCorrida ? 'Seu plano da semana está disponível.' : 'Nenhum plano cadastrado ainda.'}
          </p>
        </div>
        <Link to="/aluno/corrida" className="flex-shrink-0">
          <button className="flex items-center gap-1 rounded-full border border-gold/60 px-4 py-1.5 text-xs font-semibold text-gold">
            <ArrowRight className="h-3.5 w-3.5" />
            Ver plano
          </button>
        </Link>
      </div>
    </div>
  )
}
