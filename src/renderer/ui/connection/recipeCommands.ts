import { messages } from '../../../shared/ko-KR'
import type { RecipeCommand } from './panelApi'
import type { RecipeRunDisplay, ServerConnectionSnapshot } from '../serverConnection'

export function isActiveRun(state: RecipeRunDisplay | undefined) {
  return state !== undefined && state !== 'completed' && state !== 'stopped' && state !== 'failed'
}

export function getActiveRuns(runs: ReadonlyMap<string, RecipeRunDisplay>) {
  return [...runs].filter(([, state]) => isActiveRun(state))
}

export function recipeCommandBlock(connection: ServerConnectionSnapshot, recipeId: string | undefined, action: RecipeCommand) {
  if (connection.state !== 'connected') return 'api-offline'
  if (connection.robotControl.controlManagerEnabled === false) return 'robot-inactive'
  if (connection.controlManagerPending && action !== 'stop') return 'control-manager-changing'
  if (connection.modeChangePending && action !== 'stop') return 'mode-changing'
  if (connection.mode === null) return 'mode-unknown'
  if (connection.mode !== 'manual') return 'external-mode'
  if (!recipeId) return 'recipe-unselected'
  if (!connection.runs) return 'run-state-unknown'
  if (!connection.recipes?.some((recipe) => recipe.recipeId === recipeId)) return 'recipe-unavailable'

  const run = connection.runs.get(recipeId)
  if (action === 'stop') {
    if (!isActiveRun(run)) return 'no-active-run'
    return run === 'stopRequested' || run === 'finishing' ? 'stop-in-progress' : null
  }

  if (connection.speedChangePending) return 'speed-changing'
  if (connection.proxy !== 'connected') return 'proxy-offline'
  if (connection.robotControl.controlManagerEnabled === null) return 'robot-state-unknown'
  if (connection.hubState !== 'connected') return 'hub-offline'
  if (!connection.subscribedRecipes.has(recipeId)) return 'subscription-pending'
  if (action === 'pause') return run === 'running' ? null : 'not-running'
  if (action === 'resume' && run !== 'paused') return run === 'streamPaused' ? 'stream-paused' : 'not-paused'
  if (action === 'run' && connection.handGuidePending) return 'hand-guide-pending'
  if (action === 'run' && connection.magnetPending.size > 0) return 'magnet-pending'
  if (action === 'run' && getActiveRuns(connection.runs).length > 0) return 'active-run'
  return connection.access === 'active' ? null : 'access-inactive'
}

export function canCommand(connection: ServerConnectionSnapshot, recipeId: string | undefined, action: RecipeCommand) {
  return recipeCommandBlock(connection, recipeId, action) === null
}

export function controlModeBlock(connection: ServerConnectionSnapshot) {
  if (connection.state !== 'connected') return 'api-offline'
  if (connection.robotControl.controlManagerEnabled === false) return 'robot-inactive'
  if (connection.robotControl.controlManagerEnabled === null) return 'robot-state-unknown'
  if (connection.modeChangePending) return 'mode-changing'
  if (connection.controlManagerPending) return 'control-manager-changing'
  if (connection.command || connection.speedChangePending || connection.handGuidePending || connection.magnetPending.size > 0) return 'command-in-progress'
  if (connection.mode === null) return 'mode-unknown'
  if (connection.runs === null) return 'run-state-unknown'
  if (getActiveRuns(connection.runs).length > 0) return 'active-run'
  return connection.access === 'active' ? null : 'access-inactive'
}

export function controlManagerUnavailableReason(connection: ServerConnectionSnapshot) {
  if (connection.state !== 'connected') return messages.apiRequired
  if (connection.proxy !== 'connected') return messages.proxyDisconnected
  const { connection: robotConnection, controlManagerEnabled, emergencyStop } = connection.robotControl
  if (robotConnection !== 'connected' || controlManagerEnabled === null) return messages.awaitingStatus
  if (connection.controlManagerPending) return messages.controlManagerPending
  if (connection.access !== 'active') return messages.checkAccess
  if (connection.runs === null) return messages.checkingRunState
  if (getActiveRuns(connection.runs).length > 0) return messages.manualControlsRequireIdle
  if (connection.command || connection.modeChangePending || connection.speedChangePending ||
    connection.handGuidePending || connection.magnetPending.size > 0) return messages.anotherCommandPending
  if (!controlManagerEnabled && emergencyStop !== false) {
    return emergencyStop ? messages.handGuideEmergencyStop : messages.awaitingStatus
  }
  return null
}

function manualControlUnavailableReason(connection: ServerConnectionSnapshot) {
  if (connection.state !== 'connected') return messages.apiRequired
  if (connection.controlManagerPending) return messages.controlManagerPending
  if (connection.modeChangePending) return messages.modeChangePending
  if (connection.mode === null) return messages.checkingMode
  if (connection.mode !== 'manual') return messages.manualModeRequired
  if (connection.runs === null) return messages.checkingRunState
  if (getActiveRuns(connection.runs).length > 0) return messages.manualControlsRequireIdle
  if (connection.command || connection.speedChangePending) return messages.anotherCommandPending
  if (connection.proxy !== 'connected') return messages.proxyDisconnected
  if (connection.access !== 'active') return messages.checkAccess
  const { emergencyStop, controlManagerEnabled } = connection.robotControl
  if (emergencyStop === true) return messages.handGuideEmergencyStop
  if (controlManagerEnabled === false) return messages.robotInactive
  if (emergencyStop === null || controlManagerEnabled === null) return messages.handGuideAwaitingStatus
  return null
}

export function magnetUnavailableReason(connection: ServerConnectionSnapshot) {
  const reason = manualControlUnavailableReason(connection)
  if (reason) return reason
  if (connection.handGuidePending) return messages.handGuidePending
  return null
}

export function handGuideUnavailableReason(connection: ServerConnectionSnapshot) {
  const reason = manualControlUnavailableReason(connection)
  if (reason) return reason
  if (connection.magnetPending.size > 0) return messages.magnetPending
  const { left, right } = connection.robotControl
  if (left === null || right === null) return messages.handGuideAwaitingStatus
  return null
}
