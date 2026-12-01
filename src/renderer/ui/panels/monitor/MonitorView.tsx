import { messages } from '../../../../shared/ko-KR'
import { signalLabels } from '../../connection/fieldSignals'
import { isActiveRun } from '../../connection/recipeCommands'
import { PanelSection } from '../../components/PanelSection'
import type { ControlMode, Recipe, RecipeCommand } from '../../connection/panelApi'
import { PanelGrid } from '../../layout/PanelGrid'
import type { RecipeRunDisplay, ServerConnectionSnapshot } from '../../serverConnectionStore'
import { commandUnavailableReason, controlModeUnavailableReason, favoritesNotice, manualControlsReason } from './monitorAvailability'
import { ControlModeCard } from './sections/ControlMode/ControlModeCard'
import { FavoriteRecipesCard } from './sections/FavoriteRecipes/FavoriteRecipesCard'
import { ManualControlsCard } from './sections/ManualControls/ManualControlsCard'
import { ProductionSummaryCard } from './sections/ProductionSummary/ProductionSummaryCard'
import { RecipeExecutionCard } from './sections/RecipeExecution/RecipeExecutionCard'
import './monitorAvailability.css'

const runLabels: Record<RecipeRunDisplay, string> = {
  running: messages.running,
  paused: messages.pause,
  streamPaused: messages.streamPaused,
  breakpointPaused: messages.breakpointPaused,
  stopRequested: messages.stopRequested,
  stopFailed: messages.stopFailed,
  restarting: messages.restarting,
  finishing: messages.finishing,
  completed: messages.completed,
  stopped: messages.stopped,
  failed: messages.runFailed,
}

type MonitorViewProps = {
  connection: ServerConnectionSnapshot
  favorites: Recipe[]
  selectedRecipe: Recipe | null
  serverKey?: string
  onModeChange: (mode: ControlMode) => void
  onCommand: (action: RecipeCommand, id: string, speed?: number) => void
  onSelectRecipe: (recipeId: string) => void
}

function executionStatus(connection: ServerConnectionSnapshot) {
  if (connection.state !== 'connected') return connection.message
  if (connection.runtimeError) return connection.runtimeError
  if (connection.hubState !== 'connected') return connection.hubMessage
  return null
}

export function MonitorView({ connection, favorites, selectedRecipe, serverKey, onModeChange, onCommand, onSelectRecipe }: MonitorViewProps) {
  const selectedId = selectedRecipe?.recipeId
  const activeRuns = [...(connection.runs ?? [])].filter(([, state]) => isActiveRun(state))
  const activeRun = activeRuns.length === 1 ? activeRuns[0] : undefined
  const run = activeRun?.[1] ?? (selectedId ? connection.runs?.get(selectedId) : undefined)
  const runLabel = !connection.runs ? messages.awaitingStatus
    : run ? runLabels[run] ?? messages.unknownRunStatus : selectedId ? messages.idle : messages.noRecipeSelected
  const phaseName = activeRun ? connection.phases.get(activeRun[0]) : undefined
  const alarmRows = [
    [messages.robotAlarm, connection.fieldSignals.robotAlarm],
    [messages.carriageAlarm, connection.fieldSignals.carriageAlarm],
  ] as const

  return (
    <PanelGrid panel="monitor" blocks={{
      'monitor-controls': (
        <div className="column-stack">
          <ControlModeCard mode={connection.mode} unavailableReason={controlModeUnavailableReason(connection)}
            error={connection.modeChangeError} onChange={onModeChange} />
          <FavoriteRecipesCard recipes={favorites} selectedId={selectedId} connected={connection.state === 'connected'}
            notice={favoritesNotice(connection)} onSelect={onSelectRecipe} />
          <RecipeExecutionCard
            key={JSON.stringify([serverKey, selectedId, connection.state === 'connected'])}
            selectedId={selectedId}
            runLabel={runLabel}
            phaseName={phaseName}
            blockedReasons={{
              run: commandUnavailableReason(connection, selectedId, 'run'),
              pause: commandUnavailableReason(connection, selectedId, 'pause'),
              resume: commandUnavailableReason(connection, selectedId, 'resume'),
              stop: commandUnavailableReason(connection, selectedId, 'stop'),
            }}
            pendingCommand={connection.command}
            suggestedSpeed={connection.restoreSpeed?.recipeId === selectedId
              ? connection.restoreSpeed?.value ?? null : connection.appliedSpeed}
            appliedSpeed={connection.appliedSpeed}
            statusMessage={executionStatus(connection)}
            error={connection.commandError}
            onCommand={onCommand}
          />
        </div>
      ),
      'monitor-production': (
        <div className="column-stack right-column">
          <ProductionSummaryCard recipeName={selectedRecipe?.name} />
          <ManualControlsCard reason={manualControlsReason(connection)} />
          <PanelSection className="alarm-panel" title={messages.alarmsAndInterlocks}>
            <dl className="monitor-signals" aria-live="polite">
              {alarmRows.map(([label, state]) => (
                <div key={label} data-status={state}><dt>{label}</dt><dd>{signalLabels[state]}</dd></div>
              ))}
            </dl>
          </PanelSection>
        </div>
      ),
    }} />
  )
}
