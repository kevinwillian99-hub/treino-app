import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'

/**
 * Ícone de sino do painel do treinador. Ao clicar, abre a Central de
 * Notificações completa (/treinador/notificacoes) — sem prévia em dropdown,
 * pra ter só um layout de notificações no app, seguindo o modelo aprovado.
 */
export function NotificacoesBell() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [naoLidas, setNaoLidas] = useState(0)

  useEffect(() => {
    async function carregar() {
      if (!user) return
      const { count } = await supabase
        .from('notificacoes')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('lida', false)
      setNaoLidas(count ?? 0)
    }
    carregar()
    // Recarrega a cada troca de rota, pra refletir o contador assim que o
    // treinador volta da Central (onde tudo foi marcado como lido).
  }, [user, location.pathname])

  return (
    <button
      onClick={() => navigate('/treinador/notificacoes')}
      className="relative text-white/40 hover:text-white"
    >
      <Bell className="h-5 w-5" />
      {naoLidas > 0 && (
        <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-gold text-[9px] font-bold text-graphite-500">
          {naoLidas > 9 ? '9+' : naoLidas}
        </span>
      )}
    </button>
  )
}
