import { createClient } from '@supabase/supabase-js'

// Valores oficiais do projeto (a anon key é pública por design — ela sempre
// vai embutida no bundle do navegador; a segurança fica nas políticas RLS).
// As variáveis de ambiente, quando definidas no Vercel, têm prioridade.
const FALLBACK_URL = 'https://eaxiqynzdkrgsbzikgiq.supabase.co'
const FALLBACK_ANON_KEY = 'sb_publishable_ZB1T65xKTlUgVEc0hbhS6A_CzMCAlw8'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || FALLBACK_URL
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || FALLBACK_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
