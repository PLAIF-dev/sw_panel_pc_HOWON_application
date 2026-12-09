import { messages } from '../../../../../../shared/ko-KR'
import { useId, useState, type CSSProperties } from 'react'
import { PanelSection } from '../../../../components/PanelSection'
import { TouchButton } from '../../../../components/TouchButton'
import type { RecipeCommand } from '../../../../connection/panelApi'
import type { RecipeRunDisplay } from '../../../../serverConnection'
import { CommandError } from '../../CommandError'
import { recipeExecutionActions, recipeExecutionCommands } from '../../recipeExecutionActions'

type RecipeExecutionCardProps = {
  selectedId?: string
  runLabel: string
  runState?: RecipeRunDisplay
  phaseName?: string
  blockedReasons: Record<RecipeCommand, string | null>
  pendingCommand: RecipeCommand | null
  appliedSpeed: number | null
  resumeSpeed: number | null
  speedChangePending: boolean
  error: string | null
  onApplySpeed: (recipeId: string, speed: number) => Promise<void>
  onCommand: (action: RecipeCommand, recipeId: string, resumeSpeed?: number) => void
}

const minSpeedPercent = 1
const maxSpeedPercent = 100
const formatSpeed = (speed: number | null) => speed === null ? '—' : `${Number((speed * 100).toFixed(2))}%`

export function RecipeExecutionCard({
  selectedId, runLabel, runState, phaseName, blockedReasons, pendingCommand,
  appliedSpeed, resumeSpeed, speedChangePending, error, onApplySpeed, onCommand,
}: RecipeExecutionCardProps) {
  const speedId = useId()
  const [draft, setDraft] = useState<number | null>(null)
  const [confirmedResumeSpeed, setConfirmedResumeSpeed] = useState<number | null>(null)
  const [speedError, setSpeedError] = useState<string | null>(null)
  const editingResume = runState === 'paused'
  const [wasEditingResume, setWasEditingResume] = useState(editingResume)
  if (wasEditingResume !== editingResume) {
    setWasEditingResume(editingResume)
    setDraft(null)
    setConfirmedResumeSpeed(null)
    setSpeedError(null)
  }
  const editableSpeed = blockedReasons[editingResume ? 'resume' : 'run'] === null
  const baseSpeed = editingResume ? confirmedResumeSpeed ?? resumeSpeed : appliedSpeed
  const selectedSpeed = draft ?? baseSpeed
  const unappliedSpeed = draft !== null && (draft !== baseSpeed || speedError !== null)
  const selectedPercent = Number(((selectedSpeed ?? 0) * 100).toFixed(10))
  const rangePercent = Math.min(maxSpeedPercent, Math.max(minSpeedPercent, Math.round(selectedPercent)))
  const previousPercent = Math.min(maxSpeedPercent, Math.ceil(selectedPercent) - 1)
  const nextPercent = Math.max(minSpeedPercent, Math.floor(selectedPercent) + 1)
  const speedApplyLabel = speedChangePending ? messages.speedApplying
    : !editingResume ? messages.speedApply
    : confirmedResumeSpeed !== null && !unappliedSpeed ? messages.resumeSpeedDescription : messages.resumeSpeedApply
  const allBlocked = Object.values(blockedReasons).every((reason) => reason !== null)
  const overlay = allBlocked && !pendingCommand && !speedChangePending
    ? blockedReasons.run ?? messages.executionLocked : undefined

  function command(action: RecipeCommand) {
    if (!selectedId || blockedReasons[action]) return
    if ((action === 'run' || action === 'resume') && unappliedSpeed) return
    onCommand(action, selectedId, action === 'resume' ? confirmedResumeSpeed ?? undefined : undefined)
  }

  function selectPercent(percent: number) {
    if (!editableSpeed) return
    setDraft(percent / 100)
    setSpeedError(null)
  }

  async function applySpeed() {
    if (!selectedId || draft === null || !editableSpeed || !unappliedSpeed) return
    setSpeedError(null)
    try {
      if (editingResume) setConfirmedResumeSpeed(draft)
      else await onApplySpeed(selectedId, draft)
      setDraft(null)
    } catch (failure) {
      setSpeedError(failure instanceof Error ? failure.message : messages.speedWriteFailed)
    }
  }

  const indicatorDescription = phaseName ? messages.runPhaseStatus(runLabel, phaseName) : runLabel

  return (
    <div className="execution-area">
      <PanelSection className="execution-panel" title={messages.executionControls} overlay={overlay}>
        <div className="run-actions">
          {recipeExecutionCommands.map((action) => {
            const { icon: Icon, label, variant } = recipeExecutionActions[action]
            return (
              <TouchButton key={action} variant={variant} busy={pendingCommand === action}
                disabled={blockedReasons[action] !== null || ((action === 'run' || action === 'resume') && unappliedSpeed)}
                onClick={() => command(action)}>
                <Icon size={24} aria-hidden="true" />{label}
              </TouchButton>
            )
          })}
        </div>
        <div className="speed-settings">
          <div className="speed-heading">
            <div className="speed-details">
              <h3>{messages.speedSettings}</h3>
              {appliedSpeed !== null && appliedSpeed !== selectedSpeed && (
                <div className="speed-current"><span>{messages.speedCurrent}</span><strong>{formatSpeed(appliedSpeed)}</strong></div>
              )}
            </div>
            <output htmlFor={speedId} aria-label={messages.speedSelected}>{formatSpeed(selectedSpeed)}</output>
          </div>
          <div className="speed-adjustments">
            <TouchButton aria-label={messages.speedDecrease} disabled={!editableSpeed || previousPercent < minSpeedPercent}
              onClick={() => selectPercent(previousPercent)}>−</TouchButton>
            <div className="speed-range">
              <input id={speedId} type="range" min={minSpeedPercent} max={maxSpeedPercent} step={1} value={rangePercent}
                aria-label={messages.speedSelected} aria-valuetext={`${rangePercent}%`}
                style={{ '--speed-progress': `${(rangePercent - minSpeedPercent) / (maxSpeedPercent - minSpeedPercent) * 100}%` } as CSSProperties}
                disabled={!editableSpeed} onChange={(event) => selectPercent(event.currentTarget.valueAsNumber)}
                onPointerUp={(event) => selectPercent(event.currentTarget.valueAsNumber)} />
            </div>
            <TouchButton aria-label={messages.speedIncrease} disabled={!editableSpeed || nextPercent > maxSpeedPercent}
              onClick={() => selectPercent(nextPercent)}>+</TouchButton>
          </div>
          <TouchButton className="speed-apply" variant="primary" busy={speedChangePending}
            disabled={!editableSpeed || !unappliedSpeed} onClick={() => { void applySpeed() }}>
            {speedApplyLabel}
          </TouchButton>
          {speedError && <CommandError message={speedError} />}
        </div>
        {error && <CommandError message={error} />}
      </PanelSection>
      <span className="run-state" data-status={runState} role="status" aria-label={indicatorDescription} title={indicatorDescription}>
        <i aria-hidden="true" /><span>{phaseName ?? runLabel}</span>
      </span>
    </div>
  )
}
