import { useEffect, useState } from 'react'
import { useNavigate, useParams, Link } from 'react-router-dom'
import { ArrowLeft, Dumbbell, Plus, Trash2, Calendar, Sparkles, Loader2, Library, X, Check } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import type { Aluno } from '@/types'
import type { PlanoTreino, Treino } from '@/types/treino'

export function PlanoTreinos() {
  const { user } = useAuth()
  const { id: alunoId, planoId } = useParams<{ id: string; planoId: string }>()
  const navigate = useNavigate()
  const [aluno, setAluno] = useState<Aluno | null>(null)
  const [plano, setPlano] = useState<PlanoTreino | null>(null)
  const [treinos, setTreinos] = useState<Treino[]>([])
  const [loading, setLoading] = useState(true)
  const [excluindoTreino, setExcluindoTreino] = useState<string | null>(null)
  const [gerandoIA, setGerandoIA] = useState(false)
  const [erroIA, setErroIA] = useState<string | null>(null)
  const [pickerModeloAberto, setPickerModeloAberto] = useState(false)
  const [modelosDisponiveis, setModelosDisponiveis] = useState<{ id: string; nome: string; padrao_postural: string | null; sexo: string | null }[]>([])
  const [padraoPosturalAluno, setPadraoPosturalAluno] = useState<string | null>(null)
  const [aplicandoModeloId, setAplicandoModeloId] = useState<string | null>(null)
  const [sucessoIA, setSucessoIA] = useState<{ resumo: string; quantidade: number } | null>(null)

  async function carregar() {
    if (!alunoId || !planoId) return
    const [{ data: a }, { data: pl }, { data: tr }] = await Promise.all([
      supabase.from('alunos').select('*').eq('id', alunoId).single(),
      supabase.from('planos').select('*').eq('id', planoId).single(),
      supabase.from('treinos').select('*').eq('plano_id', planoId).order('created_at', { ascending: true }),
    ])
    setAluno(a as Aluno)
    setPlano(pl as PlanoTreino)
    setTreinos((tr ?? []) as Treino[])
    setLoading(false)
  }

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alunoId, planoId])

  async function excluirTreino(treinoId: string) {
    await supabase.from('treino_exercicios').delete().eq('treino_id', treinoId)
    await supabase.from('treinos').delete().eq('id', treinoId)
    setTreinos((prev) => prev.filter((t) => t.id !== treinoId))
    setExcluindoTreino(null)
  }

  async function abrirPickerModelo() {
    setPickerModeloAberto(true)
    const [{ data: modelos }, { data: avaliacao }] = await Promise.all([
      supabase.from('modelos_treino').select('id, nome, padrao_postural, sexo').order('padrao_postural').order('nome'),
      supabase.from('avaliacoes').select('padrao_postural').eq('aluno_id', alunoId).order('data', { ascending: false }).limit(1).maybeSingle(),
    ])
    setModelosDisponiveis(modelos ?? [])
    setPadraoPosturalAluno(avaliacao?.padrao_postural ?? null)
  }

  async function aplicarModelo(modeloId: string, nomeModelo: string) {
    if (!user || !alunoId) return
    setAplicandoModeloId(modeloId)

    const { data: exercs } = await supabase
      .from('modelos_treino_exercicios')
      .select('*')
      .eq('modelo_id', modeloId)
      .order('ordem')

    const { data: novoTreino, error: treinoError } = await supabase
      .from('treinos')
      .insert({
        trainer_id: user.id,
        aluno_id: alunoId,
        plano_id: planoId || null,
        nome: nomeModelo,
      })
      .select()
      .single()

    if (treinoError || !novoTreino) {
      setErroIA(treinoError?.message ?? 'Erro ao aplicar modelo.')
      setAplicandoModeloId(null)
      setPickerModeloAberto(false)
      return
    }

    if (exercs && exercs.length > 0) {
      await supabase.from('treino_exercicios').insert(
        exercs.map((ex) => ({
          treino_id: novoTreino.id,
          exercicio_id: ex.exercicio_id,
          ordem: ex.ordem,
          series: ex.series,
          repeticoes: ex.repeticoes,
          carga: ex.carga,
          rir: ex.rir,
          descanso: ex.descanso,
          tempo_execucao: ex.tempo_execucao,
          metodo: ex.metodo,
          tempo_total: ex.tempo_total,
          frequencia_cardiaca: ex.frequencia_cardiaca,
          observacoes: ex.observacoes,
          tecnicas_avancadas: ex.tecnicas_avancadas,
        }))
      )
    }

    setAplicandoModeloId(null)
    setPickerModeloAberto(false)
    setSucessoIA({ resumo: `Modelo "${nomeModelo}" aplicado — ajuste séries, cargas e o que quiser antes de liberar para o aluno.`, quantidade: 1 })
    await carregar()
  }

  async function gerarComIA() {
    if (!alunoId || !planoId) return
    setErroIA(null)
    setSucessoIA(null)
    setGerandoIA(true)
    try {
      const { data, error } = await supabase.functions.invoke('gerar-treino-ia', {
        body: { aluno_id: alunoId, plano_id: planoId },
      })

      if (error || data?.error) {
        let mensagem = data?.error ?? error?.message ?? 'Não foi possível gerar a prescrição agora.'
        // Em alguns casos o corpo com a mensagem real do erro só vem dentro de
        // error.context (resposta HTTP original) — tenta extrair de lá também
        const contexto = (error as unknown as { context?: Response })?.context
        if (contexto && typeof contexto.json === 'function') {
          try {
            const corpo = await contexto.clone().json()
            if (corpo?.error) mensagem = corpo.error
          } catch { /* corpo não era JSON, mantém a mensagem original */ }
        }
        setErroIA(mensagem)
        return
      }

      await carregar()
      setSucessoIA({
        resumo: data?.resumo ?? '',
        quantidade: data?.treinos_criados ?? 0,
      })
    } catch (err) {
      setErroIA(err instanceof Error ? err.message : 'Não foi possível gerar a prescrição agora.')
    } finally {
      setGerandoIA(false)
    }
  }

  function formatarData(d: string | null | undefined) {
    if (!d) return null
    return new Date(d).toLocaleDateString('pt-BR')
  }

  if (loading) return <div className="p-8 text-white/40">Carregando...</div>
  if (!aluno || !plano) return <div className="p-8 text-white/40">Plano não encontrado.</div>

  return (
    <div className="space-y-6">
      {excluindoTreino && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <Card className="w-full max-w-sm text-center">
            <p className="mb-2 font-semibold">Excluir este treino?</p>
            <p className="mb-6 text-sm text-white/50">Todos os exercícios serão removidos. Essa ação não pode ser desfeita.</p>
            <div className="flex gap-3">
              <Button variant="secondary" className="flex-1" onClick={() => setExcluindoTreino(null)}>Cancelar</Button>
              <Button variant="secondary" className="flex-1 border-red-400/30 text-red-400 hover:bg-red-400/10" onClick={() => excluirTreino(excluindoTreino)}>Excluir</Button>
            </div>
          </Card>
        </div>
      )}

      <button
        onClick={() => navigate(`/treinador/alunos/${alunoId}`)}
        className="flex items-center gap-2 text-sm text-white/40 hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para {aluno.nome}
      </button>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">{plano.nome}</h1>
          <p className="text-sm text-white/40">
            {aluno.nome}
            {plano.objetivo ? ` · ${plano.objetivo}` : ''}
          </p>
          {(plano.data_inicio || plano.data_fim) && (
            <p className="mt-1 flex items-center gap-1 text-xs text-white/30">
              <Calendar className="h-3 w-3" />
              {formatarData(plano.data_inicio)}
              {plano.data_fim ? ` → ${formatarData(plano.data_fim)}` : ''}
            </p>
          )}
        </div>
        {treinos.length > 0 && (
          <Link to={`/treinador/treinos/novo?aluno=${alunoId}&plano=${planoId}`}>
            <Button>
              <Plus className="h-4 w-4" />
              Novo Treino
            </Button>
          </Link>
        )}
      </div>

      {treinos.length === 0 ? (
        gerandoIA ? (
          <Card className="py-10 text-center">
            <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-gold" />
            <p className="text-sm font-semibold text-gold">Gerando prescrição personalizada...</p>
            <p className="mx-auto mt-1 max-w-xs text-xs text-white/40">
              Analisando avaliação postural, anamnese e objetivos de {aluno.nome} para montar a
              periodização. Isso pode levar alguns segundos.
            </p>
          </Card>
        ) : (
          <Card className="py-10 text-center">
            <Dumbbell className="mx-auto mb-3 h-8 w-8 text-white/20" />
            <p className="text-sm font-semibold">Ainda não há nenhum treino cadastrado para este aluno.</p>
            {erroIA && <p className="mx-auto mt-3 max-w-xs text-xs text-red-400">{erroIA}</p>}
            <div className="mx-auto mt-5 flex max-w-xs flex-col gap-2.5">
              <Link to={`/treinador/treinos/novo?aluno=${alunoId}&plano=${planoId}`}>
                <Button className="w-full">
                  <Plus className="h-4 w-4" />
                  Novo Treino
                </Button>
              </Link>
              <button
                onClick={gerarComIA}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-gold/40 bg-graphite-300/60 py-2.5 text-sm font-bold text-gold"
              >
                <Sparkles className="h-4 w-4" />
                Gerar com IA
              </button>
              <button
                onClick={abrirPickerModelo}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-graphite-100 py-2.5 text-sm font-bold text-white/60 hover:text-white"
              >
                <Library className="h-4 w-4" />
                Usar Modelo da Biblioteca
              </button>
            </div>
          </Card>
        )
      ) : (
        <div className="space-y-2">
          {sucessoIA && (
            <div className="mb-2 rounded-xl border border-emerald-400/30 bg-emerald-400/[0.06] p-4">
              <p className="flex items-center gap-2 text-sm font-bold text-emerald-400">
                <Sparkles className="h-4 w-4" />
                {sucessoIA.quantidade} treino{sucessoIA.quantidade === 1 ? '' : 's'} gerado{sucessoIA.quantidade === 1 ? '' : 's'} com sucesso!
              </p>
              {sucessoIA.resumo && (
                <p className="mt-1.5 text-xs leading-relaxed text-white/60">{sucessoIA.resumo}</p>
              )}
              <button
                onClick={() => setSucessoIA(null)}
                className="mt-2 text-xs font-semibold text-white/40 hover:text-white"
              >
                Dispensar
              </button>
            </div>
          )}
          {treinos.map((t) => (
            <Link
              key={t.id}
              to={`/treinador/treinos/novo?aluno=${alunoId}&plano=${planoId}&treino=${t.id}`}
              className="flex items-center gap-3 rounded-xl border border-graphite-100 bg-graphite-400 px-4 py-3 transition-colors hover:border-gold/30"
            >
              <Dumbbell className="h-5 w-5 flex-shrink-0 text-gold" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{t.nome}</p>
              </div>
              <button
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setExcluindoTreino(t.id)
                }}
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-white/30 hover:text-red-400"
                title="Excluir treino"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </Link>
          ))}
        </div>
      )}

      {pickerModeloAberto && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4" onClick={() => setPickerModeloAberto(false)}>
          <div
            className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-t-3xl border-t border-graphite-100 bg-graphite-400 p-5 sm:rounded-2xl sm:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="font-bold">Usar Modelo da Biblioteca</p>
              <button onClick={() => setPickerModeloAberto(false)} className="text-white/40 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            {padraoPosturalAluno && (
              <p className="mb-3 text-xs text-white/40">
                Padrão postural deste aluno: <span className="font-semibold text-gold">{padraoPosturalAluno}</span> — modelos correspondentes aparecem primeiro.
              </p>
            )}
            {modelosDisponiveis.length === 0 ? (
              <p className="py-6 text-center text-sm text-white/40">
                Nenhum modelo cadastrado ainda. Vá em Biblioteca de Treinos para criar um.
              </p>
            ) : (
              <div className="space-y-2">
                {[...modelosDisponiveis]
                  .sort((a, b) => {
                    const aMatch = a.padrao_postural === padraoPosturalAluno ? 0 : 1
                    const bMatch = b.padrao_postural === padraoPosturalAluno ? 0 : 1
                    return aMatch - bMatch
                  })
                  .map((m) => (
                    <button
                      key={m.id}
                      onClick={() => aplicarModelo(m.id, m.nome)}
                      disabled={aplicandoModeloId !== null}
                      className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors ${
                        m.padrao_postural === padraoPosturalAluno
                          ? 'border-gold/40 bg-gold/[0.06]'
                          : 'border-graphite-100 hover:border-graphite-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{m.nome}</p>
                        <p className="text-xs text-white/40">
                          {m.padrao_postural ?? 'Geral'}{m.sexo ? ` · ${m.sexo}` : ''}
                        </p>
                      </div>
                      {aplicandoModeloId === m.id ? (
                        <Loader2 className="h-4 w-4 flex-shrink-0 animate-spin text-gold" />
                      ) : m.padrao_postural === padraoPosturalAluno ? (
                        <Check className="h-4 w-4 flex-shrink-0 text-gold" />
                      ) : null}
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
