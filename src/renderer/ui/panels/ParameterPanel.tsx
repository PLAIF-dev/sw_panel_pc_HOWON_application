import { usePagination } from '../components/usePagination'
import { PageControls } from '../components/PageControls'
import { messages } from '../../../shared/ko-KR'
import { recipeMapping, type FieldMapping, type ParameterMetadata } from '../connection/fieldSignals'
import { useEffect, useRef, useState, type FocusEvent } from 'react'
import { PanelSection } from '../components/PanelSection'
import { TouchButton } from '../components/TouchButton'
import { VirtualKeyboard } from '../components/VirtualKeyboard'
import { connectionError, type ParameterScope, type ParameterValue, type Recipe, type RuntimeParameter } from '../connection/panelApi'
import type { PanelSession } from '../connection/panelSession'
import type { RuntimeParameterUpdate } from '../serverConnection'
import { PanelGrid } from '../layout/PanelGrid'
import { ParameterRow } from './ParameterRow'
import { keyboardValue, numericDraft, parameterInput, validateParameter } from './parameterValue'

type ParameterPanelProps = {
  connected: boolean
  mapping: FieldMapping
  scope: ParameterScope | null
  runtimeSubscribed: boolean
  runtimeParameterUpdates: ReadonlyMap<string, RuntimeParameterUpdate>
  canWrite: boolean
  selectedRecipe: Recipe | null
  readParameters: PanelSession['readParameters']
  saveParameters: PanelSession['saveParameters']
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'loaded'; parameters: RuntimeParameter[]; revision: number }
  | { kind: 'error'; message: string }

function loadError(error: unknown): LoadState {
  return { kind: 'error', message: connectionError(error) }
}

const parameterEditorFocus = '.value-field[aria-expanded="true"], .virtual-keyboard'

export function ParameterPanel({ connected, mapping, scope, runtimeSubscribed, runtimeParameterUpdates, canWrite, selectedRecipe, readParameters, saveParameters }: ParameterPanelProps) {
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

  const canRead = connected && !!scope && (scope === 'idle' || runtimeSubscribed)

  useEffect(() => {
    if (!canRead || !recipeId || !scope) return
    const controller = new AbortController()
    lifetime.current = controller
    void readParameters(recipeId, scope, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setLoad({ kind: 'loaded', ...result }) },
      (error: unknown) => { if (!controller.signal.aborted) setLoad(loadError(error)) },
    )
    return () => {
      controller.abort()
      lifetime.current = null
    }
  }, [canRead, recipeId, scope, readParameters, reload])

  const parameters = load.kind !== 'loaded' ? [] : load.parameters.map((parameter) => {
    const update = scope === 'runtime' ? runtimeParameterUpdates.get(parameter.id) : undefined
    if (!update || update.revision <= load.revision) return parameter
    return { ...parameter, value: update.value, trayOffset: update.trayOffset ?? parameter.trayOffset }
  })
  const pagination = usePagination(load.kind === 'loaded' ? parameters.length : undefined, 8)
  const hasWritableParameters = parameters.some(({ writable }) => writable)
  const editable = connected && canWrite && hasWritableParameters && !saving
  const changes = parameters.flatMap((parameter) => {
    const draft = drafts.get(parameter.id)
    const supportsEdit = parameter.writable && (parameter.kind === 'bool' || parameterInput(parameter))
    return supportsEdit && draft !== undefined && draft !== parameter.value ? [{ id: parameter.id, value: draft }] : []
  })
  const edited = editable ? parameters.find((parameter) => parameter.id === editing) : undefined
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

  function cancelEditOnBlur({ target, relatedTarget }: FocusEvent<HTMLDivElement>) {
    if (!edited || !target.closest(parameterEditorFocus) || relatedTarget?.closest(parameterEditorFocus)) return
    setEditing(null)
  }

  async function apply() {
    const signal = lifetime.current?.signal
    if (!scope || !recipeId || !editable || !signal || signal.aborted || applying.current || changes.length === 0 || hasInvalidChanges) return
    applying.current = true
    setSaving(true)
    setEditing(null)
    setNotice(null)
    try {
      const results = await saveParameters(recipeId, scope, changes)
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
      try {
        const latest = await readParameters(recipeId, scope, signal)
        if (signal.aborted) return
        // 응답 시간이 초과돼도 서버에 반영됐을 수 있으므로 재조회한 값과 다른 수정만 남긴다.
        for (const parameter of latest.parameters) {
          if (remaining.has(parameter.id) && remaining.get(parameter.id) === parameter.value) {
            remaining.delete(parameter.id)
            rejected.delete(parameter.id)
          }
        }
        setLoad({ kind: 'loaded', ...latest })
        setNotice(rejected.size
          ? { error: true, message: messages.someParametersFailed(changes.length - rejected.size, rejected.size) }
          : { error: false, message: messages.parametersConfirmed })
      } catch (error) {
        if (signal.aborted) return
        setLoad(loadError(error))
        setNotice({ error: true, message: messages.parameterRefreshFailed(savedCount, rejected.size) })
      } finally {
        if (!signal.aborted) {
          setDrafts(remaining)
          setFailures(rejected)
        }
      }
    } catch (error) {
      if (!signal.aborted) setNotice({ error: true, message: connectionError(error) })
    } finally {
      applying.current = false
      if (!signal.aborted) setSaving(false)
    }
  }

  return (
    <PanelGrid panel="parameters" onBlur={cancelEditOnBlur} blocks={{
      'parameter-editor': (
        <PanelSection className="parameter-panel" title={messages.runtimeParameters} titleLevel={1}
          titleAccessory={selectedRecipe && <span className="recipe-tag">{selectedRecipe.name}</span>}>
          {!connected && <p className="empty-note">{messages.checkApiInSettings}</p>}
          {connected && !recipeId && <p className="empty-note">{messages.selectRecipeInMonitor}</p>}
          {connected && recipeId && !scope && <p className="empty-note" role="status">{messages.parameterRunStatePending}</p>}
          {connected && recipeId && scope && load.kind === 'loading' && <p className="empty-note" role="status">{messages.loadingParameters}</p>}
          {connected && recipeId && load.kind === 'error' && <p className="empty-note" role="alert">{load.message}</p>}
          {load.kind === 'loaded' && parameters.length === 0 && <p className="empty-note">{messages.emptyParameters}</p>}
          {parameters.length > 0 && <div className="parameter-table" aria-busy={saving} inert={saving}>
            <div className="parameter-head"><span>{messages.parameterName}</span><span className="parameter-cell-centered">{messages.parameterType}</span><span className="parameter-cell-centered">{messages.currentValue}</span>
              <span className="parameter-cell-centered">{messages.editedValue}</span><span className="parameter-cell-centered">{messages.unit}</span><span className="parameter-cell-centered">{messages.allowedRange}</span><span>{messages.parameterStatus}</span></div>
            {parameters.slice(pagination.offset, pagination.end).map((parameter) => (
              <ParameterRow key={parameter.id}
                parameter={parameter}
                meta={getMetadata(parameter)}
                draft={drafts.get(parameter.id)}
                failure={failures.get(parameter.id)}
                editable={editable}
                editing={edited?.id === parameter.id}
                onChange={(value) => update(parameter, value)}
                onEdit={(open) => setEditing(open ? parameter.id : null)} />
            ))}
          </div>}
          {notice && <p className={notice.error ? 'parameter-error' : 'parameter-notice'} role={notice.error ? 'alert' : 'status'}>{notice.message}</p>}
          {load.kind === 'loaded' && <PageControls {...pagination} onChange={page => { setEditing(null); pagination.setPage(page) }} />}
          <div className="parameter-footer">
            <span>{messages.totalParameters} <b>{load.kind === 'loaded' ? messages.itemCount(parameters.length) : '—'}</b></span>
            <span>{messages.pendingChanges} <b>{messages.itemCount(changes.length)}</b>{connected && hasWritableParameters && !canWrite && <small>{messages.waitingForAccessSlot}</small>}</span>
            <div>
              <TouchButton disabled={!connected || !recipeId || !scope || saving || load.kind === 'loading'}
                onClick={() => { setEditing(null); setLoad({ kind: 'loading' }); setReload((value) => value + 1) }}>{messages.reloadParameters}</TouchButton>
              <span className="parameter-action-divider" aria-hidden="true" />
              <TouchButton className="parameter-edit-action" disabled={drafts.size === 0 || saving}
                onClick={() => { setDrafts(new Map()); setFailures(new Map()); setEditing(null); setNotice(null) }}>{messages.cancel}</TouchButton>
              <TouchButton className="parameter-edit-action" variant="primary" disabled={!editable || changes.length === 0 || hasInvalidChanges} busy={saving}
                onClick={() => { void apply() }}>{messages.apply}</TouchButton>
            </div>
          </div>
        </PanelSection>
      ),
      'parameter-keypad': (
        <PanelSection as="aside" className="keypad-panel" title={messages.numericKeypad}>
          <VirtualKeyboard key={edited?.id} title={edited?.name ?? '-'}
            editor={edited && input ? {
              input,
              initialValue: keyboardValue(drafts.get(edited.id) ?? edited.value),
              validate: (value) => validateParameter(numericDraft(edited.kind, value), getMetadata(edited)),
              onCommit: (value) => { update(edited, numericDraft(edited.kind, value)); setEditing(null) },
            } : undefined} />
        </PanelSection>
      ),
    }} />
  )
}
