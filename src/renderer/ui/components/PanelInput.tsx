import { messages } from '../../../shared/ko-KR'
export function PanelInput({
  id, label, value, placeholder, className = 'server-input', expanded, disabled, onEdit,
}: {
  id?: string
  label: string
  value: string
  placeholder?: string
  className?: string
  expanded?: boolean
  disabled?: boolean
  onEdit: () => void
}) {
  return (
    <button
      id={id}
      type="button"
      className={className}
      aria-label={`${label} · ${value || messages.noValue}`}
      aria-expanded={expanded}
      disabled={disabled}
      onClick={onEdit}
    >
      {value || placeholder}
      {className === 'server-input' && <span aria-hidden="true">⌨</span>}
    </button>
  )
}
