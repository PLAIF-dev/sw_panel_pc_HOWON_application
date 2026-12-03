import type { PanelHub } from './panelTransport'
import { withTimeout } from './withTimeout'

export const magnetInputs = {
  left: { on: 'left_robot_digital_in_1', off: 'left_robot_digital_in_0' },
  right: { on: 'right_robot_digital_in_1', off: 'right_robot_digital_in_0' },
} as const

export type RobotArm = keyof typeof magnetInputs
export type MagnetFeedback = Readonly<Record<RobotArm, boolean | null>>
export const unknownMagnetFeedback: MagnetFeedback = { left: null, right: null }

function readMagnet(values: ReadonlyMap<string, number>, keys: { on: string; off: string }) {
  const on = values.get(keys.on)
  const off = values.get(keys.off)
  if (on === 1 && off === 0) return true
  if (on === 0 && off === 1) return false
  return null
}

export function createMagnetFeedbackMonitor(hub: PanelHub, publish: (feedback: MagnetFeedback, online: boolean) => void) {
  let active = false
  let online = false
  let current = unknownMagnetFeedback
  let retry: ReturnType<typeof setTimeout> | undefined
  let expiry: ReturnType<typeof setTimeout> | undefined

  function update(feedback: MagnetFeedback, receiving: boolean) {
    if (online === receiving && current.left === feedback.left && current.right === feedback.right) return
    current = feedback
    online = receiving
    publish(feedback, online)
  }

  function reset() {
    clearTimeout(expiry)
    update(unknownMagnetFeedback, false)
  }

  hub.on('StreamAllSystemParametersResponse', (event?: { items?: { key: string; value: number }[] }) => {
    if (!active || hub.state !== 'Connected') return
    const items = Array.isArray(event?.items) ? event.items : []
    const values = new Map(items.map(({ key, value }) => [key, value]))
    update({ left: readMagnet(values, magnetInputs.left), right: readMagnet(values, magnetInputs.right) }, true)
    // 시스템 파라미터 스트림이 멈춰도 SignalR 연결 자체는 유지될 수 있다.
    clearTimeout(expiry)
    expiry = setTimeout(reset, 5000)
  })

  function scheduleRetry() {
    if (!active || retry !== undefined) return
    retry = setTimeout(() => {
      retry = undefined
      void connect()
    }, 3000)
  }

  async function subscribe() {
    if (!active) return
    try {
      await withTimeout(hub.invoke('Subscribe'), 5000)
    } catch {
      if (active) await hub.stop().catch(scheduleRetry)
    }
  }

  async function connect() {
    if (!active || hub.state !== 'Disconnected') return
    try {
      await hub.start()
      await subscribe()
    } catch {
      scheduleRetry()
    }
  }

  hub.onreconnecting(reset)
  hub.onreconnected(() => { void subscribe() })
  hub.onclose(() => {
    reset()
    scheduleRetry()
  })

  return {
    start() {
      active = true
      void connect()
    },
    async stop() {
      active = false
      clearTimeout(retry)
      retry = undefined
      reset()
      await hub.stop()
    },
  }
}
