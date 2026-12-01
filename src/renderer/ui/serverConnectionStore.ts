import { create } from 'zustand'
import type { ControlMode, Recipe, RecipeCommand, RunState } from './connection/panelApi'
import type { RobotProxyStatus } from './robotProxyStatus'

export type ServerConnectionState = 'disconnected' | 'connecting' | 'reconnecting' | 'connected'
export type RecipeRunDisplay = RunState | 'completed' | 'stopped' | 'failed'

export type ClientAccessState = 'checking' | 'waiting' | 'active' | 'unavailable'

export type ServerConnectionSnapshot = {
  state: ServerConnectionState
  message: string
  hubState: ServerConnectionState
  hubMessage: string
  proxy: RobotProxyStatus
  mode: ControlMode | null
  recipes: Recipe[] | null
  recipesError: string | null
  runs: ReadonlyMap<string, RecipeRunDisplay> | null
  runtimeError: string | null
  subscribedRecipes: ReadonlySet<string>
  access: ClientAccessState
  accessPosition: number | null
  command: RecipeCommand | null
  commandError: string | null
  restoreSpeed: { recipeId: string; value: number } | null
}

export const initialConnection: ServerConnectionSnapshot = {
  state: 'disconnected',
  message: '서버 주소를 확인해 주세요',
  hubState: 'disconnected',
  hubMessage: '연결 대기',
  proxy: 'unknown',
  mode: null,
  recipes: null,
  recipesError: null,
  runs: null,
  runtimeError: null,
  subscribedRecipes: new Set(),
  access: 'checking',
  accessPosition: null,
  command: null,
  commandError: null,
  restoreSpeed: null,
}

export const useServerConnectionStore = create<ServerConnectionSnapshot>(() => initialConnection)
