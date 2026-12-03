import { messages } from '../../../../shared/ko-KR'
import { signalLabels } from '../../connection/fieldSignals'
import { getActiveRuns, handGuideUnavailableReason, magnetUnavailableReason } from '../../connection/recipeCommands'
import type { RobotArm } from '../../connection/magnetFeedback'
import { PanelSection } from '../../components/PanelSection'
import type { ControlMode, PanelApi, Recipe, RecipeCommand } from '../../connection/panelApi'
import { PanelGrid } from '../../layout/PanelGrid'
import type { RecipeRunDisplay, ServerConnectionSnapshot } from '../../serverConnection'
import { controlModeUnavailableReason, favoritesNotice, recipeExecutionBlockedReasons } from './monitorAvailability'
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
  readSummary: PanelApi['readProductionSummary']
  serverKey?: string
  onToggleHandGuide: () => void
  onSetMagnet: (arm: RobotArm, enabled: boolean) => void
  onModeChange: (mode: ControlMode) => void
  onCommand: (action: RecipeCommand, id: string, speed?: number) => void
  onSelectRecipe: (recipeId: string) => void
}

export function MonitorView({
  connection, favorites, selectedRecipe, readSummary, serverKey, onToggleHandGuide, onSetMagnet, onModeChange, onCommand, onSelectRecipe,
}: MonitorViewProps) {
  const selectedId = selectedRecipe?.recipeId
  const { runs } = connection
  const activeRuns = runs === null ? null : getActiveRuns(runs)
  const activeRun = activeRuns?.length === 1 ? activeRuns[0] : undefined
  const run = activeRun?.[1] ?? (selectedId ? runs?.get(selectedId) : undefined)
  const runLabel = runs === null ? messages.awaitingStatus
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
          <ProductionSummaryCard key={JSON.stringify([serverKey, selectedId, connection.state === 'connected'])}
            recipe={selectedRecipe} connected={connection.state === 'connected'} read={readSummary}
            runState={selectedId ? runs?.get(selectedId) : undefined} />
        </div>
      ),
      'monitor-production': (
        <div className="column-stack">
          <RecipeExecutionCard
            key={JSON.stringify([serverKey, selectedId, connection.state === 'connected'])}
            selectedId={selectedId}
            runLabel={runLabel}
            runState={run}
            phaseName={phaseName}
            blockedReasons={recipeExecutionBlockedReasons(connection, selectedId)}
            pendingCommand={connection.command}
            suggestedSpeed={connection.restoreSpeed?.recipeId === selectedId
              ? connection.restoreSpeed?.value ?? connection.appliedSpeed : connection.appliedSpeed}
            error={connection.commandError}
            onCommand={onCommand}
          />
          <ManualControlsCard
            handGuide={connection.robotControl}
            reason={handGuideUnavailableReason(connection)}
            pending={connection.handGuidePending}
            error={connection.handGuideError}
            onToggle={onToggleHandGuide}
            magnetConnected={connection.state === 'connected' && connection.proxy === 'connected' &&
              connection.robotControl.connection === 'connected' && connection.magnetStreamOnline}
            magnetFeedback={connection.magnetFeedback}
            magnetPending={connection.magnetPending}
            magnetErrors={connection.magnetErrors}
            magnetReason={magnetUnavailableReason(connection)}
            onSetMagnet={onSetMagnet}
          />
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
