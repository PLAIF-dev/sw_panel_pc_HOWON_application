import type { fieldMapping } from './fieldSignals'
import type { ControlMode, PanelApi } from './panelApi'

// A fresh connection owns its handlers and subscription state for a single panel session.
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
  clientAccess: PanelHub
  clientId: string
}

export interface PanelTransportFactory {
  readonly fieldMapping?: typeof fieldMapping
  createApi(baseUrl: string, signal: AbortSignal): PanelApi
  createHubs(baseUrl: string): PanelHubs
}
