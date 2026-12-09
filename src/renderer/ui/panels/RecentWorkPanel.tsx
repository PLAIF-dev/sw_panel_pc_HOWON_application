import { useEffect, useState } from 'react'
import { messages } from '../../../shared/ko-KR'
import { DataTable, type TableColumn, type TableStatus } from '../components/DataTable'
import { PanelSection } from '../components/PanelSection'
import { koreanDate } from '../connection/dailyStatistics'
import { connectionError, type PanelApi } from '../connection/panelApi'
import type { LoadingStation, RecentWork } from '../connection/recentWork'

const seconds = new Intl.NumberFormat('ko-KR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Seoul', hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3,
})
const empty = '—'

function stationColumn(station: LoadingStation, field: 'floor' | 'cell' | 'seconds', title: string): TableColumn<RecentWork> {
  return {
    id: station + '-' + field,
    title,
    render(row) {
      const loading = row.loading[station]
      if (!loading) return empty
      if (field === 'seconds') return seconds.format(loading.seconds)
      const places = loading.positions
      if (places.length === 0) return empty
      if (places.length === station.split(',').length && places.every(place => place[field] === places[0][field])) return places[0][field]
      return places.map(place => <span className="recent-work-position" key={place.station}>{place.station} {place[field]}</span>)
    },
  }
}

const stationColumns = (station: LoadingStation) => [
  stationColumn(station, 'floor', messages.workFloor),
  stationColumn(station, 'cell', messages.workPosition),
  stationColumn(station, 'seconds', messages.loadingSeconds),
]
const columns: TableColumn<RecentWork>[] = [
  {
    id: 'startedAt', title: messages.workDateTime,
    render: ({ startedAt }) => <time dateTime={new Date(startedAt).toISOString()}>
      {koreanDate(startedAt)} <span>{clock.format(startedAt)}</span>
    </time>,
  },
  ...stationColumns('PL20, PL30'),
  stationColumn('PL10', 'seconds', messages.loadingSeconds),
  ...stationColumns('PL40, PL50'),
  ...stationColumns('PL60'),
  { id: 'seconds', title: messages.totalCycleTime, render: (row) => seconds.format(row.seconds) },
]

const groupedHeader = <>
  <tr>
    <th scope="col" rowSpan={3}>{messages.workDateTime}</th>
    <th colSpan={4}>PA10</th>
    <th colSpan={6}>PA20</th>
    <th scope="col" rowSpan={3}>{messages.totalCycleTime}</th>
  </tr>
  <tr>
    <th colSpan={3}>PL20, PL30</th><th>PL10</th>
    <th colSpan={3}>PL40, PL50</th><th colSpan={3}>PL60</th>
  </tr>
  <tr>{columns.slice(1, -1).map(column => <th scope="col" key={column.id}>{column.title}</th>)}</tr>
</>

export function RecentWorkPanel({ connected, recipeId, read }: {
  connected: boolean
  recipeId?: string
  read: PanelApi['readRecentWork']
}) {
  const [result, setResult] = useState<{ recipeId: string; rows?: RecentWork[]; error?: string }>()
  useEffect(() => {
    if (!connected || !recipeId) return
    const controller = new AbortController()
    void read(recipeId, controller.signal).then(rows => {
      if (!controller.signal.aborted) setResult({ recipeId, rows })
    }, error => {
      if (!controller.signal.aborted) setResult({ recipeId, error: connectionError(error) })
    })
    return () => controller.abort()
  }, [connected, recipeId, read])

  const current = result?.recipeId === recipeId ? result : undefined
  const status: TableStatus | undefined = !connected ? { kind: 'empty', message: messages.apiRequired }
    : !recipeId ? { kind: 'empty', message: messages.selectRecipeInMonitor }
    : !current ? { kind: 'loading', message: messages.loadingRecentWork }
    : current.error !== undefined ? { kind: 'error', message: current.error }
    : !current.rows?.length ? { kind: 'empty', message: messages.noRecentWork }
    : undefined

  return <PanelSection className="statistics-panel recent-work-panel" title={messages.recentWork}>
    <DataTable label={messages.recentWork} columns={columns} header={groupedHeader} rows={current?.rows?.slice(0, 9) ?? []}
      rowKey={(row) => row.id} status={status} />
  </PanelSection>
}
