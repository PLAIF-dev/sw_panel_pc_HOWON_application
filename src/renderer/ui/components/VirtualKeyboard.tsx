import { messages } from '../../../shared/ko-KR'
import { useState } from 'react'
import { acceptsDraft, type KeyboardInput, validateInput } from './keyboardInput'
import { TouchButton } from './TouchButton'

type KeyboardProps = {
  title: string
  editor?: {
    input: KeyboardInput
    initialValue: string
    validate?: (value: string) => string | null
    onCommit: (value: string) => void
  }
}

const keys = [...'789456123', '±', '0', '.']

export function VirtualKeyboard({ title, editor }: KeyboardProps) {
  const [draft, setDraft] = useState(editor?.initialValue ?? '')
  const [error, setError] = useState<string | null>(null)

  function update(value: string) {
    if (editor && acceptsDraft(editor.input, value)) {
      setDraft(value)
      setError(null)
    }
  }

  return (
    <form className="virtual-keyboard" onSubmit={(event) => {
      event.preventDefault()
      if (!editor) return
      const validationError = validateInput(editor.input, draft) ?? editor.validate?.(draft) ?? null
      setError(validationError)
      if (!validationError) editor.onCommit(draft)
    }}>
      <fieldset disabled={!editor}>
        <label className="keypad-label">
          <span className="keypad-variable-name" title={title}>{title}</span>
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
            const unavailable = key === '.' && editor?.input.kind !== 'decimal'
            return (
              <button className="key-button" type="button" key={key}
                aria-disabled={unavailable || undefined} tabIndex={unavailable ? -1 : undefined}
                onPointerDown={event => { if (unavailable) event.preventDefault() }}
                onClick={() => {
                  if (unavailable) return
                  if (key === '±') update(draft.startsWith('-') ? draft.slice(1) : `-${draft}`)
                  else update(draft + key)
                }}>{key}</button>
            )
          })}
        </div>
        {error && <p className="keypad-error" role="alert">{error}</p>}
        <div className="keypad-bottom">
          <TouchButton onClick={() => update('')}>{messages.clear}</TouchButton>
          <TouchButton type="submit" variant="primary">{messages.inputDone}</TouchButton>
        </div>
      </fieldset>
    </form>
  )
}
