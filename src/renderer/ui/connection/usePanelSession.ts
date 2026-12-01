import { useEffect, useRef } from 'react'
import { initialConnection, useServerConnectionStore } from '../serverConnectionStore'
import { createPanelSession, type PanelSession } from './panelSession'

export function usePanelSession(address: { baseUrl: string } | null, recipeId: string | null) {
  const session = useRef<PanelSession | null>(null)
  const shutdown = useRef(Promise.resolve())

  useEffect(() => {
    const baseUrl = address?.baseUrl
    useServerConnectionStore.setState(
      baseUrl ? { ...initialConnection, state: 'connecting', message: 'API 서버 확인 중' } : initialConnection,
    )
    if (!baseUrl) return

    const active = createPanelSession(baseUrl, useServerConnectionStore.setState)
    session.current = active
    void shutdown.current.then(() => {
      if (session.current === active) active.start()
    })

    return () => {
      session.current = null
      const closed = active.close().catch(console.error)
      shutdown.current = Promise.all([shutdown.current, closed]).then(() => undefined)
    }
  }, [address])

  useEffect(() => {
    session.current?.selectRecipe(recipeId)
  }, [address, recipeId])
}
