import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import {
  ArrowLeft, ClipboardCheck, Dumbbell, Plus, Trash2,
  Calendar, X
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { AguaResumoTreinador } from '@/components/trainer/AguaResumoTreinador'
import { maskTelefone } from '@/lib/masks'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import type { Aluno } from '@/types'
import type { PlanoTreino } from '@/types/treino'

interface AvaliacaoResumo {
  id: string
  plano_id: string | null
  padrao_postural: string | null
}

interface TreinoResumo {
  id: string
  plano_id: string | null
}

export function PerfilAluno() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [aluno, setAluno] = useState<Aluno | null>(null)
  const [planos, setPlanos] = useState<PlanoTreino[]>([])
  const [avaliacoes, setAvaliacoes] = useState<AvaliacaoResumo[]>([])
  const [treinos, setTreinos] = useState<TreinoResumo[]>([])
  const [loading, setLoading] = useState(true)
  const [excluindoPlano, setExcluindoPlano] = useState<string | null>(null)

  const [mostrarModal, setMostrarModal] = useState(false)
  const [nomePlano, setNomePlano] = useState('')
  const [objetivoPlano, setObjetivoPlano] = useState('')
  const [fasePlano, setFasePlano] = useState('')
  const [dataInicio, setDataInicio] = useState('')
  const [dataFim, setDataFim] = useState('')
  const [criando, setCriando] = useState(false)
  const [erroModal, setErroModal] = useState<string | null>(null)

  async function carregar() {
    if (!id) return
    const [{ data: a }, { data: pl }, { data: av }, { data: tr }] = await Promise.all([
      supabase.from('alunos').select('*').eq('id', id).single(),
      supabase.from('planos').select('*').eq('aluno_id', id).order('created_at', { ascending: false }),
      supabase.from('avaliacoes').select('id, plano_id, padrao_postural').eq('aluno_id', id).order('data', { ascending: false }),
      supabase.from('treinos').select('id, plano_id').eq('aluno_id', id),
    ])
    setAluno(a as Aluno)
    setPlanos((pl ?? []) as PlanoTreino[])
    setAvaliacoes((av ?? []) as AvaliacaoResumo[])
    setTreinos((tr ?? []) as TreinoResumo[])
    setLoading(false)
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  function limparModal() {
    setMostrarModal(false)
    setNomePlano('')
    setObjetivoPlano('')
    setFasePlano('')
    setDataInicio('')
    setDataFim('')
    setErroModal(null)
  }

  async function criarPlano(e: FormEvent) {
    e.preventDefault()
    if (!id || !user || !nomePlano) return
    setCriando(true)
    setErroModal(null)
    const { error } = await supabase.from('planos').insert({
      trainer_id: user.id,
      aluno_id: id,
      nome: nomePlano,
      objetivo: objetivoPlano || null,
      fase: fasePlano || null,
      data_inicio: dataInicio || null,
      data_fim: dataFim || null,
    })
    setCriando(false)
    if (error) {
      setErroModal(error.message)
      return
    }
    // Fluxo: cria o plano e apenas fecha a janela. Nenhum redirecionamento automático.
    limparModal()
    carregar()
  }

  async function excluirPlano(planoId: string) {
    await supabase.from('planos').delete().eq('id', planoId)
    setPlanos((prev) => prev.filter((p) => p.id !== planoId))
    setAvaliacoes((prev) => prev.filter((a) => a.plano_id !== planoId))
    setTreinos((prev) => prev.filter((t) => t.plano_id !== planoId))
    setExcluindoPlano(null)
  }

  function formatarData(d: string | null | undefined) {
    if (!d) return null
    return new Date(d).toLocaleDateString('pt-BR')
  }

  if (loading) return <div className="p-8 text-white/40">Carregando...</div>
  if (!aluno) return <div className="p-8 text-white/40">Aluno não encontrado.</div>

  const iniciais = aluno.nome.split(' ').slice(0, 2).map((p: string) => p[0]).join('').toUpperCase()

  return (
    <div className="space-y-6">
      {/* Modal Novo Plano de Treino */}
      {mostrarModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <Card className="w-full max-w-md">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-semibold">Novo Plano de Treino</p>
              <button onClick={limparModal} className="text-white/40 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={criarPlano} className="space-y-4">
              <Input
                label="Nome do Plano (Mesociclo)"
                value={nomePlano}
                onChange={(e) => setNomePlano(e.target.value)}
                placeholder="Mesociclo 1 · Base"
                required
              />
              <Input
                label="Objetivo"
                value={objetivoPlano}
                onChange={(e) => setObjetivoPlano(e.target.value)}
                placeholder="Hipertrofia · Fase de Volume"
              />
              <Select
                label="Fase do Mesociclo"
                value={fasePlano}
                onChange={(e) => setFasePlano(e.target.value)}
              >
                <option value="">Não definida</option>
                <option value="Base">Base</option>
                <option value="Progressão">Progressão</option>
                <option value="Pico">Pico</option>
                <option value="Regeneração">Regeneração</option>
              </Select>
              <div className="flex gap-3">
                <div className="min-w-0 flex-1 basis-0">
                  <Input
                    label="Data de Início"
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className="w-full min-w-0 px-2"
                    style={{ boxSizing: 'border-box' }}
                  />
                </div>
                <div className="min-w-0 flex-1 basis-0">
                  <Input
                    label="Data de Término"
                    type="date"
                    value={dataFim}
                    onChange={(e) => setDataFim(e.target.value)}
                    className="w-full min-w-0 px-2"
                    style={{ boxSizing: 'border-box' }}
                  />
                </div>
              </div>
              {erroModal && <p className="text-sm text-red-400">{erroModal}</p>}
              <div className="flex gap-3 pt-2">
                <Button type="button" variant="secondary" className="flex-1" onClick={limparModal}>
                  Cancelar
                </Button>
                <Button type="submit" className="flex-1" disabled={criando}>
                  {criando ? 'Criando...' : 'Criar Plano'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Modal confirmação excluir plano */}
      {excluindoPlano && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <Card className="w-full max-w-sm text-center">
            <p className="mb-2 font-semibold">Excluir este plano?</p>
            <p className="mb-6 text-sm text-white/50">Os treinos desse plano também serão removidos. Essa ação não pode ser desfeita.</p>
            <div className="flex gap-3">
              <Button variant="secondary" className="flex-1" onClick={() => setExcluindoPlano(null)}>Cancelar</Button>
              <Button variant="secondary" className="flex-1 border-red-400/30 text-red-400 hover:bg-red-400/10" onClick={() => excluirPlano(excluindoPlano)}>Excluir</Button>
            </div>
          </Card>
        </div>
      )}

      {/* Voltar */}
      <button
        onClick={() => navigate('/treinador/alunos')}
        className="flex items-center gap-2 text-sm text-white/40 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para Alunos
      </button>

      {/* Card principal do aluno */}
      <Card>
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-2xl bg-gold/10 text-xl font-bold text-gold">
            {iniciais}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h1 className="min-w-0 text-lg font-bold leading-tight">{aluno.nome}</h1>
              <Link to={`/treinador/alunos/${id}/editar`} className="flex-shrink-0">
                <Button variant="secondary" size="sm">Editar</Button>
              </Link>
            </div>
            <p className="break-all text-sm text-white/40">{aluno.email}</p>
            {aluno.objetivo && (
              <span className="mt-1 inline-block rounded-full bg-gold/10 px-2.5 py-0.5 text-xs font-medium text-gold">
                {aluno.objetivo}
              </span>
            )}
          </div>
        </div>
        {(aluno.telefone || aluno.modalidade) && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-graphite-200 pt-4">
            {aluno.telefone && (
              <span className="rounded-full bg-graphite-300 px-3 py-1 text-xs text-white/60">{maskTelefone(aluno.telefone)}</span>
            )}
            {aluno.modalidade && (
              <span className="rounded-full bg-graphite-300 px-3 py-1 text-xs text-white/60">
                {aluno.modalidade}{aluno.plano ? ` · ${aluno.plano}` : ''}
              </span>
            )}
          </div>
        )}
      </Card>

      <AguaResumoTreinador alunoId={aluno.id} />

      {/* Planos de Treino (Mesociclos) */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wide text-white/50">
            Planos de Treino
          </h2>
          <Button size="sm" onClick={() => setMostrarModal(true)}>
            <Plus className="h-4 w-4" />
            Novo Plano de Treino
          </Button>
        </div>

        {planos.length === 0 ? (
          <Card className="py-8 text-center">
            <Dumbbell className="mx-auto mb-3 h-8 w-8 text-white/20" />
            <p className="text-sm text-white/40">Nenhum plano de treino criado ainda.</p>
            <p className="mt-1 text-xs text-white/25">Clique em Novo Plano de Treino para começar.</p>
          </Card>
        ) : (
          <div className="space-y-3">
            {planos.map((plano) => {
              const avaliacaoDoPlano = avaliacoes.find((a) => a.plano_id === plano.id)
              return (
                <Card key={plano.id}>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{plano.nome}</p>
                    {plano.objetivo && (
                      <span className="mt-1 inline-block rounded-full border border-graphite-100 px-2.5 py-0.5 text-xs text-white/60">
                        {plano.objetivo}
                      </span>
                    )}
                    {(plano.data_inicio || plano.data_fim) && (
                      <p className="mt-1.5 flex items-center gap-1 text-xs text-white/40">
                        <Calendar className="h-3 w-3" />
                        {formatarData(plano.data_inicio)}
                        {plano.data_fim ? ` → ${formatarData(plano.data_fim)}` : ''}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-graphite-200 pt-4">
                    <Link
                      to={`/treinador/avaliacoes?aluno=${id}&plano=${plano.id}`}
                      className="flex min-w-0 flex-1 basis-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-graphite-100 bg-graphite-400 px-2 py-2 text-xs font-medium text-white/70 hover:border-gold/30 hover:text-white"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5 flex-shrink-0 text-gold" />
                      <span>Avaliação</span>
                      {avaliacaoDoPlano && (
                        <span className="min-w-0 truncate rounded-full bg-emerald-400/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                          {avaliacaoDoPlano.padrao_postural ?? 'Normal'}
                        </span>
                      )}
                    </Link>
                    <Link
                      to={`/treinador/alunos/${id}/planos/${plano.id}/treinos`}
                      className="flex min-w-0 flex-1 basis-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-graphite-100 bg-graphite-400 px-2 py-2 text-xs font-medium text-white/70 hover:border-gold/30 hover:text-white"
                    >
                      <Dumbbell className="h-3.5 w-3.5 flex-shrink-0 text-gold" />
                      <span>Ir para o Treino</span>
                    </Link>
                    <button
                      onClick={() => setExcluindoPlano(plano.id)}
                      className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-graphite-100 bg-graphite-400 text-white/40 hover:border-red-400/30 hover:text-red-400"
                      title="Excluir plano"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
