import { useState } from 'react'
import { PanelInput } from '../components/PanelInput'
import { PanelSection } from '../components/PanelSection'
import { BooleanToggle, TouchButton } from '../components/TouchButton'
import { VirtualKeyboard } from '../components/VirtualKeyboard'
import { PanelGrid } from '../layout/PanelGrid'

const sampleParams = [
  { id: 'bool-a', name: '불린 파라미터 A', kind: 'boolean', value: 'true' },
  { id: 'bool-b', name: '불린 파라미터 B', kind: 'boolean', value: 'true' },
  { id: 'int-a', name: '정수 파라미터 A', kind: 'integer', value: '3' },
  { id: 'int-b', name: '정수 파라미터 B', kind: 'integer', value: '0' },
  { id: 'float-a', name: '실수 파라미터 A', kind: 'decimal', value: '12.75' },
  { id: 'float-b', name: '실수 파라미터 B', kind: 'decimal', value: '0.8' },
] as const

type SampleParam = (typeof sampleParams)[number]
const typeLabels = { boolean: '불린', integer: '정수', decimal: '실수' }
const integerRange = { min: -2147483648, max: 2147483647 }

export function ParameterPanel({ connected, selectedRecipe }: { connected: boolean; selectedRecipe?: string }) {
  const [values, setValues] = useState<Partial<Record<SampleParam['id'], string>>>({})
  const [editing, setEditing] = useState<SampleParam | null>(null)
  const changedCount = sampleParams.filter(({ id, value }) => (values[id] ?? value) !== value).length

  function update(param: SampleParam, value: string) {
    setValues((current) => ({ ...current, [param.id]: value }))
  }

  return (
    <PanelGrid panel="parameters" blocks={{
      'parameter-editor': (
        <PanelSection className="parameter-panel" title="런타임 파라미터" titleLevel={1}
          detail={<span className="recipe-tag">미리보기</span>}
          description={connected ? '아래 예제 값으로 입력을 확인할 수 있습니다. 서버 적용 기능은 연동 대기 중입니다.' : '서버 연결 후 예제 입력을 확인할 수 있습니다.'}
        >
          {selectedRecipe && <p className="parameter-recipe">선택 레시피 · {selectedRecipe}</p>}
          <div className="parameter-table">
            <div className="parameter-head"><span>파라미터 이름</span><span>형식</span><span>값</span><span>상태</span></div>
            {sampleParams.map((param) => {
              const value = values[param.id] ?? param.value
              const changed = value !== param.value
              return (
                <div className="parameter-row" key={param.id}>
                  <strong>{param.name}</strong><span className="type-label">{typeLabels[param.kind]}</span>
                  <div className={`parameter-value${param.kind === 'integer' ? ' stepper' : ''}`}>
                    {param.kind === 'integer' && (
                      <TouchButton aria-label={`${param.name} 줄이기`} disabled={!connected || Number(value) <= integerRange.min}
                        onClick={() => { update(param, String(Number(value) - 1)); setEditing(null) }}>−</TouchButton>
                    )}
                    {param.kind === 'boolean' ? (
                      <BooleanToggle value={value === 'true'} label={param.name} disabled={!connected}
                        onChange={(next) => update(param, String(next))}
                      />
                    ) : (
                      <PanelInput
                        label={param.name}
                        value={value}
                        disabled={!connected}
                        className={`value-field${param.kind === 'decimal' ? ' decimal' : ''}${editing?.id === param.id ? ' focus' : ''}`}
                        expanded={editing?.id === param.id}
                        onEdit={() => setEditing(param)}
                      />
                    )}
                    {param.kind === 'integer' && (
                      <TouchButton aria-label={`${param.name} 늘리기`} disabled={!connected || Number(value) >= integerRange.max}
                        onClick={() => { update(param, String(Number(value) + 1)); setEditing(null) }}>＋</TouchButton>
                    )}
                  </div>
                  <span className={`change-state${changed ? ' changed' : ''}`}>{changed ? '변경됨' : '—'}</span>
                </div>
              )
            })}
          </div>
          <div className="parameter-footer">
            <span>변경한 예제 값 <b>{changedCount}개</b></span>
            <div>
              <TouchButton disabled={!connected || changedCount === 0} onClick={() => { setValues({}); setEditing(null) }}>초기화</TouchButton>
              <TouchButton variant="primary" disabled>서버 적용</TouchButton>
            </div>
          </div>
        </PanelSection>
      ),
      'parameter-keypad': (
        <PanelSection as="aside" className="keypad-panel" title="가상 키보드">
          {connected && editing && editing.kind !== 'boolean' ? (
            <VirtualKeyboard
              key={editing.id}
              title={editing.name}
              input={editing.kind === 'integer' ? { kind: 'integer', ...integerRange } : { kind: 'decimal', decimalPlaces: 6 }}
              initialValue={values[editing.id] ?? editing.value}
              onCommit={(value) => { update(editing, value); setEditing(null) }}
              onCancel={() => setEditing(null)}
            />
          ) : <p className="empty-note">정수 또는 실수 항목을 선택하면 키보드가 열립니다.</p>}
        </PanelSection>
      ),
    }} />
  )
}
