import { messages } from '../../../shared/ko-KR'
import { PanelInput } from '../components/PanelInput'
import { BooleanToggle, TouchButton } from '../components/TouchButton'
import type { ParameterMetadata } from '../connection/fieldSignals'
import type { ParameterValue, RuntimeParameter } from '../connection/panelApi'
import { numericDraft, parameterDisplay, parameterInput, parameterTypeLabel, parameterRangeLabel, validateParameter } from './parameterValue'

type ParameterRowProps = {
  parameter: RuntimeParameter
  meta?: ParameterMetadata
  draft?: ParameterValue
  failure?: string
  editable: boolean
  editing: boolean
  onChange: (value: ParameterValue) => void
  onEdit: (editing: boolean) => void
}

export function ParameterRow({ parameter, meta, draft, failure, editable, editing, onChange, onEdit }: ParameterRowProps) {
  const { kind, name } = parameter
  const value = draft ?? parameter.value
  const changed = draft !== undefined && value !== parameter.value
  const issue = failure ?? (changed ? validateParameter(draft, meta) : null)
  const bool = kind === 'bool' && parameter.writable
  const keyboard = parameterInput(parameter)
  const stepper = keyboard?.kind === 'int64'
  const integer = stepper && /^-?\d+$/.test(String(value)) ? BigInt(String(value)) : null
  const decrement = integer === null || integer <= -9223372036854775808n ? null : numericDraft(kind, String(integer - 1n))
  const increment = integer === null || integer >= 9223372036854775807n ? null : numericDraft(kind, String(integer + 1n))
  return (
    <div className="parameter-row">
      <strong title={name}>{name}</strong><span className="type-label parameter-cell-centered">{parameterTypeLabel(kind)}</span>
      <span className="parameter-current parameter-cell-centered">{parameterDisplay(parameter.value)}</span>
      <div className="parameter-entry parameter-cell-centered">
        {bool ? (
          <BooleanToggle value={value === true} label={name} disabled={!editable}
            onChange={(enabled) => { onChange(enabled); onEdit(false) }} />
        ) : keyboard ? (
          <div className={stepper ? 'stepper' : undefined}>
            {stepper && <TouchButton aria-label={messages.decreaseParameter(name)} disabled={!editable || decrement === null || !!validateParameter(decrement, meta)}
              onClick={() => { if (decrement !== null) onChange(decrement); onEdit(false) }}>−</TouchButton>}
            <PanelInput label={name} value={parameterDisplay(value)} disabled={!editable}
              className="value-field"
              expanded={editing} onEdit={() => onEdit(true)} />
            {stepper && <TouchButton aria-label={messages.increaseParameter(name)} disabled={!editable || increment === null || !!validateParameter(increment, meta)}
              onClick={() => { if (increment !== null) onChange(increment); onEdit(false) }}>＋</TouchButton>}
          </div>
        ) : <span className="type-label">—</span>}
      </div>
      <span className="parameter-cell-centered">{meta?.unit ?? '—'}</span>
      <span className="parameter-range parameter-cell-centered">{parameterRangeLabel(kind)}</span>
      <span className={issue ? 'parameter-error' : changed ? 'change-state changed' : 'change-state'}>
        {issue ?? (changed ? messages.changed : bool || keyboard ? messages.unchanged : messages.readOnly)}
      </span>
    </div>
  )
}
