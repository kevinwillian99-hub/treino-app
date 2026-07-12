import { useEffect, useState } from 'react'
import { Share, MoreVertical, X } from 'lucide-react'

const CHAVE_DISMISS = 'kw_install_prompt_dismissed'

function jaInstalado(): boolean {
  const standalone = window.matchMedia('(display-mode: standalone)').matches
  const iosStandalone = (window.navigator as unknown as { standalone?: boolean }).standalone === true
  return standalone || iosStandalone
}

function detectarPlataforma(): 'ios' | 'android' | null {
  const ua = window.navigator.userAgent
  if (/iPad|iPhone|iPod/.test(ua)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return null
}

export function InstallPrompt() {
  const [visivel, setVisivel] = useState(false)
  const [plataforma, setPlataforma] = useState<'ios' | 'android' | null>(null)

  useEffect(() => {
    if (jaInstalado()) return
    if (localStorage.getItem(CHAVE_DISMISS)) return

    const p = detectarPlataforma()
    if (!p) return // desktop: não mostra, o conceito é "tela de início" do celular

    setPlataforma(p)
    const timeout = setTimeout(() => setVisivel(true), 2000)

    function aoInstalar() {
      localStorage.setItem(CHAVE_DISMISS, '1')
      setVisivel(false)
    }
    window.addEventListener('appinstalled', aoInstalar)

    return () => {
      clearTimeout(timeout)
      window.removeEventListener('appinstalled', aoInstalar)
    }
  }, [])

  function fechar() {
    localStorage.setItem(CHAVE_DISMISS, '1')
    setVisivel(false)
  }

  if (!visivel || !plataforma) return null

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4 sm:bottom-24">
      <div className="pointer-events-auto w-full max-w-sm rounded-2xl border border-white/10 bg-graphite-500/95 p-4 shadow-2xl backdrop-blur">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1 text-xs leading-relaxed text-white/70">
            <p className="mb-1.5 font-semibold text-white">
              Instale o aplicativo no seu dispositivo para ter um acesso mais rápido e uma melhor experiência.
            </p>
            {plataforma === 'ios' ? (
              <p>
                Toque no botão{' '}
                <span className="inline-flex items-center justify-center rounded bg-white/10 px-1 py-0.5 align-middle">
                  <Share className="h-3 w-3 text-gold" />
                </span>{' '}
                Compartilhar e, em seguida, selecione <span className="font-semibold text-white">"Adicionar à Tela de Início"</span>.
              </p>
            ) : (
              <p>
                Toque no menu{' '}
                <span className="inline-flex items-center justify-center rounded bg-white/10 px-1 py-0.5 align-middle">
                  <MoreVertical className="h-3 w-3 text-gold" />
                </span>{' '}
                do navegador e selecione <span className="font-semibold text-white">"Adicionar à Tela Inicial"</span> ou{' '}
                <span className="font-semibold text-white">"Instalar aplicativo"</span>, quando disponível.
              </p>
            )}
          </div>
          <button
            onClick={fechar}
            className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-white/40 hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
