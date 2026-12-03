import type { FieldMapping } from './fieldSignals'
import type { ControlMode, PanelApi } from './panelApi'

// 패널 세션마다 연결을 새로 만들고 이벤트 핸들러와 구독 상태를 따로 관리한다.
export interface PanelHub {
  readonly state: 'Disconnected' | 'Connecting' | 'Connected' | 'Disconnecting' | 'Reconnecting'
  start(): Promise<void>
  stop(): Promise<void>
  invoke(method: string, ...args: string[]): Promise<void>
  send(method: string, ...args: string[]): Promise<void>
  on<Payload>(event: string, handler: (payload: Payload) => void): void
  off(event: string): void
  onreconnecting(handler: (error?: Error) => void): void
  onreconnected(handler: () => void): void
  onclose(handler: (error?: Error) => void): void
}

export type RecipeEventHandlers = {
  onOpen(): void
  onUnavailable(): void
  onModeChanged(mode: ControlMode | null): void
  onRunStarted(recipeId: string | null): void
}

export interface PanelRecipeEvents {
  subscribe(handlers: RecipeEventHandlers): () => void
}

export type PanelHubs = {
  run: PanelHub
  recipeEvents: PanelRecipeEvents
  robotState: PanelHub
  systemParameter: PanelHub
  clientAccess: PanelHub
  clientId: string
}

export interface PanelTransportFactory {
  readonly fieldMapping?: FieldMapping
  createApi(baseUrl: string, signal: AbortSignal): PanelApi
  createHubs(baseUrl: string): PanelHubs
}
