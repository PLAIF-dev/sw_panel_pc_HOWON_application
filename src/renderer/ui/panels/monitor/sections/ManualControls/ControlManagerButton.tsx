import { LoaderCircle } from 'lucide-react'
import { messages } from '../../../../../../shared/ko-KR'
import { TouchButton } from '../../../../components/TouchButton'

export function ControlManagerButton({ enabled, reason, pending, error, onChange }: {
  enabled: boolean | null
  reason: string | null
  pending: boolean
  error: string | null
  onChange: (enabled: boolean) => void
}) {
  return (
    <>
      <TouchButton busy={pending} disabled={enabled === null || reason !== null}
        title={reason ?? undefined} onClick={() => onChange(!enabled)}>
        {enabled ? messages.deactivateRobot : messages.activateRobot}
        {pending && <LoaderCircle className="button-spinner" size={22} aria-hidden="true" />}
      </TouchButton>
      {error && <p className="helper-text control-manager-error" role="alert">{error}</p>}
    </>
  )
}
