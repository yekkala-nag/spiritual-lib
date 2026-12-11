import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { toast } from 'sonner'

/**
 * Registers the service worker (main.tsx calls this via PwaUpdatePrompt)
 * and surfaces "new version available" + "ready to work offline" prompts.
 * Also captures beforeinstallprompt for a custom install button.
 */
export function PwaUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(swUrl, registration) {
      console.info('[PWA] Service worker registered:', swUrl, registration?.scope)
    },
    onRegisterError(error) {
      console.warn('[PWA] Service worker registration failed:', error)
    },
  })

  useEffect(() => {
    if (needRefresh) {
      toast('A new version of Spiritual Library is available', {
        duration: Infinity,
        action: { label: 'Reload', onClick: () => updateServiceWorker(true) },
        cancel: { label: 'Later', onClick: () => setNeedRefresh(false) },
      })
    }
  }, [needRefresh, setNeedRefresh, updateServiceWorker])

  useEffect(() => {
    if (offlineReady) {
      toast.success('Spiritual Library is ready to work offline')
      setOfflineReady(false)
    }
  }, [offlineReady, setOfflineReady])

  return null
}

/** Captures the browser's install prompt so UI can offer a custom Install button. */
export function usePwaInstall() {
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault()
      ;(window as unknown as { __pwaInstallEvent?: Event }).__pwaInstallEvent = e
    }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])
}

export async function promptInstall(): Promise<boolean> {
  const evt = (window as unknown as { __pwaInstallEvent?: { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> } }).__pwaInstallEvent
  if (!evt) return false
  await evt.prompt()
  const choice = await evt.userChoice
  return choice.outcome === 'accepted'
}
