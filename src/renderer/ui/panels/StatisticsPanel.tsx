import { ConnectionGate } from './ConnectionGate'
import { PanelGrid } from '../layout/PanelGrid'

type StatisticsPanelProps = {
  connected: boolean
  selectedRecipe: string
}

export function StatisticsPanel({ connected, selectedRecipe }: StatisticsPanelProps) {
  return (
    <ConnectionGate connected={connected}>
      <PanelGrid panel="statistics" blocks={{
        'statistics-table': <section className="panel statistics-panel">
          <div className="section-heading"><div><h1>일자별 통계</h1></div><span className="range-chip">최근 30일</span></div>
          <p className="panel-description">레시피별 생산량과 사이클 타임을 확인합니다. 에러로 종료된 사이클은 생산량과 사이클 타임에서 제외됩니다.</p>
          <div className="stats-summary"><div><small>대상 레시피</small><strong>{selectedRecipe}</strong></div><div><small>조회 기간</small><strong>최근 30일 <span>↘</span></strong></div><div><small>데이터 상태</small><strong className="muted-value">서버 연결 대기</strong></div></div>
          <div className="table-scroll"><table><thead><tr><th>날짜</th><th>생산량 <small>(개)</small></th><th>에러 발생량 <small>(건)</small></th><th>평균 사이클 타임 <small>(초)</small></th><th>최소 사이클 타임 <small>(초)</small></th><th>최대 사이클 타임 <small>(초)</small></th></tr></thead><tbody>{Array.from({ length: 30 }, (_, index) => <tr key={index}><td>{formatDate(index)}{index === 0 && <em>오늘</em>}</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td></tr>)}</tbody></table></div>
          <div className="table-foot"><span>최근 30일 기록</span><span><i className="status-dot" /> 연결 시 데이터가 자동으로 갱신됩니다</span></div>
        </section>,
      }} />
    </ConnectionGate>
  )
}

function formatDate(offset: number) {
  const date = new Date()
  date.setDate(date.getDate() - offset)
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`
}
