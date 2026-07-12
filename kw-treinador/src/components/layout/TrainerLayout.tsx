import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Menu } from 'lucide-react'
import { Sidebar } from './Sidebar'
import { NotificacoesBell } from '@/components/NotificacoesBell'

export function TrainerLayout() {
  const [menuAberto, setMenuAberto] = useState(false)

  return (
    <div className="flex h-screen bg-graphite-500">
      <Sidebar open={menuAberto} onClose={() => setMenuAberto(false)} />

      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Barra superior — só aparece no celular */}
        <header className="relative flex items-center justify-between border-b border-graphite-200 px-4 py-3 sm:hidden">
          <button onClick={() => setMenuAberto(true)} className="text-white/70">
            <Menu className="h-5 w-5" />
          </button>
          <img src="/logo-mark.png" alt="KW" className="absolute left-1/2 h-6 w-6 -translate-x-1/2 object-contain" />
          <NotificacoesBell />
        </header>

        {/* Barra superior — só aparece no desktop (o menu lateral já cobre a navegação) */}
        <header className="hidden items-center justify-end border-b border-graphite-200 px-8 py-3 sm:flex">
          <NotificacoesBell />
        </header>

        <main className="scrollbar-thin flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
