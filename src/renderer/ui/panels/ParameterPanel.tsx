import { useEffect, useRef, useState } from 'react'
import { PanelInput } from '../components/PanelInput'
import { PanelSection } from '../components/PanelSection'
import { BooleanToggle, TouchButton } from '../components/TouchButton'
import { VirtualKeyboard } from '../components/VirtualKeyboard'
import { connectionError, HttpResponseError, type ParameterValue, type Recipe, type RuntimeParameter } from '../connection/panelApi'
import type { PanelSession } from '../connection/panelSession'
import { PanelGrid } from '../layout/PanelGrid'
import { keyboardValue, numericDraft, parameterDisplay, parameterInput, parameterLabels } from './parameterValue'

type ParameterPanelProps = {
  connected: boolean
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

export function ParameterPanel({ connected, canWrite, selectedRecipe, readParameters, saveParameters }: ParameterPanelProps) {
  const recipeId = selectedRecipe?.recipeId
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
    if (!recipeId || !editable || !signal || signal.aborted || applying.current || changes.length === 0) return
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
      setFailures(rejected)
      setDrafts(remaining)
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
          ? { error: true, message: `적용 ${changes.length - rejected.size}건 · 적용 실패 ${rejected.size}건. 실패한 항목을 확인하세요.` }
          : { error: false, message: '서버의 파라미터 값을 확인했습니다.' })
      } catch (error) {
        if (signal.aborted) return
        setLoad(loadError(error))
        setNotice({ error: true, message: `저장 응답 확인 ${savedCount}건 · 실패 ${rejected.size}건 · 서버 값 재조회 실패` })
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
        <PanelSection className="parameter-panel" title="런타임 파라미터" titleLevel={1}
          titleAccessory={selectedRecipe && <span className="recipe-tag">{selectedRecipe.name}</span>}
          description="실행 중인 레시피의 값을 조회합니다. 수정한 값은 적용을 누르면 서버에 반영됩니다.">
          {!connected && <p className="empty-note">설정에서 서버 연결을 확인해 주세요.</p>}
          {connected && !recipeId && <p className="empty-note">모니터에서 레시피를 선택해 주세요.</p>}
          {connected && recipeId && load.kind === 'loading' && <p className="empty-note" role="status">파라미터 조회 중…</p>}
          {connected && recipeId && load.kind === 'idle' && <p className="empty-note">레시피가 실행되면 파라미터가 표시됩니다.</p>}
          {connected && recipeId && load.kind === 'error' && <p className="empty-note" role="alert">{load.message}</p>}
          {load.kind === 'loaded' && parameters.length === 0 && <p className="empty-note">런타임 파라미터가 없습니다.</p>}
          {parameters.length > 0 && <div className="parameter-table" aria-busy={saving} inert={saving}>
            <div className="parameter-head"><span>파라미터 이름</span><span>형식</span><span>현재 값</span><span>입력 상태</span></div>
            {parameters.map((parameter) => {
              const { id, kind, name } = parameter
              const value = drafts.get(id) ?? parameter.value
              const changed = drafts.has(id) && value !== parameter.value
              const failure = failures.get(id)
              const bool = kind === 'bool' && parameter.writable
              const keyboard = parameterInput(parameter)
              const stepper = keyboard?.kind === 'int64'
              const integer = stepper && /^-?\d+$/.test(String(value)) ? BigInt(String(value)) : null
              return (
                <div className="parameter-row" key={id}>
                  <strong>{name}</strong><span className="type-label">{parameterLabels[kind] ?? kind}</span>
                  <span className="parameter-current">{parameterDisplay(parameter.value)}</span>
                  <div className="parameter-entry">
                    {bool ? (
                      <BooleanToggle value={value === true} label={name} disabled={!editable} onChange={(next) => update(parameter, next)} />
                    ) : keyboard ? (
                      <div className={stepper ? 'stepper' : undefined}>
                        {stepper && <TouchButton aria-label={`${name} 줄이기`} disabled={!editable || integer === null || integer <= -9223372036854775808n}
                          onClick={() => { if (integer !== null) update(parameter, numericDraft(kind, String(integer - 1n))); setEditing(null) }}>−</TouchButton>}
                        <PanelInput label={name} value={parameterDisplay(value)} disabled={!editable}
                          className={`value-field${kind === 'float' ? ' decimal' : ''}${editing === id ? ' focus' : ''}`}
                          expanded={editing === id} onEdit={() => setEditing(id)} />
                        {stepper && <TouchButton aria-label={`${name} 늘리기`} disabled={!editable || integer === null || integer >= 9223372036854775807n}
                          onClick={() => { if (integer !== null) update(parameter, numericDraft(kind, String(integer + 1n))); setEditing(null) }}>＋</TouchButton>}
                      </div>
                    ) : <span className="type-label">읽기 전용</span>}
                    {failure ? <small className="parameter-error">{failure}</small>
                      : changed && <small className="change-state changed">변경됨</small>}
                  </div>
                </div>
              )
            })}
          </div>}
          {notice && <p className={notice.error ? 'parameter-error' : 'parameter-notice'} role={notice.error ? 'alert' : 'status'}>{notice.message}</p>}
          <div className="parameter-footer">
            <span>적용 전 변경 <b>{changes.length}개</b>{connected && !canWrite && <small> · 접속 슬롯 대기</small>}</span>
            <div>
              <TouchButton disabled={!connected || !recipeId || saving || load.kind === 'loading'}
                onClick={() => { setEditing(null); setLoad({ kind: 'loading' }); setReload((value) => value + 1) }}>다시 조회</TouchButton>
              <TouchButton disabled={drafts.size === 0 || saving}
                onClick={() => { setDrafts(new Map()); setFailures(new Map()); setEditing(null); setNotice(null) }}>취소</TouchButton>
              <TouchButton variant="primary" disabled={!editable || changes.length === 0} busy={saving}
                onClick={() => { void apply() }}>{saving ? '적용 중…' : '적용'}</TouchButton>
            </div>
          </div>
        </PanelSection>
      ),
      'parameter-keypad': (
        <PanelSection as="aside" className="keypad-panel" title="가상 키보드">
          {editable && edited && input ? (
            <VirtualKeyboard key={edited.id} title={edited.name} input={input}
              initialValue={keyboardValue(drafts.get(edited.id) ?? edited.value)}
              onCommit={(value) => { update(edited, numericDraft(edited.kind, value)); setEditing(null) }}
              onCancel={() => setEditing(null)} />
          ) : <p className="empty-note">{saving ? '서버 응답을 기다리고 있습니다.' : '편집 가능한 숫자 항목을 선택하세요.'}</p>}
        </PanelSection>
      ),
    }} />
  )
}
