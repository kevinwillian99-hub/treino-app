import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft, Bell, BellOff, CheckCheck, Trash2, ChevronRight,
  Dumbbell, Footprints, MessageCircle, AlertTriangle, Clock3, Send, Check, UserCheck, Star, Clock, Sparkles, Play,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'

type TipoNotificacao =
  | 'treino_finalizado'
  | 'treino_iniciado'
  | 'corrida_finalizada'
  | 'treino_vencido'
  | 'feedback_recebido'
  | 'treino_prestes_vencer'
  | 'aluno_online'
  | 'novo_cadastro'
  // tipos antigos, mantidos por compatibilidade com notificações já existentes
  | 'treino' | 'corrida' | 'avaliacao' | 'mensagem' | 'geral'

interface DadosCorrida {
  distancia_km?: number
  pace_medio?: string
  tempo_total?: string
  texto?: string
  aluno_id?: string
  aluno_nome?: string
  estrelas?: number
  comentario?: string
  duracao_segundos?: number
}

interface Notificacao {
  id: string
  titulo: string
  mensagem: string | null
  tipo: TipoNotificacao | null
  dados: DadosCorrida | null
  lida: boolean
  created_at: string
}

const ICONE_POR_TIPO: Record<TipoNotificacao, { icon: typeof Dumbbell; cor: string; bg: string }> = {
  treino_finalizado: { icon: Dumbbell, cor: 'text-gold', bg: 'bg-gold/15' },
  treino_iniciado: { icon: Play, cor: 'text-emerald-400', bg: 'bg-emerald-400/15' },
  corrida_finalizada: { icon: Footprints, cor: 'text-sky-400', bg: 'bg-sky-400/15' },
  treino_vencido: { icon: AlertTriangle, cor: 'text-red-400', bg: 'bg-red-400/15' },
  feedback_recebido: { icon: MessageCircle, cor: 'text-emerald-400', bg: 'bg-emerald-400/15' },
  treino_prestes_vencer: { icon: Clock3, cor: 'text-amber-400', bg: 'bg-amber-400/15' },
  aluno_online: { icon: UserCheck, cor: 'text-indigo-400', bg: 'bg-indigo-400/15' },
  novo_cadastro: { icon: Sparkles, cor: 'text-gold', bg: 'bg-gold/15' },
  // legado
  treino: { icon: Dumbbell, cor: 'text-gold', bg: 'bg-gold/15' },
  corrida: { icon: Footprints, cor: 'text-sky-400', bg: 'bg-sky-400/15' },
  avaliacao: { icon: MessageCircle, cor: 'text-purple-400', bg: 'bg-purple-400/15' },
  mensagem: { icon: MessageCircle, cor: 'text-emerald-400', bg: 'bg-emerald-400/15' },
  geral: { icon: Bell, cor: 'text-white/60', bg: 'bg-white/10' },
}

interface Props {
  voltarPara: string
  /** Só o treinador gera alertas automáticos de Treino Vencido / Prestes a Vencer. */
  gerarAlertasDeVencimento?: boolean
}

/**
 * Central de Notificações — reprodução fiel do modelo de referência aprovado:
 * abas Não lidas / Lidas / Todas (com contadores), lista plana sem cabeçalhos de data,
 * cada cartão com ícone colorido por tipo, seta indicando que é tocável, linha de
 * estatísticas para corridas, data+hora e tempo relativo, e rodapé fixo com
 * "Marcar todas como lidas" e "Excluir todas".
 */
export function NotificacoesCentral({ voltarPara, gerarAlertasDeVencimento }: Props) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [notificacoes, setNotificacoes] = useState<Notificacao[]>([])
  const [loading, setLoading] = useState(true)
  const [aba, setAba] = useState<'nao_lidas' | 'lidas' | 'todas'>('nao_lidas')
  const [respondendoId, setRespondendoId] = useState<string | null>(null)
  const [respostaTexto, setRespostaTexto] = useState('')
  const [enviandoResposta, setEnviandoResposta] = useState(false)
  const [respostasEnviadas, setRespostasEnviadas] = useState<Set<string>>(new Set())

  // Gera (uma vez, sem duplicar) os alertas de "Treino Vencido" e "Treino Prestes a Vencer"
  // com base nos planos reais dos alunos — vencido = data_fim já passou; prestes a vencer =
  // vence nos próximos 3 dias.
  async function gerarAlertasPlanos() {
    if (!user) return
    const hoje = new Date().toISOString().slice(0, 10)
    const em3dias = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)

    const { data: planos } = await supabase
      .from('planos')
      .select('id, nome, data_fim, alunos(nome)')
      .eq('trainer_id', user.id)
      .not('data_fim', 'is', null)

    if (!planos) return

    for (const plano of planos as unknown as { id: string; nome: string; data_fim: string; alunos: { nome: string } | null }[]) {
      try {
        const nomeAluno = plano.alunos?.nome ?? 'Um aluno'
        const vencido = plano.data_fim < hoje
        const prestesAVencer = !vencido && plano.data_fim <= em3dias

        if (!vencido && !prestesAVencer) continue

        const tipoAlerta = vencido ? 'treino_vencido' : 'treino_prestes_vencer'
        const { data: existente } = await supabase
          .from('notificacoes')
          .select('id')
          .eq('user_id', user.id)
          .eq('tipo', tipoAlerta)
          .eq('dados->>plano_id', plano.id)
          .maybeSingle()

        if (existente) continue

        await supabase.from('notificacoes').insert({
          user_id: user.id,
          titulo: vencido ? 'Treino Vencido' : 'Treino Prestes a Vencer',
          mensagem: vencido
            ? `${nomeAluno} teve o mesociclo ${plano.nome} vencido.`
            : `O treino de ${nomeAluno} está prestes a vencer.`,
          tipo: tipoAlerta,
          dados: { plano_id: plano.id },
        })
      } catch (err) {
        console.error('Erro ao processar alerta de vencimento para um plano:', err)
      }
    }
  }

  async function carregar() {
    if (!user) return
    if (gerarAlertasDeVencimento) {
      try {
        await gerarAlertasPlanos()
      } catch (err) {
        // Nunca deixa a geração de alertas de vencimento impedir a central de
        // carregar as notificações reais — isso é só um "extra" por cima.
        console.error('Erro ao gerar alertas de vencimento:', err)
      }
    }
    const { data, error } = await supabase
      .from('notificacoes')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) console.error('Erro ao carregar notificações:', error)
    setNotificacoes((data as Notificacao[]) ?? [])
    setLoading(false)
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  const naoLidas = notificacoes.filter((n) => !n.lida)
  const lidas = notificacoes.filter((n) => n.lida)

  async function marcarTodasLidas() {
    if (naoLidas.length === 0 || !user) return
    setNotificacoes((prev) => prev.map((n) => ({ ...n, lida: true })))
    await supabase.from('notificacoes').update({ lida: true }).eq('user_id', user.id).eq('lida', false)
  }

  // Marca como lida no banco (zera o contador do sino pras próximas visitas), mas sem
  // mudar a aparência da tela nesta sessão — assim o treinador ainda vê, com o destaque
  // de "não lida", tudo que chegou desde a última vez que abriu a central.
  async function marcarTodasLidasSilencioso() {
    if (!user) return
    await supabase.from('notificacoes').update({ lida: true }).eq('user_id', user.id).eq('lida', false)
  }

  // Assim que a central é aberta, marca tudo como lido no banco (o sino já soma zerado
  // na próxima vez), sem esvaziar a aba "Não lidas" enquanto o treinador ainda está olhando.
  useEffect(() => {
    if (!loading && notificacoes.some((n) => !n.lida)) {
      marcarTodasLidasSilencioso()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading])

  async function excluirTodas() {
    if (!user || notificacoes.length === 0) return
    const anteriores = notificacoes
    setNotificacoes([])
    const { error } = await supabase.from('notificacoes').delete().eq('user_id', user.id)
    if (error) {
      console.error('Erro ao excluir notificações:', error.message)
      setNotificacoes(anteriores) // reverte se a exclusão falhou de verdade no banco
    }
  }

  async function excluirNotificacao(id: string) {
    const anteriores = notificacoes
    setNotificacoes((prev) => prev.filter((n) => n.id !== id))
    const { error } = await supabase.from('notificacoes').delete().eq('id', id)
    if (error) {
      console.error('Erro ao excluir notificação:', error.message)
      setNotificacoes(anteriores) // reverte se a exclusão falhou de verdade no banco
    }
  }

  async function marcarUmaLida(id: string) {
    setNotificacoes((prev) => prev.map((n) => (n.id === id ? { ...n, lida: true } : n)))
    await supabase.from('notificacoes').update({ lida: true }).eq('id', id)
  }

  function abrirNotificacao(n: Notificacao) {
    if (!n.lida) marcarUmaLida(n.id)
    if (n.tipo === 'feedback_recebido') {
      setRespondendoId((atual) => (atual === n.id ? null : n.id))
      setRespostaTexto('')
    }
    if ((n.tipo === 'aluno_online' || n.tipo === 'novo_cadastro') && n.dados?.aluno_id) {
      navigate(`/treinador/alunos/${n.dados.aluno_id}`)
    }
  }

  async function enviarResposta(n: Notificacao) {
    if (!user || !respostaTexto.trim() || !n.dados?.aluno_id) return
    setEnviandoResposta(true)
    await supabase.from('mensagens').insert({
      trainer_id: user.id,
      aluno_id: n.dados.aluno_id,
      remetente: 'trainer',
      conteudo: respostaTexto.trim(),
    })
    setEnviandoResposta(false)
    setRespostasEnviadas((prev) => new Set(prev).add(n.id))
    setRespondendoId(null)
    setRespostaTexto('')
  }

  function formatarDuracaoNotif(totalSegundos: number): string {
    const h = Math.floor(totalSegundos / 3600)
    const m = Math.floor((totalSegundos % 3600) / 60)
    const s = totalSegundos % 60
    if (h > 0) return `${String(h).padStart(2, '0')}h${String(m).padStart(2, '0')}min${String(s).padStart(2, '0')}s`
    return `${m}min${String(s).padStart(2, '0')}s`
  }

  function formatarDiaHora(iso: string) {
    const d = new Date(iso)
    const hoje = new Date()
    const ontem = new Date(Date.now() - 86400000)
    const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    if (d.toDateString() === hoje.toDateString()) return `Hoje · ${hora}`
    if (d.toDateString() === ontem.toDateString()) return `Ontem · ${hora}`
    return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} · ${hora}`
  }

  function formatarRelativo(iso: string) {
    const diffMs = Date.now() - new Date(iso).getTime()
    const min = Math.floor(diffMs / 60000)
    if (min < 5) return 'Há poucos minutos'
    if (min < 60) return `Há ${min} minutos`
    const horas = Math.floor(min / 60)
    if (horas < 24) return `Há ${horas} hora${horas > 1 ? 's' : ''}`
    const dias = Math.floor(horas / 24)
    return `Há ${dias} dia${dias > 1 ? 's' : ''}`
  }

  const lista = aba === 'nao_lidas' ? naoLidas : aba === 'lidas' ? lidas : notificacoes

  return (
    <div className="space-y-4 pb-20">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(voltarPara)}
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-graphite-300 text-white/70 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <h1 className="text-lg font-bold">Notificações</h1>
      </div>

      <div>
        <div className="flex justify-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
          <button
            onClick={() => setAba('todas')}
            className={`flex-shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              aba === 'todas' ? 'border-gold bg-gold/10 text-gold' : 'border-graphite-100 text-white/50'
            }`}
          >
            Todas ({notificacoes.length})
          </button>
          <button
            onClick={() => setAba('nao_lidas')}
            className={`flex-shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              aba === 'nao_lidas' ? 'border-gold bg-gold/10 text-gold' : 'border-graphite-100 text-white/50'
            }`}
          >
            Não lidas ({naoLidas.length})
          </button>
          <button
            onClick={() => setAba('lidas')}
            className={`flex-shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              aba === 'lidas' ? 'border-gold bg-gold/10 text-gold' : 'border-graphite-100 text-white/50'
            }`}
          >
            Lidas ({lidas.length})
          </button>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-white/40">Carregando...</p>
      ) : lista.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-16 text-center">
          <BellOff className="h-7 w-7 text-white/15" />
          <p className="text-sm text-white/30">
            {aba === 'nao_lidas' ? 'Nenhuma notificação não lida.' : aba === 'lidas' ? 'Nenhuma notificação lida ainda.' : 'Nenhuma notificação ainda.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {lista.map((n) => {
            const tipo = ICONE_POR_TIPO[n.tipo ?? 'geral'] ?? ICONE_POR_TIPO.geral
            const Icone = tipo.icon
            const respondendo = respondendoId === n.id
            const jaRespondeu = respostasEnviadas.has(n.id)
            return (
              <div
                key={n.id}
                onClick={() => abrirNotificacao(n)}
                role="button"
                tabIndex={0}
                className={`relative flex w-full cursor-pointer gap-3 rounded-2xl border p-3.5 text-left ${
                  !n.lida ? 'border-gold/20 bg-gold/[0.06]' : 'border-graphite-200 bg-graphite-400'
                }`}
              >
                {!n.lida && (
                  <span className="absolute left-0 top-3.5 h-[calc(100%-1.75rem)] w-[3px] rounded-full bg-gold" />
                )}
                <div className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full ${tipo.bg}`}>
                  <Icone className={`h-5 w-5 ${tipo.cor}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold leading-snug">{n.titulo}</p>
                    <div className="flex flex-shrink-0 items-center gap-1">
                      <button
                        onClick={(e) => { e.stopPropagation(); excluirNotificacao(n.id) }}
                        className="rounded-lg p-1 text-white/25 hover:text-red-400"
                        aria-label="Excluir notificação"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <ChevronRight
                        className={`h-4 w-4 text-white/20 transition-transform ${
                          n.tipo === 'feedback_recebido' && respondendo ? 'rotate-90' : ''
                        }`}
                      />
                    </div>
                  </div>
                  {n.mensagem && (
                    <p className="mt-0.5 text-xs leading-snug text-white/50">{n.mensagem}</p>
                  )}

                  {n.tipo === 'corrida_finalizada' && n.dados && (
                    <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-xl border border-graphite-200 bg-graphite-500/40 p-2.5">
                      <div className="text-center">
                        <p className="text-sm font-bold text-white">{n.dados.distancia_km ?? '—'}km</p>
                        <p className="mt-0.5 text-[9px] text-white/35">Distância</p>
                      </div>
                      <div className="border-x border-graphite-200 text-center">
                        <p className="text-sm font-bold text-white">{n.dados.pace_medio ?? '—'}</p>
                        <p className="mt-0.5 text-[9px] text-white/35">Pace Médio</p>
                      </div>
                      <div className="text-center">
                        <p className="text-sm font-bold text-white">{n.dados.tempo_total ?? '—'}</p>
                        <p className="mt-0.5 text-[9px] text-white/35">Tempo Total</p>
                      </div>
                    </div>
                  )}

                  {n.tipo === 'treino_finalizado' && (n.dados?.estrelas || n.dados?.comentario || n.dados?.duracao_segundos) && (
                    <div className="mt-2.5 rounded-xl border border-graphite-200 bg-graphite-500/40 p-3">
                      {n.dados?.estrelas && (
                        <div className="flex gap-0.5">
                          {[1, 2, 3, 4, 5].map((i) => (
                            <Star
                              key={i}
                              className={`h-4 w-4 ${
                                i <= n.dados!.estrelas! ? 'fill-gold text-gold' : 'text-white/15'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                      {n.dados?.comentario && (
                        <p className={`text-xs italic leading-relaxed text-white/70 ${n.dados?.estrelas ? 'mt-2' : ''}`}>
                          “{n.dados.comentario}”
                        </p>
                      )}
                      {n.dados?.duracao_segundos != null && (
                        <div
                          className={`flex items-center gap-1.5 text-[11px] font-semibold text-white/50 ${
                            n.dados?.estrelas || n.dados?.comentario ? 'mt-2' : ''
                          }`}
                        >
                          <Clock className="h-3.5 w-3.5 text-gold" />
                          Tempo total: {formatarDuracaoNotif(n.dados.duracao_segundos)}
                        </div>
                      )}
                    </div>
                  )}

                  {n.tipo === 'feedback_recebido' && n.dados?.texto && (
                    <div className="mt-2.5 rounded-xl border border-graphite-200 bg-graphite-500/40 p-3">
                      <p className="text-xs italic leading-relaxed text-white/70">“{n.dados.texto}”</p>
                    </div>
                  )}

                  <div className="mt-1.5 flex items-center gap-2 text-[10px] text-white/30">
                    <span>{formatarDiaHora(n.created_at)}</span>
                    <span>·</span>
                    <span>{formatarRelativo(n.created_at)}</span>
                  </div>

                  {n.tipo === 'feedback_recebido' && jaRespondeu && !respondendo && (
                    <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                      <Check className="h-3 w-3" />
                      Resposta enviada
                    </div>
                  )}

                  {n.tipo === 'feedback_recebido' && respondendo && (
                    <div className="mt-3 space-y-2" onClick={(e) => e.stopPropagation()}>
                      <textarea
                        value={respostaTexto}
                        onChange={(e) => setRespostaTexto(e.target.value)}
                        placeholder={`Responder para ${n.dados?.aluno_nome ?? 'o aluno'}...`}
                        rows={3}
                        className="w-full rounded-xl border border-graphite-100 bg-graphite-300 px-3 py-2.5 text-sm text-white placeholder:text-white/30 focus:border-gold focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => { setRespondendoId(null); setRespostaTexto('') }}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-white/40 hover:text-white"
                        >
                          Cancelar
                        </button>
                        <button
                          onClick={() => enviarResposta(n)}
                          disabled={!respostaTexto.trim() || enviandoResposta}
                          className="flex items-center gap-1.5 rounded-lg bg-gold px-3.5 py-1.5 text-xs font-bold text-graphite-500 disabled:opacity-40"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {enviandoResposta ? 'Enviando...' : 'Enviar'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {!n.lida && <span className="mt-1 h-2 w-2 flex-shrink-0 rounded-full bg-gold" />}
              </div>
            )
          })}
        </div>
      )}

      {notificacoes.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-between border-t border-graphite-200 bg-graphite-500/95 px-5 py-3 backdrop-blur">
          <button
            onClick={marcarTodasLidas}
            disabled={naoLidas.length === 0}
            className="flex items-center gap-1.5 text-xs font-semibold text-gold disabled:opacity-30"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Marcar todas como lidas
          </button>
          <button
            onClick={excluirTodas}
            className="flex items-center gap-1.5 text-xs font-semibold text-gold"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Excluir todas
          </button>
        </div>
      )}
    </div>
  )
}
