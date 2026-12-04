import { messages } from '../../../shared/ko-KR'

export type SignalState = 'unknown' | 'runOnly' | 'connected' | 'disconnected' |
  'idle' | 'running' | 'paused' | 'normal' | 'emergency'

export type FieldSignals = {
  operation: SignalState
  carriageConnection: SignalState
  robotAlarm: SignalState
  carriageAlarm: SignalState
}

export const unknownFieldSignals: FieldSignals = {
  operation: 'unknown',
  carriageConnection: 'unknown',
  robotAlarm: 'unknown',
  carriageAlarm: 'unknown',
}

export const signalLabels: Record<SignalState, string> = {
  unknown: messages.unavailable,
  runOnly: messages.availableDuringRun,
  connected: messages.connected,
  disconnected: messages.disconnected,
  idle: messages.idle,
  running: messages.operating,
  paused: messages.pause,
  normal: messages.normal,
  emergency: messages.emergency,
}

type SignalValue = number | boolean
export type ParameterSignal = {
  parameterId: string
  values: ReadonlyArray<readonly [SignalValue, SignalState]>
}
export type SlaveSignal = {
  serviceId: string
  registerType: 'inputRegister' | 'holdingRegister'
  address: number
  values: ReadonlyArray<readonly [number, SignalState]>
}
export type ParameterMetadata = { unit?: string; min?: number; max?: number }

type RecipeMapping = {
  carriageConnection?: ParameterSignal
  // 현장 알람 원시값은 비트마스크다. 비트 정의가 확정되면 장비별 마스크와
  // 표시 문구를 별도 상수 테이블에 명시하고, 켜진 모든 비트의 문구를 한 팝업에 누적 표시한다.
  // 현재의 단일 상태 매핑은 장비 단위 비상 표시까지만 지원한다.
  robotAlarm?: ParameterSignal
  // 승인된 Modbus 마스터 레지스터에 연결한 런타임 파라미터를 사용한다.
  carriageAlarm?: ParameterSignal
  parameters?: Readonly<Record<string, ParameterMetadata>>
}

export type FieldMapping = {
  operation?: SlaveSignal
  recipes: Readonly<Record<string, RecipeMapping>>
}

// 설치된 컨트롤러에서 확인한 ID, 주소, 값의 의미만 등록한다.
export const fieldMapping: FieldMapping = { recipes: {} }

const mockRecipeMapping: RecipeMapping = {
  carriageConnection: { parameterId: 'carriage-connected', values: [[true, 'connected'], [false, 'disconnected']] },
  robotAlarm: { parameterId: 'robot-alarm', values: [[0, 'normal'], [1, 'emergency']] },
  carriageAlarm: { parameterId: 'carriage-alarm', values: [[0, 'normal'], [1, 'emergency']] },
  parameters: {
    count: { unit: messages.mockCountUnit, min: 0, max: 10 },
    ratio: { min: 0.1, max: 1 },
  },
}

export const mockFieldMapping: FieldMapping = {
  operation: {
    serviceId: 'mock-slave', registerType: 'holdingRegister', address: 1,
    values: [[0, 'idle'], [1, 'running'], [2, 'paused']],
  },
  recipes: {
    'mock-recipe': mockRecipeMapping,
    'mock-secondary-recipe': mockRecipeMapping,
  },
}

export function parameterSignal(
  signal: ParameterSignal | undefined,
  parameters: ReadonlyArray<{ id: string; value: unknown }>,
): SignalState {
  const value = parameters.find(({ id }) => id === signal?.parameterId)?.value
  return signal?.values.find(([raw]) => raw === value)?.[1] ?? 'unknown'
}

export function recipeMapping(mapping: FieldMapping, recipeId: string) {
  return Object.hasOwn(mapping.recipes, recipeId) ? mapping.recipes[recipeId] : undefined
}
