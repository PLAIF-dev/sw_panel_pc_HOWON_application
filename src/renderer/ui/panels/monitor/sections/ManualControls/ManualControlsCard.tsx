import { messages } from '../../../../../../shared/ko-KR'
import { PanelCard, PanelSection } from '../../../../components/PanelSection'
import type { RobotControlState } from '../../../../serverConnection'
import type { MagnetFeedback, RobotArm } from '../../../../connection/magnetFeedback'
import { TouchButton } from '../../../../components/TouchButton'

const magnetArms = [['left', messages.leftMagnet], ['right', messages.rightMagnet]] as const

export function ManualControlsCard({
  handGuide, reason, pending, error, onToggle, magnetFeedback, magnetPending, magnetErrors, magnetReason, onSetMagnet,
}: {
  handGuide: RobotControlState
  reason: string | null
  pending: boolean
  error: string | null
  onToggle: () => void
  magnetFeedback: MagnetFeedback
  magnetPending: ReadonlySet<RobotArm>
  magnetErrors: Readonly<Partial<Record<RobotArm, string>>>
  magnetReason: string | null
  onSetMagnet: (arm: RobotArm, enabled: boolean) => void
}) {
  const { left, right } = handGuide
  const known = left !== null && right !== null
  const enabled = left === true && right === true
  const mixed = known && left !== right
  const status = pending ? messages.handGuidePending : !known ? messages.awaitingStatus
    : mixed ? messages.handGuideMixed : enabled ? messages.on : messages.off
  return (
    <PanelSection className="manual-panel" title={messages.manualControls}>
      <div className="guided-control">
        <b>{messages.handGuiding}</b>
        <TouchButton busy={pending} disabled={reason !== null} selected={enabled}
          title={error ?? reason ?? status} onClick={onToggle}>
          {enabled || mixed ? messages.disableHandGuiding : messages.enableHandGuiding}
        </TouchButton>
      </div>
      <span className="hand-guide-message" role={error ? 'alert' : 'status'}>{error ?? reason ?? status}</span>
      <div className="magnet-grid">
        {magnetArms.map(([arm, label]) => {
          const feedback = magnetFeedback[arm]
          const busy = magnetPending.has(arm)
          const error = magnetErrors[arm]
          const status = feedback === null ? messages.magnetStatusUnknown : feedback ? messages.magnetOn : messages.magnetOff
          const disabled = busy || magnetReason !== null
          return (
            <PanelCard className="magnet-card" key={arm} title={magnetReason ?? undefined} aria-busy={busy}>
              <div className="magnet-card-heading">
                <b>{label}</b>
                <small className="magnet-status" role="status">
                  {status}{busy && ` · ${messages.magnetPending}`}
                </small>
              </div>
              <div className="magnet-actions" role="group" aria-label={label}>
                <TouchButton disabled={disabled || feedback === true} selected={feedback === true}
                  onClick={() => onSetMagnet(arm, true)}>{messages.on}</TouchButton>
                <TouchButton disabled={disabled || feedback === false} selected={feedback === false}
                  onClick={() => onSetMagnet(arm, false)}>{messages.off}</TouchButton>
              </div>
              {error && <small className="magnet-status magnet-error" role="alert">{error}</small>}
            </PanelCard>
          )
        })}
      </div>
    </PanelSection>
  )
}
