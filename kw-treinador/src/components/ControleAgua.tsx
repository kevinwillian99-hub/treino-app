import { useEffect, useState } from 'react'
import { Droplet, Minus, Plus, Pencil, Check } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card } from '@/components/ui/Card'

const GOLE_ML = 250
const META_PADRAO_ML = 2000

function hojeISO() {
  return new Date().toISOString().slice(0, 10)
}

export function ControleAgua() {
  const { user } = useAuth()
  const [alunoId, setAlunoId] = useState<string | null>(null)
  const [consumido, setConsumido] = useState(0)
  const [meta, setMeta] = useState(META_PADRAO_ML)
  const [loading, setLoading] = useState(true)
  const [editandoMeta, setEditandoMeta] = useState(false)
  const [metaInput, setMetaInput] = useState('')

  useEffect(() => {
    async function carregar() {
      if (!user) return
      const { data: aluno } = await supabase
        .from('alunos')
        .select('id')
        .eq('profile_id', user.id)
        .maybeSingle()
      if (!aluno) {
        setLoading(false)
        return
      }
      setAlunoId(aluno.id)

      const { data: registro } = await supabase
        .from('agua_registros')
        .select('*')
        .eq('aluno_id', aluno.id)
        .eq('data', hojeISO())
        .maybeSingle()

      if (registro) {
        setConsumido(registro.ml_consumidos)
        setMeta(registro.meta_ml ?? META_PADRAO_ML)
      } else {
        // Meta sugerida pelo peso da avaliação mais recente (~35ml por kg) —
        // cai pro padrão de 2L se o aluno ainda não tiver avaliação com peso.
        const { data: avaliacao } = await supabase
          .from('avaliacoes')
          .select('peso')
          .eq('aluno_id', aluno.id)
          .order('data', { ascending: false })
          .limit(1)
          .maybeSingle()
        const metaSugerida = avaliacao?.peso ? Math.round(avaliacao.peso * 35) : META_PADRAO_ML
        setMeta(metaSugerida)
      }
      setLoading(false)
    }
    carregar()
  }, [user])

  async function salvar(novoConsumido: number, novaMeta: number) {
    if (!alunoId) return
    setConsumido(novoConsumido)
    setMeta(novaMeta)
    await supabase.from('agua_registros').upsert(
      {
        aluno_id: alunoId,
        data: hojeISO(),
        ml_consumidos: novoConsumido,
        meta_ml: novaMeta,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'aluno_id,data' }
    )
  }

  function adicionarGole() {
    salvar(consumido + GOLE_ML, meta)
  }

  function removerGole() {
    salvar(Math.max(0, consumido - GOLE_ML), meta)
  }

  function confirmarNovaMeta() {
    const valor = Number(metaInput)
    if (valor > 0) salvar(consumido, valor)
    setEditandoMeta(false)
  }

  if (loading || !alunoId) return null

  const pct = Math.min(100, Math.round((consumido / meta) * 100))
  const litros = (consumido / 1000).toFixed(2).replace('.', ',')
  const metaLitros = (meta / 1000).toFixed(1).replace('.', ',')

  return (
    <Card>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Droplet className="h-4 w-4 text-blue-400" />
          <p className="text-sm font-semibold">Água</p>
        </div>
        {editandoMeta ? (
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              autoFocus
              value={metaInput}
              onChange={(e) => setMetaInput(e.target.value)}
              placeholder="ml"
              className="h-7 w-20 rounded-lg border border-graphite-100 bg-graphite-300 px-2 text-xs text-white"
            />
            <button onClick={confirmarNovaMeta} className="text-emerald-400">
              <Check className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => { setMetaInput(String(meta)); setEditandoMeta(true) }}
            className="flex items-center gap-1 text-xs text-white/30 hover:text-white/60"
          >
            Meta: {metaLitros}L
            <Pencil className="h-3 w-3" />
          </button>
        )}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <button
          onClick={removerGole}
          disabled={consumido === 0}
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-graphite-100 text-white/50 disabled:opacity-30"
        >
          <Minus className="h-4 w-4" />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1">
            <span className="text-xl font-bold text-white">{litros}L</span>
            <span className="text-xs text-white/40">de {metaLitros}L</span>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-graphite-300">
            <div
              className="h-full rounded-full bg-blue-400 transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        <button
          onClick={adicionarGole}
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-blue-400/15 text-blue-400"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </Card>
  )
}
