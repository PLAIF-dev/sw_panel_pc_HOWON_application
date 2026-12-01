import { messages } from '../../../shared/ko-KR'
import type { ComponentPropsWithoutRef } from 'react'

type TouchButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: 'primary' | 'danger-outline'
  selected?: boolean
  busy?: boolean
}

export function TouchButton({
  type = 'button',
  className = '',
  variant,
  selected,
  busy = false,
  disabled,
  children,
  ...props
}: TouchButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={`touch-button ${variant ?? ''} ${className}${selected ? ' selected' : ''}`}
      disabled={disabled || busy}
      aria-pressed={selected}
      aria-busy={busy || undefined}
    >
      {busy && <span aria-hidden="true" className="touch-spinner" />}
      {children}
    </button>
  )
}

export function BooleanToggle({
  value,
  disabled,
  busy,
  label,
  onChange,
}: {
  value: boolean
  disabled?: boolean
  busy?: boolean
  label: string
  onChange: (value: boolean) => void
}) {
  return (
    <div className="toggle-group" role="group" aria-label={label}>
      <TouchButton selected={value} disabled={disabled} busy={busy} onClick={() => onChange(true)}>{messages.on}</TouchButton>
      <TouchButton selected={!value} disabled={disabled} busy={busy} onClick={() => onChange(false)}>{messages.off}</TouchButton>
    </div>
  )
}
