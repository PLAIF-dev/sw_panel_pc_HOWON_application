import { messages } from '../../shared/ko-KR'
import type { SignalState } from './connection/fieldSignals'
import { create } from 'zustand'
import type { ControlMode, Recipe, RecipeCommand, RunState } from './connection/panelApi'
import type { RobotProxyStatus } from './robotProxyStatus'

export type ServerConnectionState = 'disconnected' | 'connecting' | 'reconnecting' | 'connected'
export type RecipeRunDisplay = RunState | 'completed' | 'stopped' | 'failed'

export type ClientAccessState = 'checking' | 'waiting' | 'active' | 'unavailable'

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
export const inactiveRecipeSignals = {
  carriageConnection: 'runOnly', robotAlarm: 'runOnly', carriageAlarm: 'runOnly',
} as const

export type ServerConnectionSnapshot = {
  state: ServerConnectionState
  message: string
  hubState: ServerConnectionState
  hubMessage: string
  proxy: RobotProxyStatus
  mode: ControlMode | null
  modeChangePending: boolean
  modeChangeError: string | null
  recipes: Recipe[] | null
  recipesError: string | null
  runs: ReadonlyMap<string, RecipeRunDisplay> | null
  runtimeError: string | null
  subscribedRecipes: ReadonlySet<string>
  access: ClientAccessState
  accessPosition: number | null
  command: RecipeCommand | null
  commandError: string | null
  fieldSignals: FieldSignals
  phases: ReadonlyMap<string, string>
  appliedSpeed: number | null
  restoreSpeed: { recipeId: string; value: number } | null
}

export const initialConnection: ServerConnectionSnapshot = {
  state: 'disconnected',
  message: messages.checkServerAddress,
  hubState: 'disconnected',
  hubMessage: messages.awaitingConnection,
  proxy: 'unknown',
  mode: null,
  modeChangePending: false,
  modeChangeError: null,
  recipes: null,
  recipesError: null,
  runs: null,
  runtimeError: null,
  subscribedRecipes: new Set(),
  access: 'checking',
  accessPosition: null,
  command: null,
  commandError: null,
  fieldSignals: unknownFieldSignals,
  phases: new Map(),
  appliedSpeed: null,
  restoreSpeed: null,
}

export const useServerConnectionStore = create<ServerConnectionSnapshot>(() => initialConnection)
