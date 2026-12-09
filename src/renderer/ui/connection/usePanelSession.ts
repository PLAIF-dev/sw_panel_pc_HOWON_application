import { messages } from '../../../shared/ko-KR'
import { useEffect, useMemo, useRef, useState } from 'react'
import { initialConnection, type ServerConnectionSnapshot } from '../serverConnection'
import { createPanelSession, type PanelSession } from './panelSession'
import type { PanelTransportFactory } from './panelTransport'

const connecting: ServerConnectionSnapshot = {
  ...initialConnection,
  state: 'connecting',
  message: messages.checkingApi,
}

export function usePanelSession(
  transport: PanelTransportFactory,
  address: { baseUrl: string } | null,
) {
  const session = useRef<PanelSession | null>(null)
  const shutdown = useRef(Promise.resolve())

  const target = useMemo(() => ({ transport, address }), [transport, address])
  const [reported, setReported] = useState<{ target: typeof target; snapshot: ServerConnectionSnapshot }>()
  const connection = reported?.target === target
    ? reported.snapshot
    : address ? connecting : initialConnection

  useEffect(() => {
    const baseUrl = target.address?.baseUrl
    if (!baseUrl) return

    const abort = new AbortController()
    const active = createPanelSession({
      api: target.transport.createApi(baseUrl, abort.signal),
      hubs: target.transport.createHubs(baseUrl),
      abort,
      mapping: target.transport.fieldMapping,
    }, (snapshot) => setReported({ target, snapshot }))
    session.current = active
    void shutdown.current.then(() => {
      if (session.current === active) active.start()
    })

    return () => {
      session.current = null
      const closed = active.close().catch(console.error)
      shutdown.current = Promise.all([shutdown.current, closed]).then(() => undefined)
    }
  }, [target])

  const actions = useMemo(() => {
    function activeSession() {
      if (!session.current) throw new Error(messages.apiRequired)
      return session.current
    }
    return {
      selectRecipe: (recipeId: string | null) => session.current?.selectRecipe(recipeId),
      refreshRecipes: () => session.current?.refreshRecipes(),
      changeControlMode: (...args: Parameters<PanelSession['changeControlMode']>) => session.current?.changeControlMode(...args),
      setControlManagerEnabled: (enabled: boolean) => session.current?.setControlManagerEnabled(enabled),
      toggleHandGuide: () => session.current?.toggleHandGuide(),
      setMagnet: (...args: Parameters<PanelSession['setMagnet']>) => session.current?.setMagnet(...args),
      applySpeed: async (...args: Parameters<PanelSession['applySpeed']>) => activeSession().applySpeed(...args),
      executeCommand: (...args: Parameters<PanelSession['executeCommand']>) => session.current?.executeCommand(...args),
      dismissRunStartError: () => session.current?.dismissRunStartError(),
      readProductionSummary: async (...args: Parameters<PanelSession['readProductionSummary']>) => activeSession().readProductionSummary(...args),
      readDailyStatistics: async (...args: Parameters<PanelSession['readDailyStatistics']>) => activeSession().readDailyStatistics(...args),
      readRecentWork: async (...args: Parameters<PanelSession['readRecentWork']>) => activeSession().readRecentWork(...args),
      readParameters: async (...args: Parameters<PanelSession['readParameters']>) => activeSession().readParameters(...args),
      saveParameters: async (...args: Parameters<PanelSession['saveParameters']>) => activeSession().saveParameters(...args),
    }
  }, [])

  return { connection, actions }
}
