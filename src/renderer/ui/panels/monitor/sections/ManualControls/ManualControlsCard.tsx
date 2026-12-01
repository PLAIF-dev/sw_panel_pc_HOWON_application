import { messages } from '../../../../../../shared/ko-KR'
import { PanelCard, PanelSection } from '../../../../components/PanelSection'
import { TouchButton } from '../../../../components/TouchButton'

export function ManualControlsCard({ reason }: { reason: string }) {
  return (
    <PanelSection className="manual-panel" title={messages.manualControls} overlay={reason}>
      <div className="guided-control">
        <b>{messages.handGuiding}</b>
        <TouchButton disabled>{messages.enableHandGuiding}<span className="arrow">→</span></TouchButton>
      </div>
      <div className="magnet-grid">
        {[messages.leftMagnet, messages.rightMagnet].map((arm) => (
          <PanelCard className="magnet-card" key={arm}>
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
