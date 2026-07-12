import { useEffect, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Plus, Search, Pencil, Trash2, Sparkles, Copy, Check, X, LayoutGrid, List } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { maskTelefone } from '@/lib/masks'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import type { Aluno } from '@/types'

const CHAVE_VISUALIZACAO = 'kw_alunos_visualizacao'

const statusColor: Record<string, string> = {
  Ativo: 'text-emerald-400 bg-emerald-400/10',
  Pausado: 'text-amber-400 bg-amber-400/10',
  Cancelado: 'text-red-400 bg-red-400/10',
}

function calcularIdade(nascimento: string | null): string | null {
  if (!nascimento) return null
  const hoje = new Date()
  const nasc = new Date(nascimento)
  let idade = hoje.getFullYear() - nasc.getFullYear()
  const mes = hoje.getMonth() - nasc.getMonth()
  if (mes < 0 || (mes === 0 && hoje.getDate() < nasc.getDate())) idade--
  return `${idade} anos`
}

function formatarUltimoTreino(data: string | null): string | null {
  if (!data) return null
  return `Último treino: ${new Date(data).toLocaleDateString('pt-BR')}`
}

function formatarTelefone(telefone: string | null | undefined): string {
  if (!telefone) return ''
  return maskTelefone(telefone)
}

const ALUNOS_POR_PAGINA = 10

export function Alunos() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [ultimosTreinos, setUltimosTreinos] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [excluindoId, setExcluindoId] = useState<string | null>(null)
  const [linkGerado, setLinkGerado] = useState<string | null>(null)
  const [gerandoLink, setGerandoLink] = useState(false)
  const [linkCopiado, setLinkCopiado] = useState(false)
  const [paginaAtual, setPaginaAtual] = useState(1)
  const [visualizacao, setVisualizacao] = useState<'cards' | 'lista'>(() => {
    const salvo = localStorage.getItem(CHAVE_VISUALIZACAO)
    return salvo === 'lista' ? 'lista' : 'cards'
  })

  function trocarVisualizacao(v: 'cards' | 'lista') {
    setVisualizacao(v)
    localStorage.setItem(CHAVE_VISUALIZACAO, v)
  }

  async function carregar() {
    const { data: alunosData } = await supabase.from('alunos').select('*').order('nome', { ascending: true })
    setAlunos((alunosData as Aluno[]) ?? [])

    // Busca o treino mais recente de cada aluno
    const { data: treinos } = await supabase
      .from('treinos')
      .select('aluno_id, created_at')
      .order('created_at', { ascending: false })

    if (treinos) {
      const map: Record<string, string> = {}
      treinos.forEach((t: { aluno_id: string; created_at: string }) => {
        if (!map[t.aluno_id]) map[t.aluno_id] = t.created_at
      })
      setUltimosTreinos(map)
    }

    setLoading(false)
  }

  useEffect(() => { carregar() }, [])

  async function excluir(id: string) {
    const { data: sessionData } = await supabase.auth.getSession()
    const token = sessionData.session?.access_token
    const { data, error } = await supabase.functions.invoke('excluir-aluno', {
      body: { alunoId: id },
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    })
    if (error || data?.error) {
      alert(data?.error ?? 'Erro ao excluir aluno.')
    }
    setExcluindoId(null)
    carregar()
  }

  const filtrados = alunos.filter((a) => a.nome.toLowerCase().includes(busca.toLowerCase()))
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / ALUNOS_POR_PAGINA))
  const paginaSegura = Math.min(paginaAtual, totalPaginas)
  const paginados = filtrados.slice((paginaSegura - 1) * ALUNOS_POR_PAGINA, paginaSegura * ALUNOS_POR_PAGINA)

  function buscar(valor: string) {
    setBusca(valor)
    setPaginaAtual(1)
  }

  async function gerarCadastroInteligente() {
    if (!user) return
    setGerandoLink(true)
    setLinkCopiado(false)
    const { data, error } = await supabase
      .from('convites_cadastro')
      .insert({ trainer_id: user.id })
      .select('id')
      .single()
    setGerandoLink(false)
    if (error || !data) return
    setLinkGerado(`${window.location.origin}/cadastro/${data.id}`)
  }

  function copiarLink() {
    if (!linkGerado) return
    navigator.clipboard.writeText(linkGerado)
    setLinkCopiado(true)
    setTimeout(() => setLinkCopiado(false), 2000)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Alunos</h1>
          <p className="text-sm text-white/40">{alunos.length} alunos cadastrados</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={gerarCadastroInteligente}
            disabled={gerandoLink}
            title="Cadastro Inteligente"
            className="!px-0 w-11 flex-shrink-0 sm:w-auto sm:!px-5"
          >
            <Sparkles className="h-4 w-4 flex-shrink-0" />
            <span className="hidden sm:inline">Cadastro Inteligente</span>
          </Button>
          <Link to="/treinador/alunos/novo">
            <Button>
              <Plus className="h-4 w-4" />
              Novo Aluno
            </Button>
          </Link>
        </div>
      </div>

      {linkGerado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4" onClick={() => setLinkGerado(null)}>
          <Card className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <p className="flex items-center gap-2 font-semibold">
                <Sparkles className="h-4 w-4 text-gold" />
                Cadastro Inteligente
              </p>
              <button onClick={() => setLinkGerado(null)} className="text-white/40 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-3 text-sm text-white/50">
              Envie esse link exclusivo para o aluno. Ele vai preencher os dados e a anamnese sozinho —
              assim que concluir, o cadastro aparece automaticamente na sua lista e você recebe um aviso na
              central de notificações.
            </p>
            <div className="flex items-center gap-2 rounded-xl border border-graphite-100 bg-graphite-300 px-3 py-2.5">
              <p className="min-w-0 flex-1 truncate text-sm text-white/70">{linkGerado}</p>
              <button
                onClick={copiarLink}
                className="flex flex-shrink-0 items-center gap-1.5 rounded-lg bg-gold px-3 py-1.5 text-xs font-bold text-graphite-500"
              >
                {linkCopiado ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {linkCopiado ? 'Copiado!' : 'Copiar'}
              </button>
            </div>
          </Card>
        </div>
      )}

      <div className="flex items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <Input
            placeholder="Buscar aluno..."
            value={busca}
            onChange={(e) => buscar(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex flex-shrink-0 items-center gap-1 rounded-xl border border-graphite-100 bg-graphite-400 p-1">
          <button
            onClick={() => trocarVisualizacao('cards')}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
              visualizacao === 'cards' ? 'bg-gold text-graphite-500' : 'text-white/40 hover:text-white'
            }`}
            title="Visualização em Cards"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            onClick={() => trocarVisualizacao('lista')}
            className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
              visualizacao === 'lista' ? 'bg-gold text-graphite-500' : 'text-white/40 hover:text-white'
            }`}
            title="Visualização em Lista"
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      <Card className="p-0">
        {loading ? (
          <p className="p-6 text-sm text-white/40">Carregando...</p>
        ) : filtrados.length === 0 ? (
          <p className="p-6 text-sm text-white/40">Nenhum aluno encontrado.</p>
        ) : visualizacao === 'cards' ? (
          <>
            {/* Celular: cards estilo FisicSoft */}
            <div className="space-y-3 p-4 sm:hidden">
              {paginados.map((aluno) => (
                <div
                  key={aluno.id}
                  onClick={() => navigate(`/treinador/alunos/${aluno.id}`)}
                  className="cursor-pointer rounded-2xl border border-graphite-100 bg-graphite-400 p-4 transition-colors hover:border-gold/30"
                >
                  {/* Topo: avatar + nome + ações */}
                  <div className="flex items-center gap-3">
                    <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-gold/60 to-gold/20 text-lg font-bold text-graphite-600">
                      {aluno.nome.split(' ').slice(0, 2).map((p: string) => p[0]).join('').toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold leading-tight">{aluno.nome}</p>
                      <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusColor[aluno.status]}`}>
                        {aluno.status}
                      </span>
                    </div>
                    <div className="flex flex-shrink-0 gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => navigate(`/treinador/alunos/${aluno.id}/editar`)}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-graphite-100 text-white/40 hover:text-gold"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setExcluindoId(aluno.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-graphite-100 text-white/40 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Tags das 4 informações */}
                  <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-1.5">
                    <span className="flex h-7 min-w-0 items-center justify-center whitespace-nowrap rounded-full bg-gold/10 px-2.5 text-[10px] font-medium text-gold">
                      <span className="truncate">{aluno.email ?? ''}</span>
                    </span>
                    <span className="flex h-7 min-w-0 items-center justify-center whitespace-nowrap rounded-full border border-graphite-100 px-2.5 text-[10px] text-white/60">
                      <span className="truncate">{aluno.nascimento ? calcularIdade(aluno.nascimento) : ''}</span>
                    </span>
                    <span className="flex h-7 min-w-0 items-center justify-center whitespace-nowrap rounded-full bg-gold/10 px-2.5 text-[10px] font-medium text-gold">
                      <span className="truncate">{formatarTelefone(aluno.telefone)}</span>
                    </span>
                    <span className="flex h-7 min-w-0 items-center justify-center whitespace-nowrap rounded-full bg-gold/10 px-2 text-[10px] font-medium text-gold">
                      <span className="truncate">{ultimosTreinos[aluno.id] ? formatarUltimoTreino(ultimosTreinos[aluno.id]) : ''}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop: grid de cards igual ao mobile */}
            <div className="hidden gap-4 p-4 sm:grid sm:grid-cols-2 lg:grid-cols-3">
              {paginados.map((aluno) => (
                <div
                  key={aluno.id}
                  onClick={() => navigate(`/treinador/alunos/${aluno.id}`)}
                  className="cursor-pointer rounded-2xl border border-graphite-100 bg-graphite-400 p-4 transition-colors hover:border-gold/30"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-gold/60 to-gold/20 text-lg font-bold text-graphite-600">
                      {aluno.nome.split(' ').slice(0, 2).map((p: string) => p[0]).join('').toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold leading-tight">{aluno.nome}</p>
                      <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusColor[aluno.status]}`}>
                        {aluno.status}
                      </span>
                    </div>
                    <div className="flex flex-shrink-0 gap-1" onClick={(e) => e.stopPropagation()}>
                      <button onClick={() => navigate(`/treinador/alunos/${aluno.id}/editar`)} className="flex h-8 w-8 items-center justify-center rounded-xl border border-graphite-100 text-white/40 hover:text-gold">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button onClick={() => setExcluindoId(aluno.id)} className="flex h-8 w-8 items-center justify-center rounded-xl border border-graphite-100 text-white/40 hover:text-red-400">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-1.5">
                    <span className="flex h-7 min-w-0 items-center justify-center whitespace-nowrap rounded-full bg-gold/10 px-2.5 text-[10px] font-medium text-gold">
                      <span className="truncate">{aluno.email ?? ''}</span>
                    </span>
                    <span className="flex h-7 min-w-0 items-center justify-center whitespace-nowrap rounded-full border border-graphite-100 px-2.5 text-[10px] text-white/60">
                      <span className="truncate">{aluno.nascimento ? calcularIdade(aluno.nascimento) : ''}</span>
                    </span>
                    <span className="flex h-7 min-w-0 items-center justify-center whitespace-nowrap rounded-full bg-gold/10 px-2.5 text-[10px] font-medium text-gold">
                      <span className="truncate">{formatarTelefone(aluno.telefone)}</span>
                    </span>
                    <span className="flex h-7 min-w-0 items-center justify-center whitespace-nowrap rounded-full bg-gold/10 px-2 text-[10px] font-medium text-gold">
                      <span className="truncate">{ultimosTreinos[aluno.id] ? formatarUltimoTreino(ultimosTreinos[aluno.id]) : ''}</span>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-graphite-200 text-left text-[11px] font-semibold uppercase tracking-wide text-white/40">
                  <th className="px-4 py-3">Nome</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">E-mail</th>
                  <th className="px-4 py-3">Telefone</th>
                  <th className="px-4 py-3">Idade</th>
                  <th className="px-4 py-3 text-center">Editar</th>
                  <th className="px-4 py-3 text-center">Excluir</th>
                </tr>
              </thead>
              <tbody>
                {paginados.map((aluno, i) => (
                  <tr
                    key={aluno.id}
                    onClick={() => navigate(`/treinador/alunos/${aluno.id}`)}
                    className={`cursor-pointer transition-colors hover:bg-graphite-300/40 ${
                      i < paginados.length - 1 ? 'border-b border-graphite-200/60' : ''
                    }`}
                  >
                    <td className="max-w-[180px] truncate px-4 py-3 font-medium">{aluno.nome}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusColor[aluno.status]}`}>
                        {aluno.status}
                      </span>
                    </td>
                    <td className="max-w-[200px] truncate px-4 py-3 text-white/60">{aluno.email ?? '—'}</td>
                    <td className="px-4 py-3 text-white/60">{formatarTelefone(aluno.telefone) || '—'}</td>
                    <td className="px-4 py-3 text-white/60">{aluno.nascimento ? calcularIdade(aluno.nascimento) : '—'}</td>
                    <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => navigate(`/treinador/alunos/${aluno.id}/editar`)}
                        className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-white/40 hover:bg-graphite-300 hover:text-gold"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </td>
                    <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => setExcluindoId(aluno.id)}
                        className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg text-white/40 hover:bg-graphite-300 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {totalPaginas > 1 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((num) => (
            <button
              key={num}
              onClick={() => setPaginaAtual(num)}
              className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-xs font-semibold transition-colors ${
                num === paginaSegura
                  ? 'bg-gold text-graphite-500'
                  : 'border border-graphite-100 text-white/50 hover:text-white'
              }`}
            >
              {num}
            </button>
          ))}
        </div>
      )}

      {excluindoId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4">
          <Card className="w-full max-w-sm">
            <p className="mb-4 text-sm text-white/80">
              Tem certeza que deseja excluir este aluno? Essa ação não pode ser desfeita.
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="secondary" size="sm" onClick={() => setExcluindoId(null)}>
                Cancelar
              </Button>
              <Button size="sm" onClick={() => excluir(excluindoId)}>
                Excluir
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
