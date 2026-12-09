import type { ReactNode } from 'react'
import { messages } from '../../../../../../shared/ko-KR'
import { PanelCard, PanelSection } from '../../../../components/PanelSection'
import type { RobotControlState } from '../../../../serverConnection'
import type { MagnetOutputs, RobotArm } from '../../../../connection/magnetFeedback'
import { TouchButton } from '../../../../components/TouchButton'

const magnetArms = [['left', messages.leftMagnet], ['right', messages.rightMagnet]] as const

export function ManualControlsCard({
  overlay, controlManagerButton,
  handGuide, reason, pending, error, onToggle,
  magnetConnected, magnetOutputs, magnetPending, magnetReason, onSetMagnet,
}: {
  overlay?: string
  controlManagerButton: ReactNode
  handGuide: RobotControlState
  reason: string | null
  pending: boolean
  error: string | null
  onToggle: () => void
  magnetConnected: boolean
  magnetOutputs: MagnetOutputs
  magnetPending: ReadonlySet<RobotArm>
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
    <PanelSection
      className="manual-panel"
      title={messages.manualControls}
      overlay={overlay}
      titleAccessory={!overlay && (
        <span className="manual-availability" data-available={magnetReason === null} role="status">
          {magnetReason ?? messages.manualControlsAvailable}
        </span>
      )}
    >
      <div className="manual-robot-actions">
        {controlManagerButton}
        <TouchButton className="hand-guide-button" busy={pending} disabled={reason !== null} selected={enabled}
          title={error ?? reason ?? status} onClick={onToggle}>
          {enabled || mixed ? messages.disableHandGuiding : messages.enableHandGuiding}
        </TouchButton>
      </div>
      <span className="hand-guide-message" role={error ? 'alert' : 'status'}>{error ?? reason ?? status}</span>
      <div className="magnet-grid">
        {magnetArms.map(([arm, label]) => {
          const output = magnetOutputs[arm]
          const state = !magnetConnected ? 'unknown' : output ? 'on' : 'off'
          const magnetStatus = !magnetConnected ? messages.magnetStatusUnknown
            : output ? messages.magnetOn : messages.magnetOff
          const busy = magnetPending.has(arm)
          return (
            <PanelCard className="magnet-card" key={arm}>
              <div className="magnet-card-heading">
                <b>{label}</b>
                <small className="magnet-status" data-state={state} role="status">{magnetStatus}</small>
              </div>
              <div className="magnet-actions" role="group" aria-label={label} aria-busy={busy || undefined}>
                <TouchButton busy={busy} disabled={magnetReason !== null || output}
                  onClick={() => onSetMagnet(arm, true)}>{messages.on}</TouchButton>
                <TouchButton busy={busy} disabled={magnetReason !== null || !output}
                  onClick={() => onSetMagnet(arm, false)}>{messages.off}</TouchButton>
              </div>
            </PanelCard>
          )
        })}
      </div>
    </PanelSection>
  )
}
