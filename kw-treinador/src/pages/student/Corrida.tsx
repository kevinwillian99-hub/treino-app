import { useEffect, useMemo, useState } from 'react'
import { Info, Check, Play, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/Button'

interface Segmento {
  id: string
  ordem: number
  tipo: string
  distancia_km: number | null
  ritmo: string | null
}

interface DiaCorrida {
  id: string
  dia_semana: string
  semana: number
  concluido: boolean
  segmentos: Segmento[]
}

const TIPO_COR: Record<string, string> = {
  REG: '#93c5fd', ROD: '#6ee7b7', RUN: '#FEBC03', LG: '#c4b5fd',
  INT: '#fca5a5', FAR: '#fdba74', AQC: '#67e8f9',
}
const TIPO_NOME: Record<string, string> = {
  REG: 'Regenerativo', ROD: 'Rodagem', RUN: 'Ritmo de Prova', LG: 'Longo',
  INT: 'Intervalado', FAR: 'Fartlek', AQC: 'Aquecimento/Soltura',
}
const TIPO_DESC: Record<string, string> = {
  REG: 'Ritmo bem leve, focado em recuperação ativa entre estímulos mais fortes.',
  ROD: 'Ritmo confortável e constante — constrói sua base aeróbica.',
  RUN: 'O ritmo que você quer sustentar no dia da prova.',
  LG: 'Corrida mais longa, em ritmo controlado — desenvolve resistência.',
  INT: 'Tiros curtos de alta intensidade, com pausas de recuperação entre eles.',
  FAR: 'Variações livres de ritmo durante a corrida — mistura estímulos.',
  AQC: 'Preparação antes do estímulo principal, ou desaceleração no final.',
}
const diasOrdem = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
const diasAbrev: Record<string, string> = {
  Segunda: 'SEG', Terça: 'TER', Quarta: 'QUA', Quinta: 'QUI', Sexta: 'SEX', Sábado: 'SÁB', Domingo: 'DOM',
}

/** Formata automaticamente mm:ss enquanto o aluno digita, sem precisar escrever os dois pontos. */
function maskTempo(v: string) {
  const raw = v.replace(/\D/g, '').slice(0, 5)
  if (raw.length > 2) return raw.slice(0, raw.length - 2) + ':' + raw.slice(-2)
  return raw
}

export function StudentCorrida() {
  const { user } = useAuth()
  const [alunoInfo, setAlunoInfo] = useState<{ id: string; trainer_id: string } | null>(null)
  const [nomePlano, setNomePlano] = useState('')
  const [todosDias, setTodosDias] = useState<DiaCorrida[]>([])
  const [semanaAtual, setSemanaAtual] = useState(1)
  const [focoId, setFocoId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const [iniciados, setIniciados] = useState<Set<string>>(new Set())
  const [infoAberto, setInfoAberto] = useState<string | null>(null)
  const [sheetAberto, setSheetAberto] = useState<DiaCorrida | null>(null)
  const [tempoInput, setTempoInput] = useState('')
  const [toast, setToast] = useState<{ icon: 'play' | 'check'; texto: string } | null>(null)

  useEffect(() => {
    async function load() {
      if (!user) return
      const { data: aluno } = await supabase
        .from('alunos')
        .select('id, trainer_id')
        .eq('profile_id', user.id)
        .single()
      if (!aluno) {
        setLoading(false)
        return
      }
      setAlunoInfo(aluno as { id: string; trainer_id: string })
      const { data: plano } = await supabase
        .from('planos_corrida')
        .select('id, nome')
        .eq('aluno_id', aluno.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single()
      if (plano) {
        setNomePlano(plano.nome)
        const { data: diasData } = await supabase
          .from('corrida_dias')
          .select('id, dia_semana, semana, concluido, corrida_segmentos(id, ordem, tipo, distancia_km, ritmo)')
          .eq('plano_id', plano.id)
          .order('ordem', { referencedTable: 'corrida_segmentos', ascending: true })
        const lista = ((diasData ?? []) as unknown as (DiaCorrida & { corrida_segmentos: Segmento[] })[]).map((d) => ({
          ...d,
          semana: d.semana ?? 1,
          segmentos: d.corrida_segmentos ?? [],
        }))
        lista.sort((a, b) => diasOrdem.indexOf(a.dia_semana) - diasOrdem.indexOf(b.dia_semana))
        setTodosDias(lista)
      }
      setLoading(false)
    }
    load()
  }, [user])

  const totalSemanas = Math.max(1, ...todosDias.map((d) => d.semana))
  const diasSemana = useMemo(() => todosDias.filter((d) => d.semana === semanaAtual), [todosDias, semanaAtual])
  const treinoDias = diasSemana.filter((d) => d.segmentos.length > 0)
  const feitos = treinoDias.filter((d) => d.concluido).length

  // Foco automático: primeiro treino ainda não concluído da semana; senão, o primeiro dia.
  useEffect(() => {
    if (diasSemana.length === 0) return
    const proximo = diasSemana.find((d) => d.segmentos.length > 0 && !d.concluido)
    setFocoId((proximo ?? diasSemana[0]).id)
    setInfoAberto(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [semanaAtual, todosDias.length])

  const diaFoco = diasSemana.find((d) => d.id === focoId) ?? diasSemana[0]

  function mostrarToast(icon: 'play' | 'check', texto: string) {
    setToast({ icon, texto })
    setTimeout(() => setToast(null), 3400)
  }

  function iniciar(dia: DiaCorrida) {
    setIniciados((prev) => new Set(prev).add(dia.id))
    mostrarToast('play', 'Treino iniciado! Boa corrida.')
  }

  function abrirConcluir(dia: DiaCorrida) {
    setTempoInput('')
    setSheetAberto(dia)
  }

  async function confirmarConclusao() {
    const dia = sheetAberto
    if (!dia || !alunoInfo) return
    setSheetAberto(null)
    setTodosDias((prev) => prev.map((d) => (d.id === dia.id ? { ...d, concluido: true } : d)))
    await supabase.from('corrida_dias').update({ concluido: true }).eq('id', dia.id)

    const distanciaTotal = dia.segmentos.reduce((s, seg) => s + (seg.distancia_km ?? 0), 0)
    const m = tempoInput.match(/^(\d{1,3}):(\d{2})$/)
    let paceTxt = ''
    let dados: { distancia_km?: number; tempo_total?: string; pace_medio?: string } | null = null

    if (m && distanciaTotal > 0) {
      const mm = parseInt(m[1]); const ss = parseInt(m[2])
      const totalSeg = mm * 60 + ss
      const paceSeg = Math.round(totalSeg / distanciaTotal)
      const pm = Math.floor(paceSeg / 60); const ps = paceSeg % 60
      paceTxt = `${pm}' ${String(ps).padStart(2, '0')}" /km`
      dados = {
        distancia_km: Math.round(distanciaTotal * 10) / 10,
        tempo_total: mm >= 60
          ? `${Math.floor(mm / 60)}h${String(mm % 60).padStart(2, '0')}min${String(ss).padStart(2, '0')}s`
          : `${mm}min${String(ss).padStart(2, '0')}s`,
        pace_medio: paceTxt,
      }
    }

    await supabase.from('notificacoes').insert({
      user_id: alunoInfo.trainer_id,
      titulo: 'Corrida Finalizada',
      mensagem: `${user?.name ?? 'Seu aluno'} finalizou a corrida.`,
      tipo: 'corrida_finalizada',
      dados,
    })
    mostrarToast('check', paceTxt ? `Concluído · pace ${paceTxt} · treinador avisado` : 'Concluído · treinador avisado')
  }

  if (loading) return <p className="text-sm text-white/40">Carregando plano...</p>

  if (!nomePlano) {
    return (
      <div className="space-y-2 text-center">
        <h1 className="text-lg font-bold">Nenhum plano de corrida</h1>
        <p className="text-sm text-white/40">Seu treinador ainda não cadastrou um plano para você.</p>
      </div>
    )
  }

  return (
    <div className="relative pb-6">
      <h1 className="text-[23px] font-extrabold tracking-tight">Plano de Corrida</h1>
      <p className="mt-0.5 text-xs text-white/35">
        {nomePlano} <span className="text-white/20">·</span>{' '}
        <span className="font-semibold text-gold">{feitos}/{treinoDias.length}</span> esta semana
      </p>

      {totalSemanas > 1 && (
        <div className="mt-3 flex items-center justify-between rounded-xl border border-graphite-200 bg-graphite-400/60 px-3 py-2">
          <button
            onClick={() => setSemanaAtual(Math.max(1, semanaAtual - 1))}
            disabled={semanaAtual === 1}
            className="text-white/40 disabled:opacity-20"
          >
            ‹
          </button>
          <p className="text-xs font-semibold">Semana {semanaAtual} de {totalSemanas}</p>
          <button
            onClick={() => setSemanaAtual(Math.min(totalSemanas, semanaAtual + 1))}
            disabled={semanaAtual === totalSemanas}
            className="text-white/40 disabled:opacity-20"
          >
            ›
          </button>
        </div>
      )}

      {/* Tira da semana */}
      <div className="mt-5 mb-6 flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
        {diasSemana.map((d) => {
          const ativo = d.id === focoId
          const cor = d.segmentos.length === 0 ? 'transparent' : d.concluido ? '#34d399' : '#FEBC03'
          return (
            <button
              key={d.id}
              onClick={() => { if (d.segmentos.length > 0) { setFocoId(d.id); setInfoAberto(null) } }}
              className={`flex w-11 flex-shrink-0 flex-col items-center gap-1.5 rounded-xl py-2.5 transition-colors ${
                ativo ? 'bg-white/[0.06]' : ''
              } ${d.segmentos.length === 0 ? 'opacity-35' : ''}`}
            >
              <span className={`text-[10.5px] font-bold tracking-wide ${ativo ? 'text-white' : 'text-white/40'}`}>
                {diasAbrev[d.dia_semana]}
              </span>
              <span className="h-1 w-1 rounded-full" style={{ background: cor }} />
            </button>
          )
        })}
      </div>

      {/* Card em destaque */}
      {diaFoco && (
        diaFoco.segmentos.length === 0 ? (
          <div className="relative rounded-2xl border border-white/[0.06] bg-graphite-400 p-5">
            <div className="absolute inset-x-5 top-0 h-[2px] rounded bg-white/10" />
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-white/30">
              {diasAbrev[diaFoco.dia_semana]}
            </p>
            <p className="mt-2 text-[22px] font-extrabold tracking-tight">Dia de descanso</p>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-white/40">
              Aproveite pra recuperar — o corpo evolui no descanso também.
            </p>
          </div>
        ) : (
          <div className="relative rounded-2xl border border-white/[0.06] bg-graphite-400 p-5">
            <div className="absolute inset-x-5 top-0 h-[2px] rounded bg-gradient-to-r from-gold to-transparent" />
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-gold">Próximo treino</p>
                <p className="mt-1.5 text-[22px] font-extrabold tracking-tight">{diasAbrev[diaFoco.dia_semana]}</p>
              </div>
            </div>

            <div className="relative mt-4">
              {diaFoco.segmentos.map((seg, si) => {
                const key = `${diaFoco.id}-${si}`
                const aberto = infoAberto === key
                return (
                  <div key={seg.id} className="relative py-2.5 pl-5">
                    {si < diaFoco.segmentos.length - 1 && (
                      <span className="absolute bottom-[-10px] left-[4.5px] top-6 w-px bg-white/[0.08]" />
                    )}
                    <span
                      className="absolute left-0 top-3.5 h-[9px] w-[9px] rounded-full"
                      style={{ background: TIPO_COR[seg.tipo] }}
                    />
                    <div className="flex items-center gap-1.5">
                      <p className="text-[13.5px] font-semibold">{TIPO_NOME[seg.tipo]}</p>
                      <button
                        onClick={() => setInfoAberto(aberto ? null : key)}
                        className={aberto ? 'text-gold' : 'text-white/20'}
                      >
                        <Info className="ml-auto h-3 w-3" />
                      </button>
                    </div>
                    <p className="mt-0.5 text-[11.5px] tabular-nums text-white/40">
                      {seg.distancia_km ?? '—'} km {seg.ritmo ? `· ${seg.ritmo}` : ''}
                    </p>
                    {aberto && (
                      <p className="mt-2 text-[11px] leading-relaxed text-white/45">{TIPO_DESC[seg.tipo]}</p>
                    )}
                  </div>
                )
              })}
            </div>

            {diaFoco.concluido ? (
              <div className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/25 py-3.5 text-[12.5px] font-bold text-emerald-400">
                <Check className="h-4 w-4" /> Treino concluído
              </div>
            ) : iniciados.has(diaFoco.id) ? (
              <button
                onClick={() => abrirConcluir(diaFoco)}
                className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gold py-3.5 text-[12.5px] font-bold text-graphite-500"
              >
                <Check className="h-4 w-4" /> Concluir treino
              </button>
            ) : (
              <button
                onClick={() => iniciar(diaFoco)}
                className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gold py-3.5 text-[12.5px] font-bold text-graphite-500"
              >
                <Play className="h-3.5 w-3.5" /> Iniciar treino
              </button>
            )}
          </div>
        )
      )}

      {/* Restante da semana */}
      {diasSemana.length > 1 && (
        <>
          <p className="mb-1 mt-7 text-[10.5px] font-bold uppercase tracking-wider text-white/30">
            Restante da semana
          </p>
          <div>
            {diasSemana.filter((d) => d.id !== focoId).map((d) => {
              const distTotal = d.segmentos.reduce((s, seg) => s + (seg.distancia_km ?? 0), 0)
              return (
                <button
                  key={d.id}
                  onClick={() => { if (d.segmentos.length > 0) { setFocoId(d.id); setInfoAberto(null) } }}
                  className="flex w-full items-center gap-3.5 py-3 text-left"
                >
                  <div className="w-11 flex-shrink-0">
                    <p className="text-[11px] font-bold text-white/50">{diasAbrev[d.dia_semana]}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    {d.segmentos.length === 0 ? (
                      <span className="text-xs text-white/25">Descanso</span>
                    ) : (
                      <span className="text-xs text-white/70">
                        {d.segmentos.map((s) => s.tipo).join(' → ')}
                        <span className="tabular-nums text-white/30"> · {distTotal}km</span>
                      </span>
                    )}
                  </div>
                  {d.concluido && <Check className="h-4 w-4 flex-shrink-0 text-emerald-400" />}
                </button>
              )
            })}
          </div>
        </>
      )}

      {/* Bottom sheet — concluir treino */}
      {sheetAberto && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75"
          onClick={() => setSheetAberto(null)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border-t border-white/[0.07] bg-graphite-400 px-6 pb-8 pt-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-5 h-1 w-9 rounded-full bg-white/15" />
            <div className="flex items-center justify-between">
              <p className="text-base font-bold tracking-tight">Concluir {diasAbrev[sheetAberto.dia_semana]}</p>
              <button onClick={() => setSheetAberto(null)} className="text-white/40">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1.5 text-xs text-white/40">
              Distância prevista:{' '}
              <span className="font-bold text-gold tabular-nums">
                {sheetAberto.segmentos.reduce((s, seg) => s + (seg.distancia_km ?? 0), 0)} km
              </span>
            </p>
            <p className="mb-2 mt-5 text-[10.5px] font-bold uppercase tracking-wider text-white/30">Tempo total</p>
            <input
              value={tempoInput}
              onChange={(e) => setTempoInput(maskTempo(e.target.value))}
              inputMode="numeric"
              placeholder="00:00"
              maxLength={6}
              className="w-full rounded-2xl border border-white/10 bg-graphite-600 p-4 text-center text-[28px] font-bold tracking-[3px] text-white focus:border-gold/40 focus:outline-none"
            />
            <Button className="mt-4 w-full" onClick={confirmarConclusao}>
              Calcular pace e enviar
            </Button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-graphite-300/95 px-4 py-3.5 shadow-2xl backdrop-blur">
          <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-gold/15 text-gold">
            {toast.icon === 'play' ? <Play className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
          </span>
          <span className="text-xs font-medium">{toast.texto}</span>
        </div>
      )}
    </div>
  )
}
