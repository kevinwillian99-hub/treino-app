import { useEffect, useState, type FormEvent } from 'react'
import { Plus, X, Pencil, Trash2, Sparkles, Play, Search } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { categoriasExercicio, tiposExercicio, tipoDaCategoria } from '@/lib/categorias'
import { exerciciosPadrao } from '@/lib/exerciciosPadrao'
import { paraEmbedUrl } from '@/lib/video'
import type { Exercicio } from '@/types/treino'

const ITENS_POR_PAGINA = 10
export function Biblioteca() {
  const { user } = useAuth()
  const [exercicios, setExercicios] = useState<Exercicio[]>([])
  const [loading, setLoading] = useState(true)
  const [mostrarForm, setMostrarForm] = useState(false)
  const [editando, setEditando] = useState<Exercicio | null>(null)
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [busca, setBusca] = useState('')
  const [carregandoPadrao, setCarregandoPadrao] = useState(false)
  const [paginaAtual, setPaginaAtual] = useState(1)
  const [videoAberto, setVideoAberto] = useState<string | null>(null)

  const [nome, setNome] = useState('')
  const [categoria, setCategoria] = useState(categoriasExercicio[0])
  const [videoUrl, setVideoUrl] = useState('')
  const [observacoes, setObservacoes] = useState('')
  const [desviosTexto, setDesviosTexto] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function carregar() {
    const { data } = await supabase.from('exercicios').select('*').order('categoria').order('nome')
    setExercicios((data as Exercicio[]) ?? [])
    setLoading(false)
  }

  useEffect(() => {
    carregar()
  }, [])

  function abrirNovo() {
    setEditando(null)
    setNome('')
    setCategoria(categoriasExercicio[0])
    setVideoUrl('')
    setObservacoes('')
    setDesviosTexto('')
    setMostrarForm(true)
  }

  function abrirEdicao(ex: Exercicio) {
    setEditando(ex)
    setNome(ex.nome)
    setCategoria(ex.categoria)
    setVideoUrl(ex.video_url ?? '')
    setObservacoes(ex.observacoes ?? '')
    setDesviosTexto(ex.desvios_posturais ?? '')
    setMostrarForm(true)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setSalvando(true)
    const desviosParaSalvar = desviosTexto.trim() || null

    if (editando) {
      await supabase
        .from('exercicios')
        .update({ nome, categoria, video_url: videoUrl || null, observacoes: observacoes || null, desvios_posturais: desviosParaSalvar })
        .eq('id', editando.id)
    } else {
      await supabase.from('exercicios').insert({
        trainer_id: user.id,
        nome,
        categoria,
        video_url: videoUrl || null,
        observacoes: observacoes || null,
        desvios_posturais: desviosParaSalvar,
      })
    }

    setSalvando(false)
    setMostrarForm(false)
    carregar()
  }

  async function excluir(id: string) {
    await supabase.from('exercicios').delete().eq('id', id)
    carregar()
  }

  async function carregarListaPadrao() {
    if (!user) return
    setCarregandoPadrao(true)
    const existentesNomes = new Set(exercicios.map((e) => e.nome.toLowerCase()))
    const novos = exerciciosPadrao
      .filter((e) => !existentesNomes.has(e.nome.toLowerCase()))
      .map((e) => ({ trainer_id: user.id, nome: e.nome, categoria: e.categoria, video_url: null }))

    if (novos.length > 0) {
      await supabase.from('exercicios').insert(novos)
    }
    setCarregandoPadrao(false)
    carregar()
  }

  const buscando = busca.trim().length > 0
  const filtrados = buscando
    ? exercicios.filter((e) => e.nome.toLowerCase().includes(busca.trim().toLowerCase()))
    : exercicios.filter((e) => tipoDaCategoria(e.categoria) === filtroCategoria)
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / ITENS_POR_PAGINA))
  const paginaSegura = Math.min(paginaAtual, totalPaginas)
  const paginados = filtrados.slice((paginaSegura - 1) * ITENS_POR_PAGINA, paginaSegura * ITENS_POR_PAGINA)

  function mudarFiltro(tipo: string) {
    setFiltroCategoria(tipo)
    setPaginaAtual(1)
  }

  function mudarBusca(valor: string) {
    setBusca(valor)
    setPaginaAtual(1)
  }

  // Paginação inteligente: mostra só as páginas próximas da atual, com
  // reticências no lugar dos números distantes — em vez de listar todas.
  function paginasVisiveis(): (number | '...')[] {
    if (totalPaginas <= 7) return Array.from({ length: totalPaginas }, (_, i) => i + 1)
    const paginas = new Set([1, totalPaginas, paginaSegura, paginaSegura - 1, paginaSegura + 1])
    const ordenadas = [...paginas].filter((p) => p >= 1 && p <= totalPaginas).sort((a, b) => a - b)
    const resultado: (number | '...')[] = []
    ordenadas.forEach((p, i) => {
      if (i > 0 && p - ordenadas[i - 1] > 1) resultado.push('...')
      resultado.push(p)
    })
    return resultado
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold">Biblioteca de Exercícios</h1>
          <p className="text-sm text-white/40">
            Cadastre os vídeos aqui. Eles ficam disponíveis para usar em qualquer treino.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={carregarListaPadrao} disabled={carregandoPadrao} className="flex-1 sm:flex-none">
            <Sparkles className="h-3.5 w-3.5" />
            {carregandoPadrao ? 'Carregando...' : 'Carregar lista padrão'}
          </Button>
          <Button onClick={abrirNovo} className="flex-1 sm:flex-none">
            <Plus className="h-4 w-4" />
            Novo Exercício
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <Input
            placeholder="Buscar exercício por nome..."
            value={busca}
            onChange={(e) => mudarBusca(e.target.value)}
            className="pl-10"
          />
        </div>
        {!buscando && (
          <div className="flex items-center gap-2">
            <span className="flex-shrink-0 text-xs text-white/40">Filtro:</span>
            <div className="w-full max-w-[220px]">
              <Select value={filtroCategoria} onChange={(e) => mudarFiltro(e.target.value)}>
                <option value="">Selecione o tipo</option>
                {tiposExercicio.map((tipo) => (
                  <option key={tipo} value={tipo}>{tipo}</option>
                ))}
              </Select>
            </div>
          </div>
        )}
      </div>

      {mostrarForm && (
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold">{editando ? 'Editar Exercício' : 'Novo Exercício'}</h2>
            <button onClick={() => setMostrarForm(false)} className="text-white/40 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input label="Nome do exercício" value={nome} onChange={(e) => setNome(e.target.value)} required />
              <Select label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                {categoriasExercicio.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
              <Input
                label="Link do vídeo"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://..."
                className="sm:col-span-2"
              />
              <Input
                label="Observações de execução"
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                className="sm:col-span-2"
              />
              <Input
                label="Desvios Posturais Trabalhados"
                value={desviosTexto}
                onChange={(e) => setDesviosTexto(e.target.value)}
                placeholder="Ex: Hipercifose torácica, Sway Back..."
                className="sm:col-span-2"
              />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={() => setMostrarForm(false)} className="sm:order-1">
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando} className="sm:order-2">
                {salvando ? 'Salvando...' : 'Salvar Exercício'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {loading ? (
        <p className="text-sm text-white/40">Carregando...</p>
      ) : !buscando && !filtroCategoria ? (
        <p className="text-sm text-white/30">Selecione um tipo de exercício no filtro, ou busque pelo nome, para ver a lista.</p>
      ) : filtrados.length === 0 ? (
        <p className="text-sm text-white/40">
          {buscando ? `Nenhum exercício encontrado para "${busca}".` : 'Nenhum exercício cadastrado nesse tipo ainda.'}
        </p>
      ) : (
        <>
          {/* Celular: cartão empilhado por exercício (mesmas colunas da tabela) */}
          <div className="space-y-3 sm:hidden">
            {paginados.map((ex) => (
              <Card key={ex.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold uppercase">{ex.nome}</p>
                  <div className="flex flex-shrink-0 items-center gap-1">
                    {ex.video_url && (
                      <button
                        onClick={() => setVideoAberto(ex.video_url ?? null)}
                        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-gold"
                      >
                        <Play className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      onClick={() => abrirEdicao(ex)}
                      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-white/40 hover:text-gold"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => excluir(ex.id)}
                      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-white/40 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-2.5 space-y-1.5 border-t border-graphite-200/60 pt-2.5 text-xs">
                  <div className="flex justify-between gap-3">
                    <span className="text-white/35">Grupo Muscular</span>
                    <span className="text-right text-white/60">{ex.categoria}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="flex-shrink-0 text-white/35">Desvios Posturais</span>
                    <span className="text-right text-white/60">{ex.desvios_posturais || '—'}</span>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Desktop/tablet: tabela de verdade */}
          <Card className="hidden overflow-x-auto p-0 sm:block">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-graphite-200 text-left text-[11px] font-semibold uppercase tracking-wide text-white/40">
                  <th className="px-4 py-3">Nome do Exercício</th>
                  <th className="px-4 py-3">Grupo Muscular Trabalhado</th>
                  <th className="px-4 py-3">Desvios Posturais Trabalhados</th>
                  <th className="px-4 py-3 text-center">Vídeo Explicativo</th>
                  <th className="px-4 py-3 text-center">Editar</th>
                  <th className="px-4 py-3 text-center">Excluir</th>
                </tr>
              </thead>
              <tbody>
                {paginados.map((ex, i) => (
                  <tr
                    key={ex.id}
                    className={i < paginados.length - 1 ? 'border-b border-graphite-200/60' : ''}
                  >
                    <td className="max-w-[220px] truncate px-4 py-3 font-medium uppercase">{ex.nome}</td>
                    <td className="px-4 py-3 text-white/60">{ex.categoria}</td>
                    <td className="max-w-[240px] px-4 py-3 text-white/60">{ex.desvios_posturais || '—'}</td>
                    <td className="px-4 py-3 text-center">
                      {ex.video_url ? (
                        <button
                          onClick={() => setVideoAberto(ex.video_url ?? null)}
                          className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-gold hover:bg-gold/10"
                        >
                          <Play className="h-4 w-4" />
                        </button>
                      ) : (
                        <span className="text-white/20">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => abrirEdicao(ex)}
                        className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-white/40 hover:bg-graphite-300 hover:text-gold"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        onClick={() => excluir(ex.id)}
                        className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-white/40 hover:bg-graphite-300 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Paginação */}
          {totalPaginas > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
              <button
                onClick={() => setPaginaAtual((p) => Math.max(1, p - 1))}
                disabled={paginaSegura === 1}
                className="flex h-8 items-center justify-center rounded-lg border border-graphite-100 px-2.5 text-xs font-semibold text-white/50 transition-colors hover:text-white disabled:opacity-30"
              >
                Anterior
              </button>
              {paginasVisiveis().map((item, i) =>
                item === '...' ? (
                  <span key={`ellipsis-${i}`} className="flex h-8 w-8 flex-shrink-0 items-center justify-center text-xs text-white/30">
                    ···
                  </span>
                ) : (
                  <button
                    key={item}
                    onClick={() => setPaginaAtual(item)}
                    className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-xs font-semibold transition-colors ${
                      item === paginaSegura
                        ? 'bg-gold text-graphite-500'
                        : 'border border-graphite-100 text-white/50 hover:text-white'
                    }`}
                  >
                    {item}
                  </button>
                )
              )}
              <button
                onClick={() => setPaginaAtual((p) => Math.min(totalPaginas, p + 1))}
                disabled={paginaSegura === totalPaginas}
                className="flex h-8 items-center justify-center rounded-lg border border-graphite-100 px-2.5 text-xs font-semibold text-white/50 transition-colors hover:text-white disabled:opacity-30"
              >
                Próxima
              </button>
            </div>
          )}
        </>
      )}

      {/* Modal de vídeo (dentro do próprio app) */}
      {videoAberto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setVideoAberto(null)}
        >
          <div className="relative w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setVideoAberto(null)} className="absolute -top-10 right-0 text-white/70">
              <X className="h-6 w-6" />
            </button>
            <div className="aspect-video overflow-hidden rounded-xl bg-black">
              <iframe
                src={paraEmbedUrl(videoAberto)}
                className="h-full w-full"
                allow="autoplay; encrypted-media"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
