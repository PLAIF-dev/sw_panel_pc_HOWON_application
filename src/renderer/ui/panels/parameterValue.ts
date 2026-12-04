import { messages } from '../../../shared/ko-KR'
import type { ParameterMetadata } from '../connection/fieldSignals'
import type { KeyboardInput } from '../components/keyboardInput'
import type { ParameterValue, RuntimeParameter } from '../connection/panelApi'

const parameterLabels: Record<string, string> = {
  int: messages.typeInteger, float: messages.typeDecimal, bool: messages.typeBoolean, tray: messages.typeTray,
  system: messages.typeSystem, text: messages.typeText,
}

export function parameterTypeLabel(kind: string) {
  return /modbus/i.test(kind) ? 'Modbus\nRegister' : parameterLabels[kind] ?? kind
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
  if (typeof value === 'boolean') return value ? messages.booleanTrue : messages.booleanFalse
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

export function parameterRangeLabel(kind: string): string {
  switch (kind) {
    case 'modbus':
    case 'modbusHoldingRegister':
    case 'modbusInputRegister':
    case 'masterModbusStatus':
      return '0,1'
    case 'int':
      return '0~10'
    case 'float':
      return '0.00~10.00'
    case 'bool':
      return `${messages.booleanTrue} / ${messages.booleanFalse}`
    default:
      return '—'
  }
}

function parameterRange(metadata: ParameterMetadata | undefined): string {
  if (metadata?.min !== undefined && metadata.max !== undefined) return `${metadata.min} ~ ${metadata.max}`
  if (metadata?.min !== undefined) return messages.rangeFrom(metadata.min)
  if (metadata?.max !== undefined) return messages.rangeTo(metadata.max)
  return '—'
}

export function validateParameter(value: ParameterValue, metadata: ParameterMetadata | undefined): string | null {
  if (!metadata || typeof value === 'boolean') return null
  const numeric = typeof value === 'string' && /^-?\d+$/.test(value) ? BigInt(value) : Number(value)
  if ((metadata.min !== undefined && numeric < metadata.min) ||
      (metadata.max !== undefined && numeric > metadata.max)) {
    return messages.invalidParameterRange(parameterRange(metadata))
  }
  return null
}
