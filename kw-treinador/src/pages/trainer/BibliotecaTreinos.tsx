import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Dumbbell, Trash2, Pencil } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'

interface ModeloTreino {
  id: string
  nome: string
  padrao_postural: string | null
  sexo: string | null
  created_at: string
}

const PADROES = ['Dorso Plano', 'Sway Back', 'Cifótico-Lordótico', 'Hiperlordótico']

export function BibliotecaTreinos() {
  const { user } = useAuth()
  const [modelos, setModelos] = useState<ModeloTreino[]>([])
  const [loading, setLoading] = useState(true)
  const [filtroPadrao, setFiltroPadrao] = useState('')
  const [filtroSexo, setFiltroSexo] = useState('')
  const [excluindoId, setExcluindoId] = useState<string | null>(null)

  useEffect(() => {
    carregar()
  }, [])

  async function carregar() {
    setLoading(true)
    const { data } = await supabase.from('modelos_treino').select('*').order('padrao_postural').order('nome')
    setModelos((data as ModeloTreino[]) ?? [])
    setLoading(false)
  }

  async function excluir(id: string) {
    await supabase.from('modelos_treino').delete().eq('id', id)
    setModelos((prev) => prev.filter((m) => m.id !== id))
    setExcluindoId(null)
  }

  const filtrados = modelos.filter((m) => {
    if (filtroPadrao && m.padrao_postural !== filtroPadrao) return false
    if (filtroSexo && m.sexo !== filtroSexo) return false
    return true
  })

  const agrupados = PADROES.map((padrao) => ({
    padrao,
    itens: filtrados.filter((m) => m.padrao_postural === padrao),
  })).filter((g) => g.itens.length > 0)

  const semPadrao = filtrados.filter((m) => !m.padrao_postural)

  if (!user) return null

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Biblioteca de Treinos</h1>
          <p className="text-sm text-white/40">
            Modelos prontos, organizados por padrão postural — aplique direto em qualquer aluno e ajuste depois.
          </p>
        </div>
        <Link to="/treinador/biblioteca-treinos/novo?modelo=novo">
          <Button>
            <Plus className="h-4 w-4" />
            Novo Modelo
          </Button>
        </Link>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="w-48">
          <Select label="Padrão Postural" value={filtroPadrao} onChange={(e) => setFiltroPadrao(e.target.value)}>
            <option value="">Todos</option>
            {PADROES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </Select>
        </div>
        <div className="w-40">
          <Select label="Sexo" value={filtroSexo} onChange={(e) => setFiltroSexo(e.target.value)}>
            <option value="">Todos</option>
            <option value="Masculino">Masculino</option>
            <option value="Feminino">Feminino</option>
          </Select>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-white/40">Carregando...</p>
      ) : filtrados.length === 0 ? (
        <Card className="py-10 text-center">
          <Dumbbell className="mx-auto mb-3 h-8 w-8 text-white/20" />
          <p className="text-sm text-white/40">Nenhum modelo cadastrado ainda.</p>
          <p className="mt-1 text-xs text-white/25">Clique em "Novo Modelo" para começar sua Biblioteca de Treinos.</p>
        </Card>
      ) : (
        <div className="space-y-6">
          {agrupados.map(({ padrao, itens }) => (
            <div key={padrao}>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gold">{padrao}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {itens.map((m) => (
                  <ModeloCard key={m.id} modelo={m} onExcluir={() => setExcluindoId(m.id)} />
                ))}
              </div>
            </div>
          ))}
          {semPadrao.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-white/40">Geral (qualquer padrão)</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {semPadrao.map((m) => (
                  <ModeloCard key={m.id} modelo={m} onExcluir={() => setExcluindoId(m.id)} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {excluindoId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setExcluindoId(null)}>
          <div className="w-full max-w-sm rounded-2xl border border-graphite-100 bg-graphite-400 p-5" onClick={(e) => e.stopPropagation()}>
            <p className="font-semibold">Excluir este modelo?</p>
            <p className="mt-1 text-sm text-white/40">Essa ação não pode ser desfeita.</p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setExcluindoId(null)}>Cancelar</Button>
              <Button onClick={() => excluir(excluindoId)} className="bg-red-500 hover:bg-red-600">Excluir</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ModeloCard({ modelo, onExcluir }: { modelo: ModeloTreino; onExcluir: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-graphite-100 bg-graphite-400 p-4">
      <Dumbbell className="h-5 w-5 flex-shrink-0 text-gold" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{modelo.nome}</p>
        {modelo.sexo && <p className="text-xs text-white/40">{modelo.sexo}</p>}
      </div>
      <Link
        to={`/treinador/biblioteca-treinos/novo?modelo=${modelo.id}`}
        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-white/40 hover:text-gold"
      >
        <Pencil className="h-4 w-4" />
      </Link>
      <button onClick={onExcluir} className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-white/30 hover:text-red-400">
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  )
}
