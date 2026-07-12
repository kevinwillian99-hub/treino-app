import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Dumbbell, CheckCircle2, Percent, FileDown, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatCard } from '@/components/ui/StatCard'
import { Button } from '@/components/ui/Button'
import { PeriodoFiltroBar } from '@/components/reports/PeriodoFiltroBar'
import { calcularPeriodo, type Periodo } from '@/lib/periodoFiltro'
import { gerarRelatorioPDF } from '@/lib/pdfExport'

export function RelatorioTreinos() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [periodo, setPeriodo] = useState<Periodo>(() => calcularPeriodo('30dias'))
  const [linhas, setLinhas] = useState<{ nome: string; prescritos: number; concluidos: number }[]>([])
  const [prescritos, setPrescritos] = useState(0)
  const [concluidos, setConcluidos] = useState(0)
  const [loading, setLoading] = useState(true)
  const [exportando, setExportando] = useState(false)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const [{ data: treinos }, { data: sessoes }, { data: alunos }] = await Promise.all([
        supabase.from('treinos').select('id, aluno_id, created_at').gte('created_at', periodo.inicio).lte('created_at', `${periodo.fim}T23:59:59`),
        supabase.from('sessoes_treino').select('id, aluno_id, concluido_em').gte('concluido_em', periodo.inicio).lte('concluido_em', `${periodo.fim}T23:59:59`),
        supabase.from('alunos').select('id, nome'),
      ])
      const nomePorId = new Map((alunos ?? []).map((a) => [a.id, a.nome]))
      const porAluno = new Map<string, { nome: string; prescritos: number; concluidos: number }>()
      ;(treinos ?? []).forEach((t) => {
        const nome = nomePorId.get(t.aluno_id) ?? 'Aluno removido'
        const atual = porAluno.get(t.aluno_id) ?? { nome, prescritos: 0, concluidos: 0 }
        atual.prescritos++
        porAluno.set(t.aluno_id, atual)
      })
      ;(sessoes ?? []).forEach((s) => {
        const nome = nomePorId.get(s.aluno_id) ?? 'Aluno removido'
        const atual = porAluno.get(s.aluno_id) ?? { nome, prescritos: 0, concluidos: 0 }
        atual.concluidos++
        porAluno.set(s.aluno_id, atual)
      })
      setLinhas([...porAluno.values()].sort((a, b) => b.concluidos - a.concluidos))
      setPrescritos((treinos ?? []).length)
      setConcluidos((sessoes ?? []).length)
      setLoading(false)
    }
    load()
  }, [periodo])

  const taxa = prescritos > 0 ? Math.round((concluidos / prescritos) * 100) : 0

  async function exportarPDF() {
    setExportando(true)
    await gerarRelatorioPDF({
      titulo: 'Relatório de Treinos',
      nomeTreinador: user?.name ?? 'Treinador',
      periodoLabel: periodo.label,
      kpis: [
        { label: 'Treinos Prescritos', valor: String(prescritos) },
        { label: 'Treinos Concluídos', valor: String(concluidos) },
        { label: 'Taxa de Conclusão', valor: `${taxa}%` },
      ],
      tabelas: [
        {
          titulo: 'Por Aluno',
          colunas: ['Aluno', 'Prescritos', 'Concluídos'],
          linhas: linhas.map((l) => [l.nome, l.prescritos, l.concluidos]),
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
          <h1 className="text-xl font-bold">Relatório de Treinos</h1>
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="Treinos Prescritos" value={String(prescritos)} icon={Dumbbell} />
            <StatCard label="Treinos Concluídos" value={String(concluidos)} icon={CheckCircle2} trendUp={true} />
            <StatCard label="Taxa de Conclusão" value={`${taxa}%`} icon={Percent} trendUp={taxa >= 70} />
          </div>

          <Card>
            <CardHeader><CardTitle>Prescritos x Concluídos por Aluno</CardTitle></CardHeader>
            {linhas.length === 0 ? (
              <p className="text-sm text-white/40">Nenhuma atividade nesse período.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-graphite-200 text-left text-xs text-white/40">
                      <th className="pb-2 font-medium">Aluno</th>
                      <th className="pb-2 font-medium">Prescritos</th>
                      <th className="pb-2 font-medium">Concluídos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linhas.map((l) => (
                      <tr key={l.nome} className="border-b border-graphite-200/50">
                        <td className="py-2.5">{l.nome}</td>
                        <td className="py-2.5 text-white/60">{l.prescritos}</td>
                        <td className="py-2.5 font-semibold text-emerald-400">{l.concluidos}</td>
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
