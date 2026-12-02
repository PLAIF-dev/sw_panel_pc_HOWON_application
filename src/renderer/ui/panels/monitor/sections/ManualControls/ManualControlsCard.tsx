import { messages } from '../../../../../../shared/ko-KR'
import { PanelCard, PanelSection } from '../../../../components/PanelSection'
import type { RobotControlState } from '../../../../serverConnection'
import { TouchButton } from '../../../../components/TouchButton'

export function ManualControlsCard({ handGuide, reason, pending, error, onToggle }: {
  handGuide: RobotControlState
  reason: string | null
  pending: boolean
  error: string | null
  onToggle: () => void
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
        {[messages.leftMagnet, messages.rightMagnet].map((arm) => (
          <PanelCard className="magnet-card" key={arm} title={messages.manualControlsPending}>
            <b>{arm}</b>
            <div role="group" aria-label={arm}>
              <TouchButton disabled>{messages.on}</TouchButton>
              <TouchButton disabled>{messages.off}</TouchButton>
            </div>
          </PanelCard>
        ))}
      </div>
    </PanelSection>
  )
}
