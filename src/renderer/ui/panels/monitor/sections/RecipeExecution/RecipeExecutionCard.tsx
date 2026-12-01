import { messages } from '../../../../../../shared/ko-KR'
import { useId, useState } from 'react'
import { PanelSection } from '../../../../components/PanelSection'
import { TouchButton } from '../../../../components/TouchButton'
import type { RecipeCommand } from '../../../../connection/panelApi'

const actions = [
  ['run', messages.run, 'primary'],
  ['pause', messages.pause, undefined],
  ['resume', messages.resume, undefined],
  ['stop', messages.stop, 'danger-outline'],
] as const

type RecipeExecutionCardProps = {
  selectedId?: string
  runLabel: string
  phaseName?: string
  blockedReasons: Record<RecipeCommand, string | null>
  pendingCommand: RecipeCommand | null
  suggestedSpeed: number | null
  appliedSpeed: number | null
  statusMessage: string | null
  error: string | null
  onCommand: (action: RecipeCommand, recipeId: string, speed?: number) => void
}

export function RecipeExecutionCard({
  selectedId, runLabel, phaseName, blockedReasons, pendingCommand, suggestedSpeed, appliedSpeed, statusMessage, error, onCommand,
}: RecipeExecutionCardProps) {
  const speedId = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const [speedError, setSpeedError] = useState(false)
  const editableSpeed = !pendingCommand && (blockedReasons.run === null || blockedReasons.resume === null)
  const speed = draft ?? (suggestedSpeed !== null && suggestedSpeed >= 0.01 ? String(Math.round(suggestedSpeed * 100)) : '')
  const validSpeed = /^\d{1,3}$/.test(speed) && Number(speed) >= 1 && Number(speed) <= 100
  const allBlocked = Object.values(blockedReasons).every((reason) => reason !== null)
  const overlay = allBlocked && !pendingCommand
    ? blockedReasons.run ?? messages.executionLocked : undefined

  function command(action: RecipeCommand) {
    if (!selectedId || blockedReasons[action]) return
    const needsSpeed = action === 'run' || action === 'resume'
    if (needsSpeed && !validSpeed) {
      setSpeedError(true)
      return
    }
    setSpeedError(false)
    onCommand(action, selectedId, needsSpeed ? Number(speed) / 100 : undefined)
  }

  function setSpeed(value: string) {
    setDraft(value)
    setSpeedError(false)
  }

  const indicatorDescription = phaseName ? messages.runPhaseStatus(runLabel, phaseName) : runLabel

  return (
    <div className="execution-area">
      <PanelSection className="execution-panel" title={messages.executionControls} overlay={overlay}>
        <div className="run-actions">
          {actions.map(([action, label, variant]) => (
            <TouchButton key={action} variant={variant} busy={pendingCommand === action}
              disabled={blockedReasons[action] !== null} onClick={() => command(action)}>
              {label}
            </TouchButton>
          ))}
        </div>
        <div className="speed-settings">
          <label htmlFor={speedId}>{messages.targetSpeedPercent}</label>
          <div className="speed-input">
            <TouchButton aria-label={messages.decreaseSpeed} disabled={!editableSpeed || Number(speed) <= 1}
              onClick={() => setSpeed(String(Math.max(1, Number(speed) - 1)))}>−</TouchButton>
            <input id={speedId} type="text" inputMode="numeric" pattern="[0-9]{1,3}"
              value={speed} disabled={!editableSpeed} aria-invalid={speedError}
              onChange={(event) => {
                const value = event.currentTarget.value
                if (/^\d{0,3}$/.test(value)) setSpeed(value)
              }} />
            <TouchButton aria-label={messages.increaseSpeed} disabled={!editableSpeed || Number(speed) >= 100}
              onClick={() => setSpeed(String(Math.min(100, Number(speed) + 1)))}>＋</TouchButton>
          </div>
          <span>{messages.appliedSpeed} <strong>{appliedSpeed === null ? messages.unavailable : messages.percent(appliedSpeed)}</strong></span>
        </div>
        {(speedError || error || statusMessage) && (
          <p className="helper-text command-message" role={error || speedError ? 'alert' : 'status'}>
            {speedError ? messages.invalidRunSpeed : error ?? statusMessage}
          </p>
        )}
      </PanelSection>
      <span className="run-state" role="status" aria-label={indicatorDescription} title={indicatorDescription}>
        <i aria-hidden="true" /><span>{phaseName ?? runLabel}</span>
      </span>
    </div>
  )
}
