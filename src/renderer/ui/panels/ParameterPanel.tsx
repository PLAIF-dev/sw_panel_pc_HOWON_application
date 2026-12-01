import { messages } from '../../../shared/ko-KR'
import { fieldMapping, recipeMapping, type ParameterMetadata } from '../connection/fieldSignals'
import { useEffect, useRef, useState } from 'react'
import { PanelInput } from '../components/PanelInput'
import { PanelSection } from '../components/PanelSection'
import { BooleanToggle, TouchButton } from '../components/TouchButton'
import { VirtualKeyboard } from '../components/VirtualKeyboard'
import { connectionError, HttpResponseError, type ParameterValue, type Recipe, type RuntimeParameter } from '../connection/panelApi'
import type { PanelSession } from '../connection/panelSession'
import { PanelGrid } from '../layout/PanelGrid'
import { keyboardValue, numericDraft, parameterDisplay, parameterInput, parameterLabels, parameterRange, validateParameter } from './parameterValue'

type ParameterPanelProps = {
  connected: boolean
  mapping: typeof fieldMapping
  canWrite: boolean
  selectedRecipe: Recipe | null
  readParameters: PanelSession['readParameters']
  saveParameters: PanelSession['saveParameters']
}

type LoadState =
  | { kind: 'loading' | 'idle' }
  | { kind: 'loaded'; parameters: RuntimeParameter[] }
  | { kind: 'error'; message: string }

function loadError(error: unknown): LoadState {
  if (error instanceof HttpResponseError && error.status === 404) return { kind: 'idle' }
  return { kind: 'error', message: connectionError(error) }
}

export function ParameterPanel({ connected, mapping, canWrite, selectedRecipe, readParameters, saveParameters }: ParameterPanelProps) {
  const recipeId = selectedRecipe?.recipeId
  const metadata = recipeId ? recipeMapping(mapping, recipeId)?.parameters : undefined
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })
  const [drafts, setDrafts] = useState(new Map<string, ParameterValue>())
  const [failures, setFailures] = useState(new Map<string, string>())
  const [editing, setEditing] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ error: boolean; message: string } | null>(null)
  const lifetime = useRef<AbortController | null>(null)
  const applying = useRef(false)

  useEffect(() => {
    if (!connected || !recipeId) return
    const controller = new AbortController()
    lifetime.current = controller
    void readParameters(recipeId, controller.signal).then(
      (parameters) => { if (!controller.signal.aborted) setLoad({ kind: 'loaded', parameters }) },
      (error: unknown) => { if (!controller.signal.aborted) setLoad(loadError(error)) },
    )
    return () => {
      controller.abort()
      lifetime.current = null
    }
  }, [connected, recipeId, readParameters, reload])

  const parameters = load.kind === 'loaded' ? load.parameters : []
  const editable = connected && canWrite && load.kind === 'loaded' && !saving
  const changes = parameters.flatMap((parameter) => {
    const draft = drafts.get(parameter.id)
    const supportsEdit = parameter.writable && (parameter.kind === 'bool' || parameterInput(parameter))
    return supportsEdit && draft !== undefined && draft !== parameter.value ? [{ id: parameter.id, value: draft }] : []
  })
  const edited = parameters.find((parameter) => parameter.id === editing)
  const input = edited && parameterInput(edited)

  function getMetadata(parameter: RuntimeParameter): ParameterMetadata | undefined {
    return metadata && Object.hasOwn(metadata, parameter.id) ? metadata[parameter.id] : undefined
  }

  const hasInvalidChanges = parameters.some((parameter) => {
    const draft = drafts.get(parameter.id)
    return draft !== undefined && !!validateParameter(draft, getMetadata(parameter))
  })

  function update(parameter: RuntimeParameter, value: ParameterValue) {
    if (!editable) return
    setDrafts((previous) => new Map(previous).set(parameter.id, value))
    setFailures((previous) => {
      const next = new Map(previous)
      next.delete(parameter.id)
      return next
    })
    setNotice(null)
  }

  async function apply() {
    const signal = lifetime.current?.signal
    if (!recipeId || !editable || !signal || signal.aborted || applying.current || changes.length === 0 || hasInvalidChanges) return
    applying.current = true
    setSaving(true)
    setEditing(null)
    setNotice(null)
    try {
      const results = await saveParameters(recipeId, changes)
      if (signal.aborted) return
      const rejected = new Map<string, string>()
      const remaining = new Map<string, ParameterValue>()
      results.forEach((result, index) => {
        const { id, value } = changes[index]
        if (result.status === 'rejected') {
          rejected.set(id, connectionError(result.reason))
          remaining.set(id, value)
        }
      })
      const savedCount = changes.length - rejected.size
      setFailures(new Map(rejected))
      setDrafts(new Map(remaining))
      try {
        const latest = await readParameters(recipeId, signal)
        if (signal.aborted) return
        // A timed-out write may have reached the server. Keep only edits that still differ.
        for (const parameter of latest) {
          if (remaining.has(parameter.id) && remaining.get(parameter.id) === parameter.value) {
            remaining.delete(parameter.id)
            rejected.delete(parameter.id)
          }
        }
        setDrafts(new Map(remaining))
        setFailures(new Map(rejected))
        setLoad({ kind: 'loaded', parameters: latest })
        setNotice(rejected.size
          ? { error: true, message: messages.someParametersFailed(changes.length - rejected.size, rejected.size) }
          : { error: false, message: messages.parametersConfirmed })
      } catch (error) {
        if (signal.aborted) return
        setLoad(loadError(error))
        setNotice({ error: true, message: messages.parameterRefreshFailed(savedCount, rejected.size) })
      }
    } catch (error) {
      if (!signal.aborted) setNotice({ error: true, message: connectionError(error) })
    } finally {
      applying.current = false
      if (!signal.aborted) setSaving(false)
    }
  }

  return (
    <PanelGrid panel="parameters" blocks={{
      'parameter-editor': (
        <PanelSection className="parameter-panel" title={messages.runtimeParameters} titleLevel={1}
          titleAccessory={selectedRecipe && <span className="recipe-tag">{selectedRecipe.name}</span>}
          description={messages.parameterInstructions}>
          {!connected && <p className="empty-note">{messages.checkApiInSettings}</p>}
          {connected && !recipeId && <p className="empty-note">{messages.selectRecipeInMonitor}</p>}
          {connected && recipeId && load.kind === 'loading' && <p className="empty-note" role="status">{messages.loadingParameters}</p>}
          {connected && recipeId && load.kind === 'idle' && <p className="empty-note">{messages.parametersRequireRun}</p>}
          {connected && recipeId && load.kind === 'error' && <p className="empty-note" role="alert">{load.message}</p>}
          {load.kind === 'loaded' && parameters.length === 0 && <p className="empty-note">{messages.emptyParameters}</p>}
          {parameters.length > 0 && <div className="parameter-table" aria-busy={saving} inert={saving}>
            <div className="parameter-head"><span>{messages.parameterName}</span><span>{messages.parameterType}</span><span>{messages.currentValue}</span>
              <span>{messages.editedValue}</span><span>{messages.unit}</span><span>{messages.allowedRange}</span><span>{messages.parameterStatus}</span></div>
            {parameters.map((parameter) => {
              const { id, kind, name } = parameter
              const value = drafts.get(id) ?? parameter.value
              const changed = drafts.has(id) && value !== parameter.value
              const meta = getMetadata(parameter)
              const failure = failures.get(id) ?? (changed ? validateParameter(value as ParameterValue, meta) : null)
              const bool = kind === 'bool' && parameter.writable
              const keyboard = parameterInput(parameter)
              const stepper = keyboard?.kind === 'int64'
              const integer = stepper && /^-?\d+$/.test(String(value)) ? BigInt(String(value)) : null
              const decrement = integer === null || integer <= -9223372036854775808n ? null : numericDraft(kind, String(integer - 1n))
              const increment = integer === null || integer >= 9223372036854775807n ? null : numericDraft(kind, String(integer + 1n))
              return (
                <div className="parameter-row" key={id}>
                  <strong>{name}</strong><span className="type-label">{parameterLabels[kind] ?? kind}</span>
                  <span className="parameter-current">{parameterDisplay(parameter.value)}</span>
                  <div className="parameter-entry">
                    {bool ? (
                      <BooleanToggle value={value === true} label={name} disabled={!editable} onChange={(next) => update(parameter, next)} />
                    ) : keyboard ? (
                      <div className={stepper ? 'stepper' : undefined}>
                        {stepper && <TouchButton aria-label={messages.decreaseParameter(name)} disabled={!editable || decrement === null || !!validateParameter(decrement, meta)}
                          onClick={() => { if (decrement !== null) update(parameter, decrement); setEditing(null) }}>−</TouchButton>}
                        <PanelInput label={name} value={parameterDisplay(value)} disabled={!editable}
                          className={`value-field${kind === 'float' ? ' decimal' : ''}${editing === id ? ' focus' : ''}`}
                          expanded={editing === id} onEdit={() => setEditing(id)} />
                        {stepper && <TouchButton aria-label={messages.increaseParameter(name)} disabled={!editable || increment === null || !!validateParameter(increment, meta)}
                          onClick={() => { if (increment !== null) update(parameter, increment); setEditing(null) }}>＋</TouchButton>}
                      </div>
                    ) : <span className="type-label">—</span>}
                  </div>
                  <span>{meta?.unit ?? '—'}</span>
                  <span>{parameterRange(meta)}</span>
                  <span className={failure ? 'parameter-error' : changed ? 'change-state changed' : 'change-state'}>
                    {failure ?? (changed ? messages.changed : bool || keyboard ? messages.unchanged : messages.readOnly)}
                  </span>
                </div>
              )
            })}
          </div>}
          {notice && <p className={notice.error ? 'parameter-error' : 'parameter-notice'} role={notice.error ? 'alert' : 'status'}>{notice.message}</p>}
          <div className="parameter-footer">
            <span>{messages.pendingChanges} <b>{messages.itemCount(changes.length)}</b>{connected && !canWrite && <small>{messages.waitingForAccessSlot}</small>}</span>
            <div>
              <TouchButton disabled={!connected || !recipeId || saving || load.kind === 'loading'}
                onClick={() => { setEditing(null); setLoad({ kind: 'loading' }); setReload((value) => value + 1) }}>{messages.reloadParameters}</TouchButton>
              <TouchButton disabled={drafts.size === 0 || saving}
                onClick={() => { setDrafts(new Map()); setFailures(new Map()); setEditing(null); setNotice(null) }}>{messages.cancel}</TouchButton>
              <TouchButton variant="primary" disabled={!editable || changes.length === 0 || hasInvalidChanges} busy={saving}
                onClick={() => { void apply() }}>{saving ? messages.applying : messages.apply}</TouchButton>
            </div>
          </div>
        </PanelSection>
      ),
      'parameter-keypad': (
        <PanelSection as="aside" className="keypad-panel" title={messages.numericKeypad}>
          {editable && edited && input ? (
            <VirtualKeyboard key={edited.id} title={edited.name} input={input}
              initialValue={keyboardValue(drafts.get(edited.id) ?? edited.value)}
              validate={(value) => validateParameter(numericDraft(edited.kind, value), getMetadata(edited))}
              onCommit={(value) => { update(edited, numericDraft(edited.kind, value)); setEditing(null) }}
              onCancel={() => setEditing(null)} />
          ) : <p className="empty-note">{saving ? messages.awaitingServer : messages.selectNumericParameter}</p>}
        </PanelSection>
      ),
    }} />
  )
}
