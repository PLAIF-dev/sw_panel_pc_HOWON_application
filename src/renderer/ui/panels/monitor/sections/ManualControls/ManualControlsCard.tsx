import { PanelCard, PanelSection } from '../../../../components/PanelSection'
import { TouchButton } from '../../../../components/TouchButton'
import { robotProxyStatusLabels, type RobotProxyStatus } from '../../../../robotProxyStatus'
import { MonitorCardBody } from '../../MonitorCardBody'

export function ManualControlsCard({ reason, proxyStatus }: { reason: string | null; proxyStatus: RobotProxyStatus }) {
  const proxyLabel = `로봇 프록시 · ${robotProxyStatusLabels[proxyStatus]}`
  return (
    <PanelSection className="manual-panel" title="수동 조작">
      <MonitorCardBody overlay={{
        title: '조작 잠김',
        reason: reason ?? proxyLabel,
        detail: reason !== null && proxyStatus !== 'connected' ? proxyLabel : undefined,
      }}>
        <div className="guided-control">
          <div><b>핸드가이디드</b><span>전체 관절 수동 이동 허용</span></div>
          <TouchButton disabled>핸드가이디드 켜기 <span className="arrow">→</span></TouchButton>
        </div>
        <div className="magnet-grid">
          {['왼팔 자력', '오른팔 자력'].map((arm) => (
            <PanelCard className="magnet-card" key={arm}>
              <b>{arm}</b>
              <div role="group" aria-label={arm}>
                <TouchButton disabled>켜기</TouchButton>
                <TouchButton disabled>끄기</TouchButton>
              </div>
            </PanelCard>
          ))}
        </div>
      </MonitorCardBody>
    </PanelSection>
  )
}
