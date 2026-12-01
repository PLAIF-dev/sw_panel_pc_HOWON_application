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
  robotAlarm?: ParameterSignal
  // Use a runtime parameter bound to the approved Modbus master register.
  carriageAlarm?: ParameterSignal
  parameters?: Readonly<Record<string, ParameterMetadata>>
}

export type FieldMapping = {
  operation?: SlaveSignal
  recipes: Readonly<Record<string, RecipeMapping>>
}

// Register only IDs, addresses, and value meanings confirmed on the installed controller.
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
