import { useEffect, useRef, useState } from 'react'
import { acceptsDraft, type KeyboardInput, validateInput } from './keyboardInput'
import { TouchButton } from './TouchButton'

type KeyboardProps = {
  title: string
  input: KeyboardInput
  initialValue: string
  submitLabel?: string
  onCommit: (value: string) => void
  onCancel: () => void
}

const digits = '789456123'.split('')
const textKeys = '1234567890qwertyuiopasdfghjklzxcvbnm-_.'.split('')

export function VirtualKeyboard({ title, input, initialValue, submitLabel = '입력 완료', onCommit, onCancel }: KeyboardProps) {
  const [draft, setDraft] = useState(initialValue)
  const [error, setError] = useState<string | null>(null)
  const [uppercase, setUppercase] = useState(false)
  const numeric = input.kind !== 'text'
  const canSign = input.kind === 'integer' || input.kind === 'int64' || input.kind === 'decimal'
  const canDot = input.kind === 'ip' || input.kind === 'decimal'
  const keys = numeric ? [...digits, ...(canSign ? ['±'] : []), '0', ...(canDot ? ['.'] : [])] : textKeys

  function update(value: string) {
    if (acceptsDraft(input, value)) {
      setDraft(value)
      setError(null)
    }
  }

  return (
    <form className="virtual-keyboard" onSubmit={(event) => {
      event.preventDefault()
      const validationError = validateInput(input, draft)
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
      <div className={numeric ? 'keypad-grid' : 'keypad-grid text-keys'}>
        {keys.map((key) => {
          const displayed = uppercase ? key.toUpperCase() : key
          return (
            <button className="key-button" type="button" key={key} onClick={() => {
              if (key === '±') update(draft.startsWith('-') ? draft.slice(1) : `-${draft}`)
              else update(draft + displayed)
            }}>{displayed}</button>
          )
        })}
        {!numeric && <button className="key-button" type="button" aria-pressed={uppercase} onClick={() => setUppercase(!uppercase)}>⇧</button>}
        {!numeric && <button className="key-button space-key" type="button" onClick={() => update(draft + ' ')}>스페이스</button>}
        <button className="key-button" type="button" aria-label="한 글자 지우기" onClick={() => update(draft.slice(0, -1))}>⌫</button>
      </div>
      {error && <p className="keypad-error" role="alert">{error}</p>}
      <div className="keypad-bottom">
        <TouchButton onClick={() => update('')}>지우기</TouchButton>
        <TouchButton onClick={onCancel}>취소</TouchButton>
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
