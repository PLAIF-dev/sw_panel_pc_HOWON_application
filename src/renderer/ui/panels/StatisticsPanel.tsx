import { DataTable, type TableColumn } from '../components/DataTable'
import { PanelSection } from '../components/PanelSection'
import { PanelGrid } from '../layout/PanelGrid'

type DailyStatistics = {
  date: string
  production: number
  errors: number
  averageSeconds: number | null
  minSeconds: number | null
  maxSeconds: number | null
}

const fields: Record<keyof DailyStatistics, string> = {
  date: '날짜',
  production: '생산량 (개)',
  errors: '에러 발생량 (건)',
  averageSeconds: '평균 사이클 타임 (초)',
  minSeconds: '최소 사이클 타임 (초)',
  maxSeconds: '최대 사이클 타임 (초)',
}

const columns: TableColumn<DailyStatistics>[] = (Object.keys(fields) as (keyof DailyStatistics)[]).map((id) => ({
  id,
  title: fields[id],
  render: (row) => row[id] ?? '—',
}))

export function StatisticsPanel({ connected, selectedRecipe }: { connected: boolean; selectedRecipe?: string }) {
  return (
    <PanelGrid panel="statistics" blocks={{
      'statistics-table': (
        <PanelSection className="statistics-panel" title="일자별 통계" titleLevel={1}
          detail={<span className="range-chip">최근 30일</span>}
          description="에러로 종료된 사이클은 생산량과 사이클 타임에서 제외됩니다."
        >
          <div className="stats-summary">
            <div><small>대상 레시피</small><strong>{selectedRecipe ?? '미선택'}</strong></div>
          </div>
          <DataTable
            label="일자별 통계"
            columns={columns}
            rows={[]}
            rowKey={(row) => row.date}
            status={{ kind: 'empty', message: connected ? '통계 집계 API 연동 대기 중입니다.' : '설정에서 서버 연결을 확인해 주세요.' }}
          />
        </PanelSection>
      ),
    }} />
  )
}
