import type { PanelHub } from './panelTransport'
import type { RobotProxyStatus } from '../robotProxyStatus'
import { unknownRobotControlState, type RobotControlState } from '../serverConnection'
import { withTimeout } from './withTimeout'

export function createRobotStateMonitor(
  hub: PanelHub,
  readStatus: () => Promise<RobotProxyStatus>,
  onStatus: (status: RobotProxyStatus) => void,
  onControl: (state: RobotControlState) => void,
) {
  let enabled = false
  let subscribed = false
  let generation = 0
  let eventRevision = 0
  let status: RobotProxyStatus = 'unknown'
  let control = unknownRobotControlState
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

  function clearControl() {
    if (control === unknownRobotControlState) return
    control = unknownRobotControlState
    onControl(control)
  }

  function reset() {
    generation++
    subscribed = false
    seeding = false
    clearControl()
    setStatus('unknown')
  }

  hub.on('StreamStateResponse', (event?: {
    emergencyStop?: boolean
    maraState?: string
    robotFlagStates?: { robotType?: string; flagType?: string; value?: boolean }[]
  }) => {
    if (!enabled || hub.state !== 'Connected') return
    const next = { ...control }
    if (typeof event?.emergencyStop === 'boolean') next.emergencyStop = event.emergencyStop
    if (event?.maraState != null) {
      const { maraState } = event
      next.controlManagerEnabled = maraState === 'MARA_STATE_IDLE'
      next.connection = maraState === 'MARA_STATE_OFFLINE' ? 'disconnected'
        : maraState === 'MARA_STATE_IDLE' || maraState === 'MARA_STATE_DEACTIVATED' ? 'connected' : 'unknown'
    }
    if (Array.isArray(event?.robotFlagStates)) {
      for (const flag of event.robotFlagStates) {
        if (flag?.flagType !== 'FLAG_TYPE_HAND_GUIDING' || typeof flag.value !== 'boolean') continue
        if (flag.robotType === 'ROBOT_TYPE_LEFT') next.left = flag.value
        if (flag.robotType === 'ROBOT_TYPE_RIGHT') next.right = flag.value
      }
    }
    if (next.connection !== control.connection || next.left !== control.left || next.right !== control.right ||
      next.emergencyStop !== control.emergencyStop || next.controlManagerEnabled !== control.controlManagerEnabled) {
      control = next
      onControl(control)
    }
    noteEvent('connected')
  })
  hub.on('ProxyConnected', () => noteEvent('connected'))
  hub.on('ProxyDisconnected', (event?: { willReconnect?: boolean }) => {
    if (!enabled || hub.state !== 'Connected') return
    clearControl()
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
