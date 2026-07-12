import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Users, UserCheck, UserPlus, FileDown, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatCard } from '@/components/ui/StatCard'
import { Button } from '@/components/ui/Button'
import { PeriodoFiltroBar } from '@/components/reports/PeriodoFiltroBar'
import { calcularPeriodo, type Periodo } from '@/lib/periodoFiltro'
import { gerarRelatorioPDF } from '@/lib/pdfExport'

interface AlunoLinha {
  id: string
  nome: string
  status: string
  modalidade: string
  tipo_online: string | null
  created_at: string
}

export function RelatorioAlunos() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [periodo, setPeriodo] = useState<Periodo>(() => calcularPeriodo('30dias'))
  const [alunos, setAlunos] = useState<AlunoLinha[]>([])
  const [novosNoPeriodo, setNovosNoPeriodo] = useState(0)
  const [loading, setLoading] = useState(true)
  const [exportando, setExportando] = useState(false)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const { data } = await supabase
        .from('alunos')
        .select('id, nome, status, modalidade, tipo_online, created_at')
        .order('nome')
      const lista = (data as AlunoLinha[]) ?? []
      setAlunos(lista)
      setNovosNoPeriodo(lista.filter((a) => a.created_at >= periodo.inicio && a.created_at <= `${periodo.fim}T23:59:59`).length)
      setLoading(false)
    }
    load()
  }, [periodo])

  const ativos = alunos.filter((a) => a.status === 'Ativo').length
  const inativos = alunos.length - ativos

  async function exportarPDF() {
    setExportando(true)
    await gerarRelatorioPDF({
      titulo: 'Relatório de Alunos',
      nomeTreinador: user?.name ?? 'Treinador',
      periodoLabel: periodo.label,
      kpis: [
        { label: 'Total de Alunos', valor: String(alunos.length) },
        { label: 'Ativos', valor: String(ativos) },
        { label: 'Novos no Período', valor: String(novosNoPeriodo) },
      ],
      tabelas: [
        {
          titulo: 'Lista de Alunos',
          colunas: ['Nome', 'Status', 'Modalidade', 'Tipo', 'Cadastro'],
          linhas: alunos.map((a) => [
            a.nome,
            a.status,
            a.modalidade,
            a.tipo_online ?? '—',
            new Date(a.created_at).toLocaleDateString('pt-BR'),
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
          <h1 className="text-xl font-bold">Relatório de Alunos</h1>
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
            <StatCard label="Total de Alunos" value={String(alunos.length)} icon={Users} />
            <StatCard label="Ativos" value={String(ativos)} icon={UserCheck} trendUp={true} />
            <StatCard label="Novos no Período" value={String(novosNoPeriodo)} icon={UserPlus} trendUp={novosNoPeriodo > 0} />
          </div>

          <Card>
            <CardHeader><CardTitle>Lista de Alunos ({alunos.length})</CardTitle></CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-graphite-200 text-left text-xs text-white/40">
                    <th className="pb-2 font-medium">Nome</th>
                    <th className="pb-2 font-medium">Status</th>
                    <th className="pb-2 font-medium">Modalidade</th>
                    <th className="pb-2 font-medium">Cadastro</th>
                  </tr>
                </thead>
                <tbody>
                  {alunos.map((a) => (
                    <tr key={a.id} className="border-b border-graphite-200/50">
                      <td className="py-2.5">{a.nome}</td>
                      <td className="py-2.5">
                        <span className={a.status === 'Ativo' ? 'text-emerald-400' : 'text-white/40'}>{a.status}</span>
                      </td>
                      <td className="py-2.5 text-white/60">{a.modalidade}{a.tipo_online ? ` · ${a.tipo_online}` : ''}</td>
                      <td className="py-2.5 text-white/50">{new Date(a.created_at).toLocaleDateString('pt-BR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
