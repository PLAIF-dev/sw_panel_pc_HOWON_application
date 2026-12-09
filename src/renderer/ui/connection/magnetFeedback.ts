import type { PanelHub } from './panelTransport'
import { withTimeout } from './withTimeout'

export const magnetOutputKeys = {
  left: 'left_robot_digital_out_0',
  right: 'right_robot_digital_out_0',
} as const

export type RobotArm = keyof typeof magnetOutputKeys
export type MagnetOutputs = Readonly<Record<RobotArm, boolean>>
export const initialMagnetOutputs: MagnetOutputs = { left: false, right: false }

export function createMagnetOutputMonitor(
  hub: PanelHub,
  publish: (outputs: MagnetOutputs, online: boolean) => void,
) {
  let active = false
  let online = false
  let outputs = initialMagnetOutputs
  let retry: ReturnType<typeof setTimeout> | undefined
  let expiry: ReturnType<typeof setTimeout> | undefined

  function update(nextOutputs: MagnetOutputs, receiving: boolean) {
    if (online === receiving && outputs.left === nextOutputs.left && outputs.right === nextOutputs.right) return
    outputs = nextOutputs
    online = receiving
    publish(outputs, online)
  }

  function reset() {
    clearTimeout(expiry)
    update(outputs, false)
  }

  hub.on('StreamAllSystemParametersResponse', (event?: { items?: { key: string; value: unknown }[] }) => {
    if (!active || hub.state !== 'Connected') return
    const items = Array.isArray(event?.items) ? event.items : []
    const nextOutputs = { ...outputs }
    // Studio DIO처럼 이번 이벤트에 포함된 출력만 갱신한다.
    for (const { key, value } of items) {
      if (key === magnetOutputKeys.left) nextOutputs.left = Boolean(value)
      if (key === magnetOutputKeys.right) nextOutputs.right = Boolean(value)
    }
    update(nextOutputs, true)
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
      clearTimeout(expiry)
      update(initialMagnetOutputs, false)
      await hub.stop()
    },
  }
}
