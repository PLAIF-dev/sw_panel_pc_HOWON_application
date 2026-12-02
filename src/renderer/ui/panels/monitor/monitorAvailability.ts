import { messages } from '../../../../shared/ko-KR'
import type { RecipeCommand } from '../../connection/panelApi'
import { controlModeBlock, getActiveRuns, recipeCommandBlock } from '../../connection/recipeCommands'
import type { ServerConnectionSnapshot } from '../../serverConnection'
import { recipeExecutionCommands } from './recipeExecutionActions'

type CommandBlock = NonNullable<ReturnType<typeof recipeCommandBlock>>

const commandBlockLabels: Record<Exclude<CommandBlock, 'access-inactive' | 'proxy-offline'>, string> = {
  'api-offline': messages.apiRequired,
  'mode-unknown': messages.checkingMode,
  'mode-changing': messages.modeChangePending,
  'external-mode': messages.manualModeRequired,
  'recipe-unselected': messages.recipeRequired,
  'run-state-unknown': messages.checkingRunState,
  'recipe-unavailable': messages.checkCatalog,
  'no-active-run': messages.noRunToStop,
  'stop-in-progress': messages.finishing,
  'hub-offline': messages.waitingForHub,
  'subscription-pending': messages.waitingForSubscription,
  'not-running': messages.requiresRunning,
  'stream-paused': messages.requiresStreamRecovery,
  'not-paused': messages.requiresPaused,
  'active-run': messages.anotherRunActive,
}

function commandUnavailableReason(connection: ServerConnectionSnapshot, recipeId: string | undefined, action: RecipeCommand) {
  if (connection.command) return connection.command === action ? messages.processing : messages.anotherCommandPending
  const block = recipeCommandBlock(connection, recipeId, action)
  if (block === null) return null
  if (block === 'proxy-offline') return messages.proxyDisconnected
  if (block !== 'access-inactive') return commandBlockLabels[block]

  if (connection.access === 'waiting') {
    return connection.accessPosition ? messages.accessQueuePosition(connection.accessPosition) : messages.accessQueued
  }
  return connection.access === 'unavailable' ? messages.checkAccess : messages.checkingAccess
}

export function recipeExecutionBlockedReasons(connection: ServerConnectionSnapshot, recipeId: string | undefined) {
  return Object.fromEntries(recipeExecutionCommands.map((command) => [
    command, commandUnavailableReason(connection, recipeId, command),
  ])) as Record<RecipeCommand, string | null>
}

export function controlModeUnavailableReason(connection: ServerConnectionSnapshot) {
  const block = controlModeBlock(connection)
  if (!block) return null
  if (block === 'command-in-progress') return messages.processing
  if (block === 'active-run') return messages.manualControlsRequireIdle
  if (block === 'access-inactive') return messages.checkAccess
  return commandBlockLabels[block]
}

export function favoritesNotice(connection: ServerConnectionSnapshot) {
  if (connection.state !== 'connected') return messages.apiRequired
  if (connection.recipesError) return messages.catalogLoadFailed
  if (connection.recipes === null) return messages.catalogLoading
  return messages.registerFavorites
}

export function manualControlsReason(connection: ServerConnectionSnapshot) {
  if (connection.state !== 'connected') return messages.apiRequired
  if (connection.mode === null) return messages.checkingMode
  if (connection.mode !== 'manual') return messages.manualModeRequired
  if (connection.runs === null) return messages.checkingRunState
  if (getActiveRuns(connection.runs).length > 0) return messages.manualControlsRequireIdle
  return connection.proxy === 'connected' ? messages.manualControlsPending : messages.proxyDisconnected
}
