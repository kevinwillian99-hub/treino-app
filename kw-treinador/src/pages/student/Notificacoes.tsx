import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, BellRing, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Card } from '@/components/ui/Card'
import { ativarNotificacoesPush, desativarNotificacoesPush, pushSuportado, statusPermissaoPush } from '@/lib/push'

interface Prefs {
  treino: boolean
  pagamento: boolean
  mensagem: boolean
}

export function StudentNotificacoes() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [alunoId, setAlunoId] = useState<string | null>(null)
  const [prefs, setPrefs] = useState<Prefs>({ treino: true, pagamento: true, mensagem: true })
  const [loading, setLoading] = useState(true)
  const [statusPush, setStatusPush] = useState<NotificationPermission | 'unsupported'>('default')
  const [ativandoPush, setAtivandoPush] = useState(false)
  const [erroPush, setErroPush] = useState<string | null>(null)

  useEffect(() => {
    setStatusPush(statusPermissaoPush())
  }, [])

  async function handleAtivarPush() {
    if (!user) return
    setErroPush(null)
    setAtivandoPush(true)
    const resultado = await ativarNotificacoesPush(user.id)
    setAtivandoPush(false)
    if (!resultado.ok) {
      setErroPush(resultado.erro ?? 'Não foi possível ativar as notificações.')
      return
    }
    setStatusPush(statusPermissaoPush())
  }

  async function handleDesativarPush() {
    await desativarNotificacoesPush()
    setStatusPush(statusPermissaoPush())
  }

  useEffect(() => {
    async function load() {
      if (!user) return
      const { data } = await supabase
        .from('alunos')
        .select('id, notificacoes')
        .eq('profile_id', user.id)
        .single()
      if (data) {
        setAlunoId(data.id)
        if (data.notificacoes) setPrefs(data.notificacoes as Prefs)
      }
      setLoading(false)
    }
    load()
  }, [user])

  async function toggle(key: keyof Prefs) {
    const novo = { ...prefs, [key]: !prefs[key] }
    setPrefs(novo)
    if (alunoId) {
      await supabase.from('alunos').update({ notificacoes: novo }).eq('id', alunoId)
    }
  }

  if (loading) return <p className="text-sm text-white/40">Carregando...</p>

  const itens: { key: keyof Prefs; label: string }[] = [
    { key: 'treino', label: 'Novo treino disponível' },
    { key: 'pagamento', label: 'Pagamentos' },
    { key: 'mensagem', label: 'Mensagens do treinador' },
  ]

  return (
    <div className="space-y-5">
      <button onClick={() => navigate('/aluno/perfil')} className="flex items-center gap-2 text-sm text-white/50">
        <ArrowLeft className="h-4 w-4" />
        Voltar
      </button>
      <h1 className="text-lg font-bold">Notificações</h1>

      <Card>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gold/10">
            <BellRing className="h-5 w-5 text-gold" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Notificações no celular</p>
            <p className="text-xs text-white/40">
              {statusPush === 'unsupported'
                ? 'Seu navegador não tem suporte a isso.'
                : statusPush === 'granted'
                ? 'Ativadas — você recebe avisos mesmo com o app fechado.'
                : statusPush === 'denied'
                ? 'Bloqueadas nas configurações do navegador/celular.'
                : 'Receba avisos mesmo com o app fechado.'}
            </p>
          </div>
        </div>
        {statusPush !== 'unsupported' && statusPush !== 'denied' && (
          <button
            onClick={statusPush === 'granted' ? handleDesativarPush : handleAtivarPush}
            disabled={ativandoPush}
            className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold ${
              statusPush === 'granted'
                ? 'border border-graphite-100 text-white/50'
                : 'bg-gold text-graphite-500'
            }`}
          >
            {ativandoPush && <Loader2 className="h-4 w-4 animate-spin" />}
            {statusPush === 'granted'
              ? 'Desativar'
              : ativandoPush
              ? 'Ativando...'
              : 'Ativar notificações no celular'}
          </button>
        )}
        {erroPush && <p className="mt-2 text-xs text-red-400">{erroPush}</p>}
      </Card>

      <Card className="p-0">
        {itens.map(({ key, label }) => (
          <div
            key={key}
            className="flex items-center justify-between border-b border-graphite-200/60 px-4 py-3 last:border-0"
          >
            <p className="text-sm text-white/70">{label}</p>
            <button
              onClick={() => toggle(key)}
              className={`h-6 w-11 rounded-full transition-colors ${prefs[key] ? 'bg-gold' : 'bg-graphite-200'}`}
            >
              <span
                className={`block h-5 w-5 translate-y-0.5 rounded-full bg-white transition-transform ${
                  prefs[key] ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        ))}
      </Card>
    </div>
  )
}
