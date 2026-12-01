import type { RobotProxyStatus } from '../robotProxyStatus'

export type Recipe = { recipeId: string; name: string; type: 'recipe' | 'trainingRecipe' }
export type ControlMode = 'manual' | 'external'
export type RunState = 'running' | 'streamPaused' | 'paused' | 'stopFailed' |
  'breakpointPaused' | 'stopRequested' | 'restarting' | 'finishing'
export type RunningRecipe = { recipeId: string; state: RunState }

export class HttpResponseError extends Error {
  constructor(readonly status: number, detail?: string) {
    super(detail ? `HTTP ${status} · ${detail}` : `서버가 요청을 거부했습니다 (HTTP ${status})`)
  }
}

export type RecipeCommand = 'run' | 'pause' | 'resume' | 'stop'
export type ParameterValue = boolean | number | string
export type RuntimeParameter = {
  id: string
  name: string
  kind: string
  value: unknown
  writable: boolean
  trayOffset?: { cellCount: number } | null
}
export type ParameterChange = { id: string; value: ParameterValue }

export interface PanelApi {
  version(): Promise<string>
  recipes(): Promise<Recipe[]>
  controlMode(): Promise<ControlMode>
  running(): Promise<RunningRecipe[]>
  globalSpeed(): Promise<number>
  command(action: RecipeCommand, id: string, clientId: string, globalSpeed?: number): Promise<void>
  runtimeParameters(recipeId: string, signal?: AbortSignal): Promise<RuntimeParameter[]>
  saveParameter(recipeId: string, change: ParameterChange, clientId: string): Promise<void>
  proxyStatus(): Promise<RobotProxyStatus>
  leaveClientAccess(clientId: string): Promise<void>
}

export function formatServerVersion(version: string): string {
  return version.split('+', 1)[0]
}

export function connectionError(error: unknown) {
  if (error instanceof HttpResponseError) return error.message
  if (error instanceof DOMException && error.name === 'TimeoutError') return '응답 시간 초과'
  if (error instanceof Error && (error.name === 'SyntaxError' || error instanceof TypeError)) {
    return error.name === 'SyntaxError' ? '서버 응답 형식을 확인해 주세요' : '서버에 접속할 수 없습니다'
  }
  return error instanceof Error ? error.message : '알 수 없는 연결 오류'
}
