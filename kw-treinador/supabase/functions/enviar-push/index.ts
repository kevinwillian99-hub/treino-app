// Supabase Edge Function: enviar-push
// Chamada automaticamente (via trigger no banco) toda vez que uma linha nova
// é criada em "notificacoes". Busca as assinaturas de push do usuário e
// envia a notificação de verdade pro celular/navegador dele — mesmo com o
// app fechado.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
    const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY')!
    const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')!

    webpush.setVapidDetails('mailto:contato@kevinwilliantreinador.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

    const body = await req.json()
    const { user_id, titulo, mensagem } = body as {
      user_id: string
      titulo: string
      mensagem: string | null
      tipo: string | null
    }

    if (!user_id) return json({ error: 'user_id ausente.' }, 400)

    const { data: subs } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', user_id)

    if (!subs || subs.length === 0) {
      return json({ ok: true, enviados: 0 })
    }

    const payload = JSON.stringify({
      title: titulo,
      body: mensagem ?? '',
    })

    let enviados = 0
    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          payload
        )
        enviados++
      } catch (err) {
        // Assinatura expirada/inválida (ex: usuário desinstalou) — remove do banco
        const status = (err as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) {
          await admin.from('push_subscriptions').delete().eq('id', sub.id)
        }
      }
    }

    return json({ ok: true, enviados })
  } catch (err) {
    return json({ error: (err as Error).message ?? 'Erro inesperado.' }, 500)
  }
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}
