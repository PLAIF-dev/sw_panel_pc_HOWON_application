import type { Recipe, RecipeCommand } from '../../connection/panelApi'
import { PanelGrid } from '../../layout/PanelGrid'
import type { RecipeRunDisplay, ServerConnectionSnapshot } from '../../serverConnectionStore'
import { commandUnavailableReason, favoritesNotice, manualControlsReason } from './monitorAvailability'
import { ControlModeCard } from './sections/ControlMode/ControlModeCard'
import { FavoriteRecipesCard } from './sections/FavoriteRecipes/FavoriteRecipesCard'
import { ManualControlsCard } from './sections/ManualControls/ManualControlsCard'
import { ProductionSummaryCard } from './sections/ProductionSummary/ProductionSummaryCard'
import { RecipeExecutionCard } from './sections/RecipeExecution/RecipeExecutionCard'
import './monitorAvailability.css'

const runLabels: Record<RecipeRunDisplay, string> = {
  running: '실행 중',
  paused: '일시정지',
  streamPaused: '스트림 일시정지',
  breakpointPaused: '중단점 일시정지',
  stopRequested: '정지 처리 중',
  stopFailed: '정지 실패',
  restarting: '다시 시작 중',
  finishing: '종료 처리 중',
  completed: '완료',
  stopped: '정지됨',
  failed: '실행 실패',
}

type MonitorViewProps = {
  connection: ServerConnectionSnapshot
  favorites: Recipe[]
  selectedRecipe: Recipe | null
  onCommand: (action: RecipeCommand, id: string, speed?: number) => void
  onSelectRecipe: (recipeId: string) => void
}

function executionStatus(connection: ServerConnectionSnapshot) {
  if (connection.state !== 'connected') return connection.message
  if (connection.runtimeError) return connection.runtimeError
  if (connection.hubState !== 'connected') return connection.hubMessage
  return '실행 상태를 실시간으로 표시합니다.'
}

export function MonitorView({ connection, favorites, selectedRecipe, onCommand, onSelectRecipe }: MonitorViewProps) {
  const selectedId = selectedRecipe?.recipeId
  const run = selectedId ? connection.runs?.get(selectedId) : undefined
  const runLabel = !connection.runs ? '확인 대기'
    : !selectedId ? '레시피 미선택' : run ? runLabels[run] ?? '상태 확인 필요' : '대기'

  return (
    <PanelGrid panel="monitor" blocks={{
      'monitor-controls': (
        <div className="column-stack">
          <ControlModeCard mode={connection.mode} />
          <FavoriteRecipesCard recipes={favorites} selectedId={selectedId} connected={connection.state === 'connected'}
            notice={favoritesNotice(connection)} onSelect={onSelectRecipe} />
          <RecipeExecutionCard
            selectedId={selectedId}
            runLabel={runLabel}
            blockedReasons={{
              run: commandUnavailableReason(connection, selectedId, 'run'),
              pause: commandUnavailableReason(connection, selectedId, 'pause'),
              resume: commandUnavailableReason(connection, selectedId, 'resume'),
              stop: commandUnavailableReason(connection, selectedId, 'stop'),
            }}
            pendingCommand={connection.command}
            hasRestoreSpeed={connection.restoreSpeed !== null && connection.restoreSpeed.recipeId === selectedId}
            statusMessage={executionStatus(connection)}
            error={connection.commandError}
            onCommand={onCommand}
          />
        </div>
      ),
      'monitor-production': (
        <div className="column-stack right-column">
          <ProductionSummaryCard recipeName={selectedRecipe?.name} />
          <ManualControlsCard reason={manualControlsReason(connection)} proxyStatus={connection.proxy} />
        </div>
      ),
    }} />
  )
}
