import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ClipboardList, Users, FileDown, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatCard } from '@/components/ui/StatCard'
import { Button } from '@/components/ui/Button'
import { PeriodoFiltroBar } from '@/components/reports/PeriodoFiltroBar'
import { calcularPeriodo, type Periodo } from '@/lib/periodoFiltro'
import { gerarRelatorioPDF } from '@/lib/pdfExport'

interface AvaliacaoLinha {
  id: string
  aluno_id: string
  data: string
  peso: number | null
  percentual_gordura: number | null
  padrao_postural: string | null
  alunos: { nome: string } | null
}

export function RelatorioAvaliacoes() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [periodo, setPeriodo] = useState<Periodo>(() => calcularPeriodo('30dias'))
  const [avaliacoes, setAvaliacoes] = useState<AvaliacaoLinha[]>([])
  const [loading, setLoading] = useState(true)
  const [exportando, setExportando] = useState(false)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const { data } = await supabase
        .from('avaliacoes')
        .select('id, aluno_id, data, peso, percentual_gordura, padrao_postural, alunos(nome)')
        .gte('data', periodo.inicio)
        .lte('data', periodo.fim)
        .order('data', { ascending: false })
      setAvaliacoes((data as unknown as AvaliacaoLinha[]) ?? [])
      setLoading(false)
    }
    load()
  }, [periodo])

  const alunosAvaliados = new Set(avaliacoes.map((a) => a.aluno_id)).size

  async function exportarPDF() {
    setExportando(true)
    await gerarRelatorioPDF({
      titulo: 'Relatório de Avaliações',
      nomeTreinador: user?.name ?? 'Treinador',
      periodoLabel: periodo.label,
      kpis: [
        { label: 'Avaliações no Período', valor: String(avaliacoes.length) },
        { label: 'Alunos Avaliados', valor: String(alunosAvaliados) },
      ],
      tabelas: [
        {
          titulo: 'Avaliações',
          colunas: ['Aluno', 'Data', 'Peso', '% Gordura', 'Padrão Postural'],
          linhas: avaliacoes.map((a) => [
            a.alunos?.nome ?? '—',
            new Date(a.data).toLocaleDateString('pt-BR'),
            a.peso ? `${a.peso}kg` : '—',
            a.percentual_gordura ? `${a.percentual_gordura}%` : '—',
            a.padrao_postural ?? '—',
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
          <h1 className="text-xl font-bold">Relatório de Avaliações</h1>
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
            <StatCard label="Avaliações no Período" value={String(avaliacoes.length)} icon={ClipboardList} />
            <StatCard label="Alunos Avaliados" value={String(alunosAvaliados)} icon={Users} />
          </div>

          <Card>
            <CardHeader><CardTitle>Histórico de Avaliações</CardTitle></CardHeader>
            {avaliacoes.length === 0 ? (
              <p className="text-sm text-white/40">Nenhuma avaliação registrada nesse período.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-graphite-200 text-left text-xs text-white/40">
                      <th className="pb-2 font-medium">Aluno</th>
                      <th className="pb-2 font-medium">Data</th>
                      <th className="pb-2 font-medium">Peso</th>
                      <th className="pb-2 font-medium">Padrão Postural</th>
                    </tr>
                  </thead>
                  <tbody>
                    {avaliacoes.map((a) => (
                      <tr key={a.id} className="border-b border-graphite-200/50">
                        <td className="py-2.5">{a.alunos?.nome ?? '—'}</td>
                        <td className="py-2.5 text-white/50">{new Date(a.data).toLocaleDateString('pt-BR')}</td>
                        <td className="py-2.5 text-white/60">{a.peso ? `${a.peso}kg` : '—'}</td>
                        <td className="py-2.5 text-white/60">{a.padrao_postural ?? '—'}</td>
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
