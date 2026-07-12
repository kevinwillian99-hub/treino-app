// Service Worker — recebe as notificações push e mostra na tela do
// celular/notificação do sistema, mesmo com o app fechado.

self.addEventListener('push', (event) => {
  let data = { title: 'Kevin Willian Treinador', body: '' }
  try {
    data = event.data.json()
  } catch {
    data.body = event.data ? event.data.text() : ''
  }

  event.waitUntil(
    self.registration.showNotification(data.title || 'Kevin Willian Treinador', {
      body: data.body || '',
      icon: '/logo-mark.png',
      badge: '/logo-mark.png',
      tag: 'kw-notificacao',
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus()
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/treinador/notificacoes')
      }
    })
  )
})
