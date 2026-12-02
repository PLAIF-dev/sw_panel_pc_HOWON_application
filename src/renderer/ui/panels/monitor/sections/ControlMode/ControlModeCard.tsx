import { messages } from '../../../../../../shared/ko-KR'
import { PanelSection } from '../../../../components/PanelSection'
import { TouchButton } from '../../../../components/TouchButton'
import type { ControlMode } from '../../../../connection/panelApi'
import { CommandError } from '../../CommandError'

const modes = [
  { id: 'external', label: messages.externalMode },
  { id: 'manual', label: messages.manualMode },
] as const

export function ControlModeCard({ mode, unavailableReason, error, onChange }: {
  mode: ControlMode | null
  unavailableReason: string | null
  error: string | null
  onChange: (mode: ControlMode) => void
}) {
  return (
    <PanelSection className="mode-panel" title={messages.controlMode} titleLevel={1}
      overlay={unavailableReason ?? undefined}>
      <div className="mode-switch" role="group" aria-label={messages.controlMode}>
        {modes.map(({ id, label }) => (
          <TouchButton key={id} disabled={unavailableReason !== null || mode === id}
            className="mode-button" selected={mode === id} onClick={() => onChange(id)}>
            {label}
          </TouchButton>
        ))}
      </div>
      {!unavailableReason && error && <CommandError message={error} />}
    </PanelSection>
  )
}
