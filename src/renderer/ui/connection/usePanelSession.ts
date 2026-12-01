import { messages } from '../../../shared/ko-KR'
import { useEffect, useMemo, useRef } from 'react'
import { initialConnection, useServerConnectionStore } from '../serverConnectionStore'
import { createPanelSession, type PanelSession } from './panelSession'
import type { PanelTransportFactory } from './panelTransport'

export function usePanelSession(
  transport: PanelTransportFactory,
  address: { baseUrl: string } | null,
  recipeId: string | null,
) {
  const session = useRef<PanelSession | null>(null)
  const shutdown = useRef(Promise.resolve())

  useEffect(() => {
    const baseUrl = address?.baseUrl
    useServerConnectionStore.setState(
      baseUrl ? { ...initialConnection, state: 'connecting', message: messages.checkingApi } : initialConnection,
    )
    if (!baseUrl) return

    const abort = new AbortController()
    const active = createPanelSession({
      api: transport.createApi(baseUrl, abort.signal),
      hubs: transport.createHubs(baseUrl),
      abort,
      mapping: transport.fieldMapping,
    }, useServerConnectionStore.setState)
    session.current = active
    void shutdown.current.then(() => {
      if (session.current === active) active.start()
    })

    return () => {
      session.current = null
      const closed = active.close().catch(console.error)
      shutdown.current = Promise.all([shutdown.current, closed]).then(() => undefined)
    }
  }, [address, transport])

  useEffect(() => {
    session.current?.selectRecipe(recipeId)
  }, [address, recipeId, transport])

  return useMemo(() => {
    function activeSession() {
      if (!session.current) throw new Error(messages.checkApi)
      return session.current
    }
    return {
      refreshRecipes: () => session.current?.refreshRecipes(),
      changeControlMode: (...args: Parameters<PanelSession['changeControlMode']>) => session.current?.changeControlMode(...args),
      executeCommand: (...args: Parameters<PanelSession['executeCommand']>) => session.current?.executeCommand(...args),
      readParameters: async (...args: Parameters<PanelSession['readParameters']>) => activeSession().readParameters(...args),
      saveParameters: async (...args: Parameters<PanelSession['saveParameters']>) => activeSession().saveParameters(...args),
    }
  }, [])
}
