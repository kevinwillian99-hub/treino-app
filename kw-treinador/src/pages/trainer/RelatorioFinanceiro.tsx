import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Wallet, AlertCircle, TrendingUp, FileDown, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatCard } from '@/components/ui/StatCard'
import { Button } from '@/components/ui/Button'
import { PeriodoFiltroBar } from '@/components/reports/PeriodoFiltroBar'
import { calcularPeriodo, type Periodo } from '@/lib/periodoFiltro'
import { gerarRelatorioPDF } from '@/lib/pdfExport'

interface Pagamento {
  id: string
  aluno_id: string
  valor: number
  status: string
  created_at: string
  alunos: { nome: string } | null
}

export function RelatorioFinanceiro() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [periodo, setPeriodo] = useState<Periodo>(() => calcularPeriodo('30dias'))
  const [pagamentos, setPagamentos] = useState<Pagamento[]>([])
  const [loading, setLoading] = useState(true)
  const [exportando, setExportando] = useState(false)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const { data } = await supabase
        .from('pagamentos')
        .select('id, aluno_id, valor, status, created_at, alunos(nome)')
        .gte('created_at', periodo.inicio)
        .lte('created_at', `${periodo.fim}T23:59:59`)
        .order('created_at', { ascending: false })
      setPagamentos((data as unknown as Pagamento[]) ?? [])
      setLoading(false)
    }
    load()
  }, [periodo])

  const recebido = pagamentos.filter((p) => p.status === 'Recebido').reduce((s, p) => s + p.valor, 0)
  const pendente = pagamentos.filter((p) => p.status === 'Pendente').reduce((s, p) => s + p.valor, 0)
  const ticketMedio = pagamentos.length > 0 ? (recebido + pendente) / pagamentos.length : 0

  async function exportarPDF() {
    setExportando(true)
    await gerarRelatorioPDF({
      titulo: 'Relatório Financeiro',
      nomeTreinador: user?.name ?? 'Treinador',
      periodoLabel: periodo.label,
      kpis: [
        { label: 'Recebido', valor: `R$ ${recebido.toLocaleString('pt-BR')}` },
        { label: 'Pendente', valor: `R$ ${pendente.toLocaleString('pt-BR')}` },
        { label: 'Ticket Médio', valor: `R$ ${ticketMedio.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}` },
      ],
      tabelas: [
        {
          titulo: 'Pagamentos no período',
          colunas: ['Aluno', 'Valor', 'Status', 'Data'],
          linhas: pagamentos.map((p) => [
            p.alunos?.nome ?? '—',
            `R$ ${p.valor.toLocaleString('pt-BR')}`,
            p.status,
            new Date(p.created_at).toLocaleDateString('pt-BR'),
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
          <h1 className="text-xl font-bold">Relatório Financeiro</h1>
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
            <StatCard label="Recebido" value={`R$ ${recebido.toLocaleString('pt-BR')}`} icon={Wallet} trendUp={true} />
            <StatCard label="Pendente" value={`R$ ${pendente.toLocaleString('pt-BR')}`} icon={AlertCircle} trendUp={pendente === 0} />
            <StatCard label="Ticket Médio" value={`R$ ${ticketMedio.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`} icon={TrendingUp} />
          </div>

          <Card>
            <CardHeader><CardTitle>Pagamentos no Período</CardTitle></CardHeader>
            {pagamentos.length === 0 ? (
              <p className="text-sm text-white/40">Nenhum pagamento registrado nesse período.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-graphite-200 text-left text-xs text-white/40">
                      <th className="pb-2 font-medium">Aluno</th>
                      <th className="pb-2 font-medium">Valor</th>
                      <th className="pb-2 font-medium">Status</th>
                      <th className="pb-2 font-medium">Data</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagamentos.map((p) => (
                      <tr key={p.id} className="border-b border-graphite-200/50">
                        <td className="py-2.5">{p.alunos?.nome ?? '—'}</td>
                        <td className="py-2.5 font-semibold">R$ {p.valor.toLocaleString('pt-BR')}</td>
                        <td className="py-2.5">
                          <span className={p.status === 'Recebido' ? 'text-emerald-400' : 'text-amber-400'}>{p.status}</span>
                        </td>
                        <td className="py-2.5 text-white/50">{new Date(p.created_at).toLocaleDateString('pt-BR')}</td>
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
