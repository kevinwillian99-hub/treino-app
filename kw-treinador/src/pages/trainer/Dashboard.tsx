import { useEffect, useState } from 'react'
import { Users, Wallet, AlertCircle, CalendarClock, Dumbbell, Cake, X, MessageCircle, Building2, Footprints } from 'lucide-react'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatCard } from '@/components/ui/StatCard'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import type { Aluno } from '@/types'

interface PagamentoResumo {
  status: string
  valor: number
}

interface PlanoVencendo {
  id: string
  aluno_id: string
  data_fim: string
  alunos: { nome: string } | null
}

interface AlunoEmTreino {
  id: string
  nome: string
  sessao_iniciada_em: string
}

type ModalAberto = 'em_treino' | 'vencendo' | 'aniversariantes' | null

export function TrainerDashboard() {
  const { user } = useAuth()
  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [pagamentos, setPagamentos] = useState<PagamentoResumo[]>([])
  const [planosVencendo, setPlanosVencendo] = useState<PlanoVencendo[]>([])
  const [emTreino, setEmTreino] = useState<AlunoEmTreino[]>([])
  const [loading, setLoading] = useState(true)
  const [modalAberto, setModalAberto] = useState<ModalAberto>(null)

  useEffect(() => {
    async function load() {
      const tresHorasAtras = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString()
      const [a, p, pl, et] = await Promise.all([
        supabase.from('alunos').select('*'),
        supabase.from('pagamentos').select('status, valor'),
        supabase
          .from('planos')
          .select('id, aluno_id, data_fim, alunos(nome)')
          .not('data_fim', 'is', null)
          .order('data_fim', { ascending: true }),
        supabase
          .from('alunos')
          .select('id, nome, sessao_iniciada_em')
          .not('sessao_iniciada_em', 'is', null)
          .gte('sessao_iniciada_em', tresHorasAtras),
      ])
      setAlunos((a.data as Aluno[]) ?? [])
      setPagamentos((p.data as PagamentoResumo[]) ?? [])
      setEmTreino((et.data as AlunoEmTreino[]) ?? [])

      const em7dias = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      const todos = (pl.data as unknown as PlanoVencendo[]) ?? []
      // Um card por aluno (o vencimento mais próximo dele), só quem vence dentro de 7 dias ou já venceu
      const vistos = new Set<string>()
      const relevantes = todos
        .filter((item) => item.data_fim <= em7dias)
        .filter((item) => {
          if (vistos.has(item.aluno_id)) return false
          vistos.add(item.aluno_id)
          return true
        })
      setPlanosVencendo(relevantes)
      setLoading(false)
    }
    load()
  }, [])

  const totalAlunos = alunos.length
  const ativos = alunos.filter((a) => a.status === 'Ativo')
  const receitaMensal = ativos.reduce((soma, a) => soma + (a.preco ?? 0), 0)
  const pendentes = pagamentos.filter((p) => p.status === 'Pendente')
  const valorPendente = pendentes.reduce((soma, p) => soma + p.valor, 0)

  const hoje = new Date().toISOString().slice(0, 10)
  const mesAtual = new Date().getMonth()
  const aniversariantes = alunos.filter((a) => a.nascimento && new Date(a.nascimento + 'T00:00:00').getMonth() === mesAtual)

  function formatarDataFim(d: string) {
    return new Date(d).toLocaleDateString('pt-BR')
  }

  function formatarAniversario(d: string) {
    return new Date(d + 'T00:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })
  }

  function linkWhatsapp(telefone: string | undefined | null, nome: string) {
    const digitos = (telefone ?? '').replace(/\D/g, '')
    const primeiroNome = nome.split(' ')[0]
    const mensagem = `Parabéns, ${primeiroNome}! 🎉 Desejo a você um dia incrível, cheio de saúde e conquistas. Conte comigo sempre! 💪`
    return `https://wa.me/55${digitos}?text=${encodeURIComponent(mensagem)}`
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Olá, {user?.name ?? 'treinador'}</h1>
        <p className="text-sm text-white/40">Resumo do seu negócio hoje</p>
      </div>

      {loading ? (
        <p className="text-sm text-white/40">Carregando...</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="Total de Alunos" value={String(totalAlunos)} icon={Users} />
            <StatCard
              label="Receita Mensal"
              value={`R$ ${receitaMensal.toLocaleString('pt-BR')}`}
              icon={Wallet}
              trend="Alunos com status Ativo"
              trendUp={false}
            />
            <StatCard
              label="Pagamentos Pendentes"
              value={`R$ ${valorPendente.toLocaleString('pt-BR')}`}
              icon={AlertCircle}
              trend={`${pendentes.length} pagamento(s)`}
              trendUp={false}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Em Treino"
              value={String(emTreino.length)}
              icon={Dumbbell}
              onClick={() => setModalAberto('em_treino')}
            />
            <StatCard
              label="Vencendo em 7 Dias"
              value={String(planosVencendo.length)}
              icon={CalendarClock}
              onClick={() => setModalAberto('vencendo')}
            />
            <StatCard
              label="Aniversariantes do Mês"
              value={String(aniversariantes.length)}
              icon={Cake}
              onClick={() => setModalAberto('aniversariantes')}
            />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Alunos por Modalidade</CardTitle>
            </CardHeader>
            {(() => {
              const presencial = alunos.filter((a) => a.modalidade === 'Presencial').length
              const online = alunos.filter((a) => a.modalidade === 'Online').length
              const consultoria = alunos.filter((a) => a.modalidade === 'Online' && a.tipoOnline === 'Consultoria').length
              const corrida = alunos.filter((a) => a.modalidade === 'Online' && a.tipoOnline === 'Corrida').length
              const hibrido = alunos.filter((a) => a.modalidade === 'Online' && a.tipoOnline === 'Híbrido').length
              const total = Math.max(1, presencial + online)
              const itens = [
                { label: 'Presencial', valor: presencial, icon: Building2, cor: '#FEBC03' },
                { label: 'Online · Consultoria', valor: consultoria, icon: Dumbbell, cor: '#93c5fd' },
                { label: 'Online · Corrida', valor: corrida, icon: Footprints, cor: '#6ee7b7' },
                { label: 'Online · Híbrido', valor: hibrido, icon: Users, cor: '#c4b5fd' },
              ]
              return (
                <div>
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-graphite-300">
                    {itens.map((it) =>
                      it.valor > 0 ? (
                        <div
                          key={it.label}
                          style={{ width: `${(it.valor / total) * 100}%`, backgroundColor: it.cor }}
                          className="h-full first:rounded-l-full last:rounded-r-full"
                        />
                      ) : null
                    )}
                  </div>
                  <div className="mt-3.5 space-y-2">
                    {itens.map((it) => (
                      <div key={it.label} className="flex items-center gap-2.5">
                        <it.icon className="h-3.5 w-3.5 flex-shrink-0" style={{ color: it.cor }} />
                        <p className="min-w-0 flex-1 truncate text-xs text-white/50">{it.label}</p>
                        <p className="flex-shrink-0 text-xs font-semibold text-white">{it.valor}</p>
                        <p className="w-9 flex-shrink-0 text-right text-[10px] text-white/30">
                          {Math.round((it.valor / total) * 100)}%
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })()}
          </Card>
        </>
      )}

      {/* Modal: Em Treino */}
      {modalAberto === 'em_treino' && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" onClick={() => setModalAberto(null)}>
          <div
            className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-t-3xl border-t border-graphite-100 bg-graphite-400 p-5 sm:rounded-2xl sm:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="flex items-center gap-2 font-bold"><Dumbbell className="h-4 w-4 text-gold" /> Em Treino Agora</p>
              <button onClick={() => setModalAberto(null)} className="text-white/40 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            {emTreino.length === 0 ? (
              <p className="py-6 text-center text-sm text-white/40">Nenhum aluno treinando neste momento.</p>
            ) : (
              <ul className="space-y-2">
                {emTreino.map((a) => {
                  const minutos = Math.max(0, Math.round((Date.now() - new Date(a.sessao_iniciada_em).getTime()) / 60000))
                  return (
                    <li key={a.id} className="flex items-center gap-3 rounded-xl border border-graphite-100 px-4 py-3">
                      <span className="relative flex h-2 w-2 flex-shrink-0">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                      </span>
                      <p className="min-w-0 flex-1 truncate text-sm font-medium">{a.nome}</p>
                      <span className="flex-shrink-0 text-xs text-white/40">há {minutos} min</span>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Modal: Treinos Vencendo */}
      {modalAberto === 'vencendo' && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" onClick={() => setModalAberto(null)}>
          <div
            className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-t-3xl border-t border-graphite-100 bg-graphite-400 p-5 sm:rounded-2xl sm:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="flex items-center gap-2 font-bold"><CalendarClock className="h-4 w-4 text-gold" /> Treinos Vencendo em 7 Dias</p>
              <button onClick={() => setModalAberto(null)} className="text-white/40 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            {planosVencendo.length === 0 ? (
              <p className="py-6 text-center text-sm text-white/40">Nenhum plano vencendo nos próximos 7 dias.</p>
            ) : (
              <ul className="space-y-2">
                {planosVencendo.map((pl) => {
                  const vencido = pl.data_fim < hoje
                  return (
                    <li key={pl.id} className="flex items-center gap-3 rounded-xl border border-graphite-100 px-4 py-3">
                      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-gold/10">
                        <CalendarClock className="h-4 w-4 text-gold" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">{pl.alunos?.nome ?? 'Aluno removido'}</p>
                        <p className={`text-xs ${vencido ? 'text-amber-400' : 'text-white/40'}`}>
                          {vencido ? 'Venceu em ' : 'Vence em '}
                          {formatarDataFim(pl.data_fim)}
                        </p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Modal: Aniversariantes */}
      {modalAberto === 'aniversariantes' && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" onClick={() => setModalAberto(null)}>
          <div
            className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-t-3xl border-t border-graphite-100 bg-graphite-400 p-5 sm:rounded-2xl sm:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="flex items-center gap-2 font-bold"><Cake className="h-4 w-4 text-gold" /> Aniversariantes do Mês</p>
              <button onClick={() => setModalAberto(null)} className="text-white/40 hover:text-white"><X className="h-4 w-4" /></button>
            </div>
            {aniversariantes.length === 0 ? (
              <p className="py-6 text-center text-sm text-white/40">Nenhum aniversariante este mês.</p>
            ) : (
              <ul className="space-y-2">
                {aniversariantes.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 rounded-xl border border-graphite-100 px-4 py-3">
                    <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-gold/10">
                      <Cake className="h-4 w-4 text-gold" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{a.nome}</p>
                      {a.nascimento && <p className="text-xs text-white/40">{formatarAniversario(a.nascimento)}</p>}
                    </div>
                    {a.telefone && (
                      <a
                        href={linkWhatsapp(a.telefone, a.nome)}
                        target="_blank"
                        rel="noreferrer"
                        className="flex flex-shrink-0 items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-400"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Parabenizar
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
