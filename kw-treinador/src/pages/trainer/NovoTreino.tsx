import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, CheckCircle2, ChevronDown, ChevronRight, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import type { Aluno } from '@/types'
import type { Exercicio } from '@/types/treino'
import { tipoDaCategoria } from '@/lib/categorias'
import { extrairAchadosPosturais, exercicioRecomendadoPara, nomeCurtoAchado } from '@/lib/avaliacaoPostural'
import { tecnicasAvancadas } from '@/lib/tecnicasAvancadas'

// Nomes mais curtos só pra exibição no card de Prescrição Inteligente — a
// Avaliação Postural continua usando a nomenclatura completa normalmente.
const APELIDOS_ACHADO: Record<string, string> = {
  'Anteroversão Pélvica': 'Incl. Anterior',
  'Retroversão Pélvica': 'Incl. Posterior',
}
function nomeExibicaoAchado(achado: string): string {
  return APELIDOS_ACHADO[achado] ?? achado
}

interface ParceiroGrupo {
  exercicio: Exercicio
  series: string
  repeticoes: string
  carga: string
  rir: string
  descanso: string
  observacoes: string
}

interface ItemTreino {
  exercicio: Exercicio
  series: string
  repeticoes: string
  carga: string
  rir: string
  descanso: string
  tempoExecucao: string
  metodo: string
  tempoTotal: string
  frequenciaCardiaca: string
  observacoes: string
  tecnicasAvancadas: string
  parceirosGrupo?: ParceiroGrupo[]
  grupoId?: string
}

// Estrutura de preenchimento por categoria:
// 'tempo'     → Séries · Tempo de execução · Tempo de descanso  (Alongamento, Liberação Miofascial, Manobras Respiratórias)
// 'reps'      → Séries · Repetições · Tempo de descanso          (Mobilidade, Core, Funcional)
// 'resistido' → Séries · Reps · Carga · Descanso                 (Exercícios Resistidos)
// 'aerobico'  → Método · Tempo total · FC (bpm) · Observações    (Exercícios Aeróbicos)
function estruturaDoExercicio(ex: Exercicio): 'tempo' | 'reps' | 'resistido' | 'aerobico' {
  const tipo = tipoDaCategoria(ex.categoria)
  if (tipo === 'Aeróbico') return 'aerobico'
  if (tipo === 'Resistidos') return 'resistido'
  if (tipo === 'Mobilidade' || tipo === 'Funcional') return 'reps'
  if (tipo === 'Respiratório/Core') return ex.categoria === 'Core' ? 'reps' : 'tempo'
  return 'tempo'
}

// Ordem de prescrição FIXA — os exercícios são organizados automaticamente nessa sequência.
const SECOES = [
  { tipo: 'Alongamento', titulo: 'Alongamentos', cor: '#60a5fa' },
  { tipo: 'Liberação Miofascial', titulo: 'Liberação Miofascial', cor: '#2dd4bf' },
  { tipo: 'Mobilidade', titulo: 'Mobilidade', cor: '#4ade80' },
  { tipo: 'Resistidos', titulo: 'Exercícios Resistidos', cor: '#FEBC03' },
  { tipo: 'Respiratório/Core', titulo: 'Manobras Respiratórias/Core', cor: '#a78bfa' },
  { tipo: 'Funcional', titulo: 'Exercícios Funcionais', cor: '#818cf8' },
  { tipo: 'Aeróbico', titulo: 'Exercícios Aeróbicos', cor: '#fb923c' },
]

const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

const GRUPOS_RESISTIDOS = [
  'Peito', 'Dorsal', 'Deltoides', 'Bíceps', 'Tríceps',
  'Quadríceps', 'Isquiotibiais', 'Glúteo', 'Panturrilha', 'Abdômen',
]

type Etapa = 'dados' | 'estrutura' | 'resumo' | 'salvo'

function reconstruirItensComGrupos(
  exercs: {
    exercicio: Exercicio | null
    series: string | null; repeticoes: string | null; carga: string | null; rir: string | null
    descanso: string | null; tempo_execucao: string | null; metodo: string | null
    tempo_total: string | null; frequencia_cardiaca: string | null; observacoes: string | null
    tecnicas_avancadas: string | null; grupo_id: string | null
  }[]
): ItemTreino[] {
  const itens: ItemTreino[] = []
  const gruposVistos = new Map<string, ItemTreino>()
  for (const ex of exercs) {
    if (!ex.exercicio) continue
    if (ex.grupo_id && gruposVistos.has(ex.grupo_id)) {
      // Exercício seguinte de um Bi-Set/Tri-Set já iniciado — vira parceiro do item principal
      const principal = gruposVistos.get(ex.grupo_id)!
      principal.parceirosGrupo = [
        ...(principal.parceirosGrupo ?? []),
        {
          exercicio: ex.exercicio,
          series: ex.series ?? '',
          repeticoes: ex.repeticoes ?? '',
          carga: ex.carga ?? '',
          rir: ex.rir ?? '',
          descanso: ex.descanso ?? '',
          observacoes: ex.observacoes ?? '',
        },
      ]
      // O "descanso após a sequência" mora na linha do ÚLTIMO exercício do grupo —
      // traz esse valor de volta pro item principal, que é o campo que a tela edita.
      if (ex.descanso) principal.descanso = ex.descanso
      continue
    }
    const item: ItemTreino = {
      exercicio: ex.exercicio,
      series: ex.series ?? '',
      repeticoes: ex.repeticoes ?? '',
      carga: ex.carga ?? '',
      rir: ex.rir ?? '',
      descanso: ex.descanso ?? '',
      tempoExecucao: ex.tempo_execucao ?? '',
      metodo: ex.metodo ?? '',
      tempoTotal: ex.tempo_total ?? '',
      frequenciaCardiaca: ex.frequencia_cardiaca ?? '',
      observacoes: ex.observacoes ?? '',
      tecnicasAvancadas: ex.tecnicas_avancadas ?? '',
    }
    if (ex.grupo_id) gruposVistos.set(ex.grupo_id, item)
    itens.push(item)
  }
  return itens
}

// RIR sugerido por fase do mesociclo (ponto de partida — sempre ajustável
// depois, exercício por exercício, no modal de cada item)
function rirPadraoPorFase(fase: string | null): string {
  switch (fase) {
    case 'Base': return '3'
    case 'Progressão': return '2'
    case 'Pico': return '1'
    case 'Regeneração': return '4'
    default: return '2'
  }
}

export function NovoTreino() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [biblioteca, setBiblioteca] = useState<Exercicio[]>([])
  const [alunoId, setAlunoId] = useState(searchParams.get('aluno') ?? '')
  const [planoId] = useState(searchParams.get('plano') ?? '')
  const [treinoId] = useState(searchParams.get('treino') ?? '')
  const modoEdicao = Boolean(treinoId)
  const [modeloParam] = useState(searchParams.get('modelo') ?? '')
  const modoModelo = Boolean(modeloParam)
  const modeloIdExistente = modeloParam && modeloParam !== 'novo' ? modeloParam : ''
  const [padraoPostural, setPadraoPostural] = useState('')
  const [sexoModelo, setSexoModelo] = useState('')
  const [fasePlano, setFasePlano] = useState<string | null>(null)
  const [nomePlano, setNomePlano] = useState('')

  const [etapa, setEtapa] = useState<Etapa>('dados')
  const [nomeTreino, setNomeTreino] = useState('')
  const [diasSemana, setDiasSemana] = useState<string[]>([])
  const [objetivo, setObjetivo] = useState('')
  const [itens, setItens] = useState<ItemTreino[]>([])

  // Seletor de exercícios (janela por seção)
  const [secaoAberta, setSecaoAberta] = useState<number | null>(null)
  const [grupoMuscular, setGrupoMuscular] = useState('')
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set())

  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [achadosPosturais, setAchadosPosturais] = useState<string[]>([])
  const [modalAvancadoIndex, setModalAvancadoIndex] = useState<number | null>(null)
  const modalAvancadoItem = modalAvancadoIndex !== null ? itens[modalAvancadoIndex] ?? null : null

  function atualizarItemPorIndice<K extends keyof ItemTreino>(indice: number, campo: K, valor: ItemTreino[K]) {
    setItens((prev) => prev.map((it, i) => (i === indice ? { ...it, [campo]: valor } : it)))
  }
  const [listaTecnicasAberta, setListaTecnicasAberta] = useState(false)

  const destinoVoltar = modoModelo
    ? '/treinador/biblioteca-treinos'
    : planoId && alunoId
      ? `/treinador/alunos/${alunoId}/planos/${planoId}/treinos`
      : alunoId
        ? `/treinador/alunos/${alunoId}`
        : '/treinador/alunos'

  useEffect(() => {
    async function load() {
      const [a, b] = await Promise.all([
        supabase.from('alunos').select('*').or('tipo_online.is.null,tipo_online.in.(Consultoria,Híbrido)').order('nome'),
        supabase.from('exercicios').select('*').order('nome'),
      ])
      setAlunos((a.data as Aluno[]) ?? [])
      setBiblioteca((b.data as Exercicio[]) ?? [])
      if (planoId) {
        const { data: plano } = await supabase.from('planos').select('nome, fase').eq('id', planoId).single()
        setNomePlano(plano?.nome ?? '')
        setFasePlano(plano?.fase ?? null)
      }
      if (treinoId) {
        const { data: treino } = await supabase.from('treinos').select('*').eq('id', treinoId).single()
        if (treino) {
          setNomeTreino(treino.nome ?? '')
          setDiasSemana(treino.dias_semana ? treino.dias_semana.split(', ').filter(Boolean) : [])
          setObjetivo(treino.objetivo ?? '')
        }
        const { data: exercs } = await supabase
          .from('treino_exercicios')
          .select('*, exercicio:exercicios(*)')
          .eq('treino_id', treinoId)
          .order('ordem')
        if (exercs) {
          setItens(reconstruirItensComGrupos(exercs))
        }
      }
      if (modeloIdExistente) {
        const { data: modelo } = await supabase.from('modelos_treino').select('*').eq('id', modeloIdExistente).single()
        if (modelo) {
          setNomeTreino(modelo.nome ?? '')
          setPadraoPostural(modelo.padrao_postural ?? '')
          setSexoModelo(modelo.sexo ?? '')
          setObjetivo(modelo.observacoes ?? '')
        }
        const { data: exercs } = await supabase
          .from('modelos_treino_exercicios')
          .select('*, exercicio:exercicios(*)')
          .eq('modelo_id', modeloIdExistente)
          .order('ordem')
        if (exercs) {
          setItens(reconstruirItensComGrupos(exercs))
        }
      }
    }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planoId])

  // Busca a avaliação postural mais recente do aluno selecionado, pra
  // recomendar exercícios relevantes no seletor (ex: joelho valgo → exercícios
  // marcados com esse desvio na Biblioteca aparecem primeiro, com destaque)
  useEffect(() => {
    async function carregarAchados() {
      if (!alunoId) {
        setAchadosPosturais([])
        return
      }
      const { data } = await supabase
        .from('avaliacoes')
        .select('avaliacao_postural')
        .eq('aluno_id', alunoId)
        .order('data', { ascending: false })
        .limit(1)
        .maybeSingle()
      setAchadosPosturais(data?.avaliacao_postural ? extrairAchadosPosturais(data.avaliacao_postural) : [])
    }
    carregarAchados()
  }, [alunoId])

  function secaoDoItem(item: ItemTreino) {
    return tipoDaCategoria(item.exercicio.categoria)
  }

  function itensDaSecao(tipo: string) {
    return itens.filter((it) => secaoDoItem(it) === tipo)
  }

  // Exercícios disponíveis no seletor da seção aberta
  const opcoesSeletor = useMemo(() => {
    if (secaoAberta === null) return []
    const secao = SECOES[secaoAberta]
    let lista = biblioteca.filter((ex) => tipoDaCategoria(ex.categoria) === secao.tipo)
    if (secao.tipo === 'Resistidos') {
      if (!grupoMuscular) return []
      lista = lista.filter((ex) => ex.categoria === grupoMuscular)
    }
    // Exercícios que batem com algum achado da avaliação postural do aluno vêm primeiro
    return [...lista].sort((a, b) => {
      const recA = exercicioRecomendadoPara(a.desvios_posturais, achadosPosturais) ? 1 : 0
      const recB = exercicioRecomendadoPara(b.desvios_posturais, achadosPosturais) ? 1 : 0
      return recB - recA
    })
  }, [secaoAberta, grupoMuscular, biblioteca, achadosPosturais])

  function abrirSeletor(idx: number) {
    setSecaoAberta(idx)
    setGrupoMuscular('')
    setSelecionados(new Set())
  }

  function alternarSelecao(id: string) {
    const novo = new Set(selecionados)
    if (novo.has(id)) novo.delete(id)
    else novo.add(id)
    setSelecionados(novo)
  }

  function adicionarSelecionados() {
    const novos: ItemTreino[] = biblioteca
      .filter((ex) => selecionados.has(ex.id))
      .map((ex) => ({
        exercicio: ex,
        series: '', repeticoes: '', carga: '', rir: '', descanso: '', tecnicasAvancadas: '',
        tempoExecucao: '', metodo: '', tempoTotal: '', frequenciaCardiaca: '', observacoes: '',
      }))
    setItens([...itens, ...novos])
    setSecaoAberta(null)
    setSelecionados(new Set())
  }

  function atualizarItem(exId: string, indexNaLista: number, campo: keyof Omit<ItemTreino, 'exercicio'>, valor: string) {
    let contador = -1
    setItens(itens.map((it) => {
      if (it.exercicio.id === exId) {
        contador++
        if (contador === indexNaLista) return { ...it, [campo]: valor }
      }
      return it
    }))
  }

  function removerItem(item: ItemTreino) {
    const idx = itens.indexOf(item)
    setItens(itens.filter((_, i) => i !== idx))
  }

  // Itens na ordem FINAL de prescrição (sequência fixa das seções)
  const itensOrdenados = useMemo(() => {
    const resultado: ItemTreino[] = []
    for (const secao of SECOES) {
      resultado.push(...itens.filter((it) => secaoDoItem(it) === secao.tipo))
    }
    return resultado
  }, [itens])

  const totalExercicios = itens.length
  const totalSeries = itens
    .filter((it) => estruturaDoExercicio(it.exercicio) !== 'aerobico')
    .reduce((soma, it) => soma + (parseInt(it.series) || 3), 0)
  const minutosAerobicos = itens
    .filter((it) => estruturaDoExercicio(it.exercicio) === 'aerobico')
    .reduce((soma, it) => {
      const partes = it.tempoTotal.split(':').map((p) => parseInt(p) || 0)
      if (partes.length === 3) return soma + partes[0] * 60 + partes[1]
      if (partes.length === 2) return soma + partes[0]
      return soma + 20
    }, 0)
  const tempoEstimado = Math.max(5, Math.round((totalSeries * 0.5 + minutosAerobicos) / 5) * 5)

  function alternarDia(dia: string) {
    setDiasSemana(diasSemana.includes(dia) ? diasSemana.filter((d) => d !== dia) : [...diasSemana, dia])
  }

  function irParaEstrutura() {
    if (modoModelo) {
      if (!nomeTreino) {
        setErro('Dê um nome ao modelo antes de continuar.')
        return
      }
    } else if (!alunoId || !nomeTreino) {
      setErro('Selecione o aluno e dê um nome ao treino.')
      return
    }
    setErro(null)
    setEtapa('estrutura')
  }

  // Prescrição Inteligente: varre toda a Biblioteca em busca de exercícios que
  // batem com os achados da avaliação postural mais recente do aluno (ex:
  // "Joelho Direito: Valgo") e já adiciona eles no treino, prontos pra você
  // só ajustar séries/reps/carga na etapa seguinte.
  function gerarPrescricaoInteligente() {
    if (!alunoId || !nomeTreino) {
      setErro('Selecione o aluno e dê um nome ao treino antes de usar a Prescrição Inteligente.')
      return
    }
    if (achadosPosturais.length === 0) {
      setErro('Este aluno ainda não possui uma avaliação postural com achados registrados.')
      return
    }
    const recomendados = biblioteca.filter((ex) => exercicioRecomendadoPara(ex.desvios_posturais, achadosPosturais))
    if (recomendados.length === 0) {
      setErro('Nenhum exercício da sua Biblioteca está associado aos desvios posturais deste aluno. Cadastre o campo "Desvios Posturais Trabalhados" nos exercícios para utilizar esta função.')
      return
    }
    const novos: ItemTreino[] = recomendados
      .filter((ex) => !itens.some((it) => it.exercicio.id === ex.id))
      .map((ex) => ({
        exercicio: ex,
        series: '', repeticoes: '', carga: '', rir: rirPadraoPorFase(fasePlano), descanso: '01:00', tecnicasAvancadas: '',
        tempoExecucao: '', metodo: '', tempoTotal: '', frequenciaCardiaca: '', observacoes: '',
      }))
    setItens([...itens, ...novos])
    setErro(null)
    setEtapa('estrutura')
  }

  function irParaResumo() {
    if (totalExercicios === 0) {
      setErro('Adicione ao menos um exercício ao treino.')
      return
    }
    const semDescanso = itens.find(
      (it) => tipoDaCategoria(it.exercicio.categoria) === 'Resistidos' && !it.descanso.trim()
    )
    if (semDescanso) {
      setErro(`Defina o tempo de descanso de "${semDescanso.exercicio.nome}" antes de continuar. O descanso é obrigatório — é ele que conduz o aluno de uma série para a próxima durante a execução.`)
      return
    }
    setErro(null)
    setEtapa('resumo')
  }

  async function salvar() {
    if (!user) return
    setErro(null)
    setSalvando(true)

    if (modoModelo) {
      let modelo: { id: string } | null = null
      if (modeloIdExistente) {
        const { data, error: modeloError } = await supabase
          .from('modelos_treino')
          .update({
            nome: nomeTreino,
            padrao_postural: padraoPostural || null,
            sexo: sexoModelo || null,
            observacoes: objetivo || null,
          })
          .eq('id', modeloIdExistente)
          .select()
          .single()
        modelo = data
        if (modeloError || !modelo) {
          setErro(modeloError?.message ?? 'Erro ao atualizar modelo.')
          setSalvando(false)
          return
        }
        await supabase.from('modelos_treino_exercicios').delete().eq('modelo_id', modeloIdExistente)
      } else {
        const { data, error: modeloError } = await supabase
          .from('modelos_treino')
          .insert({
            trainer_id: user.id,
            nome: nomeTreino,
            padrao_postural: padraoPostural || null,
            sexo: sexoModelo || null,
            observacoes: objetivo || null,
          })
          .select()
          .single()
        modelo = data
        if (modeloError || !modelo) {
          setErro(modeloError?.message ?? 'Erro ao criar modelo.')
          setSalvando(false)
          return
        }
      }

      const payloadModelo = construirPayloadExercicios(itensOrdenados, 'modelo_id', modelo!.id)
      const { error: exErrorModelo } = await supabase.from('modelos_treino_exercicios').insert(payloadModelo)
      setSalvando(false)
      if (exErrorModelo) {
        setErro(exErrorModelo.message)
        return
      }
      setEtapa('salvo')
      return
    }

    const diasOrdenados = DIAS.filter((d) => diasSemana.includes(d)).join(', ')

    let treino: { id: string } | null = null
    if (modoEdicao) {
      const { data, error: treinoError } = await supabase
        .from('treinos')
        .update({
          nome: nomeTreino,
          dias_semana: diasOrdenados || null,
          objetivo: objetivo || null,
        })
        .eq('id', treinoId)
        .select()
        .single()
      treino = data
      if (treinoError || !treino) {
        setErro(treinoError?.message ?? 'Erro ao atualizar treino.')
        setSalvando(false)
        return
      }
      // Ressincroniza os exercícios: remove os antigos e insere o conjunto atual —
      // mais simples e confiável do que tentar comparar item a item.
      await supabase.from('treino_exercicios').delete().eq('treino_id', treinoId)
    } else {
      const { data, error: treinoError } = await supabase
        .from('treinos')
        .insert({
          trainer_id: user.id,
          aluno_id: alunoId,
          plano_id: planoId || null,
          nome: nomeTreino,
          dias_semana: diasOrdenados || null,
          objetivo: objetivo || null,
        })
        .select()
        .single()
      treino = data
      if (treinoError || !treino) {
        setErro(treinoError?.message ?? 'Erro ao criar treino.')
        setSalvando(false)
        return
      }
    }

  function construirPayloadExercicios(lista: ItemTreino[], fkCampo: 'treino_id' | 'modelo_id', fkValor: string) {
    const linhas: Record<string, string | number | null>[] = []
    let ordem = 0
    for (const it of lista) {
      const temGrupo = Boolean(it.parceirosGrupo && it.parceirosGrupo.length > 0)
      const grupoId = temGrupo ? crypto.randomUUID() : null
      // O descanso "após a sequência completa" vale pro ÚLTIMO exercício executado
      // no Bi-Set/Tri-Set, não pro primeiro — é ele que antecede o próximo descanso de verdade.
      linhas.push({
        [fkCampo]: fkValor,
        exercicio_id: it.exercicio.id,
        ordem: ordem++,
        series: it.series,
        repeticoes: it.repeticoes,
        carga: it.carga,
        rir: it.rir || null,
        tecnicas_avancadas: it.tecnicasAvancadas || null,
        descanso: temGrupo ? '' : it.descanso,
        tempo_execucao: it.tempoExecucao || null,
        metodo: it.metodo || null,
        tempo_total: it.tempoTotal || null,
        frequencia_cardiaca: it.frequenciaCardiaca || null,
        observacoes: it.observacoes || null,
        grupo_id: grupoId,
      })
      if (it.parceirosGrupo) {
        it.parceirosGrupo.forEach((p, i) => {
          const ehUltimoDaSequencia = i === it.parceirosGrupo!.length - 1
          linhas.push({
            [fkCampo]: fkValor,
            exercicio_id: p.exercicio.id,
            ordem: ordem++,
            series: p.series,
            repeticoes: p.repeticoes,
            carga: p.carga,
            rir: p.rir || null,
            tecnicas_avancadas: it.tecnicasAvancadas || null,
            descanso: ehUltimoDaSequencia ? it.descanso : '',
            tempo_execucao: null,
            metodo: null,
            tempo_total: null,
            frequencia_cardiaca: null,
            observacoes: p.observacoes || null,
            grupo_id: grupoId,
          })
        })
      }
    }
    return linhas
  }

  const payload = construirPayloadExercicios(itensOrdenados, 'treino_id', treino!.id)

    const { error: exError } = await supabase.from('treino_exercicios').insert(payload)
    setSalvando(false)

    if (exError) {
      setErro(exError.message)
      return
    }

    setEtapa('salvo')
  }

  // ---------- TELA DE SUCESSO ----------
  if (etapa === 'salvo') {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-400/10">
          <CheckCircle2 className="h-9 w-9 text-emerald-400" />
        </div>
        <h1 className="text-xl font-bold">
          {modoModelo
            ? (modeloIdExistente ? 'Modelo atualizado com sucesso!' : 'Modelo salvo com sucesso!')
            : (modoEdicao ? 'Treino atualizado com sucesso!' : 'Treino salvo com sucesso!')}
        </h1>
        <p className="mt-2 text-sm text-white/40">
          {modoModelo
            ? `${nomeTreino} ${modeloIdExistente ? 'foi atualizado e' : 'foi salvo e'} já está disponível na Biblioteca de Treinos.`
            : `${nomeTreino} ${modoEdicao ? 'foi atualizado e' : 'foi criado e'} está disponível para o aluno.`}
        </p>
        <Button className="mt-6" onClick={() => navigate(destinoVoltar)}>
          {modoModelo ? 'Ver Biblioteca de Treinos' : 'Ver Treino'}
        </Button>
      </div>
    )
  }

  const secaoSel = secaoAberta !== null ? SECOES[secaoAberta] : null

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Seletor de exercícios da seção */}
      {secaoSel && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:px-4">
          <Card className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-b-none sm:rounded-b-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{ backgroundColor: `${secaoSel.cor}1a`, color: secaoSel.cor }}
                >
                  {secaoAberta! + 1}
                </span>
                <p className="font-semibold">{secaoSel.titulo}</p>
              </div>
              <button onClick={() => setSecaoAberta(null)} className="text-white/40 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            {secaoSel.tipo === 'Resistidos' && (
              <div className="mb-3">
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-white/40">
                  1. Selecione o grupo muscular
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {GRUPOS_RESISTIDOS.map((g) => (
                    <button
                      key={g}
                      onClick={() => setGrupoMuscular(g)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                        grupoMuscular === g
                          ? 'border-gold bg-gold/10 text-gold'
                          : 'border-graphite-100 text-white/50 hover:text-white'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {secaoSel.tipo === 'Resistidos' && (
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-white/40">
                2. Escolha os exercícios
              </p>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-graphite-100 scrollbar-thin">
              {secaoSel.tipo === 'Resistidos' && !grupoMuscular ? (
                <p className="p-4 text-center text-xs text-white/30">Escolha o grupo muscular acima para ver os exercícios.</p>
              ) : opcoesSeletor.length === 0 ? (
                <p className="p-4 text-center text-xs text-white/30">Nenhum exercício desse tipo na sua Biblioteca ainda.</p>
              ) : (
                opcoesSeletor.map((ex, i) => {
                  const marcado = selecionados.has(ex.id)
                  const recomendado = exercicioRecomendadoPara(ex.desvios_posturais, achadosPosturais)
                  return (
                    <button
                      key={ex.id}
                      onClick={() => alternarSelecao(ex.id)}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left ${
                        i < opcoesSeletor.length - 1 ? 'border-b border-graphite-200/60' : ''
                      } ${recomendado ? 'bg-gold/[0.06]' : ''}`}
                    >
                      <span
                        className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border ${
                          marcado ? 'border-gold bg-gold text-graphite-500' : 'border-graphite-100'
                        }`}
                      >
                        {marcado && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm">{ex.nome}</span>
                        {recomendado && (
                          <span className="mt-0.5 block text-[10px] font-semibold text-gold">
                            Recomendado pela avaliação postural
                          </span>
                        )}
                      </span>
                    </button>
                  )
                })
              )}
            </div>

            <Button className="mt-3 w-full" disabled={selecionados.size === 0} onClick={adicionarSelecionados}>
              <Plus className="h-4 w-4" />
              Adicionar Selecionados{selecionados.size > 0 ? ` (${selecionados.size})` : ''}
            </Button>
          </Card>
        </div>
      )}

      <div>
        <button
          onClick={() => (etapa === 'dados' ? navigate(destinoVoltar) : setEtapa(etapa === 'resumo' ? 'estrutura' : 'dados'))}
          className="mb-2 flex items-center gap-2 text-sm text-white/40 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </button>
        <h1 className="text-xl font-bold">
          {etapa === 'dados' && (modoModelo ? (modeloIdExistente ? 'Editar Modelo' : 'Novo Modelo de Treino') : modoEdicao ? 'Editar Treino' : 'Novo Treino')}
          {etapa === 'estrutura' && 'Estrutura do Treino'}
          {etapa === 'resumo' && 'Resumo Final'}
        </h1>
        <p className="text-sm text-white/40">
          {etapa === 'dados' && (modoModelo ? 'Modelo reutilizável — aplique depois em qualquer aluno com o padrão postural correspondente.' : (nomePlano ? `Plano: ${nomePlano} · os exercícios vêm da sua Biblioteca, com vídeo já incluso.` : 'Os exercícios vêm da sua Biblioteca, com vídeo já incluso.'))}
          {etapa === 'estrutura' && 'A ordem abaixo é fixa e automática.'}
          {etapa === 'resumo' && 'Confira tudo antes de salvar o treino.'}
        </p>
      </div>

      {/* ---------- ETAPA 1: DADOS ---------- */}
      {etapa === 'dados' && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>{modoModelo ? 'Informações do Modelo' : 'Informações do Treino'}</CardTitle>
            </CardHeader>
            <div className="space-y-4">
              {modoModelo ? (
                <>
                  <Select label="Padrão Postural" value={padraoPostural} onChange={(e) => setPadraoPostural(e.target.value)}>
                    <option value="">Geral (qualquer padrão)</option>
                    <option value="Dorso Plano">Dorso Plano</option>
                    <option value="Sway Back">Sway Back</option>
                    <option value="Cifótico-Lordótico">Cifótico-Lordótico</option>
                    <option value="Hiperlordótico">Hiperlordótico</option>
                  </Select>
                  <Select label="Sexo" value={sexoModelo} onChange={(e) => setSexoModelo(e.target.value)}>
                    <option value="">Ambos</option>
                    <option value="Masculino">Masculino</option>
                    <option value="Feminino">Feminino</option>
                  </Select>
                </>
              ) : (
                <Select label="Aluno" value={alunoId} onChange={(e) => setAlunoId(e.target.value)} required>
                  <option value="">Selecione o aluno</option>
                  {alunos.map((a) => (
                    <option key={a.id} value={a.id}>{a.nome}</option>
                  ))}
                </Select>
              )}
              <Input
                label={modoModelo ? 'Nome do Modelo' : 'Nome do Treino'}
                value={nomeTreino}
                onChange={(e) => setNomeTreino(e.target.value)}
                placeholder="Treino A · Peito e Tríceps"
                required
              />
              {!modoModelo && (
                <div>
                  <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-white/50">Dias da Semana</p>
                  <div className="flex flex-wrap gap-1.5">
                    {DIAS.map((dia) => (
                      <button
                        key={dia}
                        type="button"
                        onClick={() => alternarDia(dia)}
                        className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                          diasSemana.includes(dia)
                            ? 'border-gold bg-gold/10 text-gold'
                            : 'border-graphite-100 text-white/50 hover:text-white'
                        }`}
                      >
                        {dia}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <Input
                label="Objetivo (opcional)"
                value={objetivo}
                onChange={(e) => setObjetivo(e.target.value)}
                placeholder="Ex.: Hipertrofia, Força, Emagrecimento..."
              />
            </div>
          </Card>

          {!modoModelo && alunoId && achadosPosturais.length > 0 && (
            <Card className="border-gold/25 bg-gold/[0.05]">
              <p className="text-sm font-semibold text-gold">Prescrição Inteligente</p>
              <p className="mt-1 text-xs leading-relaxed text-white/50">
                A avaliação postural mais recente deste aluno identificou {achadosPosturais.length}{' '}
                {achadosPosturais.length === 1 ? 'desvio' : 'desvios'}:{' '}
                {achadosPosturais.slice(0, 3).map(nomeCurtoAchado).join(', ')}
                {achadosPosturais.length > 3 ? ' e outros' : ''}. A Prescrição Inteligente seleciona
                automaticamente os exercícios da sua Biblioteca indicados para esses desvios, prontos para
                você definir séries, repetições e carga.
              </p>
              <p className="mt-2 text-xs font-medium text-gold/80">
                Fase do mesociclo: {fasePlano ?? 'não definida'} · RIR sugerido: {rirPadraoPorFase(fasePlano)}
              </p>
              <button
                type="button"
                onClick={gerarPrescricaoInteligente}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-gold/40 bg-graphite-300/60 py-2.5 text-xs font-bold text-gold"
              >
                Gerar Prescrição Inteligente
              </button>
            </Card>
          )}

          {erro && <p className="text-sm text-red-400">{erro}</p>}

          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => navigate(destinoVoltar)}>Cancelar</Button>
            <Button onClick={irParaEstrutura}>Próximo</Button>
          </div>
        </>
      )}

      {/* ---------- ETAPA 2: ESTRUTURA ---------- */}
      {etapa === 'estrutura' && (
        <>
          <div className="space-y-3">
            {SECOES.map((secao, idx) => {
              const daSecao = itensDaSecao(secao.tipo)
              return (
                <Card key={secao.tipo} className="p-0">
                  <button
                    onClick={() => abrirSeletor(idx)}
                    className="flex w-full items-center gap-3 p-4 text-left"
                  >
                    <span
                      className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold"
                      style={{ backgroundColor: `${secao.cor}1a`, color: secao.cor }}
                    >
                      {idx + 1}
                    </span>
                    <span className="min-w-0 flex-1 text-sm font-semibold" style={{ color: daSecao.length > 0 ? secao.cor : undefined }}>
                      {secao.titulo}
                    </span>
                    <span className="flex-shrink-0 text-xs text-white/40">({daSecao.length})</span>
                    <ChevronRight className="h-4 w-4 flex-shrink-0 text-white/20" />
                  </button>

                  {daSecao.length > 0 && (
                    <div className="border-t border-graphite-200/60 px-4 pb-4">
                      {daSecao.map((item, iNaSecao) => {
                        const estrutura = estruturaDoExercicio(item.exercicio)
                        const exId = item.exercicio.id
                        const maskMMSS = (v: string) => {
                          const raw = v.replace(/\D/g, '').slice(0, 4)
                          return raw.length > 2 ? `${raw.slice(0, 2)}:${raw.slice(2)}` : raw
                        }
                        const maskHHMMSS = (v: string) => {
                          const raw = v.replace(/\D/g, '').slice(0, 6)
                          if (raw.length > 4) return `${raw.slice(0, 2)}:${raw.slice(2, 4)}:${raw.slice(4)}`
                          if (raw.length > 2) return `${raw.slice(0, 2)}:${raw.slice(2)}`
                          return raw
                        }
                        return (
                          <div key={`${exId}-${iNaSecao}`} className="mt-3">
                            <div className="flex items-center justify-between gap-2">
                              <p className="min-w-0 flex-1 truncate text-sm">{item.exercicio.nome}</p>
                              <button
                                onClick={() => { setModalAvancadoIndex(itens.indexOf(item)); setListaTecnicasAberta(false) }}
                                title="Séries, técnicas avançadas e observações"
                                className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-white/30 hover:text-gold"
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => removerItem(item)}
                                className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-white/30 hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {item.tecnicasAvancadas && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {item.tecnicasAvancadas.split(',').filter(Boolean).map((tid) => {
                                  const t = tecnicasAvancadas.find((tec) => tec.id === tid)
                                  return t ? (
                                    <span
                                      key={tid}
                                      className="rounded-md bg-gold/10 px-1.5 py-0.5 text-[10px] font-semibold text-gold"
                                    >
                                      {t.nome}
                                    </span>
                                  ) : null
                                })}
                              </div>
                            )}

                            {item.parceirosGrupo && item.parceirosGrupo.length > 0 && (
                              <div className="mt-2 rounded-lg border border-gold/20 bg-gold/[0.03] p-2">
                                <p className="mb-1 text-[9px] font-bold uppercase tracking-wide text-gold">
                                  1º · {item.exercicio.nome}
                                </p>
                                {item.parceirosGrupo.map((p, pIdx) => (
                                  <p key={pIdx} className="text-[9px] font-semibold uppercase tracking-wide text-white/50">
                                    {pIdx + 2}º · {p.exercicio.nome}
                                  </p>
                                ))}
                              </div>
                            )}

                            {estrutura === 'resistido' && (
                              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                                <Input placeholder="Séries" value={item.series}
                                  onChange={(e) => atualizarItem(exId, iNaSecao, 'series', e.target.value)} className="h-9 px-2 text-xs" />
                                <Input placeholder="Reps" value={item.repeticoes}
                                  onChange={(e) => atualizarItem(exId, iNaSecao, 'repeticoes', e.target.value)} className="h-9 px-2 text-xs" />
                                <Input placeholder="Carga" value={item.carga}
                                  onChange={(e) => atualizarItem(exId, iNaSecao, 'carga', e.target.value)} className="h-9 px-2 text-xs" />
                                <Input placeholder="Descanso *" value={item.descanso}
                                  onChange={(e) => atualizarItem(exId, iNaSecao, 'descanso', maskMMSS(e.target.value))}
                                  className={`h-9 px-2 text-xs ${!item.descanso.trim() ? 'border-gold/50' : ''}`} />
                              </div>
                            )}

                            {estrutura === 'reps' && (
                              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                                <Input placeholder="Séries" value={item.series}
                                  onChange={(e) => atualizarItem(exId, iNaSecao, 'series', e.target.value)} className="h-9 px-2 text-xs" />
                                <Input placeholder="Repetições" value={item.repeticoes}
                                  onChange={(e) => atualizarItem(exId, iNaSecao, 'repeticoes', e.target.value)} className="h-9 px-2 text-xs" />
                                <Input placeholder="Descanso" value={item.descanso}
                                  onChange={(e) => atualizarItem(exId, iNaSecao, 'descanso', maskMMSS(e.target.value))} className="h-9 px-2 text-xs" />
                              </div>
                            )}

                            {estrutura === 'tempo' && (
                              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                                <Input placeholder="Séries" value={item.series}
                                  onChange={(e) => atualizarItem(exId, iNaSecao, 'series', e.target.value)} className="h-9 px-2 text-xs" />
                                <Input placeholder="Execução (mm:ss)" value={item.tempoExecucao}
                                  onChange={(e) => atualizarItem(exId, iNaSecao, 'tempoExecucao', maskMMSS(e.target.value))} className="h-9 px-2 text-xs" />
                                <Input placeholder="Descanso" value={item.descanso}
                                  onChange={(e) => atualizarItem(exId, iNaSecao, 'descanso', maskMMSS(e.target.value))} className="h-9 px-2 text-xs" />
                              </div>
                            )}

                            {estrutura === 'aerobico' && (
                              <div className="mt-1.5 space-y-1.5">
                                <div className="grid grid-cols-2 gap-1.5">
                                  <Select value={item.metodo}
                                    onChange={(e) => atualizarItem(exId, iNaSecao, 'metodo', e.target.value)} className="h-9 px-2 text-xs">
                                    <option value="">Método</option>
                                    <option value="Contínuo">Contínuo</option>
                                    <option value="HIIT">HIIT</option>
                                  </Select>
                                  <Input placeholder="Tempo total (hh:mm:ss)" value={item.tempoTotal}
                                    onChange={(e) => atualizarItem(exId, iNaSecao, 'tempoTotal', maskHHMMSS(e.target.value))} className="h-9 px-2 text-xs" />
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                  <Input placeholder="FC (bpm)" value={item.frequenciaCardiaca}
                                    onChange={(e) => atualizarItem(exId, iNaSecao, 'frequenciaCardiaca', e.target.value.replace(/\D/g, '').slice(0, 3))} className="h-9 px-2 text-xs" />
                                  <Input placeholder="Observações" value={item.observacoes}
                                    onChange={(e) => atualizarItem(exId, iNaSecao, 'observacoes', e.target.value)} className="h-9 px-2 text-xs" />
                                </div>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </Card>
              )
            })}
          </div>

          {erro && <p className="text-sm text-red-400">{erro}</p>}

          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setEtapa('dados')}>Voltar</Button>
            <Button onClick={irParaResumo}>Próximo</Button>
          </div>
        </>
      )}

      {/* ---------- ETAPA 3: RESUMO ---------- */}
      {etapa === 'resumo' && (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Card className="flex flex-col items-center justify-center p-3 text-center">
              <p className="flex min-h-[2.2em] items-center justify-center text-[10px] uppercase leading-tight tracking-wide text-white/40">Exercícios</p>
              <p className="mt-1 whitespace-nowrap text-2xl font-bold leading-none text-gold">{totalExercicios}</p>
            </Card>
            <Card className="flex flex-col items-center justify-center p-3 text-center">
              <p className="flex min-h-[2.2em] items-center justify-center text-[10px] uppercase leading-tight tracking-wide text-white/40">Tempo estimado</p>
              <p className="mt-1 whitespace-nowrap text-2xl font-bold leading-none text-gold">
                {tempoEstimado} <span className="text-sm font-semibold">min</span>
              </p>
            </Card>
            <Card className="flex flex-col items-center justify-center p-3 text-center">
              <p className="flex min-h-[2.2em] items-center justify-center text-[10px] uppercase leading-tight tracking-wide text-white/40">Volume total</p>
              <p className="mt-1 whitespace-nowrap text-2xl font-bold leading-none text-gold">
                {totalSeries} <span className="text-sm font-semibold">séries</span>
              </p>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{nomeTreino}</CardTitle>
            </CardHeader>
            <div className="space-y-4">
              {SECOES.map((secao, idx) => {
                const daSecao = itensDaSecao(secao.tipo)
                if (daSecao.length === 0) return null
                return (
                  <div key={secao.tipo}>
                    <div className="mb-2 flex items-center gap-2">
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold"
                        style={{ backgroundColor: `${secao.cor}1a`, color: secao.cor }}
                      >
                        {idx + 1}
                      </span>
                      <p className="text-xs font-bold" style={{ color: secao.cor }}>{secao.titulo}</p>
                      <span className="text-[10px] text-white/30">({daSecao.length})</span>
                    </div>
                    {daSecao.map((item, i) => {
                      const estrutura = estruturaDoExercicio(item.exercicio)
                      const detalhes =
                        estrutura === 'aerobico'
                          ? [
                              item.metodo,
                              item.tempoTotal && `tempo ${item.tempoTotal}`,
                              item.frequenciaCardiaca && `${item.frequenciaCardiaca} bpm`,
                              item.observacoes,
                            ]
                          : estrutura === 'tempo'
                            ? [
                                item.series && `${item.series} séries`,
                                item.tempoExecucao && `execução ${item.tempoExecucao}`,
                                item.descanso && `descanso ${item.descanso}`,
                              ]
                            : estrutura === 'reps'
                              ? [
                                  item.series && `${item.series} séries`,
                                  item.repeticoes && `${item.repeticoes} reps`,
                                  item.descanso && `descanso ${item.descanso}`,
                                ]
                              : [
                                  item.series && `${item.series} séries`,
                                  item.repeticoes && `${item.repeticoes} reps`,
                                  item.carga && item.carga,
                                  item.descanso && `descanso ${item.descanso}`,
                                ]
                      return (
                        <div key={`${item.exercicio.id}-${i}`} className="ml-7 border-l border-graphite-200/60 py-1 pl-3">
                          <p className="text-sm">{item.exercicio.nome}</p>
                          <p className="text-[11px] text-white/35">
                            {detalhes.filter(Boolean).join(' · ') || 'Sem detalhes definidos'}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
              <div className="flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 px-3 py-2">
                <Check className="h-4 w-4 text-emerald-400" />
                <p className="text-xs text-emerald-400">Ordem de prescrição automática e validada</p>
              </div>
            </div>
          </Card>

          {erro && <p className="text-sm text-red-400">{erro}</p>}

          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setEtapa('estrutura')}>Voltar</Button>
            <Button onClick={salvar} disabled={salvando}>
              {salvando ? 'Salvando...' : 'Salvar Treino'}
            </Button>
          </div>
        </>
      )}

      {/* Modal: séries, técnicas avançadas e observações do exercício */}
      {modalAvancadoItem && modalAvancadoIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
          onClick={() => { setModalAvancadoIndex(null); setListaTecnicasAberta(false) }}
        >
          <div
            className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl border-t border-graphite-200 bg-graphite-400 p-5 sm:rounded-2xl sm:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <p className="min-w-0 flex-1 truncate pr-3 font-semibold">{modalAvancadoItem.exercicio.nome}</p>
              <button onClick={() => { setModalAvancadoIndex(null); setListaTecnicasAberta(false) }} className="text-white/40 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Input
                label="Séries"
                type="number"
                value={modalAvancadoItem.series}
                onChange={(e) => atualizarItemPorIndice(modalAvancadoIndex, 'series', e.target.value)}
              />
              <Input
                label="Repetições"
                value={modalAvancadoItem.repeticoes}
                onChange={(e) => atualizarItemPorIndice(modalAvancadoIndex, 'repeticoes', e.target.value)}
              />
              <Input
                label="RIR"
                title="Repetições em Reserva"
                placeholder="Ex: 2"
                value={modalAvancadoItem.rir}
                onChange={(e) => atualizarItemPorIndice(modalAvancadoIndex, 'rir', e.target.value)}
              />
            </div>

            <p className="mb-2 mt-4 text-xs font-medium uppercase tracking-wide text-white/50">
              Técnica Avançada
            </p>
            <button
              type="button"
              onClick={() => setListaTecnicasAberta((v) => !v)}
              className="flex w-full items-center justify-between rounded-xl border border-graphite-100 bg-graphite-300 px-3.5 py-2.5 text-left text-sm"
            >
              <span className={modalAvancadoItem.tecnicasAvancadas ? 'text-white' : 'text-white/30'}>
                {modalAvancadoItem.tecnicasAvancadas
                  ? modalAvancadoItem.tecnicasAvancadas
                      .split(',')
                      .filter(Boolean)
                      .map((id) => tecnicasAvancadas.find((t) => t.id === id)?.nome)
                      .filter(Boolean)
                      .join(', ')
                  : 'Selecionar técnica(s)...'}
              </span>
              <ChevronDown className={`h-4 w-4 flex-shrink-0 text-white/40 transition-transform ${listaTecnicasAberta ? 'rotate-180' : ''}`} />
            </button>
            {listaTecnicasAberta && (
              <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-graphite-100">
                {tecnicasAvancadas.map((t, i) => {
                  const selecionadas = modalAvancadoItem.tecnicasAvancadas.split(',').filter(Boolean)
                  const marcada = selecionadas.includes(t.id)
                  return (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => {
                        let novaLista: string[]
                        let novosParceiros = modalAvancadoItem.parceirosGrupo
                        if (t.id === 'bi_set' || t.id === 'tri_set') {
                          // Bi-Set e Tri-Set são exclusivos entre si — selecionar um remove o outro
                          novaLista = marcada
                            ? selecionadas.filter((id) => id !== t.id)
                            : [...selecionadas.filter((id) => id !== 'bi_set' && id !== 'tri_set'), t.id]
                          if (marcada) {
                            novosParceiros = undefined
                          } else {
                            const qtdParceiros = t.id === 'bi_set' ? 1 : 2
                            novosParceiros = Array.from({ length: qtdParceiros }, (_, i) =>
                              modalAvancadoItem.parceirosGrupo?.[i] ?? {
                                exercicio: modalAvancadoItem.exercicio,
                                series: modalAvancadoItem.series,
                                repeticoes: modalAvancadoItem.repeticoes,
                                carga: '',
                                rir: modalAvancadoItem.rir,
                                descanso: modalAvancadoItem.descanso,
                                observacoes: '',
                              }
                            )
                          }
                        } else {
                          novaLista = marcada ? selecionadas.filter((id) => id !== t.id) : [...selecionadas, t.id]
                        }
                        const novoValor = novaLista.join(',')
                        atualizarItemPorIndice(modalAvancadoIndex, 'tecnicasAvancadas', novoValor)
                        atualizarItemPorIndice(modalAvancadoIndex, 'parceirosGrupo', novosParceiros)
                      }}
                      className={`flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm ${
                        i < tecnicasAvancadas.length - 1 ? 'border-b border-graphite-200/60' : ''
                      } ${marcada ? 'bg-gold/[0.06] text-gold' : 'text-white/70'}`}
                    >
                      {t.nome}
                      {marcada && <Check className="h-4 w-4 flex-shrink-0" />}
                    </button>
                  )
                })}
              </div>
            )}

            {modalAvancadoItem.parceirosGrupo && modalAvancadoItem.parceirosGrupo.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-gold">
                  {modalAvancadoItem.parceirosGrupo.length === 1 ? 'Exercício parceiro do Bi-Set' : 'Exercícios parceiros do Tri-Set'}
                </p>
                <div className="space-y-3">
                  {modalAvancadoItem.parceirosGrupo.map((parceiro, pIdx) => (
                    <div key={pIdx} className="rounded-xl border border-gold/20 bg-gold/[0.04] p-3">
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-white/40">
                        {pIdx + 2}º exercício da sequência
                      </p>
                      <Select
                        value={parceiro.exercicio.id}
                        onChange={(e) => {
                          const ex = biblioteca.find((b) => b.id === e.target.value)
                          if (!ex) return
                          const novos = [...(modalAvancadoItem.parceirosGrupo ?? [])]
                          novos[pIdx] = { ...novos[pIdx], exercicio: ex }
                          atualizarItemPorIndice(modalAvancadoIndex, 'parceirosGrupo', novos)
                        }}
                        className="mb-2"
                      >
                        {biblioteca.map((ex) => (
                          <option key={ex.id} value={ex.id}>{ex.nome}</option>
                        ))}
                      </Select>
                      <div className="grid grid-cols-4 gap-2">
                        {(['series', 'repeticoes', 'carga', 'rir'] as const).map((campo) => (
                          <Input
                            key={campo}
                            placeholder={campo === 'series' ? 'Séries' : campo === 'repeticoes' ? 'Reps' : campo === 'carga' ? 'Carga' : 'RIR'}
                            value={parceiro[campo]}
                            onChange={(e) => {
                              const novos = [...(modalAvancadoItem.parceirosGrupo ?? [])]
                              novos[pIdx] = { ...novos[pIdx], [campo]: e.target.value }
                              atualizarItemPorIndice(modalAvancadoIndex, 'parceirosGrupo', novos)
                            }}
                            className="h-9 px-2 text-xs"
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-white/30">
                  O intervalo (descanso) é aplicado só depois do último exercício da sequência — configure ele no campo abaixo, como de costume.
                </p>
              </div>
            )}

            <div className="mt-4">
              <Input
                label="Descanso (após a sequência completa)"
                placeholder="Ex: 01:00"
                value={modalAvancadoItem.descanso}
                onChange={(e) => atualizarItemPorIndice(modalAvancadoIndex, 'descanso', e.target.value)}
              />
            </div>

            <label className="mb-1.5 mt-4 block text-xs font-medium uppercase tracking-wide text-white/50">
              Observações (opcional)
            </label>
            <textarea
              value={modalAvancadoItem.observacoes}
              onChange={(e) => atualizarItemPorIndice(modalAvancadoIndex, 'observacoes', e.target.value)}
              rows={3}
              placeholder="Ex.: cuidado com a lombar, priorizar amplitude completa..."
              className="w-full rounded-xl border border-graphite-100 bg-graphite-300 px-3 py-2.5 text-sm text-white placeholder:text-white/30 focus:border-gold focus:outline-none"
            />

            <Button className="mt-5 w-full" onClick={() => { setModalAvancadoIndex(null); setListaTecnicasAberta(false) }}>
              Concluído
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
