import { useEffect, useState } from 'react'

// Detecta quando uma nova versão do app foi publicada (Kevin fez um ajuste e
// subiu um novo ZIP) e avisa a pessoa com um aviso discreto, sem forçar nada
// no meio do que ela estiver fazendo — ela decide quando atualizar.
//
// Sem isso, o navegador podia ficar "preso" numa versão antiga que referencia
// arquivos que não existem mais no servidor depois de uma atualização,
// causando a sensação de "perdi o acesso" até a pessoa fechar e abrir de novo.

const INTERVALO_VERIFICACAO_MS = 60_000

export function useVersaoApp() {
  const [novaVersaoDisponivel, setNovaVersaoDisponivel] = useState(false)
  const [versaoInicial, setVersaoInicial] = useState<string | null>(null)

  useEffect(() => {
    let cancelado = false

    async function buscarVersao(): Promise<string | null> {
      try {
        const resp = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
        if (!resp.ok) return null
        const data = await resp.json()
        return data.version ?? null
      } catch {
        return null
      }
    }

    async function checar() {
      const versao = await buscarVersao()
      if (cancelado || !versao) return
      setVersaoInicial((atual) => {
        if (atual === null) return versao // primeira checagem: só registra a versão de referência
        if (atual !== versao) setNovaVersaoDisponivel(true)
        return atual
      })
    }

    checar()
    const id = setInterval(checar, INTERVALO_VERIFICACAO_MS)
    function aoFocar() {
      if (document.visibilityState === 'visible') checar()
    }
    document.addEventListener('visibilitychange', aoFocar)

    return () => {
      cancelado = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', aoFocar)
    }
  }, [])

  function atualizarAgora() {
    window.location.reload()
  }

  return { novaVersaoDisponivel, atualizarAgora }
}
