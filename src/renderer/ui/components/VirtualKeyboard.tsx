import { messages } from '../../../shared/ko-KR'
import { useEffect, useRef, useState } from 'react'
import { acceptsDraft, type KeyboardInput, validateInput } from './keyboardInput'
import { TouchButton } from './TouchButton'

type KeyboardProps = {
  title: string
  input: KeyboardInput
  initialValue: string
  submitLabel?: string
  validate?: (value: string) => string | null
  onCommit: (value: string) => void
  onCancel: () => void
}

const digits = '789456123'.split('')

export function VirtualKeyboard({ title, input, initialValue, submitLabel = messages.inputDone, validate, onCommit, onCancel }: KeyboardProps) {
  const [draft, setDraft] = useState(initialValue)
  const [error, setError] = useState<string | null>(null)
  const keys = [...digits, '±', '0', ...(input.kind === 'decimal' ? ['.'] : [])]

  function update(value: string) {
    if (acceptsDraft(input, value)) {
      setDraft(value)
      setError(null)
    }
  }

  return (
    <form className="virtual-keyboard" onSubmit={(event) => {
      event.preventDefault()
      const validationError = validateInput(input, draft) ?? validate?.(draft) ?? null
      setError(validationError)
      if (!validationError) onCommit(draft)
    }}>
      <label className="keypad-label">
        <span>{title}</span>
        <input
          className="keypad-display"
          aria-invalid={error !== null}
          inputMode="none"
          value={draft}
          onChange={(event) => update(event.currentTarget.value)}
        />
      </label>
      <div className="keypad-grid">
        {keys.map((key) => {
          return (
            <button className="key-button" type="button" key={key} onClick={() => {
              if (key === '±') update(draft.startsWith('-') ? draft.slice(1) : `-${draft}`)
              else update(draft + key)
            }}>{key}</button>
          )
        })}
        <button className="key-button" type="button" aria-label={messages.deleteCharacter} onClick={() => update(draft.slice(0, -1))}>⌫</button>
      </div>
      {error && <p className="keypad-error" role="alert">{error}</p>}
      <div className="keypad-bottom">
        <TouchButton onClick={() => update('')}>{messages.clear}</TouchButton>
        <TouchButton onClick={onCancel}>{messages.cancel}</TouchButton>
        <TouchButton type="submit" variant="primary">{submitLabel}</TouchButton>
      </div>
    </form>
  )
}

export function KeyboardDialog(props: KeyboardProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    return () => element.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      className="floating-keyboard"
      aria-label={props.title}
      onCancel={(event) => { event.preventDefault(); props.onCancel() }}
      onClick={(event) => { if (event.target === event.currentTarget) props.onCancel() }}
    >
      <VirtualKeyboard {...props} />
    </dialog>
  )
}
