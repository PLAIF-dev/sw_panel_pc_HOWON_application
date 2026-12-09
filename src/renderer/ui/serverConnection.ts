import { messages } from '../../shared/ko-KR'
import { unknownFieldSignals, type FieldSignals } from './connection/fieldSignals'
import type { ControlMode, Recipe, RecipeCommand, RunState, RuntimeParameter } from './connection/panelApi'
import type { RobotProxyStatus } from './robotProxyStatus'
import { initialMagnetOutputs, type MagnetOutputs, type RobotArm } from './connection/magnetFeedback'

export type ServerConnectionState = 'disconnected' | 'connecting' | 'reconnecting' | 'connected'
export type RecipeRunDisplay = RunState | 'completed' | 'stopped' | 'failed'

export type ClientAccessState = 'checking' | 'waiting' | 'active' | 'unavailable'
export type RobotConnectionState = 'unknown' | 'connected' | 'disconnected'

export type RuntimeParameterUpdate = Pick<RuntimeParameter, 'value' | 'trayOffset'> & { revision: number }

export type RobotControlState = {
  connection: RobotConnectionState
  left: boolean | null
  right: boolean | null
  emergencyStop: boolean | null
  controlManagerEnabled: boolean | null
}

export const unknownRobotControlState: RobotControlState = {
  connection: 'unknown', left: null, right: null, emergencyStop: null, controlManagerEnabled: null,
}

export type ServerConnectionSnapshot = {
  state: ServerConnectionState
  message: string
  hubState: ServerConnectionState
  hubMessage: string
  proxy: RobotProxyStatus
  robotControl: RobotControlState
  controlManagerPending: boolean
  controlManagerError: string | null
  handGuidePending: boolean
  handGuideError: string | null
  magnetStreamOnline: boolean
  magnetOutputs: MagnetOutputs
  magnetPending: ReadonlySet<RobotArm>
  mode: ControlMode | null
  modeChangePending: boolean
  modeChangeError: string | null
  recipes: Recipe[] | null
  recipesError: string | null
  runs: ReadonlyMap<string, RecipeRunDisplay> | null
  runtimeParameterUpdates: ReadonlyMap<string, RuntimeParameterUpdate>
  runtimeError: string | null
  subscribedRecipes: ReadonlySet<string>
  access: ClientAccessState
  accessPosition: number | null
  command: RecipeCommand | null
  commandError: string | null
  runStartError: string | null
  fieldSignals: FieldSignals
  phases: ReadonlyMap<string, string>
  appliedSpeed: number | null
  speedChangePending: boolean
  restoreSpeed: { recipeId: string; value: number } | null
}

export const initialConnection: ServerConnectionSnapshot = {
  state: 'disconnected',
  message: messages.checkServerAddress,
  hubState: 'disconnected',
  hubMessage: messages.awaitingConnection,
  proxy: 'unknown',
  robotControl: unknownRobotControlState,
  controlManagerPending: false,
  controlManagerError: null,
  handGuidePending: false,
  handGuideError: null,
  magnetStreamOnline: false,
  magnetOutputs: initialMagnetOutputs,
  magnetPending: new Set(),
  mode: null,
  modeChangePending: false,
  modeChangeError: null,
  recipes: null,
  recipesError: null,
  runs: null,
  runtimeParameterUpdates: new Map(),
  runtimeError: null,
  subscribedRecipes: new Set(),
  access: 'checking',
  accessPosition: null,
  command: null,
  commandError: null,
  runStartError: null,
  fieldSignals: unknownFieldSignals,
  phases: new Map(),
  appliedSpeed: null,
  speedChangePending: false,
  restoreSpeed: null,
}
