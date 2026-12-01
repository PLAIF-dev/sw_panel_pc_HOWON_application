import { PanelSection } from '../../../../components/PanelSection'
import { TouchButton } from '../../../../components/TouchButton'
import type { ControlMode } from '../../../../connection/panelApi'

import { MonitorCardBody } from '../../MonitorCardBody'

const modes = [
  { id: 'external', label: '운전준비', description: '상위 PLC 자동 실행' },
  { id: 'manual', label: '수동제어', description: '패널 앱 수동 실행' },
] as const

export function ControlModeCard({ mode }: { mode: ControlMode | null }) {
  const currentMode = modes.find(({ id }) => id === mode)

  return (
    <PanelSection className="mode-panel" title="제어 모드" titleLevel={1}>
      <MonitorCardBody overlay={{
        title: '조회 전용',
        reason: currentMode ? `현재 제어 모드 · ${currentMode.label}` : '제어 모드를 확인하는 중입니다.',
      }}>
        <div className="mode-switch">
          {modes.map(({ id, label, description }) => (
            <TouchButton key={id} disabled className="mode-button" selected={mode === id}>
              {label}<small>{description}</small>
            </TouchButton>
          ))}
        </div>
      </MonitorCardBody>
    </PanelSection>
  )
}
