import { parseServerAddress } from '../connection/serverAddress'

export type KeyboardInput =
  | { kind: 'text' | 'ip' | 'port' }
  | { kind: 'int64' }
  | { kind: 'integer' | 'decimal'; min?: number; exclusiveMin?: number; max?: number; decimalPlaces?: number }

export function validateInput(input: KeyboardInput, value: string): string | null {
  switch (input.kind) {
    case 'text':
      return null
    case 'ip':
      return parseServerAddress(value, '1') ? null : 'IPv4 주소를 네 개의 0–255 숫자로 입력하세요'
    case 'port':
      return parseServerAddress('127.0.0.1', value) ? null : '포트는 1–65535 사이의 정수입니다'
    case 'int64': {
      if (!/^-?\d+$/.test(value)) return '정수를 입력하세요'
      const integer = BigInt(value)
      return integer < -9223372036854775808n || integer > 9223372036854775807n ? '64비트 정수 범위를 벗어났습니다' : null
    }
    case 'integer':
    case 'decimal': {
      const pattern = input.kind === 'integer' ? /^-?\d+$/ : /^-?(?:\d+(?:\.\d+)?|\.\d+)$/
      const number = Number(value)
      if (!pattern.test(value) || !Number.isFinite(number)) return input.kind === 'integer' ? '정수를 입력하세요' : '실수를 입력하세요'
      if (input.kind === 'integer' && !Number.isSafeInteger(number)) return '정확히 표현할 수 있는 정수를 입력하세요'
      if (input.decimalPlaces !== undefined && (value.split('.')[1]?.length ?? 0) > input.decimalPlaces) {
        return `소수점 이하 ${input.decimalPlaces}자리까지 입력할 수 있습니다`
      }
      if (input.exclusiveMin !== undefined && number <= input.exclusiveMin) return `${input.exclusiveMin}보다 큰 값을 입력하세요`
      if (input.min !== undefined && number < input.min) return `${input.min} 이상의 값을 입력하세요`
      if (input.max !== undefined && number > input.max) return `${input.max} 이하의 값을 입력하세요`
      return null
    }
  }
}

export function acceptsDraft(input: KeyboardInput, value: string) {
  switch (input.kind) {
    case 'text': return true
    case 'ip': return /^\d{0,3}(?:\.\d{0,3}){0,3}$/.test(value)
    case 'port': return /^\d{0,5}$/.test(value)
    case 'int64':
    case 'integer': return /^-?\d*$/.test(value)
    case 'decimal': return /^-?\d*(?:\.\d*)?$/.test(value)
  }
}
