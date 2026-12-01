import { messages } from '../../../shared/ko-KR'
export type KeyboardInput =
  | { kind: 'int64' }
  | { kind: 'integer' | 'decimal'; min?: number; exclusiveMin?: number; max?: number; decimalPlaces?: number }

export function validateInput(input: KeyboardInput, value: string): string | null {
  switch (input.kind) {
    case 'int64': {
      if (!/^-?\d+$/.test(value)) return messages.integerRequired
      const integer = BigInt(value)
      return integer < -9223372036854775808n || integer > 9223372036854775807n ? messages.int64OutOfRange : null
    }
    case 'integer':
    case 'decimal': {
      const pattern = input.kind === 'integer' ? /^-?\d+$/ : /^-?(?:\d+(?:\.\d+)?|\.\d+)$/
      const number = Number(value)
      if (!pattern.test(value) || !Number.isFinite(number)) return input.kind === 'integer' ? messages.integerRequired : messages.decimalRequired
      if (input.kind === 'integer' && !Number.isSafeInteger(number)) return messages.safeIntegerRequired
      if (input.decimalPlaces !== undefined && (value.split('.')[1]?.length ?? 0) > input.decimalPlaces) {
        return messages.maxDecimalPlaces(input.decimalPlaces)
      }
      if (input.exclusiveMin !== undefined && number <= input.exclusiveMin) return messages.greaterThan(input.exclusiveMin)
      if (input.min !== undefined && number < input.min) return messages.atLeast(input.min)
      if (input.max !== undefined && number > input.max) return messages.atMost(input.max)
      return null
    }
  }
}

export function acceptsDraft(input: KeyboardInput, value: string) {
  switch (input.kind) {
    case 'int64':
    case 'integer': return /^-?\d*$/.test(value)
    case 'decimal': return /^-?\d*(?:\.\d*)?$/.test(value)
  }
}
