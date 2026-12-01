import { useId, useState } from 'react'
import { PanelSection } from '../../../../components/PanelSection'
import { TouchButton } from '../../../../components/TouchButton'
import { KeyboardDialog } from '../../../../components/VirtualKeyboard'
import type { RecipeCommand } from '../../../../connection/panelApi'
import { MonitorCardBody } from '../../MonitorCardBody'

const actions = [
  ['run', '실행', 'primary'],
  ['pause', '일시정지', undefined],
  ['resume', '재개', undefined],
  ['stop', '정지', 'danger-outline'],
] as const

type RecipeExecutionCardProps = {
  selectedId?: string
  runLabel: string
  blockedReasons: Record<RecipeCommand, string | null>
  pendingCommand: RecipeCommand | null
  hasRestoreSpeed: boolean
  statusMessage: string
  error: string | null
  onCommand: (action: RecipeCommand, recipeId: string, speed?: number) => void
}

export function RecipeExecutionCard({
  selectedId, runLabel, blockedReasons, pendingCommand, hasRestoreSpeed, statusMessage, error, onCommand,
}: RecipeExecutionCardProps) {
  const reasonPrefix = useId()
  const [speedDialog, setSpeedDialog] = useState<string | null>(null)
  const allBlocked = Object.values(blockedReasons).every((reason) => reason !== null)
  const overlay = allBlocked ? {
    title: pendingCommand ? '명령 처리 중' : '실행 제어 잠김',
    reason: pendingCommand ? '서버 응답 또는 실행 상태 확인을 기다리는 중입니다.' : blockedReasons.run ?? '레시피 상태 확인 필요',
  } : undefined

  function command(action: RecipeCommand) {
    if (!selectedId || blockedReasons[action]) return
    if (action === 'resume' && !hasRestoreSpeed) {
      setSpeedDialog(selectedId)
      return
    }
    onCommand(action, selectedId)
  }

  return (
    <PanelSection className="execution-panel" title="실행 제어"
      detail={<span className="run-state" role="status"><i aria-hidden="true" />{runLabel}</span>}>
      <MonitorCardBody overlay={overlay}>
        <div className="run-actions">
          {actions.map(([action, label, variant]) => {
            const reason = blockedReasons[action]
            const reasonId = `${reasonPrefix}-${action}`
            return (
              <TouchButton key={action} variant={variant} busy={pendingCommand === action}
                disabled={reason !== null} aria-label={label} aria-describedby={reason ? reasonId : undefined}
                onClick={() => command(action)}>
                {label}
                {reason && <small className="command-block-reason" id={reasonId}>{reason}</small>}
              </TouchButton>
            )
          })}
        </div>
      </MonitorCardBody>
      <p className="helper-text command-message" role={error ? 'alert' : undefined}>{error ?? statusMessage}</p>
      {speedDialog === selectedId && blockedReasons.resume === null && selectedId && (
        <KeyboardDialog title="재개 속도 (0 초과 1 이하)" input={{ kind: 'decimal', exclusiveMin: 0, max: 1 }}
          initialValue="" submitLabel="이 속도로 재개" onCancel={() => setSpeedDialog(null)}
          onCommit={(value) => { setSpeedDialog(null); onCommand('resume', selectedId, Number(value)) }} />
      )}
    </PanelSection>
  )
}
