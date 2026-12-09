import { messages } from '../../../../shared/ko-KR'
import { controlManagerUnavailableReason, getActiveRuns, handGuideUnavailableReason, magnetUnavailableReason } from '../../connection/recipeCommands'
import type { RobotArm } from '../../connection/magnetFeedback'
import type { ControlMode, PanelApi, Recipe, RecipeCommand } from '../../connection/panelApi'
import { PanelGrid } from '../../layout/PanelGrid'
import type { RecipeRunDisplay, ServerConnectionSnapshot } from '../../serverConnection'
import { controlModeUnavailableReason, favoritesNotice, recipeExecutionBlockedReasons } from './monitorAvailability'
import { ControlModeCard } from './sections/ControlMode/ControlModeCard'
import { FavoriteRecipesCard } from './sections/FavoriteRecipes/FavoriteRecipesCard'
import { ControlManagerButton } from './sections/ManualControls/ControlManagerButton'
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
  onSetControlManagerEnabled: (enabled: boolean) => void
  onToggleHandGuide: () => void
  onSetMagnet: (arm: RobotArm, enabled: boolean) => void
  onModeChange: (mode: ControlMode) => void
  onApplySpeed: (id: string, speed: number) => Promise<void>
  onCommand: (action: RecipeCommand, id: string, resumeSpeed?: number) => void
  onSelectRecipe: (recipeId: string) => void
}

export function MonitorView({
  connection, favorites, selectedRecipe, readSummary, serverKey, onToggleHandGuide, onSetMagnet, onModeChange,
  onSetControlManagerEnabled, onApplySpeed, onCommand, onSelectRecipe,
}: MonitorViewProps) {
  const selectedId = selectedRecipe?.recipeId
  const { runs, restoreSpeed } = connection
  const activeRuns = runs === null ? null : getActiveRuns(runs)
  const activeRun = activeRuns?.length === 1 ? activeRuns[0] : undefined
  const run = activeRun?.[1] ?? (selectedId ? runs?.get(selectedId) : undefined)
  const runLabel = runs === null ? messages.awaitingStatus
    : run ? runLabels[run] ?? messages.unknownRunStatus : selectedId ? messages.idle : messages.noRecipeSelected
  const phaseName = activeRun ? connection.phases.get(activeRun[0]) : undefined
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
        <div className="column-stack monitor-production-stack">
          <RecipeExecutionCard
            key={JSON.stringify([serverKey, selectedId, connection.state === 'connected'])}
            selectedId={selectedId}
            runLabel={runLabel}
            runState={run}
            phaseName={phaseName}
            blockedReasons={recipeExecutionBlockedReasons(connection, selectedId)}
            pendingCommand={connection.command}
            appliedSpeed={connection.appliedSpeed}
            resumeSpeed={restoreSpeed && restoreSpeed.recipeId === selectedId ? restoreSpeed.value : null}
            speedChangePending={connection.speedChangePending}
            error={connection.commandError}
            onApplySpeed={onApplySpeed}
            onCommand={onCommand}
          />
          <ManualControlsCard
            overlay={connection.state !== 'connected' ? messages.apiRequired
              : connection.proxy !== 'connected' ? messages.proxyDisconnected : undefined}
            controlManagerButton={(
              <ControlManagerButton
                enabled={connection.robotControl.connection === 'connected' ? connection.robotControl.controlManagerEnabled : null}
                reason={controlManagerUnavailableReason(connection)}
                pending={connection.controlManagerPending}
                error={connection.controlManagerError}
                onChange={onSetControlManagerEnabled}
              />
            )}
            handGuide={connection.robotControl}
            reason={handGuideUnavailableReason(connection)}
            pending={connection.handGuidePending}
            error={connection.handGuideError}
            onToggle={onToggleHandGuide}
            magnetConnected={connection.state === 'connected' && connection.proxy === 'connected' &&
              connection.robotControl.connection === 'connected' && connection.magnetStreamOnline}
            magnetOutputs={connection.magnetOutputs}
            magnetPending={connection.magnetPending}
            magnetReason={magnetUnavailableReason(connection)}
            onSetMagnet={onSetMagnet}
          />
        </div>
      ),
    }} />
  )
}
