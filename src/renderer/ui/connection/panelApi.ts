import { messages } from '../../../shared/ko-KR'
import type { SlaveSignal } from './fieldSignals'
import type { RobotProxyStatus } from '../robotProxyStatus'
import type { DailyStatistics, DateRange, ProductionSummary } from './dailyStatistics'
import type { RecentWork } from './recentWork'
import type { RobotArm } from './magnetFeedback'

export type Recipe = { recipeId: string; name: string; type: 'recipe' | 'trainingRecipe' }
export type ControlMode = 'manual' | 'external'
export type RunState = 'running' | 'streamPaused' | 'paused' | 'stopFailed' |
  'breakpointPaused' | 'stopRequested' | 'restarting' | 'finishing'
export type RunningRecipe = { recipeId: string; state: RunState }

export class HttpResponseError extends Error {
  constructor(readonly status: number, detail?: string) {
    super(detail ? `HTTP ${status} · ${detail}` : messages.httpRejected(status))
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
export type ParameterScope = 'idle' | 'runtime'
export type ParameterChange = { id: string; value: ParameterValue }

export interface PanelApi {
  readProductionSummary(recipeId: string, signal: AbortSignal): Promise<ProductionSummary>
  readDailyStatistics(recipeId: string, range: DateRange, signal: AbortSignal): Promise<DailyStatistics[]>
  readRecentWork(recipeId: string, signal: AbortSignal): Promise<RecentWork[]>
  version(): Promise<string>
  recipes(): Promise<Recipe[]>
  controlMode(): Promise<ControlMode>
  setControlMode(mode: ControlMode, clientId: string): Promise<ControlMode>
  running(): Promise<RunningRecipe[]>
  globalSpeed(): Promise<number>
  setGlobalSpeed(speed: number, clientId: string): Promise<void>
  recipePhases(recipeId: string): Promise<Map<string, string>>
  slaveRegister(signal: SlaveSignal): Promise<number | undefined>
  command(action: RecipeCommand, id: string, clientId: string, globalSpeed?: number): Promise<void>
  recipeParameters(recipeId: string, signal?: AbortSignal): Promise<RuntimeParameter[]>
  runtimeParameters(recipeId: string, signal?: AbortSignal): Promise<RuntimeParameter[]>
  saveRecipeParameters(recipeId: string, changes: ParameterChange[], clientId: string): Promise<void>
  saveParameter(recipeId: string, change: ParameterChange, clientId: string): Promise<void>
  setControlManagerEnabled(enabled: boolean, clientId: string): Promise<void>
  setHandGuide(robot: 'left' | 'right', enabled: boolean, clientId: string): Promise<void>
  setMagnet(robot: RobotArm, enabled: boolean, clientId: string): Promise<void>
  proxyStatus(): Promise<RobotProxyStatus>
  leaveClientAccess(clientId: string): Promise<void>
}

export function formatServerVersion(version: string): string {
  return version.split('+', 1)[0]
}

export function connectionError(error: unknown) {
  if (error instanceof HttpResponseError) return error.message
  if (error instanceof DOMException && error.name === 'TimeoutError') return messages.timeout
  if (error instanceof Error && (error.name === 'SyntaxError' || error instanceof TypeError)) {
    return error.name === 'SyntaxError' ? messages.invalidServerResponse : messages.serverUnreachable
  }
  return error instanceof Error ? error.message : messages.unknownConnectionError
}
