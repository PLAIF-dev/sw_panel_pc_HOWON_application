import type { PanelHub } from './panelTransport'
import type { RobotProxyStatus } from '../robotProxyStatus'
import { withTimeout } from './withTimeout'

export function createRobotStateMonitor(
  hub: PanelHub,
  readStatus: () => Promise<RobotProxyStatus>,
  onStatus: (status: RobotProxyStatus) => void,
) {
  let enabled = false
  let subscribed = false
  let generation = 0
  let eventRevision = 0
  let status: RobotProxyStatus = 'unknown'
  let seeding = false
  let retry: ReturnType<typeof setTimeout> | undefined

  function setStatus(next: RobotProxyStatus) {
    if (status === next) return
    status = next
    onStatus(next)
  }

  function noteEvent(next: RobotProxyStatus) {
    if (!enabled || hub.state !== 'Connected') return
    eventRevision++
    setStatus(next)
  }

  function reset() {
    generation++
    subscribed = false
    seeding = false
    setStatus('unknown')
  }

  hub.on('StreamStateResponse', () => noteEvent('connected'))
  hub.on('ProxyConnected', () => noteEvent('connected'))
  hub.on('ProxyDisconnected', (event?: { willReconnect?: boolean }) => {
    noteEvent(event?.willReconnect === true ? 'connecting' : 'disconnected')
  })
  hub.onreconnecting(reset)
  hub.onclose(() => { reset(); scheduleRetry() })
  hub.onreconnected(() => subscribe(generation))

  async function subscribe(expectedGeneration: number) {
    if (!enabled || generation !== expectedGeneration) return
    const revision = eventRevision
    try {
      await withTimeout(hub.invoke('Subscribe'), 5000)
    } catch {
      if (enabled && generation === expectedGeneration) await hub.stop()
      return
    }
    if (!enabled || generation !== expectedGeneration) return
    subscribed = true

    await seedStatus(expectedGeneration, revision)
  }

  async function seedStatus(expectedGeneration: number, revision: number) {
    if (seeding) return
    seeding = true
    try {
      const initialStatus = await readStatus()
      if (enabled && generation === expectedGeneration && eventRevision === revision) {
        setStatus(initialStatus)
        if (initialStatus === 'unknown') scheduleRetry()
      }
    } catch {
      if (generation === expectedGeneration && status === 'unknown') scheduleRetry()
    } finally {
      if (generation === expectedGeneration) seeding = false
    }
  }

  function scheduleRetry() {
    if (!enabled || retry !== undefined) return
    retry = setTimeout(() => {
      retry = undefined
      if (enabled) connect()
    }, 3000)
  }

  function connect() {
    if (subscribed && status === 'unknown') void seedStatus(generation, eventRevision)
    if (hub.state !== 'Disconnected') return

    const expectedGeneration = generation
    void hub.start().then(() => subscribe(expectedGeneration)).catch(() => {
      if (generation === expectedGeneration) reset()
      scheduleRetry()
    })
  }

  return {
    start() {
      enabled = true
      connect()
    },
    async stop() {
      enabled = false
      clearTimeout(retry)
      retry = undefined
      const wasSubscribed = subscribed
      reset()
      if (wasSubscribed && hub.state === 'Connected') {
        await withTimeout(hub.send('Unsubscribe'), 500).catch(() => undefined)
      }
      await hub.stop()
    },
  }
}
