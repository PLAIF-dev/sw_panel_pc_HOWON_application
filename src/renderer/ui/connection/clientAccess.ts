import type { ClientAccessState } from '../serverConnectionStore'
import type { PanelHub } from './panelTransport'

export function createClientAccess(
  hub: PanelHub,
  clientId: string,
  leaveRequest: () => Promise<void>,
  onStatus: (state: ClientAccessState, position: number | null) => void,
) {
  let enabled = false
  let joined = false
  let retry: ReturnType<typeof setTimeout> | undefined

  hub.on('AccessStatus', (status: { clientId: string; state: string; position: number | null }) => {
    if (!enabled || status?.clientId !== clientId) return
    if (status.state === 'active' || status.state === 'waiting') {
      joined = true
      onStatus(status.state, status.position)
    }
  })
  hub.onreconnecting(() => { if (enabled) onStatus('checking', null) })
  hub.onclose(onUnavailable)

  function onUnavailable() {
    if (!enabled) return
    onStatus('unavailable', null)
    retry ??= setTimeout(() => {
      retry = undefined
      if (enabled) connect()
    }, 3000)
  }

  function connect() {
    if (hub.state === 'Disconnected') void hub.start().catch(onUnavailable)
  }

  function leave() {
    if (!joined) return
    joined = false
    void leaveRequest().catch(() => undefined)
  }

  return {
    clientId,
    start() {
      enabled = true
      globalThis.addEventListener?.('pagehide', leave)
      connect()
    },
    stop(final = false) {
      enabled = false
      clearTimeout(retry)
      retry = undefined
      if (final) {
        globalThis.removeEventListener?.('pagehide', leave)
        leave()
      }
      return hub.stop()
    },
  }
}
