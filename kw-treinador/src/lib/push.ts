import { supabase } from '@/lib/supabase'

export const VAPID_PUBLIC_KEY = 'BKfud5hzuDzjGJzyvDv6G6ysWqCSzZ5edRqLJjk983fA1sVwXYA9W1UT4CWDtzpvJ1Nvt7kK5AY-FOel_2vaURY'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; i++) outputArray[i] = rawData.charCodeAt(i)
  return outputArray
}

export function pushSuportado() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export function statusPermissaoPush(): NotificationPermission | 'unsupported' {
  if (!pushSuportado()) return 'unsupported'
  return Notification.permission
}

/** Pede permissão, registra o service worker e salva a assinatura pro usuário logado. */
export async function ativarNotificacoesPush(userId: string): Promise<{ ok: boolean; erro?: string }> {
  if (!pushSuportado()) {
    return { ok: false, erro: 'Esse navegador não tem suporte a notificações push.' }
  }

  const permissao = await Notification.requestPermission()
  if (permissao !== 'granted') {
    return { ok: false, erro: 'Permissão de notificação não concedida.' }
  }

  const registration = await navigator.serviceWorker.register('/sw.js')
  await navigator.serviceWorker.ready

  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  })

  const json = subscription.toJSON()
  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      user_id: userId,
      endpoint: json.endpoint!,
      p256dh: json.keys!.p256dh,
      auth: json.keys!.auth,
    },
    { onConflict: 'endpoint' }
  )

  if (error) return { ok: false, erro: error.message }
  return { ok: true }
}

export async function desativarNotificacoesPush(): Promise<void> {
  if (!pushSuportado()) return
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (subscription) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
    await subscription.unsubscribe()
  }
}
