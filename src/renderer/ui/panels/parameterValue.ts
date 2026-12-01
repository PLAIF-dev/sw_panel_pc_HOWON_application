import type { KeyboardInput } from '../components/keyboardInput'
import type { ParameterValue, RuntimeParameter } from '../connection/panelApi'

export const parameterLabels: Record<string, string> = {
  int: '정수', float: '실수', bool: '불린', modbus: 'Modbus', tray: '트레이',
  system: '시스템', masterModbusStatus: 'Modbus 상태', text: '텍스트',
}

export function parameterInput(parameter: RuntimeParameter): KeyboardInput | undefined {
  if (!parameter.writable) return undefined
  switch (parameter.kind) {
    case 'int': return { kind: 'int64' }
    case 'float': return { kind: 'decimal' }
    case 'modbus': return { kind: 'integer', min: 0, max: 65535 }
    case 'tray': return { kind: 'integer', min: 0, max: parameter.trayOffset ? parameter.trayOffset.cellCount - 1 : undefined }
  }
}

export function parameterDisplay(value: unknown): string {
  if (value == null) return '—'
  if (typeof value === 'boolean') return value ? '켜기' : '끄기'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

export function keyboardValue(value: unknown) {
  if (typeof value === 'number') return value.toLocaleString('en-US', { useGrouping: false, maximumSignificantDigits: 21 })
  return typeof value === 'string' ? value : ''
}

export function numericDraft(kind: string, input: string): ParameterValue {
  if (kind === 'int') {
    const integer = BigInt(input)
    const value = Number(integer)
    return Number.isSafeInteger(value) ? value : String(integer)
  }
  return Number(input)
}
