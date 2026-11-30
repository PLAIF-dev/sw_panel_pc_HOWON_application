import { ConnectionGate } from './ConnectionGate'
import { PanelGrid } from '../layout/PanelGrid'

export type Param = { id: string; name: string; type: '불린' | '정수' | '실수'; value: string }

export const initialParams: Param[] = [
  { id: 'bool-a', name: '불린 파라미터 A', type: '불린', value: '켜기' },
  { id: 'bool-b', name: '불린 파라미터 B', type: '불린', value: '켜기' },
  { id: 'int-a', name: '정수 파라미터 A', type: '정수', value: '3' },
  { id: 'int-b', name: '정수 파라미터 B', type: '정수', value: '0' },
  { id: 'float-a', name: '실수 파라미터 A', type: '실수', value: '12.75' },
  { id: 'float-b', name: '실수 파라미터 B', type: '실수', value: '0.8' },
]

type ParameterPanelProps = {
  connected: boolean
  selectedRecipe: string
  params: Param[]
  appliedParams: Param[]
  changedCount: number
  keyboardParam: string
  keyboardValue: string
  onUpdateParam: (id: string, value: string) => void
  onChooseKeyboardParam: (id: string, value: string) => void
  onKeypad: (key: string) => void
  onCancelChanges: () => void
  onApplyChanges: () => void
}

export function ParameterPanel(props: ParameterPanelProps) {
  const { connected, selectedRecipe, params, appliedParams, changedCount, keyboardParam, keyboardValue, onUpdateParam, onChooseKeyboardParam, onKeypad, onCancelChanges, onApplyChanges } = props

  return (
    <ConnectionGate connected={connected}>
      <PanelGrid panel="parameters" blocks={{
        'parameter-editor': <section className="panel parameter-panel">
          <div className="section-heading"><div><h1>런타임 파라미터</h1></div><span className="recipe-tag">{selectedRecipe}</span></div>
          <p className="panel-description">레시피 파라미터를 수정하고 적용합니다. 실행 중에도 변경 사항을 적용할 수 있습니다.</p>
          <div className="parameter-table">
            <div className="parameter-head"><span>파라미터 이름</span><span>형식</span><span>값</span><span>상태</span></div>
            {params.map((param, index) => <div className="parameter-row" key={param.id}>
              <strong>{param.name}</strong><span className="type-label">{param.type}</span>
              <div className="parameter-value">
                {param.type === '불린' ? <div className="toggle-group"><button disabled className={param.value === '켜기' ? 'chosen' : ''} onClick={() => onUpdateParam(param.id, '켜기')}>켜기</button><button disabled className={param.value === '끄기' ? 'chosen' : ''} onClick={() => onUpdateParam(param.id, '끄기')}>끄기</button></div> : param.type === '정수' ? <div className="stepper"><button disabled onClick={() => onUpdateParam(param.id, String(Number(param.value) - 1))}>−</button><button disabled className="value-field" onClick={() => onChooseKeyboardParam(param.id, param.value)}>{param.value}</button><button disabled onClick={() => onUpdateParam(param.id, String(Number(param.value) + 1))}>＋</button></div> : <button disabled className={`value-field decimal ${keyboardParam === param.id ? 'focus' : ''}`} onClick={() => onChooseKeyboardParam(param.id, param.value)}>{param.value}</button>}
              </div>
              <span className={`change-state ${param.value !== appliedParams[index]?.value ? 'changed' : ''}`}>{param.value !== appliedParams[index]?.value ? '변경됨' : '—'}</span>
            </div>)}
          </div>
          <div className="parameter-footer"><span>적용 전 변경 <b>{changedCount}개</b><small> · 적용 전까지 반영되지 않음</small></span><div><button className="touch-button" disabled onClick={onCancelChanges}>취소</button><button className="touch-button primary" disabled onClick={onApplyChanges}>적용 <span>→</span></button></div></div>
        </section>,
        'parameter-keypad': <aside className="panel keypad-panel"><div className="section-heading"><div><h2>가상 키보드</h2></div><span className="keypad-icon">⌗</span></div><div className="keypad-label">{params.find((param) => param.id === keyboardParam)?.name ?? '숫자 입력'}</div><div className="keypad-display">{keyboardValue || '0'}</div><div className="keypad-grid">{['7','8','9','4','5','6','1','2','3','±','0','.'].map((key) => <button key={key} className="key-button" onClick={() => onKeypad(key)}>{key}</button>)}</div><div className="keypad-bottom"><button className="touch-button" onClick={() => onKeypad('지우기')}>지우기</button><button className="touch-button primary" onClick={() => onKeypad('완료')}>입력 완료</button></div></aside>,
      }} />
    </ConnectionGate>
  )
}
