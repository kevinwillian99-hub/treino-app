import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { supabase } from '@/lib/supabase'
import type { AppUser } from '@/types'

interface AuthContextValue {
  user: AppUser | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<{ error?: string }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null)
  const [loading, setLoading] = useState(true)

  async function loadProfile(userId: string, email: string) {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, name, role, avatar_url')
      .eq('id', userId)
      .single()

    if (error || !data) {
      // Profile ainda não criado: assume aluno por padrão até cadastro completo
      setUser({ id: userId, email, name: email.split('@')[0], role: 'student' })
      return
    }

    setUser({
      id: data.id,
      email,
      name: data.name,
      role: data.role,
      avatarUrl: data.avatar_url ?? undefined,
    })
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const session = data.session
      if (session?.user) {
        loadProfile(session.user.id, session.user.email ?? '')
      }
      setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        loadProfile(session.user.id, session.user.email ?? '')
      } else {
        setUser(null)
      }
    })

    return () => {
      listener.subscription.unsubscribe()
    }
  }, [])

  async function signIn(email: string, password: string) {
    setLoading(true)
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (error) return { error: error.message }

    // Avisa o treinador quando um ALUNO faz login (nunca dispara para o próprio
    // treinador, mesmo que ele tenha um registro de aluno vinculado por algum motivo,
    // como um cadastro de teste usado pra pré-visualizar a área do aluno).
    // Isso nunca deve travar o login em si — por isso fica isolado num try/catch.
    try {
      if (data.user) {
        const { data: perfil } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .maybeSingle()

        if (perfil?.role === 'student') {
          const { data: aluno } = await supabase
            .from('alunos')
            .select('id, nome, trainer_id')
            .eq('profile_id', data.user.id)
            .maybeSingle()
          if (aluno) {
            await supabase.from('notificacoes').insert({
              user_id: aluno.trainer_id,
              titulo: 'Aluno Online',
              mensagem: `${aluno.nome} acabou de entrar no aplicativo.`,
              tipo: 'aluno_online',
              dados: { aluno_id: aluno.id },
            })
          }
        }
      }
    } catch (err) {
      console.error('Erro ao notificar treinador sobre login do aluno:', err)
    }

    return {}
  }

  async function signOut() {
    await supabase.auth.signOut()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}
