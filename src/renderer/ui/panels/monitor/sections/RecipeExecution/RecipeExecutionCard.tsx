import { messages } from '../../../../../../shared/ko-KR'
import { useId, useState } from 'react'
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

const speedSteps = [1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]
const formatSpeed = (speed: number | null) => speed === null ? '—' : `${Number((speed * 100).toFixed(2))}%`
const closestSpeedStep = (speed: number) => speedSteps.reduce((closest, step, index) =>
  Math.abs(step / 100 - speed) < Math.abs(speedSteps[closest] / 100 - speed) ? index : closest, 0)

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
  const stepIndex = closestSpeedStep(selectedSpeed ?? 0)
  const previousStep = speedSteps.findIndex((step) => step / 100 >= (selectedSpeed ?? 0)) - 1
  const nextStep = speedSteps.findIndex((step) => step / 100 > (selectedSpeed ?? 0))
  const speedNotice = speedChangePending ? messages.speedApplying
    : unappliedSpeed ? messages.speedUnapplied
    : confirmedResumeSpeed !== null ? messages.resumeSpeedDescription : ''
  const allBlocked = Object.values(blockedReasons).every((reason) => reason !== null)
  const overlay = allBlocked && !pendingCommand && !speedChangePending
    ? blockedReasons.run ?? messages.executionLocked : undefined

  function command(action: RecipeCommand) {
    if (!selectedId || blockedReasons[action]) return
    if ((action === 'run' || action === 'resume') && unappliedSpeed) return
    onCommand(action, selectedId, action === 'resume' ? confirmedResumeSpeed ?? undefined : undefined)
  }

  function selectStep(index: number) {
    if (!editableSpeed) return
    setDraft(speedSteps[index] / 100)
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
            const { label, variant } = recipeExecutionActions[action]
            return (
              <TouchButton key={action} variant={variant} busy={pendingCommand === action}
                disabled={blockedReasons[action] !== null || ((action === 'run' || action === 'resume') && unappliedSpeed)}
                onClick={() => command(action)}>
                {label}
              </TouchButton>
            )
          })}
        </div>
        <div className="speed-settings">
          <div className="speed-heading">
            <div className="speed-details">
              <h3>{messages.speedSettings}</h3>
              <div className="speed-current"><span>{messages.speedCurrent}</span><strong>{formatSpeed(appliedSpeed)}</strong></div>
              <span className="speed-notice" role="status">{speedNotice}</span>
            </div>
            <output htmlFor={speedId} aria-label={messages.speedSelected}>{formatSpeed(selectedSpeed)}</output>
          </div>
          <div className="speed-adjustments">
            <TouchButton aria-label={messages.speedDecrease} disabled={!editableSpeed || previousStep < 0}
              onClick={() => selectStep(previousStep)}>−</TouchButton>
            <div className="speed-range">
              <input id={speedId} type="range" min={0} max={speedSteps.length - 1} step={1} value={stepIndex}
                list={`${speedId}-steps`} aria-label={messages.speedSelected} aria-valuetext={`${speedSteps[stepIndex]}%`}
                disabled={!editableSpeed} onChange={(event) => selectStep(event.currentTarget.valueAsNumber)}
                onPointerUp={(event) => selectStep(event.currentTarget.valueAsNumber)} />
              <datalist id={`${speedId}-steps`}>
                {speedSteps.map((speed, index) => <option key={speed} value={index} />)}
              </datalist>
              <div className="speed-range-labels" aria-hidden="true">
                <span>{speedSteps[0]}%</span><span>{speedSteps[speedSteps.length - 1]}%</span>
              </div>
            </div>
            <TouchButton aria-label={messages.speedIncrease} disabled={!editableSpeed || nextStep < 0}
              onClick={() => selectStep(nextStep)}>+</TouchButton>
          </div>
          <TouchButton className="speed-apply" variant="primary" busy={speedChangePending}
            disabled={!editableSpeed || !unappliedSpeed} onClick={() => { void applySpeed() }}>
            {messages.speedApply}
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
