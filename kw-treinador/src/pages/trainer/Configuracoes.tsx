import { useState, useEffect } from 'react'
import { Save, Download, BellRing, Loader2 } from 'lucide-react'
import { Card, CardHeader, CardTitle } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { ativarNotificacoesPush, desativarNotificacoesPush, statusPermissaoPush } from '@/lib/push'

export function Configuracoes() {
  const { user } = useAuth()
  const [nome, setNome] = useState(user?.name ?? '')
  const [email] = useState(user?.email ?? '')
  const [nascimento, setNascimento] = useState('')
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '')
  const [enviandoFoto, setEnviandoFoto] = useState(false)
  const [erroFoto, setErroFoto] = useState<string | null>(null)
  const [corPrimaria, setCorPrimaria] = useState('#FEBC03')
  const [novaSenha, setNovaSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [erroSenha, setErroSenha] = useState<string | null>(null)
  const [senhaSalva, setSenhaSalva] = useState(false)
  const [notifTreino, setNotifTreino] = useState(true)
  const [notifPagamento, setNotifPagamento] = useState(true)
  const [notifMensagem, setNotifMensagem] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [salvo, setSalvo] = useState(false)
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
    async function carregarPerfil() {
      if (!user) return
      const { data } = await supabase
        .from('profiles')
        .select('notificacoes, nascimento')
        .eq('id', user.id)
        .single()
      if (data?.notificacoes) {
        setNotifTreino(data.notificacoes.treino ?? true)
        setNotifPagamento(data.notificacoes.pagamento ?? true)
        setNotifMensagem(data.notificacoes.mensagem ?? true)
      }
      if (data?.nascimento) setNascimento(data.nascimento)
    }
    carregarPerfil()
  }, [user])

  async function handleFotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !user) return
    setErroFoto(null)
    setEnviandoFoto(true)

    const extensao = file.name.split('.').pop()
    const caminho = `${user.id}/avatar.${extensao}`

    const { error: erroUpload } = await supabase.storage
      .from('avatars')
      .upload(caminho, file, { upsert: true })

    if (erroUpload) {
      setErroFoto('Não foi possível enviar a foto. Tente novamente.')
      setEnviandoFoto(false)
      return
    }

    const { data } = supabase.storage.from('avatars').getPublicUrl(caminho)
    const urlComCache = `${data.publicUrl}?t=${Date.now()}`

    await supabase.from('profiles').update({ avatar_url: urlComCache }).eq('id', user.id)

    setAvatarUrl(urlComCache)
    setEnviandoFoto(false)
  }

  async function handleTrocarSenha() {
    setErroSenha(null)
    setSenhaSalva(false)
    if (novaSenha.length < 6) {
      setErroSenha('A senha precisa ter pelo menos 6 caracteres.')
      return
    }
    if (novaSenha !== confirmarSenha) {
      setErroSenha('As senhas não coincidem.')
      return
    }
    const { error } = await supabase.auth.updateUser({ password: novaSenha })
    if (error) {
      setErroSenha('Não foi possível trocar a senha.')
      return
    }
    setSenhaSalva(true)
    setNovaSenha('')
    setConfirmarSenha('')
  }

  async function toggleNotif(campo: 'treino' | 'pagamento' | 'mensagem', valor: boolean) {
    if (!user) return
    const novo = { treino: notifTreino, pagamento: notifPagamento, mensagem: notifMensagem, [campo]: valor }
    if (campo === 'treino') setNotifTreino(valor)
    if (campo === 'pagamento') setNotifPagamento(valor)
    if (campo === 'mensagem') setNotifMensagem(valor)
    await supabase.from('profiles').update({ notificacoes: novo }).eq('id', user.id)
  }

  async function handleSalvarAlteracoes() {
    if (!user) return
    setSalvando(true)
    await supabase
      .from('profiles')
      .update({
        name: nome,
        nascimento: nascimento || null,
      })
      .eq('id', user.id)
    setSalvando(false)
    setSalvo(true)
    setTimeout(() => setSalvo(false), 2000)
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold">Configurações</h1>
        <p className="text-sm text-white/40">Personalize seu perfil e as preferências do app</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Foto de Perfil</CardTitle>
        </CardHeader>
        <div className="flex items-center gap-5">
          <label className="group relative flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-2xl bg-graphite-300 text-lg font-bold text-gold">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Foto de perfil" className="h-full w-full object-cover" />
            ) : (
              nome.slice(0, 2).toUpperCase()
            )}
            <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
              {enviandoFoto ? 'Enviando...' : 'Alterar foto'}
            </div>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFotoChange}
              disabled={enviandoFoto}
            />
          </label>
          <div>
            <p className="text-sm font-medium">Foto exibida no seu perfil e no topo do painel</p>
            <p className="text-xs text-white/40">PNG ou JPG, recomendado 400x400px. Toque na foto para trocar.</p>
            {erroFoto && <p className="mt-1 text-xs text-red-400">{erroFoto}</p>}
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Dados da Conta</CardTitle>
        </CardHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          <Input label="E-mail" type="email" value={email} disabled />
          <Input
            label="Data de Nascimento"
            type="date"
            value={nascimento}
            onChange={(e) => setNascimento(e.target.value)}
          />
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cores da Marca</CardTitle>
        </CardHeader>
        <div className="flex items-center gap-4">
          <input
            type="color"
            value={corPrimaria}
            onChange={(e) => setCorPrimaria(e.target.value)}
            className="h-11 w-16 cursor-pointer rounded-xl border border-graphite-100 bg-graphite-300 p-1"
          />
          <Input
            value={corPrimaria}
            onChange={(e) => setCorPrimaria(e.target.value)}
            className="max-w-[160px]"
          />
          <p className="text-xs text-white/40">Cor de destaque usada em todo o app (padrão: dourado #FEBC03)</p>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Senha</CardTitle>
        </CardHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Nova Senha"
            type="password"
            value={novaSenha}
            onChange={(e) => setNovaSenha(e.target.value)}
          />
          <Input
            label="Confirmar Senha"
            type="password"
            value={confirmarSenha}
            onChange={(e) => setConfirmarSenha(e.target.value)}
          />
        </div>
        {erroSenha && <p className="mt-2 text-xs text-red-400">{erroSenha}</p>}
        {senhaSalva && <p className="mt-2 text-xs text-emerald-400">Senha alterada com sucesso!</p>}
        <Button variant="secondary" size="sm" className="mt-3" onClick={handleTrocarSenha}>
          Trocar Senha
        </Button>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Notificações</CardTitle>
        </CardHeader>

        <div className="mb-4 rounded-xl border border-graphite-100 bg-graphite-300/50 p-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gold/10">
              <BellRing className="h-4 w-4 text-gold" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">Notificações no celular/navegador</p>
              <p className="text-xs text-white/40">
                {statusPush === 'unsupported'
                  ? 'Este navegador não tem suporte a isso.'
                  : statusPush === 'granted'
                  ? 'Ativadas — você recebe avisos mesmo com o app fechado.'
                  : statusPush === 'denied'
                  ? 'Bloqueadas nas configurações do navegador.'
                  : 'Receba avisos (ex: aluno online) mesmo com o app fechado.'}
              </p>
            </div>
          </div>
          {statusPush !== 'unsupported' && statusPush !== 'denied' && (
            <button
              onClick={statusPush === 'granted' ? handleDesativarPush : handleAtivarPush}
              disabled={ativandoPush}
              className={`mt-3 flex w-full items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold ${
                statusPush === 'granted'
                  ? 'border border-graphite-100 text-white/50'
                  : 'bg-gold text-graphite-500'
              }`}
            >
              {ativandoPush && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {statusPush === 'granted' ? 'Desativar' : ativandoPush ? 'Ativando...' : 'Ativar notificações'}
            </button>
          )}
          {erroPush && <p className="mt-2 text-xs text-red-400">{erroPush}</p>}
        </div>

        <div className="space-y-3">
          <ToggleRow
            label="Avisos de novo treino disponível"
            checked={notifTreino}
            onChange={(v) => toggleNotif('treino', v)}
          />
          <ToggleRow
            label="Avisos de pagamento (pendente/recebido)"
            checked={notifPagamento}
            onChange={(v) => toggleNotif('pagamento', v)}
          />
          <ToggleRow
            label="Novas mensagens de alunos"
            checked={notifMensagem}
            onChange={(v) => toggleNotif('mensagem', v)}
          />
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Backup</CardTitle>
        </CardHeader>
        <div className="flex items-center justify-between">
          <p className="text-sm text-white/60">Exportar todos os dados de alunos, treinos e financeiro</p>
          <Button variant="secondary" size="sm">
            <Download className="h-4 w-4" />
            Exportar dados
          </Button>
        </div>
      </Card>

      <div className="flex items-center justify-end gap-3">
        {salvo && <p className="text-sm text-emerald-400">Salvo!</p>}
        <Button onClick={handleSalvarAlteracoes} disabled={salvando}>
          <Save className="h-4 w-4" />
          {salvando ? 'Salvando...' : 'Salvar Alterações'}
        </Button>
      </div>
    </div>
  )
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between">
      <p className="text-sm text-white/70">{label}</p>
      <button
        onClick={() => onChange(!checked)}
        className={`h-6 w-11 rounded-full transition-colors ${checked ? 'bg-gold' : 'bg-graphite-200'}`}
      >
        <span
          className={`block h-5 w-5 translate-y-0.5 rounded-full bg-white transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          }`}
        />
      </button>
    </div>
  )
}
