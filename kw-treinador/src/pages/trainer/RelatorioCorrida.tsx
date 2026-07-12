import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Footprints, Activity, FileDown, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatCard } from '@/components/ui/StatCard'
import { Button } from '@/components/ui/Button'
import { PeriodoFiltroBar } from '@/components/reports/PeriodoFiltroBar'
import { calcularPeriodo, type Periodo } from '@/lib/periodoFiltro'
import { gerarRelatorioPDF } from '@/lib/pdfExport'

interface PlanoCorridaLinha {
  id: string
  nome: string
  fase: string | null
  data_inicio: string | null
  data_fim: string | null
  created_at: string
  alunos: { nome: string } | null
}

export function RelatorioCorrida() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [periodo, setPeriodo] = useState<Periodo>(() => calcularPeriodo('30dias'))
  const [planos, setPlanos] = useState<PlanoCorridaLinha[]>([])
  const [loading, setLoading] = useState(true)
  const [exportando, setExportando] = useState(false)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const { data } = await supabase
        .from('planos_corrida')
        .select('id, nome, fase, data_inicio, data_fim, created_at, alunos(nome)')
        .gte('created_at', periodo.inicio)
        .lte('created_at', `${periodo.fim}T23:59:59`)
        .order('created_at', { ascending: false })
      setPlanos((data as unknown as PlanoCorridaLinha[]) ?? [])
      setLoading(false)
    }
    load()
  }, [periodo])

  const hoje = new Date().toISOString().slice(0, 10)
  const ativos = planos.filter((p) => !p.data_fim || p.data_fim >= hoje).length

  async function exportarPDF() {
    setExportando(true)
    await gerarRelatorioPDF({
      titulo: 'Relatório de Corrida',
      nomeTreinador: user?.name ?? 'Treinador',
      periodoLabel: periodo.label,
      kpis: [
        { label: 'Mesociclos no Período', valor: String(planos.length) },
        { label: 'Ativos Atualmente', valor: String(ativos) },
      ],
      tabelas: [
        {
          titulo: 'Mesociclos de Corrida',
          colunas: ['Aluno', 'Mesociclo', 'Fase', 'Início', 'Fim'],
          linhas: planos.map((p) => [
            p.alunos?.nome ?? '—',
            p.nome,
            p.fase ?? '—',
            p.data_inicio ? new Date(p.data_inicio).toLocaleDateString('pt-BR') : '—',
            p.data_fim ? new Date(p.data_fim).toLocaleDateString('pt-BR') : '—',
          ]),
        },
      ],
    })
    setExportando(false)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <button onClick={() => navigate('/treinador/relatorios')} className="mb-1 flex items-center gap-1.5 text-xs text-white/40 hover:text-white">
            <ArrowLeft className="h-3.5 w-3.5" /> Voltar para Relatórios
          </button>
          <h1 className="text-xl font-bold">Relatório de Corrida</h1>
        </div>
        <Button onClick={exportarPDF} disabled={exportando || loading}>
          {exportando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
          Exportar PDF
        </Button>
      </div>

      <PeriodoFiltroBar periodo={periodo} onChange={setPeriodo} />

      {loading ? (
        <p className="text-sm text-white/40">Carregando...</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <StatCard label="Mesociclos no Período" value={String(planos.length)} icon={Footprints} />
            <StatCard label="Ativos Atualmente" value={String(ativos)} icon={Activity} trendUp={true} />
          </div>

          <Card>
            <CardHeader><CardTitle>Mesociclos de Corrida</CardTitle></CardHeader>
            {planos.length === 0 ? (
              <p className="text-sm text-white/40">Nenhum mesociclo criado nesse período.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-graphite-200 text-left text-xs text-white/40">
                      <th className="pb-2 font-medium">Aluno</th>
                      <th className="pb-2 font-medium">Mesociclo</th>
                      <th className="pb-2 font-medium">Fase</th>
                      <th className="pb-2 font-medium">Período</th>
                    </tr>
                  </thead>
                  <tbody>
                    {planos.map((p) => (
                      <tr key={p.id} className="border-b border-graphite-200/50">
                        <td className="py-2.5">{p.alunos?.nome ?? '—'}</td>
                        <td className="py-2.5">{p.nome}</td>
                        <td className="py-2.5 text-white/60">{p.fase ?? '—'}</td>
                        <td className="py-2.5 text-white/50">
                          {p.data_inicio ? new Date(p.data_inicio).toLocaleDateString('pt-BR') : '—'}
                          {p.data_fim ? ` – ${new Date(p.data_fim).toLocaleDateString('pt-BR')}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
