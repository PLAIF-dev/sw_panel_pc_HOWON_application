import { create } from 'zustand'
import type { ControlMode, Recipe, RunState } from './connection/panelApi'

export type ServerConnectionState = 'disconnected' | 'connecting' | 'reconnecting' | 'connected'
export type RecipeRunDisplay = RunState | 'completed' | 'stopped' | 'failed'

export type ServerConnectionSnapshot = {
  state: ServerConnectionState
  message: string
  hubState: ServerConnectionState
  hubMessage: string
  proxy: 'unknown' | 'connected' | 'disconnected'
  mode: ControlMode | null
  recipes: Recipe[] | null
  recipesError: string | null
  runs: ReadonlyMap<string, RecipeRunDisplay> | null
  runtimeError: string | null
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
}

export const useServerConnectionStore = create<ServerConnectionSnapshot>(() => initialConnection)
