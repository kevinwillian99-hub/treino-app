import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Trash2, Moon, Sparkles } from 'lucide-react'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { Aluno } from '@/types'

const diasSemana = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
const tipos = ['AQC', 'REG', 'ROD', 'RUN', 'LG', 'INT', 'FAR']

const tipoDescricao: Record<string, string> = {
  REG: 'Regenerativo',
  ROD: 'Rodagem',
  RUN: 'Ritmo de Prova',
  LG: 'Longo',
  INT: 'Intervalado',
  FAR: 'Fartlek',
  AQC: 'Aquecimento/Soltura',
  OFF: 'Descanso',
}

const tipoCor: Record<string, string> = {
  REG: '#93c5fd', ROD: '#6ee7b7', RUN: '#FEBC03', LG: '#c4b5fd',
  INT: '#fca5a5', FAR: '#fdba74', AQC: '#67e8f9',
}

interface Segmento {
  tipo: string
  distancia: string
  ritmo: string
}

interface DiaSemana {
  descanso: boolean
  segmentos: Segmento[]
}

type Semana = Record<string, DiaSemana>

function novoSegmento(): Segmento {
  return { tipo: 'ROD', distancia: '', ritmo: '' }
}

function novaSemana(): Semana {
  const semana: Semana = {}
  diasSemana.forEach((dia) => {
    semana[dia] = { descanso: true, segmentos: [] }
  })
  return semana
}

export function NovoPlanoCorrida() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [alunoId, setAlunoId] = useState('')
  const [nome, setNome] = useState('')
  const [fase, setFase] = useState('BASE')
  const [distanciaProva, setDistanciaProva] = useState('21km (Meia Maratona)')
  const [dataProva, setDataProva] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [gerandoIA, setGerandoIA] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const [semanas, setSemanas] = useState<Semana[]>([novaSemana()])
  const [semanaAtiva, setSemanaAtiva] = useState(0)

  useEffect(() => {
    async function load() {
      const { data } = await supabase
        .from('alunos')
        .select('*')
        .in('tipo_online', ['Corrida', 'Híbrido'])
        .order('nome')
      setAlunos((data as Aluno[]) ?? [])
    }
    load()
  }, [])

  function adicionarSemana() {
    setSemanas([...semanas, novaSemana()])
    setSemanaAtiva(semanas.length)
  }

  function removerSemana(idx: number) {
    if (semanas.length === 1) return
    const copia = semanas.filter((_, i) => i !== idx)
    setSemanas(copia)
    setSemanaAtiva(Math.min(semanaAtiva, copia.length - 1))
  }

  function alternarDescanso(dia: string) {
    const copia = [...semanas]
    const atual = copia[semanaAtiva][dia]
    copia[semanaAtiva] = {
      ...copia[semanaAtiva],
      [dia]: { descanso: !atual.descanso, segmentos: atual.descanso ? [novoSegmento()] : [] },
    }
    setSemanas(copia)
  }

  function adicionarSegmento(dia: string) {
    const copia = [...semanas]
    const atual = copia[semanaAtiva][dia]
    copia[semanaAtiva] = {
      ...copia[semanaAtiva],
      [dia]: { ...atual, segmentos: [...atual.segmentos, novoSegmento()] },
    }
    setSemanas(copia)
  }

  function removerSegmento(dia: string, idx: number) {
    const copia = [...semanas]
    const atual = copia[semanaAtiva][dia]
    copia[semanaAtiva] = {
      ...copia[semanaAtiva],
      [dia]: { ...atual, segmentos: atual.segmentos.filter((_, i) => i !== idx) },
    }
    setSemanas(copia)
  }

  function atualizarSegmento(dia: string, idx: number, campo: keyof Segmento, valor: string) {
    const copia = [...semanas]
    const atual = copia[semanaAtiva][dia]
    const segmentos = atual.segmentos.map((s, i) => (i === idx ? { ...s, [campo]: valor } : s))
    copia[semanaAtiva] = { ...copia[semanaAtiva], [dia]: { ...atual, segmentos } }
    setSemanas(copia)
  }

  async function gerarComIA() {
    if (!user) return
    if (!alunoId || !nome) {
      setErro('Selecione o aluno e dê um nome ao mesociclo antes de gerar com IA.')
      return
    }
    setErro(null)
    setGerandoIA(true)

    const { data: plano, error: planoError } = await supabase
      .from('planos_corrida')
      .insert({ trainer_id: user.id, aluno_id: alunoId, nome, fase })
      .select()
      .single()

    if (planoError || !plano) {
      setErro(planoError?.message ?? 'Erro ao criar mesociclo.')
      setGerandoIA(false)
      return
    }

    try {
      const { data, error } = await supabase.functions.invoke('gerar-corrida-ia', {
        body: {
          aluno_id: alunoId,
          plano_id: plano.id,
          distancia_prova: distanciaProva,
          data_prova: dataProva || null,
          num_semanas: Math.min(semanas.length, 6),
        },
      })

      if (error || data?.error) {
        let mensagem = data?.error ?? error?.message ?? 'Não foi possível gerar o plano agora.'
        const contexto = (error as unknown as { context?: Response })?.context
        if (contexto && typeof contexto.json === 'function') {
          try {
            const corpo = await contexto.clone().json()
            if (corpo?.error) mensagem = corpo.error
          } catch { /* mantém a mensagem original */ }
        }
        setErro(mensagem)
        return
      }

      navigate('/treinador/corridas')
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível gerar o plano agora.')
    } finally {
      setGerandoIA(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    if (!alunoId || !nome) {
      setErro('Selecione o aluno e dê um nome ao mesociclo.')
      return
    }
    setErro(null)
    setSalvando(true)

    const { data: plano, error: planoError } = await supabase
      .from('planos_corrida')
      .insert({ trainer_id: user.id, aluno_id: alunoId, nome, fase })
      .select()
      .single()

    if (planoError || !plano) {
      setErro(planoError?.message ?? 'Erro ao criar mesociclo.')
      setSalvando(false)
      return
    }

    for (let s = 0; s < semanas.length; s++) {
      for (const dia of diasSemana) {
        const diaInfo = semanas[s][dia]
        const { data: diaRow, error: diaError } = await supabase
          .from('corrida_dias')
          .insert({ plano_id: plano.id, dia_semana: dia, semana: s + 1 })
          .select()
          .single()

        if (diaError || !diaRow) {
          setErro(diaError?.message ?? 'Erro ao salvar os dias.')
          setSalvando(false)
          return
        }

        if (!diaInfo.descanso && diaInfo.segmentos.length > 0) {
          const payload = diaInfo.segmentos.map((seg, ordem) => ({
            dia_id: diaRow.id,
            ordem,
            tipo: seg.tipo,
            distancia_km: seg.distancia ? Number(seg.distancia) : null,
            ritmo: seg.ritmo || null,
          }))
          const { error: segError } = await supabase.from('corrida_segmentos').insert(payload)
          if (segError) {
            setErro(segError.message)
            setSalvando(false)
            return
          }
        }
      }
    }

    setSalvando(false)
    navigate('/treinador/corridas')
  }

  const diaAtivo = semanas[semanaAtiva]

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold">Novo Mesociclo de Corrida</h1>
        <p className="text-sm text-white/40">
          Treino segmentado — cada dia pode ter várias etapas (ex: Aquecimento → Estímulo Principal → Volta à Calma).
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Informações do Mesociclo</CardTitle>
          </CardHeader>
          <div className="grid grid-cols-1 gap-4">
            <Select label="Aluno" value={alunoId} onChange={(e) => setAlunoId(e.target.value)} required>
              <option value="">Selecione</option>
              {alunos.map((a) => (
                <option key={a.id} value={a.id}>{a.nome}</option>
              ))}
            </Select>
            <Input
              label="Nome do Mesociclo"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Mesociclo 1 · Base"
              required
            />
            <Select label="Fase" value={fase} onChange={(e) => setFase(e.target.value)}>
              <option value="BASE">Base</option>
              <option value="PROGRESSÃO">Progressão</option>
              <option value="PICO">Pico</option>
              <option value="REGENERAÇÃO">Regeneração</option>
            </Select>
            <Select label="Distância da Prova" value={distanciaProva} onChange={(e) => setDistanciaProva(e.target.value)}>
              <option value="5km">5km</option>
              <option value="10km">10km</option>
              <option value="21km (Meia Maratona)">21km (Meia Maratona)</option>
              <option value="42km (Maratona)">42km (Maratona)</option>
            </Select>
            <Input
              label="Data da Prova (opcional)"
              type="date"
              value={dataProva}
              onChange={(e) => setDataProva(e.target.value)}
              className="w-full min-w-0"
              style={{ boxSizing: 'border-box' }}
            />
          </div>
          {alunos.length === 0 && (
            <p className="mt-3 text-xs text-amber-400">Nenhum aluno com tipo "Corrida" cadastrado ainda.</p>
          )}
          <button
            type="button"
            onClick={gerarComIA}
            disabled={gerandoIA}
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-gold/40 bg-graphite-300/60 py-2.5 text-sm font-bold text-gold disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {gerandoIA ? 'Gerando com IA...' : 'Gerar Mesociclo Completo com IA'}
          </button>
          <p className="mt-2 text-center text-[11px] text-white/30">
            A IA monta todas as semanas automaticamente, seguindo a metodologia VDOT e a sua nomenclatura (REG, ROD, RUN, LG, INT, FAR, AQC).
          </p>
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <CardTitle>Semanas</CardTitle>
            <Button type="button" size="sm" variant="secondary" onClick={adicionarSemana}>
              <Plus className="h-3.5 w-3.5" />
              Nova Semana
            </Button>
          </div>

          <div className="mb-4 flex flex-wrap gap-2">
            {semanas.map((_, i) => (
              <div key={i} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSemanaAtiva(i)}
                  className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    semanaAtiva === i ? 'border-gold bg-gold/10 text-gold' : 'border-graphite-100 text-white/50'
                  }`}
                >
                  Semana {i + 1}
                </button>
                {semanas.length > 1 && semanaAtiva === i && (
                  <button type="button" onClick={() => removerSemana(i)} className="text-white/30 hover:text-red-400">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-3">
            {diasSemana.map((dia) => {
              const info = diaAtivo[dia]
              return (
                <div key={dia} className="rounded-xl border border-graphite-100 p-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold">{dia}</p>
                    <button
                      type="button"
                      onClick={() => alternarDescanso(dia)}
                      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                        info.descanso ? 'bg-white/5 text-white/40' : 'bg-gold/10 text-gold'
                      }`}
                    >
                      <Moon className="h-3 w-3" />
                      {info.descanso ? 'Descanso' : 'Dia de treino'}
                    </button>
                  </div>

                  {!info.descanso && (
                    <div className="mt-3 space-y-2">
                      {info.segmentos.map((seg, i) => (
                        <div
                          key={i}
                          className="grid grid-cols-[90px_1fr_1fr_auto] items-center gap-2 rounded-lg bg-graphite-400 p-2"
                        >
                          <Select
                            value={seg.tipo}
                            onChange={(e) => atualizarSegmento(dia, i, 'tipo', e.target.value)}
                            className="h-9 text-xs"
                            style={{ color: tipoCor[seg.tipo] }}
                          >
                            {tipos.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </Select>
                          <Input
                            placeholder="Distância (km)"
                            type="number"
                            step="0.1"
                            value={seg.distancia}
                            onChange={(e) => atualizarSegmento(dia, i, 'distancia', e.target.value)}
                            className="h-9 text-xs"
                          />
                          <Input
                            placeholder="Ritmo (ex: 5:30/km)"
                            value={seg.ritmo}
                            onChange={(e) => atualizarSegmento(dia, i, 'ritmo', e.target.value)}
                            className="h-9 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => removerSegmento(dia, i)}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/30 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => adicionarSegmento(dia)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-graphite-100 py-2 text-xs font-medium text-white/40 hover:border-gold/40 hover:text-gold"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Adicionar Etapa
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <p className="mt-4 text-xs text-white/30">
            {tipos.map((t) => `${t} = ${tipoDescricao[t]}`).join(' · ')} · OFF = Descanso
          </p>
        </Card>

        {erro && <p className="text-sm text-red-400">{erro}</p>}

        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={() => navigate('/treinador/corridas')}>
            Cancelar
          </Button>
          <Button type="submit" disabled={salvando}>
            {salvando ? 'Salvando...' : 'Salvar Mesociclo'}
          </Button>
        </div>
      </form>
    </div>
  )
}
