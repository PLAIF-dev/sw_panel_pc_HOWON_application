import { messages } from '../../../shared/ko-KR'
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
  date: messages.date,
  production: messages.productionCount,
  errors: messages.errorCount,
  averageSeconds: messages.averageCycleTime,
  minSeconds: messages.minimumCycleTime,
  maxSeconds: messages.maximumCycleTime,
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
        <PanelSection className="statistics-panel" title={messages.dailyStatistics} titleLevel={1}
          description={messages.statisticsExplanation}
        >
          <div className="stats-summary">
            <div><small>{messages.statisticsRecipe}</small><strong>{selectedRecipe ?? messages.unselected}</strong></div>
          </div>
          <DataTable
            label={messages.dailyStatistics}
            columns={columns}
            rows={[]}
            rowKey={(row) => row.date}
            status={{ kind: 'empty', message: connected ? messages.statisticsPending : messages.checkApiInSettings }}
          />
        </PanelSection>
      ),
    }} />
  )
}
