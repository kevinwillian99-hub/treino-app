import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Users, UserCheck, UserX, Wallet, AlertCircle, Dumbbell, CheckCircle2, Footprints,
  TrendingUp, ChevronRight, Wallet as WalletIcon, CalendarClock, Cake, UserPlus, BedDouble, Percent, FileDown, Loader2,
} from 'lucide-react'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { StatCard } from '@/components/ui/StatCard'
import { Button } from '@/components/ui/Button'
import { gerarRelatorioPDF } from '@/lib/pdfExport'

const MODULOS = [
  { to: '/treinador/relatorios/financeiro', nome: 'Relatório Financeiro', desc: 'Receita, pendências e projeção' },
  { to: '/treinador/relatorios/alunos', nome: 'Relatório de Alunos', desc: 'Cadastros, status e modalidade' },
  { to: '/treinador/relatorios/treinos', nome: 'Relatório de Treinos', desc: 'Prescrições e conclusões' },
  { to: '/treinador/relatorios/corrida', nome: 'Relatório de Corrida', desc: 'Mesociclos e desempenho' },
  { to: '/treinador/relatorios/avaliacoes', nome: 'Relatório de Avaliações', desc: 'Histórico postural e físico' },
]

const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#1F1F26',
  border: '1px solid #2A2A33',
  borderRadius: 8,
  fontSize: 12,
}

export function Relatorios() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [exportando, setExportando] = useState(false)

  const [totalAlunos, setTotalAlunos] = useState(0)
  const [ativos, setAtivos] = useState(0)
  const [inativos, setInativos] = useState(0)
  const [receitaMes, setReceitaMes] = useState(0)
  const [pendentesValor, setPendentesValor] = useState(0)
  const [pendentesQtd, setPendentesQtd] = useState(0)
  const [treinosPrescritosMes, setTreinosPrescritosMes] = useState(0)
  const [treinosConcluidosMes, setTreinosConcluidosMes] = useState(0)
  const [corridaAtivos, setCorridaAtivos] = useState(0)
  const [porTipo, setPorTipo] = useState<Record<string, number>>({})

  const [crescimento, setCrescimento] = useState<{ mes: string; alunos: number }[]>([])
  const [receitaMensal, setReceitaMensal] = useState<{ mes: string; valor: number }[]>([])
  const [frequenciaSemanal, setFrequenciaSemanal] = useState<{ dia: string; treinos: number }[]>([])

  const [vencendo7d, setVencendo7d] = useState(0)
  const [avaliacoesVencendo, setAvaliacoesVencendo] = useState(0)
  const [novosNoMes, setNovosNoMes] = useState(0)
  const [aniversariantes, setAniversariantes] = useState(0)
  const [semTreinar7d, setSemTreinar7d] = useState(0)
  const [taxaConclusao, setTaxaConclusao] = useState(0)
  const [receitaPrevista, setReceitaPrevista] = useState(0)

  useEffect(() => {
    async function load() {
      const hoje = new Date()
      const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1).toISOString()
      const doze = new Date(hoje.getFullYear(), hoje.getMonth() - 11, 1)

      const [
        alunosRes, pagamentosRes, treinosRes, sessoesRes, corridaRes, avaliacoesRes,
      ] = await Promise.all([
        supabase.from('alunos').select('id, nome, status, modalidade, tipo_online, preco, created_at, nascimento'),
        supabase.from('pagamentos').select('status, valor, created_at'),
        supabase.from('treinos').select('id, created_at, aluno_id'),
        supabase.from('sessoes_treino').select('concluido_em, treino_id, aluno_id'),
        supabase.from('planos_corrida').select('id, aluno_id, fase, data_fim'),
        supabase.from('avaliacoes').select('id, aluno_id, data').order('data', { ascending: false }),
      ])

      const alunos = alunosRes.data ?? []
      const pagamentos = pagamentosRes.data ?? []
      const treinos = treinosRes.data ?? []
      const sessoes = sessoesRes.data ?? []
      const corrida = corridaRes.data ?? []
      const avaliacoes = avaliacoesRes.data ?? []

      setTotalAlunos(alunos.length)
      const listaAtivos = alunos.filter((a) => a.status === 'Ativo')
      setAtivos(listaAtivos.length)
      setInativos(alunos.filter((a) => a.status !== 'Ativo').length)
      setReceitaMes(listaAtivos.reduce((s, a) => s + (a.preco ?? 0), 0))
      const pend = pagamentos.filter((p) => p.status === 'Pendente')
      setPendentesValor(pend.reduce((s, p) => s + p.valor, 0))
      setPendentesQtd(pend.length)

      setTreinosPrescritosMes(treinos.filter((t) => t.created_at >= inicioMes).length)
      setTreinosConcluidosMes(sessoes.filter((s) => s.concluido_em >= inicioMes).length)
      setCorridaAtivos(corrida.filter((c) => !c.data_fim || c.data_fim >= hoje.toISOString().slice(0, 10)).length)

      const tipoCount: Record<string, number> = { Consultoria: 0, Corrida: 0, Híbrido: 0 }
      alunos.forEach((a) => {
        if (a.tipo_online && tipoCount[a.tipo_online] !== undefined) tipoCount[a.tipo_online]++
      })
      setPorTipo(tipoCount)

      // Crescimento de alunos — últimos 12 meses (acumulado)
      const meses: { mes: string; alunos: number }[] = []
      for (let i = 0; i < 12; i++) {
        const ref = new Date(doze.getFullYear(), doze.getMonth() + i, 1)
        const fimMes = new Date(ref.getFullYear(), ref.getMonth() + 1, 1)
        const count = alunos.filter((a) => a.created_at && new Date(a.created_at) < fimMes).length
        meses.push({ mes: ref.toLocaleDateString('pt-BR', { month: 'short' }), alunos: count })
      }
      setCrescimento(meses)

      // Receita mensal — últimos 12 meses (pagamentos recebidos)
      const receitaPorMes: { mes: string; valor: number }[] = []
      for (let i = 0; i < 12; i++) {
        const ref = new Date(doze.getFullYear(), doze.getMonth() + i, 1)
        const fimMes = new Date(ref.getFullYear(), ref.getMonth() + 1, 1)
        const valor = pagamentos
          .filter((p) => p.status === 'Recebido' && p.created_at >= ref.toISOString() && p.created_at < fimMes.toISOString())
          .reduce((s, p) => s + p.valor, 0)
        receitaPorMes.push({ mes: ref.toLocaleDateString('pt-BR', { month: 'short' }), valor })
      }
      setReceitaMensal(receitaPorMes)

      // Frequência de treinos por dia da semana (últimas 8 semanas)
      const oitoSemanas = new Date(hoje)
      oitoSemanas.setDate(oitoSemanas.getDate() - 56)
      const DIAS_LABEL = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
      const freqPorDia = new Array(7).fill(0)
      sessoes
        .filter((s) => s.concluido_em >= oitoSemanas.toISOString())
        .forEach((s) => {
          const dia = new Date(s.concluido_em).getDay()
          freqPorDia[dia]++
        })
      setFrequenciaSemanal(DIAS_LABEL.map((dia, i) => ({ dia, treinos: freqPorDia[i] })))

      // Indicadores inteligentes
      const em7dias = new Date(hoje)
      em7dias.setDate(em7dias.getDate() + 7)
      const { data: planosVenc } = await supabase
        .from('planos')
        .select('id, aluno_id, data_fim')
        .not('data_fim', 'is', null)
        .lte('data_fim', em7dias.toISOString().slice(0, 10))
      const alunosVencendoSet = new Set((planosVenc ?? []).map((p) => p.aluno_id))
      setVencendo7d(alunosVencendoSet.size)

      // Avaliações vencendo: última avaliação entre 60-90 dias atrás (ciclo padrão de 90 dias)
      const ultimaAvaliacaoPorAluno = new Map<string, string>()
      avaliacoes.forEach((av) => {
        if (!ultimaAvaliacaoPorAluno.has(av.aluno_id)) ultimaAvaliacaoPorAluno.set(av.aluno_id, av.data)
      })
      const em60dias = new Date(hoje); em60dias.setDate(em60dias.getDate() - 60)
      const em90dias = new Date(hoje); em90dias.setDate(em90dias.getDate() - 90)
      let contadorAvaliacoesVencendo = 0
      ultimaAvaliacaoPorAluno.forEach((data) => {
        const d = new Date(data)
        if (d <= em60dias && d >= em90dias) contadorAvaliacoesVencendo++
      })
      setAvaliacoesVencendo(contadorAvaliacoesVencendo)

      setNovosNoMes(alunos.filter((a) => a.created_at && a.created_at >= inicioMes).length)

      const mesAtualIdx = hoje.getMonth()
      setAniversariantes(alunos.filter((a) => a.nascimento && new Date(a.nascimento + 'T00:00:00').getMonth() === mesAtualIdx).length)

      const seteDiasAtras = new Date(hoje); seteDiasAtras.setDate(seteDiasAtras.getDate() - 7)
      const ultimaSessaoPorAluno = new Map<string, string>()
      sessoes.forEach((s) => {
        const atual = ultimaSessaoPorAluno.get(s.aluno_id)
        if (!atual || s.concluido_em > atual) ultimaSessaoPorAluno.set(s.aluno_id, s.concluido_em)
      })
      const semTreinar = listaAtivos.filter((a) => {
        const ultima = ultimaSessaoPorAluno.get(a.id)
        return !ultima || new Date(ultima) < seteDiasAtras
      }).length
      setSemTreinar7d(semTreinar)

      const prescritosTotal = treinos.length
      const concluidosTotal = sessoes.length
      setTaxaConclusao(prescritosTotal > 0 ? Math.round((concluidosTotal / prescritosTotal) * 100) : 0)

      // Receita prevista do próximo mês: soma das mensalidades de quem está ativo hoje
      // (projeção simples, assumindo continuidade dos alunos atuais)
      setReceitaPrevista(listaAtivos.reduce((s, a) => s + (a.preco ?? 0), 0))

      setLoading(false)
    }
    load()
  }, [])

  if (loading) return <p className="text-sm text-white/40">Carregando relatório...</p>

  async function exportarPainelGeral() {
    setExportando(true)
    await gerarRelatorioPDF({
      titulo: 'Painel Executivo',
      nomeTreinador: user?.name ?? 'Treinador',
      periodoLabel: 'Visão geral atual',
      kpis: [
        { label: 'Total de Alunos', valor: String(totalAlunos) },
        { label: 'Alunos Ativos', valor: String(ativos) },
        { label: 'Alunos Inativos', valor: String(inativos) },
        { label: 'Receita do Mês', valor: `R$ ${receitaMes.toLocaleString('pt-BR')}` },
        { label: 'Pagamentos Pendentes', valor: `R$ ${pendentesValor.toLocaleString('pt-BR')}` },
        { label: 'Treinos Prescritos (mês)', valor: String(treinosPrescritosMes) },
        { label: 'Treinos Concluídos (mês)', valor: String(treinosConcluidosMes) },
        { label: 'Planos de Corrida Ativos', valor: String(corridaAtivos) },
        { label: 'Taxa de Conclusão', valor: `${taxaConclusao}%` },
      ],
      tabelas: [
        {
          titulo: 'Indicadores Estratégicos',
          colunas: ['Indicador', 'Valor'],
          linhas: [
            ['Treinos Vencendo em 7 Dias', String(vencendo7d)],
            ['Avaliações Vencendo (30 dias)', String(avaliacoesVencendo)],
            ['Novos Alunos no Mês', String(novosNoMes)],
            ['Aniversariantes do Mês', String(aniversariantes)],
            ['Alunos sem Treinar +7 Dias', String(semTreinar7d)],
            ['Receita Prevista (próx. mês)', `R$ ${receitaPrevista.toLocaleString('pt-BR')}`],
          ],
        },
        {
          titulo: 'Alunos por Modalidade',
          colunas: ['Modalidade', 'Quantidade'],
          linhas: Object.entries(porTipo).map(([tipo, count]) => [tipo, count]),
        },
      ],
      observacao: 'Para dados detalhados e filtros por período, acesse os relatórios específicos no painel.',
    })
    setExportando(false)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Relatórios</h1>
          <p className="text-sm text-white/40">Painel executivo da sua consultoria</p>
        </div>
        <Button onClick={exportarPainelGeral} disabled={exportando}>
          {exportando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
          Exportar PDF
        </Button>
      </div>

      {/* Indicadores principais */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-3">
        <StatCard label="Total de Alunos" value={String(totalAlunos)} icon={Users} />
        <StatCard label="Alunos Ativos" value={String(ativos)} icon={UserCheck} trendUp={true} />
        <StatCard label="Alunos Inativos" value={String(inativos)} icon={UserX} trendUp={inativos === 0} />
        <StatCard label="Receita do Mês" value={`R$ ${receitaMes.toLocaleString('pt-BR')}`} icon={Wallet} />
        <StatCard
          label="Pagamentos Pendentes"
          value={`R$ ${pendentesValor.toLocaleString('pt-BR')}`}
          icon={AlertCircle}
          trend={`${pendentesQtd} pagamento(s)`}
          trendUp={pendentesQtd === 0}
        />
        <StatCard label="Treinos Prescritos (mês)" value={String(treinosPrescritosMes)} icon={Dumbbell} />
        <StatCard label="Treinos Concluídos (mês)" value={String(treinosConcluidosMes)} icon={CheckCircle2} trendUp={true} />
        <StatCard label="Planos de Corrida Ativos" value={String(corridaAtivos)} icon={Footprints} />
        <StatCard label="Taxa de Conclusão" value={`${taxaConclusao}%`} icon={Percent} trendUp={taxaConclusao >= 70} />
      </div>

      <Card>
        <CardHeader><CardTitle>Alunos por Modalidade</CardTitle></CardHeader>
        <div className="grid grid-cols-3 gap-3">
          {Object.entries(porTipo).map(([tipo, count]) => (
            <div key={tipo}>
              <p className="text-xs text-white/40">{tipo}</p>
              <p className="text-xl font-bold">{count}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Gráficos */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Crescimento de Alunos (12 meses)</CardTitle></CardHeader>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={crescimento}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2A2A33" vertical={false} />
              <XAxis dataKey="mes" tick={{ fill: '#8A8A95', fontSize: 11 }} axisLine={{ stroke: '#2A2A33' }} tickLine={false} />
              <YAxis tick={{ fill: '#8A8A95', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} labelStyle={{ color: '#fff' }} />
              <Line type="monotone" dataKey="alunos" stroke="#FEBC03" strokeWidth={2.5} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>

        <Card>
          <CardHeader><CardTitle>Receita Mensal (12 meses)</CardTitle></CardHeader>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={receitaMensal}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2A2A33" vertical={false} />
              <XAxis dataKey="mes" tick={{ fill: '#8A8A95', fontSize: 11 }} axisLine={{ stroke: '#2A2A33' }} tickLine={false} />
              <YAxis tick={{ fill: '#8A8A95', fontSize: 11 }} axisLine={false} tickLine={false} width={36} tickFormatter={(v) => `${v / 1000}k`} />
              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} labelStyle={{ color: '#fff' }} formatter={(v: number) => [`R$ ${v.toLocaleString('pt-BR')}`, 'Receita']} />
              <Bar dataKey="valor" fill="#FEBC03" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Frequência de Treinos por Dia da Semana (8 semanas)</CardTitle></CardHeader>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={frequenciaSemanal}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2A2A33" vertical={false} />
              <XAxis dataKey="dia" tick={{ fill: '#8A8A95', fontSize: 11 }} axisLine={{ stroke: '#2A2A33' }} tickLine={false} />
              <YAxis tick={{ fill: '#8A8A95', fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
              <Tooltip contentStyle={CHART_TOOLTIP_STYLE} labelStyle={{ color: '#fff' }} />
              <Bar dataKey="treinos" fill="#38bdf8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Indicadores inteligentes */}
      <div>
        <p className="mb-3 text-sm font-semibold">Indicadores Estratégicos</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <StatCard label="Vencendo em 7 Dias" value={String(vencendo7d)} icon={CalendarClock} trendUp={vencendo7d === 0} />
          <StatCard label="Avaliações Vencendo (30d)" value={String(avaliacoesVencendo)} icon={UserCheck} trendUp={avaliacoesVencendo === 0} />
          <StatCard label="Novos Alunos (mês)" value={String(novosNoMes)} icon={UserPlus} trendUp={novosNoMes > 0} />
          <StatCard label="Aniversariantes do Mês" value={String(aniversariantes)} icon={Cake} />
          <StatCard label="Sem Treinar +7 Dias" value={String(semTreinar7d)} icon={BedDouble} trendUp={semTreinar7d === 0} />
          <StatCard label="Taxa de Conclusão" value={`${taxaConclusao}%`} icon={TrendingUp} trendUp={taxaConclusao >= 70} />
          <StatCard label="Receita Prevista (próx. mês)" value={`R$ ${receitaPrevista.toLocaleString('pt-BR')}`} icon={WalletIcon} />
        </div>
      </div>

      {/* Navegação pros módulos */}
      <div>
        <p className="mb-3 text-sm font-semibold">Relatórios Específicos</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {MODULOS.map((m) => (
            <Link
              key={m.to}
              to={m.to}
              className="flex items-center gap-3 rounded-2xl border border-graphite-100 bg-graphite-400 p-4 transition-colors hover:border-gold/30"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{m.nome}</p>
                <p className="text-xs text-white/40">{m.desc}</p>
              </div>
              <ChevronRight className="h-4 w-4 flex-shrink-0 text-white/30" />
            </Link>
          ))}
        </div>
      </div>

      {user && <p className="text-[11px] text-white/20">Treinador: {user.name}</p>}
    </div>
  )
}
